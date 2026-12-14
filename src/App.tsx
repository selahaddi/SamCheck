import React, { useCallback, useEffect, useState } from 'react';
import {
  Cable,
  FileText,
  FlaskConical,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import {
  AdbPollState,
  ChecklistStatus,
  DeviceInspectionReport,
  PhysicalCheckItem,
} from './shared/types';
import { createDemoReport, DEMO_SCENARIOS } from './shared/demoDevices';
import { DEFAULT_PHYSICAL_CHECKS } from './shared/physicalChecklistData';
import { pollSamsungDevice } from './lib/bridge';
import { ConnectionGuide } from './components/ConnectionGuide';
import { Dashboard } from './components/Dashboard';
import { ReportModal } from './components/ReportModal';
import { ReportSheet } from './components/ReportSheet';

export const App: React.FC = () => {
  const [adbState, setAdbState] = useState<AdbPollState>({ status: 'disconnected' });
  const [isPolling, setIsPolling] = useState(false);
  const [demoScenarioId, setDemoScenarioId] = useState<string | null>(null);
  const [demoReport, setDemoReport] = useState<DeviceInspectionReport | null>(null);

  const [physicalChecks, setPhysicalChecks] = useState<PhysicalCheckItem[]>(() =>
    DEFAULT_PHYSICAL_CHECKS.map((item) => ({ ...item }))
  );
  const [expertNote, setExpertNote] = useState('');
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);

  const runPoll = useCallback(async (forceRefresh = false) => {
    setIsPolling(true);
    try {
      const next = await pollSamsungDevice(forceRefresh);
      setAdbState(next);
      if (next.status === 'connected' && next.report) {
        setDemoScenarioId(null);
        setDemoReport(null);
      }

      // Sync ALL 8 phone APK test verdicts and automatic sensor completions directly to desktop checklist!
      const tele = next.apkTelemetry;
      if (next.status === 'connected' && tele) {
        setPhysicalChecks((prev) =>
          prev.map((item) => {
            if (item.id === 'amoled-black-burnin' && tele.amoledPass !== null) {
              return { ...item, status: tele.amoledPass ? 'pass' : 'fail' };
            }
            if (item.id === 'multitouch-edge') {
              if (tele.touchPass !== null) {
                return { ...item, status: tele.touchPass ? 'pass' : 'fail' };
              }
              if (item.status === 'unchecked' && tele.touchGridPassed && tele.maxTouchPoints >= 5) {
                return { ...item, status: 'pass' };
              }
            }
            if (item.id === 'proximity-light-sensors') {
              if (tele.sensorsPass !== null) {
                return { ...item, status: tele.sensorsPass ? 'pass' : 'fail' };
              }
              if (
                item.status === 'unchecked' &&
                tele.proximityPassed &&
                (tele.lightPassed || tele.gyroPassed)
              ) {
                return { ...item, status: 'pass' };
              }
            }
            if (item.id === 'earpiece-speaker' && tele.audioPass !== null) {
              return { ...item, status: tele.audioPass ? 'pass' : 'fail' };
            }
            if (item.id === 'microphone-db') {
              if (tele.micVerdict !== null) {
                return { ...item, status: tele.micVerdict ? 'pass' : 'fail' };
              }
              if (item.status === 'unchecked' && tele.micPassed) {
                return { ...item, status: 'pass' };
              }
            }
            if (item.id === 'buttons-vibration') {
              if (tele.keysVibPass !== null) {
                return { ...item, status: tele.keysVibPass ? 'pass' : 'fail' };
              }
              if (
                item.status === 'unchecked' &&
                tele.volumeUpPressed &&
                tele.volumeDownPressed &&
                tele.vibrationTriggered
              ) {
                return { ...item, status: 'pass' };
              }
            }
            if (item.id === 'camera-torch-imei' && tele.cameraTorchPass !== null) {
              return { ...item, status: tele.cameraTorchPass ? 'pass' : 'fail' };
            }
            if (item.id === 'body-chin-barometer') {
              if (tele.bodySealPass !== null) {
                return { ...item, status: tele.bodySealPass ? 'pass' : 'fail' };
              }
              if (item.status === 'unchecked' && tele.barometerSealPassed) {
                return { ...item, status: 'pass' };
              }
            }
            return item;
          })
        );
      }
    } finally {
      setIsPolling(false);
    }
  }, []);

  useEffect(() => {
    runPoll(false);
    const timer = window.setInterval(() => {
      runPoll(false);
    }, 1500);
    return () => window.clearInterval(timer);
  }, [runPoll]);

  const handleSelectDemo = (scenarioId: string) => {
    if (!scenarioId) {
      setDemoScenarioId(null);
      setDemoReport(null);
      return;
    }
    setDemoScenarioId(scenarioId);
    setDemoReport(createDemoReport(scenarioId));
  };

  const handleUpdateCheckStatus = (id: string, status: ChecklistStatus) => {
    setPhysicalChecks((prev) =>
      prev.map((item) => (item.id === id ? { ...item, status } : item))
    );
  };

  const handleResetChecks = () => {
    setPhysicalChecks(DEFAULT_PHYSICAL_CHECKS.map((item) => ({ ...item })));
    setExpertNote('');
  };

  const activeReport: DeviceInspectionReport | null =
    adbState.status === 'connected' && adbState.report ? adbState.report : demoReport;

  const apkTelemetry = adbState.status === 'connected' ? adbState.apkTelemetry : null;
  const companionInstalled =
    adbState.status === 'connected' ? Boolean(adbState.companionInstalled) : false;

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
          {activeReport && adbState.status !== 'unauthorized' ? (
            <Dashboard
              report={activeReport}
              companionInstalled={companionInstalled}
              apkTelemetry={apkTelemetry}
              isRefreshing={isPolling}
              onRefresh={() => runPoll(true)}
              onOpenReportModal={() => setIsReportModalOpen(true)}
              onExitDemo={demoReport ? () => handleSelectDemo('') : undefined}
              physicalChecks={physicalChecks}
              expertNote={expertNote}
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

      {activeReport && (
        <ReportModal
          isOpen={isReportModalOpen}
          onClose={() => setIsReportModalOpen(false)}
          report={activeReport}
          physicalChecks={physicalChecks}
          expertNote={expertNote}
          apkTelemetry={apkTelemetry}
        />
      )}

      {activeReport && (
        <div className="print-only-container">
          <ReportSheet
            report={activeReport}
            physicalChecks={physicalChecks}
            expertNote={expertNote}
            apkTelemetry={apkTelemetry}
          />
        </div>
      )}
    </>
  );
};
