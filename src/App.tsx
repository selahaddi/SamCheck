import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Cable,
  FileText,
  FlaskConical,
  History,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import {
  AdbPollState,
  ChecklistStatus,
  CompanionApkTelemetry,
  DeviceInspectionReport,
  PhysicalCheckItem,
  SavedInspectionHistoryEntry,
} from './shared/types';
import { createDemoReport, DEMO_SCENARIOS } from './shared/demoDevices';
import { DEFAULT_PHYSICAL_CHECKS } from './shared/physicalChecklistData';
import { recomputeReportWithPhysicalChecks } from './shared/riskEngine';
import { pollSamsungDevice } from './lib/bridge';
import { ConnectionGuide } from './components/ConnectionGuide';
import { Dashboard } from './components/Dashboard';
import { ReportModal } from './components/ReportModal';
import { formatTurkishDateTime, ReportSheet } from './components/ReportSheet';

const HISTORY_STORAGE_KEY = 'samcheck_inspection_history_v1';
const MAX_HISTORY_ITEMS = 25;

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
    // Storage quota or restricted environment
  }
}

function resolveApkVerdictForItem(
  itemId: string,
  tele: CompanionApkTelemetry
): boolean | null {
  switch (itemId) {
    case 'amoled-black-burnin':
      return tele.amoledPass;
    case 'multitouch-edge':
      if (tele.touchPass !== null) return tele.touchPass;
      return tele.touchGridPassed && tele.maxTouchPoints >= 5 ? true : null;
    case 'proximity-light-sensors':
      if (tele.sensorsPass !== null) return tele.sensorsPass;
      return tele.proximityPassed && (tele.lightPassed || tele.gyroPassed) ? true : null;
    case 'earpiece-speaker':
      return tele.audioPass;
    case 'microphone-db':
      if (tele.micVerdict !== null) return tele.micVerdict;
      return tele.micPassed ? true : null;
    case 'buttons-vibration':
      if (tele.keysVibPass !== null) return tele.keysVibPass;
      return tele.volumeUpPressed && tele.volumeDownPressed && tele.vibrationTriggered
        ? true
        : null;
    case 'camera-torch-imei':
      return tele.cameraTorchPass;
    case 'body-chin-barometer':
      if (tele.bodySealPass !== null) return tele.bodySealPass;
      return tele.barometerSealPassed ? true : null;
    default:
      return null;
  }
}

export const App: React.FC = () => {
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
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);

  // Inspection History
  const [historyEntries, setHistoryEntries] = useState<SavedInspectionHistoryEntry[]>(() =>
    loadHistoryFromStorage()
  );
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [activeHistoryEntry, setActiveHistoryEntry] =
    useState<SavedInspectionHistoryEntry | null>(null);
  const [justSavedHistory, setJustSavedHistory] = useState(false);

  // Refs for clean polling & desktop manual-override protection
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
    manualOverrideIdsRef.current = new Set();
    lastAppliedApkVerdictsRef.current = {};
    setJustSavedHistory(false);
  }, []);

  const runPoll = useCallback(async (forceRefresh = false, serialOverride?: string) => {
    if (inFlightPollRef.current && !forceRefresh) return;
    inFlightPollRef.current = true;
    setIsPolling(true);
    try {
      const targetSerial =
        serialOverride !== undefined ? serialOverride : preferredSerialRef.current;
      const next = await pollSamsungDevice(forceRefresh, targetSerial);
      setAdbState(next);

      if (next.status === 'connected' && next.report) {
        setDemoScenarioId(null);
        setDemoReport(null);

        const nextContextKey = `usb:${next.adbSerial || next.report.identity.serialNumber}`;
        const deviceChanged = activeContextKeyRef.current !== nextContextKey;
        if (deviceChanged) {
          activeContextKeyRef.current = nextContextKey;
          setPhysicalChecks(DEFAULT_PHYSICAL_CHECKS.map((item) => ({ ...item })));
          setExpertNote('');
          setImei1(next.report.identity.imei1 || '');
          setImei2(next.report.identity.imei2 || '');
          manualOverrideIdsRef.current = new Set();
          lastAppliedApkVerdictsRef.current = {};
          setJustSavedHistory(false);
        }

        // Sync APK telemetry verdicts WITHOUT clobbering user's manual desktop clicks!
        const tele = next.apkTelemetry;
        if (tele) {
          setPhysicalChecks((prev) =>
            prev.map((item) => {
              const apkVerdict = resolveApkVerdictForItem(item.id, tele);
              const prevApkVerdict = lastAppliedApkVerdictsRef.current[item.id] ?? null;

              // If phone APK verdict actively changed since last poll, accept the new phone verdict
              if (apkVerdict !== prevApkVerdict) {
                lastAppliedApkVerdictsRef.current[item.id] = apkVerdict;
                if (apkVerdict !== null) {
                  manualOverrideIdsRef.current.delete(item.id);
                  return { ...item, status: apkVerdict ? 'pass' : 'fail' };
                }
              }

              // Respect user's manual click on Desktop; only auto-fill if not overridden & unchecked
              if (
                apkVerdict !== null &&
                !manualOverrideIdsRef.current.has(item.id) &&
                item.status === 'unchecked'
              ) {
                lastAppliedApkVerdictsRef.current[item.id] = apkVerdict;
                return { ...item, status: apkVerdict ? 'pass' : 'fail' };
              }
              return item;
            })
          );
        }
      } else if (next.status === 'disconnected') {
        if (activeContextKeyRef.current?.startsWith('usb:')) {
          activeContextKeyRef.current = null;
          resetLocalInspectionState();
        }
      }
    } finally {
      inFlightPollRef.current = false;
      setIsPolling(false);
    }
  }, [resetLocalInspectionState]);

  // Non-overlapping recursive polling loop (waits for previous poll to complete before scheduling next!)
  useEffect(() => {
    let cancelled = false;
    let timeoutId: number | null = null;

    const tick = async () => {
      await runPoll(false);
      if (!cancelled) {
        timeoutId = window.setTimeout(tick, 1500);
      }
    };

    tick();
    return () => {
      cancelled = true;
      if (timeoutId !== null) window.clearTimeout(timeoutId);
    };
  }, [runPoll]);

  useEffect(() => {
    if (!isHistoryOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsHistoryOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isHistoryOpen]);

  const handleSelectDemo = (scenarioId: string) => {
    setActiveHistoryEntry(null);
    if (!scenarioId) {
      setDemoScenarioId(null);
      setDemoReport(null);
      activeContextKeyRef.current = null;
      resetLocalInspectionState();
      return;
    }
    activeContextKeyRef.current = `demo:${scenarioId}`;
    resetLocalInspectionState();
    setDemoScenarioId(scenarioId);
    setDemoReport(createDemoReport(scenarioId));
  };

  const handleSelectAdbDevice = (serial: string) => {
    const nextSerial = serial || undefined;
    setPreferredSerial(nextSerial);
    setActiveHistoryEntry(null);
    runPoll(true, nextSerial);
  };

  const handleUpdateCheckStatus = (id: string, status: ChecklistStatus) => {
    // Record manual desktop override so 1.5s polling NEVER snaps it back!
    manualOverrideIdsRef.current.add(id);
    setPhysicalChecks((prev) =>
      prev.map((item) => (item.id === id ? { ...item, status } : item))
    );
  };

  const handleResetChecks = () => {
    setPhysicalChecks(DEFAULT_PHYSICAL_CHECKS.map((item) => ({ ...item })));
    setExpertNote('');
    manualOverrideIdsRef.current = new Set();
    lastAppliedApkVerdictsRef.current = {};
  };

  const baseLiveReport: DeviceInspectionReport | null =
    adbState.status === 'connected' && adbState.report ? adbState.report : demoReport;

  const liveApkTelemetry = adbState.status === 'connected' ? adbState.apkTelemetry ?? null : null;

  // LIVE-recompute score, verdict & findings whenever physical checks or APK telemetry change!
  const effectiveLiveReport = useMemo(() => {
    if (!baseLiveReport) return null;
    return recomputeReportWithPhysicalChecks(baseLiveReport, physicalChecks, liveApkTelemetry);
  }, [baseLiveReport, physicalChecks, liveApkTelemetry]);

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
  const activeApkTelemetry = isHistoryView ? activeHistoryEntry.apkTelemetry : liveApkTelemetry;
  const companionInstalled =
    !isHistoryView && adbState.status === 'connected'
      ? Boolean(adbState.companionInstalled)
      : false;

  const handleSaveToHistory = () => {
    if (!effectiveLiveReport) return;
    const entry: SavedInspectionHistoryEntry = {
      id: `${effectiveLiveReport.id}-${Date.now().toString(36)}`,
      savedAtIso: new Date().toISOString(),
      marketingName: effectiveLiveReport.identity.marketingName,
      modelCode: effectiveLiveReport.identity.modelCode,
      serialNumber: effectiveLiveReport.identity.serialNumber,
      imei1: imei1.trim(),
      imei2: imei2.trim(),
      verdict: effectiveLiveReport.verdict,
      verdictTitle: effectiveLiveReport.verdictTitle,
      score: effectiveLiveReport.score,
      report: effectiveLiveReport,
      physicalChecks: physicalChecks.map((c) => ({ ...c })),
      expertNote,
      apkTelemetry: liveApkTelemetry,
    };
    const nextList = [entry, ...historyEntries].slice(0, MAX_HISTORY_ITEMS);
    setHistoryEntries(nextList);
    saveHistoryToStorage(nextList);
    setJustSavedHistory(true);
    window.setTimeout(() => setJustSavedHistory(false), 2500);
  };

  const handleDeleteHistoryEntry = (id: string) => {
    const nextList = historyEntries.filter((e) => e.id !== id);
    setHistoryEntries(nextList);
    saveHistoryToStorage(nextList);
    if (activeHistoryEntry?.id === id) {
      setActiveHistoryEntry(null);
    }
  };

  const renderConnectionBadge = () => {
    if (adbState.status === 'connected') {
      return (
        <div className="conn-badge conn-connected">
          <span className="pulse-dot dot-green" />
          <Smartphone size={15} />
          <span>Gerçek Cihaz Bağlı</span>
        </div>
      );
    }
    if (adbState.status === 'unauthorized') {
      return (
        <div className="conn-badge conn-unauthorized">
          <span className="pulse-dot dot-amber" />
          <Smartphone size={15} />
          <span>Telefondan İzin Bekleniyor</span>
        </div>
      );
    }
    if (isHistoryView) {
      return (
        <div className="conn-badge conn-demo">
          <History size={15} />
          <span>Kayıtlı Geçmiş</span>
        </div>
      );
    }
    if (demoReport) {
      return (
        <div className="conn-badge conn-demo">
          <FlaskConical size={15} />
          <span>Örnek Cihaz Modu</span>
        </div>
      );
    }
    return (
      <div className="conn-badge conn-waiting">
        <Cable size={15} />
        <span>USB Bağlantısı Bekleniyor</span>
      </div>
    );
  };

  const connectedDevices = adbState.availableDevices || [];

  return (
    <>
      <div className="screen-shell">
        <header className="topbar">
          <div className="topbar-left">
            <div
              className="brand-logo"
              onClick={() => handleSelectDemo('')}
              role="button"
              tabIndex={0}
            >
              <div className="brand-icon">
                <ShieldCheck size={20} />
              </div>
              <div>
                <span className="brand-name">SamCheck</span>
                <span className="brand-tagline">Samsung Ekspertiz &amp; Durum Analizi</span>
              </div>
            </div>
            {renderConnectionBadge()}
          </div>

          <div className="topbar-right">
            {connectedDevices.length > 1 && (
              <div className="demo-select-wrap">
                <label htmlFor="device-switcher" className="sr-only">
                  Bağlı USB Cihaz Seçin
                </label>
                <select
                  id="device-switcher"
                  className="demo-select"
                  value={adbState.adbSerial || preferredSerial || ''}
                  onChange={(e) => handleSelectAdbDevice(e.target.value)}
                  title="Birden fazla Android cihaz bağlı — incelemek istediğiniz cihazı seçin"
                >
                  {connectedDevices.map((dev) => (
                    <option key={dev.serial} value={dev.serial}>
                      {dev.modelHint ? `${dev.modelHint} (${dev.serial})` : dev.serial} [
                      {dev.state}]
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="demo-select-wrap">
              <label htmlFor="demo-switcher" className="sr-only">
                Örnek Cihaz Senaryosu Seçin
              </label>
              <select
                id="demo-switcher"
                className="demo-select"
                value={demoScenarioId || ''}
                onChange={(e) => handleSelectDemo(e.target.value)}
                disabled={adbState.status === 'connected'}
                title="Telefon bağlı değilken örnek senaryoları inceleyin"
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
            </div>

            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setIsHistoryOpen(true)}
              title="Önceden kaydedilmiş ekspertiz raporları"
            >
              <History size={15} />
              <span>Geçmiş ({historyEntries.length})</span>
            </button>

            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => runPoll(true)}
              title="USB bağlantısını yeniden kontrol et"
            >
              <RefreshCw size={15} className={isPolling ? 'spin' : ''} />
              <span>USB Tara</span>
            </button>

            {activeReport && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setIsReportModalOpen(true)}
              >
                <FileText size={15} />
                <span>Rapor Çıktısı</span>
              </button>
            )}
          </div>
        </header>

        <main className="main-area">
          {activeReport && (isHistoryView || adbState.status !== 'unauthorized') ? (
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
              onUpdateImei1={setImei1}
              onUpdateImei2={setImei2}
              physicalChecks={activePhysicalChecks}
              expertNote={activeExpertNote}
              onUpdateCheckStatus={handleUpdateCheckStatus}
              onUpdateExpertNote={setExpertNote}
              onResetChecks={handleResetChecks}
            />
          ) : (
            <ConnectionGuide
              status={adbState.status}
              adbSerial={adbState.adbSerial}
              errorMessage={adbState.errorMessage}
              isPolling={isPolling}
              onManualPoll={() => runPoll(true)}
              demoScenarios={DEMO_SCENARIOS}
              onSelectDemo={handleSelectDemo}
            />
          )}
        </main>
      </div>

      {/* Inspection History Panel */}
      {isHistoryOpen && (
        <div
          className="history-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Kayıtlı Ekspertiz Geçmişi"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsHistoryOpen(false);
          }}
        >
          <div className="history-modal">
            <div className="history-modal-header">
              <div className="report-dialog-title">
                <History size={20} className="text-accent" />
                <h2>Kayıtlı Ekspertiz Geçmişi ({historyEntries.length})</h2>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setIsHistoryOpen(false)}
              >
                <X size={16} />
                <span>Kapat</span>
              </button>
            </div>
            <div className="history-list">
              {historyEntries.length === 0 ? (
                <p className="history-empty">
                  Henüz kaydedilmiş ekspertiz raporu yok. Bir cihazı inceledikten sonra üstteki{' '}
                  <strong>&ldquo;Geçmişe Kaydet&rdquo;</strong> düğmesine basarak raporu buraya
                  arşivleyebilirsiniz.
                </p>
              ) : (
                historyEntries.map((entry) => (
                  <div key={entry.id} className="history-item">
                    <div className="history-item-main">
                      <div className="history-item-top">
                        <strong>{entry.marketingName}</strong>
                        <span
                          className={`status-pill ${
                            entry.verdict === 'clean'
                              ? 'pill-green'
                              : entry.verdict === 'risky'
                              ? 'pill-red'
                              : 'pill-amber'
                          }`}
                        >
                          {entry.verdictTitle} ({entry.score}/100)
                        </span>
                      </div>
                      <div className="history-item-meta">
                        <span>{entry.modelCode}</span> •{' '}
                        <span className="mono">{entry.serialNumber}</span>
                        {entry.imei1 ? ` • IMEI: ${entry.imei1}` : ''} •{' '}
                        <span>{formatTurkishDateTime(entry.savedAtIso)}</span>
                      </div>
                    </div>
                    <div className="history-item-actions">
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => {
                          setActiveHistoryEntry(entry);
                          setIsHistoryOpen(false);
                        }}
                      >
                        İncele / PDF
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => handleDeleteHistoryEntry(entry.id)}
                        title="Bu kaydı sil"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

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
        />
      )}

      {activeReport && (
        <div className="print-only-container">
          <ReportSheet
            report={activeReport}
            physicalChecks={activePhysicalChecks}
            expertNote={activeExpertNote}
            apkTelemetry={activeApkTelemetry}
            imei1={activeImei1}
            imei2={activeImei2}
          />
        </div>
      )}
    </>
  );
};
