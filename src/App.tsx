import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BatteryCharging,
  Cable,
  ClipboardCheck,
  FileCheck2,
  FileText,
  FlaskConical,
  History,
  LayoutDashboard,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Wrench,
} from 'lucide-react';
import {
  AdbPollState,
  BtkVerificationStatus,
  ChecklistStatus,
  CompanionApkTelemetry,
  CosmeticAssessment,
  DeviceInspectionReport,
  PackageScanResult,
  PhysicalCheckItem,
  ReportTemplateMode,
  SavedInspectionHistoryEntry,
  SidebarTabId,
  YubisComplianceData,
} from './shared/types';
import { DEFAULT_COSMETIC_ASSESSMENT } from './shared/cosmeticGrading';
import { createDemoReport, DEMO_SCENARIOS } from './shared/demoDevices';
import { DEFAULT_PHYSICAL_CHECKS } from './shared/physicalChecklistData';
import { resolveApkVerdictDetail } from './shared/apkVerdicts';
import { recomputeReportWithPhysicalChecks } from './shared/riskEngine';
import {
  openIntegratedEdevletWindow,
  pollSamsungDevice,
  scanPhonePackages,
  deleteFileHistoryEntry,
  hasFileHistory,
  loadFileHistory,
  openHistoryFolder,
  saveFileHistoryEntry,
  subscribeEdevletResults,
} from './lib/bridge';
import { ConnectionGuide } from './components/ConnectionGuide';
import { Dashboard } from './components/Dashboard';
import { VerificationReportView } from './components/VerificationReportView';
import { BatteryDetailsView } from './components/BatteryDetailsView';
import { PhysicalChecklist } from './components/PhysicalChecklist';
import { ToolboxView } from './components/ToolboxView';
import { HistoryView } from './components/HistoryView';
import { ReportModal } from './components/ReportModal';
import { ReportSheet } from './components/ReportSheet';

const HISTORY_STORAGE_KEY = 'samcheck_inspection_history_v1';
const noop = () => {};

/** Last data seen from the USB phone, kept on screen while the cable is briefly unplugged / phone reboots. */
interface UsbSnapshot {
  report: DeviceInspectionReport;
  apkTelemetry: CompanionApkTelemetry | null;
  adbSerial: string;
}
const MAX_HISTORY_ITEMS = 30;

function loadHistoryFromStorage(): SavedInspectionHistoryEntry[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveHistoryToStorage(entries: SavedInspectionHistoryEntry[]): void {
  try {
    window.localStorage.setItem(
      HISTORY_STORAGE_KEY,
      JSON.stringify(entries.slice(0, MAX_HISTORY_ITEMS))
    );
  } catch {
    // ignore storage quota errors
  }
}

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<SidebarTabId>('overview');
  const [adbState, setAdbState] = useState<AdbPollState>({ status: 'disconnected' });
  const [preferredSerial, setPreferredSerial] = useState<string | undefined>(undefined);
  const [isPolling, setIsPolling] = useState(false);
  const [demoScenarioId, setDemoScenarioId] = useState<string | null>(null);
  const [demoReport, setDemoReport] = useState<DeviceInspectionReport | null>(null);

  const [physicalChecks, setPhysicalChecks] = useState<PhysicalCheckItem[]>(() =>
    DEFAULT_PHYSICAL_CHECKS.map((item) => ({ ...item }))
  );
  const [expertNote, setExpertNote] = useState('');
  const [imei1, setImei1] = useState('');
  const [imei2, setImei2] = useState('');
  const [btkStatus, setBtkStatus] = useState<BtkVerificationStatus>('unchecked');
  const [cosmeticAssessment, setCosmeticAssessment] = useState<CosmeticAssessment>(
    () => ({ ...DEFAULT_COSMETIC_ASSESSMENT })
  );
  const [reportTemplateMode, setReportTemplateMode] = useState<ReportTemplateMode>('standard');
  const [yubisData, setYubisData] = useState<YubisComplianceData>({
    edevletWhitelistChecked: false,
    oneYearNetworkTrafficChecked: false,
    activeSimCallTested: false,
    replacedPartsDeclaration: '',
    kvkk6698Accepted: true,
  });
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);

  useEffect(() => {
    const onBeforePrint = () => setIsPrinting(true);
    const onAfterPrint = () => setIsPrinting(false);
    window.addEventListener('beforeprint', onBeforePrint);
    window.addEventListener('afterprint', onAfterPrint);
    return () => {
      window.removeEventListener('beforeprint', onBeforePrint);
      window.removeEventListener('afterprint', onAfterPrint);
    };
  }, []);
  const [usbSnapshot, setUsbSnapshot] = useState<UsbSnapshot | null>(null);
  const [pkgResult, setPkgResult] = useState<PackageScanResult | null>(null);
  const [pkgBusy, setPkgBusy] = useState(false);

  // Inspection History
  const [historyEntries, setHistoryEntries] = useState<SavedInspectionHistoryEntry[]>(() =>
    loadHistoryFromStorage()
  );
  const [activeHistoryEntry, setActiveHistoryEntry] =
    useState<SavedInspectionHistoryEntry | null>(null);
  const [justSavedHistory, setJustSavedHistory] = useState(false);

  // Desktop: history lives in files (app-data/history). Older browser-storage entries are
  // migrated once, then both lists are merged (newest first, one entry per id).
  useEffect(() => {
    if (!hasFileHistory()) return;
    let cancelled = false;
    (async () => {
      const fromFiles = await loadFileHistory();
      const fileIds = new Set(fromFiles.map((e) => e.id));
      const legacy = loadHistoryFromStorage().filter((e) => !fileIds.has(e.id));
      for (const e of legacy) await saveFileHistoryEntry(e);
      if (cancelled) return;
      setHistoryEntries((current) => {
        const byId = new Map<string, SavedInspectionHistoryEntry>();
        for (const e of [...current, ...legacy, ...fromFiles]) {
          const prev = byId.get(e.id);
          if (!prev || prev.savedAtIso < e.savedAtIso) byId.set(e.id, e);
        }
        return [...byId.values()].sort((a, b) => b.savedAtIso.localeCompare(a.savedAtIso));
      });
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Refs for clean non-overlapping polling & desktop manual-override protection
  const inFlightPollRef = useRef(false);
  const preferredSerialRef = useRef<string | undefined>(undefined);
  const activeContextKeyRef = useRef<string | null>(null);
  const manualOverrideIdsRef = useRef<Set<string>>(new Set());
  const lastAppliedApkVerdictsRef = useRef<Record<string, boolean | null>>({});

  preferredSerialRef.current = preferredSerial;

  const resetLocalInspectionState = useCallback(() => {
    setPhysicalChecks(DEFAULT_PHYSICAL_CHECKS.map((item) => ({ ...item })));
    setExpertNote('');
    setImei1('');
    setImei2('');
    setBtkStatus('unchecked');
    setCosmeticAssessment({ ...DEFAULT_COSMETIC_ASSESSMENT });
    setReportTemplateMode('standard');
    manualOverrideIdsRef.current = new Set();
    lastAppliedApkVerdictsRef.current = {};
    setJustSavedHistory(false);
    setUsbSnapshot(null);
    setPkgResult(null);
  }, []);

  const handleScanPackages = useCallback(async () => {
    setPkgBusy(true);
    try {
      const res = await scanPhonePackages();
      setPkgResult(res);
    } finally {
      setPkgBusy(false);
    }
  }, []);

  const lastPollFingerprintRef = useRef<string>('');
  const lastPollRunningStressRef = useRef<boolean>(false);

  const runPoll = useCallback(
    async (forceRefresh = false, serialOverride?: string) => {
      if (inFlightPollRef.current && !forceRefresh) return;
      inFlightPollRef.current = true;
      if (forceRefresh) setIsPolling(true);
      try {
        const targetSerial =
          serialOverride !== undefined ? serialOverride : preferredSerialRef.current;
        const next = await pollSamsungDevice(forceRefresh, targetSerial);

        const nextFingerprint = [
          next.status,
          next.adbSerial || '',
          next.errorMessage || '',
          next.companionInstalled ? '1' : '0',
          (next.availableDevices || []).map((d) => `${d.serial}:${d.state}`).join(','),
          next.report?.id || '',
          next.report?.score ?? '',
          next.report?.battery?.currentLevelPercent ?? '',
          next.report?.battery?.temperatureCelsius ?? '',
          next.report?.battery?.currentMa ?? '',
          next.report?.security?.hardwareAttestation?.status ?? '',
          next.apkTelemetry?.updatedAtMs ?? '',
          next.apkTelemetry?.autoStressProgress ?? '',
          next.apkTelemetry?.autoStressStage ?? '',
        ].join('|');

        lastPollRunningStressRef.current = Boolean(next.apkTelemetry?.autoStressRunning);
        const pollChanged = forceRefresh || nextFingerprint !== lastPollFingerprintRef.current;
        if (pollChanged) {
          lastPollFingerprintRef.current = nextFingerprint;
          setAdbState(next);
        }

        if (next.status === 'connected' && next.report) {
          setDemoScenarioId((prev) => (prev === null ? prev : null));
          setDemoReport((prev) => (prev === null ? prev : null));

          const nextContextKey = `usb:${next.adbSerial || next.report.identity.serialNumber}`;
          const deviceChanged = activeContextKeyRef.current !== nextContextKey;
          if (deviceChanged) {
            activeContextKeyRef.current = nextContextKey;
            setPhysicalChecks(DEFAULT_PHYSICAL_CHECKS.map((item) => ({ ...item })));
            setExpertNote('');
            setImei1(next.report.identity.imei1 || '');
            setImei2(next.report.identity.imei2 || '');
            setBtkStatus('unchecked');
            setCosmeticAssessment({ ...DEFAULT_COSMETIC_ASSESSMENT });
            manualOverrideIdsRef.current = new Set();
            lastAppliedApkVerdictsRef.current = {};
            setJustSavedHistory(false);
            setPkgResult(null);
            // Automatic root/hook-tool scan for every new inspection (no click needed)
            void handleScanPackages();
          } else if (next.report.identity.imei1) {
            // IMEI may only become readable on a later poll: fill it in if the field is still empty
            const devImei1 = next.report.identity.imei1;
            const devImei2 = next.report.identity.imei2 || '';
            setImei1((prev) => prev || devImei1);
            setImei2((prev) => prev || devImei2);
          }

          if (pollChanged || deviceChanged) {
            setUsbSnapshot({
              report: next.report,
              apkTelemetry: next.apkTelemetry ?? null,
              adbSerial: next.adbSerial || next.report.identity.serialNumber,
            });
          }

          // Sync APK telemetry verdicts WITHOUT clobbering user's manual desktop clicks!
          const tele = next.apkTelemetry;
          if (tele) {
            setPhysicalChecks((prev) =>
              prev.map((item) => {
                const detail = resolveApkVerdictDetail(item.id, tele);
                const apkVerdict = detail.verdict;
                const prevApkVerdict = lastAppliedApkVerdictsRef.current[item.id] ?? null;

                if (apkVerdict !== prevApkVerdict) {
                  lastAppliedApkVerdictsRef.current[item.id] = apkVerdict;
                  if (apkVerdict !== null) {
                    manualOverrideIdsRef.current.delete(item.id);
                    return { ...item, status: apkVerdict ? 'pass' : 'fail', autoVerified: detail.automatic };
                  }
                }

                if (
                  apkVerdict !== null &&
                  !manualOverrideIdsRef.current.has(item.id) &&
                  item.status === 'unchecked'
                ) {
                  lastAppliedApkVerdictsRef.current[item.id] = apkVerdict;
                  return { ...item, status: apkVerdict ? 'pass' : 'fail', autoVerified: detail.automatic };
                }
                return item;
              })
            );
          }
        }
        // NOTE: a 'disconnected' / 'connecting' state no longer wipes the inspection.
        // A loose cable or a reboot from the Toolbox must not erase tests, IMEI, notes and the
        // e-Devlet result. The state is reset only when a DIFFERENT phone connects, a demo is
        // chosen, or the user starts a new inspection from the sidebar logo.
      } finally {
        inFlightPollRef.current = false;
        if (forceRefresh) setIsPolling(false);
      }
    },
    [handleScanPackages]
  );

  // Result read from the e-Devlet window: pre-select the BTK status (the user can still change it).
  // Only applied when the page shows one of this phone's IMEIs, so a different query never leaks in.
  useEffect(
    () =>
      subscribeEdevletResults((res) => {
        if (!res.status || !res.imei) return;
        if (res.imei !== imei1 && res.imei !== imei2) return;
        setBtkStatus(res.status);
      }),
    [imei1, imei2]
  );

  // Non-overlapping recursive polling loop
  useEffect(() => {
    let cancelled = false;
    let timeoutId: number | null = null;

    const tick = async () => {
      await runPoll(false);
      if (!cancelled) {
        const delayMs = lastPollRunningStressRef.current ? 1500 : 2500;
        timeoutId = window.setTimeout(tick, delayMs);
      }
    };

    tick();
    return () => {
      cancelled = true;
      if (timeoutId !== null) window.clearTimeout(timeoutId);
    };
  }, [runPoll]);

  const handleSelectDemo = (scenarioId: string) => {
    setActiveHistoryEntry(null);
    if (!scenarioId) {
      setDemoScenarioId(null);
      setDemoReport(null);
      activeContextKeyRef.current = null;
      resetLocalInspectionState();
      setActiveTab('overview');
      return;
    }
    activeContextKeyRef.current = `demo:${scenarioId}`;
    resetLocalInspectionState();
    setDemoScenarioId(scenarioId);
    setDemoReport(createDemoReport(scenarioId));
    setActiveTab('overview');
  };

  const handleSelectAdbDevice = (serial: string) => {
    const nextSerial = serial || undefined;
    setPreferredSerial(nextSerial);
    setActiveHistoryEntry(null);
    runPoll(true, nextSerial);
  };

  const handleUpdateCheckStatus = (id: string, status: ChecklistStatus) => {
    manualOverrideIdsRef.current.add(id);
    setPhysicalChecks((prev) =>
      prev.map((item) => (item.id === id ? { ...item, status, autoVerified: false } : item))
    );
  };

  const handleResetChecks = () => {
    setPhysicalChecks(DEFAULT_PHYSICAL_CHECKS.map((item) => ({ ...item })));
    setExpertNote('');
    manualOverrideIdsRef.current = new Set();
    lastAppliedApkVerdictsRef.current = {};
  };

  const isUsbConnected = adbState.status === 'connected' && Boolean(adbState.report);
  // Phone temporarily gone (cable / reboot): keep showing the last USB data instead of losing it
  const isUsbDetached =
    !isUsbConnected && !demoReport && usbSnapshot !== null &&
    Boolean(activeContextKeyRef.current?.startsWith('usb:'));

  const baseLiveReport: DeviceInspectionReport | null = isUsbConnected
    ? adbState.report!
    : isUsbDetached
    ? usbSnapshot!.report
    : demoReport;

  const liveApkTelemetry = isUsbConnected
    ? adbState.apkTelemetry ?? null
    : isUsbDetached
    ? usbSnapshot!.apkTelemetry
    : null;

  // Installed-app scan only counts for the phone it was run on
  const activeSerialForScan = isUsbConnected
    ? adbState.adbSerial
    : isUsbDetached
    ? usbSnapshot!.adbSerial
    : undefined;
  const livePkgResult =
    pkgResult && pkgResult.ok && (!pkgResult.serial || pkgResult.serial === activeSerialForScan)
      ? pkgResult
      : null;


  // LIVE-recompute score, verdict & findings whenever physical checks, APK telemetry, or BTK status changes!
  const effectiveLiveReport = useMemo(() => {
    if (!baseLiveReport) return null;
    return recomputeReportWithPhysicalChecks(
      baseLiveReport,
      physicalChecks,
      liveApkTelemetry,
      btkStatus,
      livePkgResult ? livePkgResult.suspiciousApps : undefined
    );
  }, [baseLiveReport, physicalChecks, liveApkTelemetry, btkStatus, livePkgResult]);

  const isHistoryView = activeHistoryEntry !== null;
  const activeReport: DeviceInspectionReport | null = isHistoryView
    ? activeHistoryEntry.report
    : effectiveLiveReport;
  const activePhysicalChecks = isHistoryView
    ? activeHistoryEntry.physicalChecks
    : physicalChecks;
  const activeExpertNote = isHistoryView ? activeHistoryEntry.expertNote : expertNote;
  const activeImei1 = isHistoryView ? activeHistoryEntry.imei1 : imei1;
  const activeImei2 = isHistoryView ? activeHistoryEntry.imei2 : imei2;
  const activeBtkStatus: BtkVerificationStatus = isHistoryView
    ? activeHistoryEntry.btkStatus || 'unchecked'
    : btkStatus;
  const activeApkTelemetry = isHistoryView ? activeHistoryEntry.apkTelemetry : liveApkTelemetry;
  const activeCosmeticAssessment = isHistoryView
    ? activeHistoryEntry.cosmeticAssessment || DEFAULT_COSMETIC_ASSESSMENT
    : cosmeticAssessment;
  const companionInstalled =
    !isHistoryView && adbState.status === 'connected'
      ? Boolean(adbState.companionInstalled)
      : false;

  // Archived reports are read-only: edits must never leak into the live inspection
  const onUpdateImei1 = isHistoryView ? noop : setImei1;
  const onUpdateImei2 = isHistoryView ? noop : setImei2;
  const onUpdateBtkStatus = isHistoryView ? noop : setBtkStatus;
  const onUpdateExpertNote = isHistoryView ? noop : setExpertNote;
  const onUpdateCheckStatus = isHistoryView ? noop : handleUpdateCheckStatus;
  const onResetChecks = isHistoryView ? noop : handleResetChecks;

  /** Builds the history entry; `stableId` makes repeated saves of the same inspection update one entry. */
  const buildHistoryEntry = (stableId?: string): SavedInspectionHistoryEntry | null => {
    if (!effectiveLiveReport) return null;
    return {
      id: stableId ?? `${effectiveLiveReport.id}-${Date.now().toString(36)}`,
      savedAtIso: new Date().toISOString(),
      marketingName: effectiveLiveReport.identity.marketingName,
      modelCode: effectiveLiveReport.identity.modelCode,
      serialNumber: effectiveLiveReport.identity.serialNumber,
      imei1: imei1.trim(),
      imei2: imei2.trim(),
      btkStatus,
      verdict: effectiveLiveReport.verdict,
      verdictTitle: effectiveLiveReport.verdictTitle,
      score: effectiveLiveReport.score,
      report: effectiveLiveReport,
      physicalChecks: physicalChecks.map((c) => ({ ...c })),
      expertNote,
      apkTelemetry: liveApkTelemetry,
      cosmeticAssessment,
    };
  };

  const upsertHistoryEntry = (entry: SavedInspectionHistoryEntry) => {
    setHistoryEntries((current) => {
      const nextList = [entry, ...current.filter((e) => e.id !== entry.id)];
      // browser storage keeps only the latest items; files keep the full archive
      saveHistoryToStorage(nextList.slice(0, MAX_HISTORY_ITEMS));
      return hasFileHistory() ? nextList : nextList.slice(0, MAX_HISTORY_ITEMS);
    });
    void saveFileHistoryEntry(entry);
  };

  const handleSaveToHistory = () => {
    const entry = buildHistoryEntry();
    if (!entry) return;
    upsertHistoryEntry(entry);
    setJustSavedHistory(true);
    window.setTimeout(() => setJustSavedHistory(false), 2500);
  };

  // Automatic save: once every physical check has an answer the inspection is stored without a
  // click, and kept up to date (same entry) if anything changes afterwards.
  const autoSaveSignatureRef = useRef('');
  const inspectionComplete =
    !!effectiveLiveReport &&
    !effectiveLiveReport.isDemo &&
    !isHistoryView &&
    physicalChecks.every((c) => c.status !== 'unchecked');
  useEffect(() => {
    if (!inspectionComplete || !effectiveLiveReport) return;
    const signature = JSON.stringify([
      effectiveLiveReport.id,
      effectiveLiveReport.score,
      effectiveLiveReport.verdict,
      physicalChecks.map((c) => c.status),
      expertNote,
      btkStatus,
      imei1,
      imei2,
    ]);
    if (signature === autoSaveSignatureRef.current) return;
    const timer = window.setTimeout(() => {
      const entry = buildHistoryEntry(`auto-${effectiveLiveReport.id}`.replace(/[^A-Za-z0-9._-]/g, '-'));
      if (!entry) return;
      autoSaveSignatureRef.current = signature;
      upsertHistoryEntry(entry);
    }, 1500);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inspectionComplete, effectiveLiveReport, physicalChecks, expertNote, btkStatus, imei1, imei2]);

  const handleDeleteHistoryEntry = (id: string) => {
    const nextList = historyEntries.filter((e) => e.id !== id);
    setHistoryEntries(nextList);
    saveHistoryToStorage(nextList.slice(0, MAX_HISTORY_ITEMS));
    void deleteFileHistoryEntry(id);
    if (activeHistoryEntry?.id === id) {
      setActiveHistoryEntry(null);
    }
  };

  const connectedDevices = adbState.availableDevices || [];
  const hasDeviceContext = Boolean(
    activeReport && (isHistoryView || isUsbDetached || adbState.status !== 'unauthorized')
  );
  const criticalCount = activeReport
    ? activeReport.findings.filter((f) => f.severity === 'critical').length
    : 0;
  const doneChecksCount = activePhysicalChecks.filter((c) => c.status !== 'unchecked').length;

  const navItems: Array<{
    id: SidebarTabId;
    label: string;
    icon: React.FC<{ size?: number }>;
    badge?: string;
    badgeTone?: 'green' | 'red' | 'blue';
    requiresDevice?: boolean;
  }> = [
    { id: 'overview', label: 'Özet', icon: LayoutDashboard },
    {
      id: 'tests',
      label: 'Testler',
      icon: ClipboardCheck,
      requiresDevice: true,
      badge: `${doneChecksCount}/${activePhysicalChecks.length}`,
      badgeTone: doneChecksCount === activePhysicalChecks.length ? 'green' : 'blue',
    },
    {
      id: 'toolbox',
      label: 'e-Devlet ve Araçlar',
      icon: Wrench,
      requiresDevice: true,
    },
    {
      id: 'verification',
      label: 'Detaylı Rapor',
      icon: FileCheck2,
      requiresDevice: true,
      badge: activeReport ? `${activeReport.score}` : undefined,
      badgeTone: criticalCount > 0 ? 'red' : 'green',
    },
    {
      id: 'battery',
      label: 'Pil',
      icon: BatteryCharging,
      requiresDevice: true,
      badge:
        activeReport?.battery.healthPercent !== null && activeReport?.battery.healthPercent !== undefined
          ? `%${activeReport.battery.healthPercent}`
          : undefined,
      badgeTone: 'blue',
    },
    {
      id: 'history',
      label: 'Geçmiş',
      icon: History,
      badge: historyEntries.length > 0 ? `${historyEntries.length}` : undefined,
      badgeTone: 'blue',
    },
  ];

  const renderConnectionBadge = () => {
    if (adbState.status === 'connected') {
      return (
        <div className="conn-badge conn-connected">
          <span className="pulse-dot dot-green" />
          <Smartphone size={14} />
          <span>USB Cihaz Bağlı</span>
        </div>
      );
    }
    if (adbState.status === 'unauthorized') {
      return (
        <div className="conn-badge conn-unauthorized">
          <span className="pulse-dot dot-amber" />
          <Smartphone size={14} />
          <span>Ekran İzni Bekleniyor</span>
        </div>
      );
    }
    if (isUsbDetached && !isHistoryView) {
      return (
        <div className="conn-badge conn-unauthorized">
          <span className="pulse-dot dot-amber" />
          <Cable size={14} />
          <span>Bağlantı Koptu — Son Veriler Korunuyor</span>
        </div>
      );
    }
    if (isHistoryView) {
      return (
        <div className="conn-badge conn-demo">
          <History size={14} />
          <span>Arşiv Raporu</span>
        </div>
      );
    }
    if (demoReport) {
      return (
        <div className="conn-badge conn-demo">
          <FlaskConical size={14} />
          <span>Örnek Cihaz Modu</span>
        </div>
      );
    }
    return (
      <div className="conn-badge conn-waiting">
        <Cable size={14} />
        <span>USB Bekleniyor</span>
      </div>
    );
  };

  return (
    <>
      <div className="screen-shell pro-app-layout">
        {/* 3uTools Pro Fixed Left Sidebar */}
        <aside className="pro-sidebar" aria-label="Ana gezinme menüsü">
          <div
            className="sidebar-brand"
            onClick={() => handleSelectDemo('')}
            role="button"
            tabIndex={0}
          >
            <div className="brand-icon">
              <ShieldCheck size={20} />
            </div>
            <div>
              <span className="brand-name">
                SamCheck <em className="pro-badge">PRO</em>
              </span>
              <span className="brand-tagline">Samsung Ekspertiz v3.3</span>
            </div>
          </div>

          {/* Active Device Mini Card inside Sidebar */}
          <div className="sidebar-device-card">
            {renderConnectionBadge()}
            {activeReport ? (
              <div className="sidebar-device-info">
                <strong>{activeReport.identity.marketingName}</strong>
                <span className="mono">{activeReport.identity.modelCode}</span>
                <div className="sidebar-mini-stats">
                  <span>Skor: {activeReport.score}/100</span>
                  <span>
                    Pil:{' '}
                    {activeReport.battery.healthPercent !== null
                      ? `%${activeReport.battery.healthPercent}`
                      : `%${activeReport.battery.currentLevelPercent}`}
                  </span>
                </div>
              </div>
            ) : (
              <p className="sidebar-device-empty">
                USB kablosuyla Samsung telefon bağlayın veya sağ üstten örnek cihaz seçin.
              </p>
            )}
          </div>

          <nav className="sidebar-nav">
            {navItems.map((item) => {
              const Icon = item.icon;
              const disabled = Boolean(item.requiresDevice && !hasDeviceContext);
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={disabled}
                  className={`sidebar-nav-item ${activeTab === item.id ? 'active' : ''}`}
                  onClick={() => setActiveTab(item.id)}
                >
                  <Icon size={17} />
                  <span className="nav-label">{item.label}</span>
                  {item.badge && (
                    <span className={`nav-badge nb-${item.badgeTone || 'blue'}`}>
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="sidebar-footer">
            {activeReport && (
              <button
                type="button"
                className="btn btn-primary btn-sm sidebar-pdf-btn"
                onClick={() => setIsReportModalOpen(true)}
              >
                <FileText size={15} />
                <span>Resmi A4 PDF Raporu</span>
              </button>
            )}
          </div>
        </aside>

        {/* Main Right Workspace */}
        <div className="pro-workspace">
          <header className="topbar pro-topbar">
            <div className="topbar-left">
              <strong className="topbar-tab-title">
                {navItems.find((n) => n.id === activeTab)?.label || 'SamCheck Pro'}
              </strong>
              {activeReport && (
                <span className="meta-chip mono">{activeReport.identity.serialNumber}</span>
              )}
            </div>

            <div className="topbar-right">
              {connectedDevices.length > 1 && (
                <select
                  id="device-switcher"
                  className="demo-select"
                  value={adbState.adbSerial || preferredSerial || ''}
                  onChange={(e) => handleSelectAdbDevice(e.target.value)}
                  title="Birden fazla Android cihaz bağlı — incelemek istediğiniz cihazı seçin"
                  aria-label="Bağlı USB Cihaz Seçin"
                >
                  {connectedDevices.map((dev) => (
                    <option key={dev.serial} value={dev.serial}>
                      {dev.modelHint ? `${dev.modelHint} (${dev.serial})` : dev.serial} [
                      {dev.state}]
                    </option>
                  ))}
                </select>
              )}

              <select
                id="demo-switcher"
                className="demo-select"
                value={demoScenarioId || ''}
                onChange={(e) => handleSelectDemo(e.target.value)}
                disabled={adbState.status === 'connected'}
                title="Telefon bağlı değilken örnek senaryoları inceleyin"
                aria-label="Örnek Cihaz Senaryosu Seçin"
              >
                <option value="">
                  {adbState.status === 'connected'
                    ? 'USB Cihaz Aktif'
                    : 'Örnek Cihaz Senaryosu Seç...'}
                </option>
                {DEMO_SCENARIOS.map((sc) => (
                  <option key={sc.id} value={sc.id}>
                    Örnek: {sc.label}
                  </option>
                ))}
              </select>

              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => runPoll(true)}
                title="USB bağlantısını yeniden kontrol et"
              >
                <RefreshCw size={15} className={isPolling ? 'spin' : ''} />
                <span>USB Tara</span>
              </button>
            </div>
          </header>

          <main className="main-area pro-main-area">
            {activeTab === 'history' ? (
              <HistoryView
                entries={historyEntries}
                onOpenFolder={hasFileHistory() ? () => void openHistoryFolder() : undefined}
                onOpenEntry={(entry) => {
                  setActiveHistoryEntry(entry);
                  setActiveTab('overview');
                }}
                onDeleteEntry={handleDeleteHistoryEntry}
              />
            ) : !hasDeviceContext || !activeReport ? (
              <ConnectionGuide
                status={adbState.status}
                adbSerial={adbState.adbSerial}
                errorMessage={adbState.errorMessage}
                isPolling={isPolling}
                onManualPoll={() => runPoll(true)}
                demoScenarios={DEMO_SCENARIOS}
                onSelectDemo={handleSelectDemo}
              />
            ) : activeTab === 'verification' ? (
              <VerificationReportView
                report={activeReport}
                physicalChecks={activePhysicalChecks}
                apkTelemetry={activeApkTelemetry}
                imei1={activeImei1}
                btkStatus={activeBtkStatus}
                onOpenEdevlet={() => openIntegratedEdevletWindow(activeImei1)}
                onOpenReportModal={() => setIsReportModalOpen(true)}
                onGoToTests={() => setActiveTab('tests')}
              />
            ) : activeTab === 'battery' ? (
              <BatteryDetailsView
                report={activeReport}
                isRefreshing={isPolling}
                onRefresh={() => runPoll(true)}
              />
            ) : activeTab === 'tests' ? (
              <PhysicalChecklist
                items={activePhysicalChecks}
                expertNote={activeExpertNote}
                isDemo={activeReport.isDemo || isHistoryView}
                hasBarometer={activeReport.displayHardware.hasBarometer}
                companionInstalled={companionInstalled}
                apkTelemetry={activeApkTelemetry}
                onUpdateStatus={onUpdateCheckStatus}
                onUpdateNote={onUpdateExpertNote}
                onReset={onResetChecks}
                onRefreshDevice={() => runPoll(true)}
                onAutoInspectionStarted={() => {
                  if (activeImei1) void openIntegratedEdevletWindow(activeImei1);
                }}
                cosmeticAssessment={activeCosmeticAssessment}
                onUpdateCosmetic={isHistoryView ? undefined : setCosmeticAssessment}
                hasFrpOrMdmLock={
                  Boolean(activeReport.security.mdmOwnerDetected) ||
                  (activeReport.accounts?.googleAccountCount ?? 0) > 0 ||
                  (activeReport.accounts?.samsungAccountCount ?? 0) > 0
                }
              />
            ) : activeTab === 'toolbox' ? (
              <ToolboxView
                report={activeReport}
                imei1={activeImei1}
                imei2={activeImei2}
                btkStatus={activeBtkStatus}
                onUpdateImei1={onUpdateImei1}
                onUpdateImei2={onUpdateImei2}
                onUpdateBtkStatus={onUpdateBtkStatus}
                pkgResult={isHistoryView ? null : pkgResult}
                pkgBusy={pkgBusy}
                onScanPackages={handleScanPackages}
                readOnly={isHistoryView}
                onOpenWipeCertificate={() => {
                  setReportTemplateMode('wipe_cert');
                  setIsReportModalOpen(true);
                }}
              />
            ) : (
              <Dashboard
                report={activeReport}
                companionInstalled={companionInstalled}
                apkTelemetry={activeApkTelemetry}
                isRefreshing={isPolling}
                onRefresh={() => runPoll(true)}
                onOpenReportModal={() => setIsReportModalOpen(true)}
                onExitDemo={demoReport && !isHistoryView ? () => handleSelectDemo('') : undefined}
                isHistoryView={isHistoryView}
                onExitHistory={isHistoryView ? () => setActiveHistoryEntry(null) : undefined}
                onSaveToHistory={!isHistoryView ? handleSaveToHistory : undefined}
                justSavedHistory={justSavedHistory}
                imei1={activeImei1}
                imei2={activeImei2}
                btkStatus={activeBtkStatus}
                onUpdateImei1={onUpdateImei1}
                onUpdateImei2={onUpdateImei2}
                onUpdateBtkStatus={onUpdateBtkStatus}
                onNavigateTab={setActiveTab}
                physicalChecks={activePhysicalChecks}
                expertNote={activeExpertNote}
                onUpdateCheckStatus={onUpdateCheckStatus}
                onUpdateExpertNote={onUpdateExpertNote}
                onResetChecks={onResetChecks}
              />
            )}
          </main>
        </div>
      </div>

      {activeReport && (
        <ReportModal
          isOpen={isReportModalOpen}
          onClose={() => setIsReportModalOpen(false)}
          report={activeReport}
          physicalChecks={activePhysicalChecks}
          expertNote={activeExpertNote}
          apkTelemetry={activeApkTelemetry}
          imei1={activeImei1}
          imei2={activeImei2}
          btkStatus={activeBtkStatus}
          cosmeticAssessment={activeCosmeticAssessment}
          templateMode={reportTemplateMode}
          onChangeTemplateMode={setReportTemplateMode}
          yubisData={yubisData}
          onChangeYubisData={setYubisData}
          thirdPartyAppCount={
            pkgResult?.ok ? pkgResult.totalCount : activeReport.security.thirdPartyAppCount ?? null
          }
        />
      )}

      {activeReport && (isReportModalOpen || isPrinting) && (
        <div className="print-only-container">
          <ReportSheet
            report={activeReport}
            physicalChecks={activePhysicalChecks}
            expertNote={activeExpertNote}
            apkTelemetry={activeApkTelemetry}
            imei1={activeImei1}
            imei2={activeImei2}
            btkStatus={activeBtkStatus}
            cosmeticAssessment={activeCosmeticAssessment}
            templateMode={reportTemplateMode}
            yubisData={yubisData}
            thirdPartyAppCount={
              pkgResult?.ok ? pkgResult.totalCount : activeReport.security.thirdPartyAppCount ?? null
            }
          />
        </div>
      )}
    </>
  );
};
