import React, { useState } from 'react';
import {
  Activity,
  Check,
  ClipboardCheck,
  Cpu,
  Download,
  Flame,
  Play,
  RotateCcw,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import {
  ChecklistStatus,
  CompanionApkTelemetry,
  ForcedTestActionType,
  PhysicalCheckItem,
} from '../shared/types';
import { triggerForcedHardwareTest } from '../lib/bridge';
import { HUMAN_ONLY_ITEM_HINTS } from '../shared/apkVerdicts';

interface PhysicalChecklistProps {
  items: PhysicalCheckItem[];
  expertNote: string;
  isDemo: boolean;
  hasBarometer: boolean;
  companionInstalled?: boolean;
  apkTelemetry?: CompanionApkTelemetry | null;
  onUpdateStatus: (id: string, status: ChecklistStatus) => void;
  onUpdateNote: (note: string) => void;
  onReset: () => void;
  onRefreshDevice: () => void;
  /** Called after the one-click automatic inspection started (e.g. opens e-Devlet with the IMEI) */
  onAutoInspectionStarted?: () => void;
}

function getLiveRowBadge(itemId: string, tele?: CompanionApkTelemetry | null): string | null {
  if (!tele) return null;
  switch (itemId) {
    case 'amoled-black-burnin':
      return `APK Canlı: ${tele.completedColorSteps}/6 renk gezildi • ${tele.liveHz || '-'} Hz • ${
        tele.amoledPass === true
          ? 'Telefondan SAĞLAM onaylandı ✅'
          : tele.amoledPass === false
          ? 'Telefondan KUSURLU işaretlendi ❌'
          : 'Onay bekleniyor'
      }`;
    case 'multitouch-edge':
      return `APK Canlı: ${tele.maxTouchPoints} Parmak algılandı • %${tele.edgeCoveragePercent} X-Izgara ${
        tele.touchGridPassed ? '✅' : ''
      }`;
    case 'proximity-light-sensors':
      return `APK Canlı: Yakınlık ${tele.proximityPassed ? '✅' : '⏳'} • Işık ${
        tele.lightPassed ? '✅' : '⏳'
      } (${tele.currentLux} lx) • Jiroskop ${tele.gyroPassed ? '✅' : '⏳'} • İvme ${
        tele.accelPassed ? '✅' : '⏳'
      }`;
    case 'earpiece-speaker':
      return `APK Canlı: Üst Ahize ${tele.earpiecePlayed ? 'Çalındı ✅' : '⏳'} • Ana Hoparlör ${
        tele.speakerPlayed ? 'Çalındı ✅' : '⏳'
      }`;
    case 'microphone-db':
      return `APK Canlı: Tepe Ses ${tele.maxMicDb.toFixed(1)} dB • ${
        tele.micPassed ? 'Ses Algılandı ✅' : 'Henüz konuşulmadı ⏳'
      }`;
    case 'buttons-vibration':
      return `APK Canlı: Ses (+) ${tele.volumeUpPressed ? '✅' : '⏳'} • Ses (-) ${
        tele.volumeDownPressed ? '✅' : '⏳'
      } • Titreşim ${tele.vibrationTriggered ? '✅' : '⏳'}`;
    case 'camera-torch-imei':
      return `APK Canlı: ${tele.cameraModuleCount} Kamera • OIS: ${
        tele.hasHardwareOis ? 'Var ✅' : 'Yok'
      } • Fener ${tele.torchTested ? 'Denendi ✅' : '⏳'}`;
    case 'body-chin-barometer':
      return tele.hasBarometer
        ? `APK Canlı: Basınç ${tele.currentHpa.toFixed(2)} hPa • Sıkıştırma +${tele.maxDeltaHpa.toFixed(
            2
          )} hPa ${tele.barometerSealPassed ? '(Conta Sağlam ✅)' : ''}`
        : 'APK Canlı: Bu modelde barometre yok — alt çerçeve ve kasa durumunu telefondan onaylayın';
    default:
      return null;
  }
}

export const PhysicalChecklist: React.FC<PhysicalChecklistProps> = ({
  items,
  expertNote,
  isDemo,
  hasBarometer,
  companionInstalled = false,
  apkTelemetry,
  onUpdateStatus,
  onUpdateNote,
  onReset,
  onRefreshDevice,
  onAutoInspectionStarted,
}) => {
  const [runningKey, setRunningKey] = useState<string | null>(null);
  const [apkBannerMsg, setApkBannerMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [actionFeedback, setActionFeedback] = useState<
    Record<string, { ok: boolean; text: string }>
  >({});

  const passCount = items.filter((i) => i.status === 'pass').length;
  const failCount = items.filter((i) => i.status === 'fail').length;
  const checkedCount = items.filter((i) => i.status !== 'unchecked').length;

  const handleGlobalApkAction = async (
    action: 'install_and_open_apk' | 'uninstall_apk' | 'apk_auto_stress_test'
  ) => {
    setRunningKey(action);
    setApkBannerMsg(null);
    try {
      const res = await triggerForcedHardwareTest(action);
      setApkBannerMsg({ ok: res.ok, text: res.message });
      onRefreshDevice();
      if (res.ok && action === 'apk_auto_stress_test') onAutoInspectionStarted?.();
    } finally {
      setRunningKey(null);
    }
  };

  const handleResetAll = async () => {
    onReset();
    setActionFeedback({});
    if (!isDemo) {
      await triggerForcedHardwareTest('reset_apk_tests');
      onRefreshDevice();
    }
  };

  const handleItemAction = async (itemId: string, action: ForcedTestActionType) => {
    const key = `${itemId}:${action}`;
    setRunningKey(key);
    try {
      const res = await triggerForcedHardwareTest(action);
      setActionFeedback((prev) => ({
        ...prev,
        [itemId]: { ok: res.ok, text: res.message },
      }));
      onRefreshDevice();
    } finally {
      setRunningKey(null);
    }
  };

  return (
    <section className="card checklist-card">
      <div className="card-header checklist-header">
        <div className="card-title-group">
          <div className="card-icon icon-blue">
            <ClipboardCheck size={20} />
          </div>
          <div>
            <h2>SamCheck Yardımcı APK Donanım Testleri (8 Adım • Canlı Senkronize)</h2>
            <p className="card-subtitle">
              Aşağıdaki 8 testin tamamı telefona kurulan <strong>SamCheck Test APK (v3.0)</strong>{' '}
              içinde aynı sırayla yer alır. Telefonda tamamladığınız her test otomatik olarak buraya
              işlenir ve <strong>Kusurlu</strong> işaretlenen parçalar genel güven puanına doğrudan
              yansır.
            </p>
          </div>
        </div>

        <div className="checklist-summary-right">
          <span className="checklist-counter">
            {checkedCount}/{items.length} Tamamlandı
            {passCount > 0 && <strong className="text-green"> • {passCount} Sağlam</strong>}
            {failCount > 0 && <strong className="text-red"> • {failCount} Kusurlu</strong>}
          </span>
          {(checkedCount > 0 || apkTelemetry) && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={handleResetAll}>
              <RotateCcw size={14} />
              <span>Testleri Sıfırla</span>
            </button>
          )}
        </div>
      </div>

      {/* Native Companion APK Management Bar */}
      <div className="apk-control-panel">
        <div className="apk-control-info">
          <div className="apk-status-line">
            <Smartphone size={18} className="text-accent" />
            <strong>SamCheck Android Test Uygulaması (v3.0)</strong>
            <span
              className={`status-pill ${
                isDemo
                  ? 'pill-muted'
                  : apkTelemetry
                  ? 'pill-green'
                  : companionInstalled
                  ? 'pill-blue'
                  : 'pill-amber'
              }`}
            >
              {isDemo
                ? 'Demo Modu'
                : apkTelemetry
                ? 'APK Bağlı • Canlı Geri Bildirim Aktif'
                : companionInstalled
                ? 'Telefonda Kurulu (v3.0)'
                : 'Kurulum / Güncelleme Hazır'}
            </span>
          </div>
          <p>
            Telefonda her testin altında <strong>&ldquo;Ne Yapmalısınız?&rdquo;</strong> rehberi ve{' '}
            <strong>Sağlam / Kusurlu</strong> onay butonları yer alır; sonuçlar USB üzerinden anında
            masaüstüne aktarılır.
          </p>
          {apkBannerMsg && (
            <div className={`forced-feedback ${apkBannerMsg.ok ? 'fb-ok' : 'fb-warn'}`}>
              {apkBannerMsg.text}
            </div>
          )}
          {!isDemo && apkTelemetry?.autoStressRunning && apkTelemetry.autoStressStage && (
            <div className="forced-feedback fb-warn">
              <strong>Telefonda şu an:</strong> {apkTelemetry.autoStressStage}
            </div>
          )}
          {!isDemo && apkTelemetry?.autoStressCompleted && !apkTelemetry.autoStressRunning && (() => {
            const left = items.filter((i) => i.status === 'unchecked');
            if (left.length === 0) {
              return (
                <div className="forced-feedback fb-ok">
                  Tüm kontroller tamamlandı. Otomatik ölçülenler kendiliğinden işaretlendi.
                </div>
              );
            }
            return (
              <div className="forced-feedback fb-warn">
                <strong>Otomatik test bitti. Elle bakmanız gereken {left.length} madde kaldı:</strong>
                <ul style={{ margin: '6px 0 0 18px' }}>
                  {left.map((i) => (
                    <li key={i.id}>{HUMAN_ONLY_ITEM_HINTS[i.id] ?? i.label}</li>
                  ))}
                </ul>
              </div>
            );
          })()}
        </div>

        <div className="apk-control-buttons">
          <button
            type="button"
            className="btn btn-amber btn-sm"
            disabled={isDemo || runningKey !== null || Boolean(apkTelemetry?.autoStressRunning)}
            onClick={() => handleGlobalApkAction('apk_auto_stress_test')}
            title="Test APK'sını kurar; kamera, titreşim, hoparlör↔mikrofon, RAM, depolama, donanım imzası ve pil yük testini yapar; e-Devlet IMEI sorgusunu IMEI doldurulmuş olarak açar"
          >
            <Flame size={15} />
            <span>
              {apkTelemetry?.autoStressRunning
                ? `Stres Testi (%${apkTelemetry.autoStressProgress || 0})...`
                : runningKey === 'apk_auto_stress_test'
                ? 'Başlatılıyor...'
                : 'Tek Tıkla Otomatik Ekspertiz Başlat'}
            </span>
          </button>

          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={isDemo || runningKey !== null}
            onClick={() => handleGlobalApkAction('install_and_open_apk')}
          >
            <Download size={15} />
            <span>
              {runningKey === 'install_and_open_apk'
                ? 'APK Kuruluyor...'
                : companionInstalled
                ? 'APK Test Uygulamasını Aç'
                : "Test APK'sını Kur / Güncelle ve Aç"}
            </span>
          </button>

          {companionInstalled && !isDemo && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={runningKey !== null}
              onClick={() => handleGlobalApkAction('uninstall_apk')}
              title="Ekspertiz bittiğinde uygulamayı telefondan tamamen kaldırır"
            >
              <Trash2 size={15} />
              <span>
                {runningKey === 'uninstall_apk' ? 'Temizleniyor...' : 'Muayeneyi Bitir — Telefonu Temizle'}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* v3.0 Automatic Full Stress & Deep Hardware Forensics Laboratory */}
      {apkTelemetry && (
        <div className="stress-lab-panel">
          <div className="stress-lab-header">
            <div className="stress-lab-title">
              <Cpu size={17} className="text-accent" />
              <strong>Otomatik Stres &amp; Derin Donanım Laboratuvarı (v3.0)</strong>
            </div>
            <span
              className={`status-pill ${
                apkTelemetry.autoStressRunning
                  ? 'pill-blue'
                  : apkTelemetry.autoStressCompleted
                  ? apkTelemetry.storageIntegrityOk === false ||
                    apkTelemetry.ramIntegrityOk === false ||
                    apkTelemetry.cameraLiveOpenPassed === false ||
                    (apkTelemetry.stressVoltSagMv !== undefined && apkTelemetry.stressVoltSagMv >= 280)
                    ? 'pill-red'
                    : 'pill-green'
                  : 'pill-muted'
              }`}
            >
              {apkTelemetry.autoStressRunning
                ? `Çalışıyor • %${apkTelemetry.autoStressProgress || 0}`
                : apkTelemetry.autoStressCompleted
                ? 'Stres Testi Tamamlandı'
                : 'Otomatik Test Bekleniyor'}
            </span>
          </div>

          {apkTelemetry.autoStressRunning && (
            <div className="stress-progress-wrap">
              <div className="stress-progress-meta">
                <span>{apkTelemetry.autoStressStage || 'Test yürütülüyor...'}</span>
                <strong>%{apkTelemetry.autoStressProgress || 0}</strong>
              </div>
              <div className="progress-track">
                <div
                  className="progress-fill bar-blue"
                  style={{ width: `${Math.min(100, Math.max(4, apkTelemetry.autoStressProgress || 4))}%` }}
                />
              </div>
            </div>
          )}

          {/* Deep Static Hardware Forensics Row */}
          <div className="apk-telemetry-grid">
            <div className="apk-tele-tile">
              <span>İşlemci (SoC) &amp; GPU</span>
              <strong>{apkTelemetry.socModel || '-'}</strong>
              <small>
                {apkTelemetry.gpuRenderer || 'GPU'} • {apkTelemetry.cpuCores || '-'} Çekirdek
                {apkTelemetry.cpuMaxMhz ? ` (${apkTelemetry.cpuMaxMhz} MHz)` : ''}
              </small>
            </div>

            <div className="apk-tele-tile">
              <span>Fiziksel RAM &amp; Ekran Modları</span>
              <strong>
                {apkTelemetry.totalRamMb
                  ? `${(apkTelemetry.totalRamMb / 1024).toFixed(1)} GB RAM`
                  : '-'}{' '}
                • {apkTelemetry.maxSupportedModeHz || apkTelemetry.liveHz || '-'} Hz
              </strong>
              <small>
                {apkTelemetry.hdrMaxNits && apkTelemetry.hdrMaxNits > 0
                  ? `HDR Tepe: ${apkTelemetry.hdrMaxNits} nit`
                  : 'HDR Tepe: Standart'}{' '}
                • {apkTelemetry.totalSensorsApk ?? '-'} Donanım Sensörü
              </small>
            </div>

            <div className="apk-tele-tile">
              <span>Kablosuz, NFC &amp; Biyometrik</span>
              <strong
                className={apkTelemetry.biometricHwStatus === 'HW_UNAVAILABLE' ? 'text-red' : ''}
              >
                Parmak İzi HW: {apkTelemetry.biometricHwStatus || '-'}
              </strong>
              <small>
                NFC: {apkTelemetry.hasNfc ? (apkTelemetry.nfcEnabled ? 'Açık ✅' : 'Var') : 'Yok'} •
                Wi-Fi {apkTelemetry.hasWifi6Ghz ? '6GHz' : apkTelemetry.hasWifi5Ghz ? '5GHz' : '2.4GHz'}
                {apkTelemetry.wifiLinkMbps ? ` (${apkTelemetry.wifiLinkMbps} Mbps)` : ''} • BLE5:{' '}
                {apkTelemetry.hasBle5Phy ? '✅' : '-'}
              </small>
            </div>

            <div className="apk-tele-tile">
              <span>Kamera Modül Envanteri</span>
              <strong>{apkTelemetry.cameraModuleCount} Modül Algılandı</strong>
              <small>{apkTelemetry.cameraDetailsSummary || 'Kamera özellikleri okundu'}</small>
            </div>
          </div>

          {/* Automatic Stress & Self-Verification Result Cards */}
          {(apkTelemetry.autoStressCompleted || apkTelemetry.autoStressRunning) && (
            <div className="apk-telemetry-grid stress-results-grid">
              <div className="apk-tele-tile">
                <span>
                  <Activity size={12} className="inline-icon" /> CPU Stres &amp; Termal Kısma
                </span>
                <strong
                  className={
                    (apkTelemetry.cpuThrottlePercent ?? 0) >= 38 ? 'text-amber' : 'text-green'
                  }
                >
                  Skor: {apkTelemetry.cpuStressScore ?? '-'} • Kısma %
                  {apkTelemetry.cpuThrottlePercent ?? 0}
                </strong>
                <small>
                  Isı: {apkTelemetry.stressStartTempC?.toFixed(1) ?? '-'} °C →{' '}
                  {apkTelemetry.stressPeakTempC?.toFixed(1) ?? '-'} °C (+
                  {apkTelemetry.stressTempDeltaC?.toFixed(1) ?? '0.0'} °C)
                </small>
              </div>

              <div className="apk-tele-tile">
                <span>Yükte Pil Voltaj Çökmesi</span>
                <strong
                  className={
                    (apkTelemetry.stressVoltSagMv ?? 0) >= 280
                      ? 'text-red'
                      : (apkTelemetry.stressVoltSagMv ?? 0) >= 200
                      ? 'text-amber'
                      : 'text-green'
                  }
                >
                  Δ{apkTelemetry.stressVoltSagMv ?? 0} mV • -%
                  {apkTelemetry.stressBatteryDropPct ?? 0} Şarj
                </strong>
                <small>
                  {apkTelemetry.stressStartVoltMv ?? '-'} mV →{' '}
                  {apkTelemetry.stressMinVoltMv ?? '-'} mV (10 sn tam yük)
                </small>
              </div>

              <div className="apk-tele-tile">
                <span>UFS / NAND &amp; RAM Bütünlüğü</span>
                <strong
                  className={
                    apkTelemetry.storageIntegrityOk === false ||
                    apkTelemetry.ramIntegrityOk === false
                      ? 'text-red'
                      : 'text-green'
                  }
                >
                  {apkTelemetry.storageWriteMbps ?? '-'} Yaz /{' '}
                  {apkTelemetry.storageReadMbps ?? '-'} Oku MB/s
                </strong>
                <small>
                  NAND: {apkTelemetry.storageIntegrityOk === true ? 'Sağlam ✅' : apkTelemetry.storageIntegrityOk === false ? 'HATA ❌' : '⏳'}{' '}
                  • RAM ({apkTelemetry.ramBandwidthMbps ?? '-'} MB/s):{' '}
                  {apkTelemetry.ramIntegrityOk === true ? 'Sağlam ✅' : apkTelemetry.ramIntegrityOk === false ? 'HATA ❌' : '⏳'}
                </small>
              </div>

              <div className="apk-tele-tile">
                <span>Otomatik Donanım Doğrulama</span>
                <strong>
                  Kamera:{' '}
                  {apkTelemetry.cameraLiveOpenPassed === true
                    ? `✅ (${apkTelemetry.cameraLiveOpenedCount || 1})`
                    : apkTelemetry.cameraLiveOpenPassed === false
                    ? '❌'
                    : '⏳'}{' '}
                  • Titreşim:{' '}
                  {apkTelemetry.vibrationAutoVerified === true
                    ? '✅'
                    : apkTelemetry.vibrationAutoVerified === false
                    ? '⚠️'
                    : '⏳'}
                </strong>
                <small>
                  Hoparlör↔Mikrofon Döngü:{' '}
                  {apkTelemetry.acousticLoopbackPassed === true
                    ? `✅ (SNR ${apkTelemetry.acousticToneSnrDb ?? '-'} dB)`
                    : apkTelemetry.acousticLoopbackPassed === false
                    ? '⚠️ Başarısız'
                    : '⏳'}
                </small>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Rich Real-Time APK Hardware Telemetry Summary */}
      {apkTelemetry && (
        <div className="apk-telemetry-grid">
          <div className="apk-tele-tile">
            <span>Fiziksel Ekran &amp; Gamut</span>
            <strong>
              {apkTelemetry.physicalInches > 0 ? `${apkTelemetry.physicalInches}"` : '-'} •{' '}
              {apkTelemetry.liveHz > 0 ? `${apkTelemetry.liveHz} Hz` : '-'}
            </strong>
            <small>
              {apkTelemetry.xdpi}×{apkTelemetry.ydpi} DPI •{' '}
              {apkTelemetry.isWideColorGamut ? 'DCI-P3 Geniş Renk' : 'Standart Renk'} •{' '}
              {apkTelemetry.isHdrSupported ? 'HDR Var' : 'HDR Yok'}
            </small>
          </div>

          <div className="apk-tele-tile">
            <span>Dokunmatik &amp; X-Izgara</span>
            <strong className={apkTelemetry.maxTouchPoints >= 5 ? 'text-green' : ''}>
              {apkTelemetry.maxTouchPoints} Parmak • %{apkTelemetry.edgeCoveragePercent} Izgara
            </strong>
            <small>
              {apkTelemetry.hasJazzhandMultitouch
                ? '5+ Parmak Donanım Sürücüsü Doğrulandı'
                : 'Kısıtlı Çoklu Dokunuş'}
            </small>
          </div>

          <div className="apk-tele-tile">
            <span>Yakınlık, Işık &amp; Hareket</span>
            <strong>
              Yakınlık: {apkTelemetry.proximityPassed ? '✅' : '⏳'} • Işık:{' '}
              {apkTelemetry.lightPassed ? '✅' : '⏳'}
            </strong>
            <small>
              Anlık: {apkTelemetry.currentLux} lx • Jiroskop:{' '}
              {apkTelemetry.gyroPassed ? '✅' : '⏳'} • İvme:{' '}
              {apkTelemetry.accelPassed ? '✅' : '⏳'}
            </small>
          </div>

          <div className="apk-tele-tile">
            <span>Ses, Mikrofon, Tuş &amp; OIS</span>
            <strong>
              Mikrofon: {apkTelemetry.micPassed ? `✅ (${apkTelemetry.maxMicDb} dB)` : '⏳'}
            </strong>
            <small>
              Tuşlar: [Ses+ {apkTelemetry.volumeUpPressed ? '✅' : '⏳'}] [Ses-{' '}
              {apkTelemetry.volumeDownPressed ? '✅' : '⏳'}] • Kamera OIS:{' '}
              {apkTelemetry.hasHardwareOis ? 'Var ✅' : 'Yok'}
            </small>
          </div>
        </div>
      )}

      <div className="checklist-rows">
        {items.map((item) => {
          const fb = actionFeedback[item.id];
          const liveBadge = getLiveRowBadge(item.id, apkTelemetry);

          return (
            <div
              key={item.id}
              className={`checklist-row ${
                item.status === 'pass'
                  ? 'row-pass'
                  : item.status === 'fail'
                  ? 'row-fail'
                  : ''
              }`}
            >
              <div className="checklist-info">
                <div className="checklist-label-line">
                  <span className="checklist-cat">{item.category}</span>
                  <strong>{item.label}</strong>
                </div>
                <p>{item.hint}</p>

                {liveBadge && <div className="row-live-telemetry">{liveBadge}</div>}

                {(item.forcedAction || item.secondaryAction) && (
                  <div className="forced-action-bar">
                    {item.forcedAction && (
                      <button
                        type="button"
                        className="btn-trigger-test"
                        disabled={isDemo || runningKey !== null}
                        onClick={() => handleItemAction(item.id, item.forcedAction!)}
                      >
                        <Play size={13} />
                        <span>
                          {runningKey === `${item.id}:${item.forcedAction}`
                            ? 'Telefonda Açılıyor...'
                            : item.forcedAction === 'apk_barometer_test' && !hasBarometer && !isDemo
                            ? '8. APK Kasa & Çerçeve Kartını Aç'
                            : item.forcedActionLabel || 'APK Testini Başlat'}
                        </span>
                      </button>
                    )}

                    {item.secondaryAction && (
                      <button
                        type="button"
                        className="btn-trigger-test btn-trigger-sec"
                        disabled={isDemo || runningKey !== null}
                        onClick={() => handleItemAction(item.id, item.secondaryAction!)}
                      >
                        <Play size={13} />
                        <span>
                          {runningKey === `${item.id}:${item.secondaryAction}`
                            ? 'Başlatılıyor...'
                            : item.secondaryActionLabel || 'Ek Test'}
                        </span>
                      </button>
                    )}

                    {fb && (
                      <span className={`forced-feedback ${fb.ok ? 'fb-ok' : 'fb-warn'}`}>
                        {fb.text}
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="checklist-buttons" role="group" aria-label={item.label}>
                <button
                  type="button"
                  className={`check-toggle toggle-pass ${item.status === 'pass' ? 'active' : ''}`}
                  onClick={() =>
                    onUpdateStatus(item.id, item.status === 'pass' ? 'unchecked' : 'pass')
                  }
                >
                  <Check size={15} />
                  <span>Sağlam</span>
                </button>
                <button
                  type="button"
                  className={`check-toggle toggle-fail ${item.status === 'fail' ? 'active' : ''}`}
                  onClick={() =>
                    onUpdateStatus(item.id, item.status === 'fail' ? 'unchecked' : 'fail')
                  }
                >
                  <X size={15} />
                  <span>Kusurlu</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="checklist-note-area">
        <label htmlFor="expert-note-input">
          Ekspertiz / Kozmetik Notu (İsteğe bağlı — Raporda yer alır):
        </label>
        <textarea
          id="expert-note-input"
          rows={2}
          placeholder="Örn: APK saf siyah testinde ışık sızması yok, 10 parmak X-ızgara %100 geçti; kasada ufak kılcal çizik mevcut..."
          value={expertNote}
          onChange={(e) => onUpdateNote(e.target.value)}
        />
      </div>
    </section>
  );
};
