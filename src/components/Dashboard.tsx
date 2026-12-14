import React, { useState } from 'react';
import {
  AlertTriangle,
  BatteryCharging,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileText,
  Fingerprint,
  Globe2,
  HardDrive,
  Info,
  Lock,
  LockOpen,
  MonitorCheck,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Thermometer,
} from 'lucide-react';
import {
  ChecklistStatus,
  CompanionApkTelemetry,
  DeviceInspectionReport,
  PhysicalCheckItem,
} from '../shared/types';
import { EDEVLET_IMEI_URL } from '../shared/riskEngine';
import { openExternalLink } from '../lib/bridge';
import { PhysicalChecklist } from './PhysicalChecklist';
import { formatTurkishDateTime } from './ReportSheet';

interface DashboardProps {
  report: DeviceInspectionReport;
  companionInstalled?: boolean;
  apkTelemetry?: CompanionApkTelemetry | null;
  isRefreshing: boolean;
  onRefresh: () => void;
  onOpenReportModal: () => void;
  onExitDemo?: () => void;
  physicalChecks: PhysicalCheckItem[];
  expertNote: string;
  onUpdateCheckStatus: (id: string, status: ChecklistStatus) => void;
  onUpdateExpertNote: (note: string) => void;
  onResetChecks: () => void;
}

export const Dashboard: React.FC<DashboardProps> = ({
  report,
  companionInstalled,
  apkTelemetry,
  isRefreshing,
  onRefresh,
  onOpenReportModal,
  onExitDemo,
  physicalChecks,
  expertNote,
  onUpdateCheckStatus,
  onUpdateExpertNote,
  onResetChecks,
}) => {
  const [copiedSerial, setCopiedSerial] = useState(false);

  const handleCopySerial = async () => {
    try {
      await navigator.clipboard.writeText(report.identity.serialNumber);
      setCopiedSerial(true);
      setTimeout(() => setCopiedSerial(false), 2200);
    } catch {
      // Fallback
    }
  };

  const verdictTheme =
    report.verdict === 'clean'
      ? 'verdict-clean'
      : report.verdict === 'risky'
      ? 'verdict-risky'
      : 'verdict-attention';

  const VerdictIcon =
    report.verdict === 'clean'
      ? ShieldCheck
      : report.verdict === 'risky'
      ? ShieldAlert
      : AlertTriangle;

  const isTr = report.identity.origin === 'TR_OFFICIAL';
  const isForeign = report.identity.origin === 'FOREIGN';

  const batteryPct = report.battery.healthPercent;
  const batteryBarColor =
    batteryPct === null
      ? 'bar-blue'
      : batteryPct >= 88
      ? 'bar-green'
      : batteryPct >= 80
      ? 'bar-amber'
      : 'bar-red';

  const storageBarColor =
    report.storage.usedPercent >= 90
      ? 'bar-red'
      : report.storage.usedPercent >= 75
      ? 'bar-amber'
      : 'bar-blue';

  const dh = report.displayHardware;
  const isScreenSuspicious = dh.screenVerdict === 'suspicious';

  return (
    <div className="dashboard-container">
      {/* Demo Mode Notice Bar */}
      {report.isDemo && (
        <div className="demo-active-banner">
          <div>
            <span className="demo-tag">ÖRNEK CİHAZ MODU</span>
            <strong>{report.demoScenarioName || 'Demo Ekspertiz Görünümü'}</strong>
            <span className="demo-sub">
              — USB kablosuyla gerçek bir Samsung telefon bağladığınızda otomatik olarak gerçek
              cihaza geçilir.
            </span>
          </div>
          {onExitDemo && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={onExitDemo}>
              Bağlantı Rehberine Dön
            </button>
          )}
        </div>
      )}

      {/* Top Hero Summary Card */}
      <section className={`hero-summary-card ${verdictTheme}`}>
        <div className="hero-device-main">
          <div className="hero-verdict-badge">
            <VerdictIcon size={18} />
            <span>{report.verdictTitle}</span>
          </div>

          <h1 className="hero-device-title">{report.identity.marketingName}</h1>

          <div className="hero-meta-chips">
            <span className="meta-chip">{report.identity.modelCode}</span>
            <span className="meta-chip">{report.software.oneUiVersion}</span>
            <span className="meta-chip">{report.software.androidVersion}</span>
            <span className="meta-chip">
              Güvenlik Yaması: {report.software.securityPatchDate}
            </span>
            <span className="meta-chip muted-chip">
              Ölçüm: {formatTurkishDateTime(report.inspectedAtIso)}
            </span>
          </div>

          <p className="hero-verdict-desc">{report.verdictSubtitle}</p>
        </div>

        <div className="hero-right-panel">
          <div className="score-ring-box" title="Yazılım, ekran, menşei ve batarya güven endeksi">
            <span className="score-label">Güven Puanı</span>
            <strong className="score-number">{report.score}</strong>
            <span className="score-max">/ 100</span>
          </div>

          <div className="hero-action-stack">
            <button type="button" className="btn btn-primary" onClick={onOpenReportModal}>
              <FileText size={17} />
              <span>Ekspertiz Raporu / PDF</span>
            </button>

            {!report.isDemo && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onRefresh}
                disabled={isRefreshing}
              >
                <RefreshCw size={16} className={isRefreshing ? 'spin' : ''} />
                <span>Verileri Yenile</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Smart Risk Summary Section */}
      <section className="smart-risk-section">
        <div className="section-heading-row">
          <div className="section-heading-left">
            <Sparkles size={19} className="text-accent" />
            <h2>Akıllı Risk Özeti ve Yorumlar</h2>
          </div>
          <span className="section-caption">
            Teknik verilerin herkesin anlayabileceği düz Türkçe değerlendirmesi
          </span>
        </div>

        <div className="findings-stack">
          {report.findings.map((finding) => {
            const Icon =
              finding.severity === 'critical'
                ? ShieldAlert
                : finding.severity === 'warning'
                ? AlertTriangle
                : finding.severity === 'good'
                ? CheckCircle2
                : Info;

            return (
              <article
                key={finding.id}
                className={`finding-card finding-${finding.severity}`}
              >
                <div className="finding-icon">
                  <Icon size={20} />
                </div>
                <div className="finding-content">
                  <h3>{finding.title}</h3>
                  <p>{finding.description}</p>
                </div>
                {finding.actionUrl && finding.actionLabel && (
                  <button
                    type="button"
                    className="btn btn-outline-accent finding-action-btn"
                    onClick={() => openExternalLink(finding.actionUrl!)}
                  >
                    <span>{finding.actionLabel}</span>
                    <ExternalLink size={15} />
                  </button>
                )}
              </article>
            );
          })}
        </div>
      </section>

      {/* Full-Width Featured Card: Ekran ve Donanım Orijinalliği */}
      <section className={`card screen-orig-card ${isScreenSuspicious ? 'card-alert-red' : ''}`}>
        <div className="card-header">
          <div className="card-title-group">
            <div className={`card-icon ${isScreenSuspicious ? 'icon-red' : 'icon-green'}`}>
              <MonitorCheck size={21} />
            </div>
            <div>
              <h2>Ekran ve Donanım Orijinalliği (Otomatik Donanım İmzası)</h2>
              <p className="card-subtitle">
                Panel yenileme hızı, dokunmatik çip üreticisi, ekran altı parmak izi fabrika (EFS
                UID) eşleşmesi ve sensör taraması
              </p>
            </div>
          </div>
          <span
            className={`status-pill ${
              isScreenSuspicious
                ? 'pill-red'
                : dh.screenVerdict === 'original_likely'
                ? 'pill-green'
                : 'pill-blue'
            }`}
          >
            {dh.screenVerdictLabel}
          </span>
        </div>

        <div className="screen-orig-grid">
          <div className="orig-metric-tile">
            <span className="orig-tile-label">Fabrika Panel &amp; Çözünürlük</span>
            <strong className="orig-tile-val">{dh.expectedPanelType}</strong>
            <span className="orig-tile-sub">
              {dh.resolution}
              {dh.densityDpi ? ` • ${dh.densityDpi} DPI` : ''}
            </span>
          </div>

          <div className={`orig-metric-tile ${dh.hzMismatch ? 'tile-bad' : ''}`}>
            <span className="orig-tile-label">Yenileme Hızı (Hz) Kontrolü</span>
            <strong className={`orig-tile-val ${dh.hzMismatch ? 'text-red' : 'text-green'}`}>
              {dh.reportedMaxHz ? `${dh.reportedMaxHz} Hz` : 'Okunamadı'}
              {dh.expectedMaxHz ? ` / Fabrika ${dh.expectedMaxHz} Hz` : ''}
            </strong>
            <span className="orig-tile-sub">
              {dh.hzMismatch
                ? 'Düşük Hz! Yan sanayi panel şüphesi'
                : 'Modelin fabrika Hz değeriyle uyumlu'}
            </span>
          </div>

          <div
            className={`orig-metric-tile ${
              dh.fpUidMatched === false || dh.fpCalibrationOk === false ? 'tile-bad' : ''
            }`}
          >
            <span className="orig-tile-label">
              <Fingerprint size={13} className="inline-icon" /> Ekran Altı Parmak İzi (EFS Eşleşmesi)
            </span>
            <strong
              className={`orig-tile-val ${
                dh.fpUidMatched === false || dh.fpCalibrationOk === false
                  ? 'text-red'
                  : dh.fpUidMatched === true
                  ? 'text-green'
                  : ''
              }`}
            >
              {dh.fpUidMatched === true && dh.fpCalibrationOk !== false
                ? `Orijinal Eşleşti (${dh.fpSensorModel || 'FOD'})`
                : dh.fpUidMatched === false
                ? 'Fabrika UID Uyuşmazlığı!'
                : dh.fpCalibrationOk === false
                ? 'Kalibrasyon Hatası!'
                : dh.hasUnderDisplayFpExpected
                ? dh.fpSensorModel || 'Sensör Algılandı'
                : 'Yan Tuş / Kapasitif Sensör'}
            </strong>
            <span className="orig-tile-sub">
              {dh.fpUidMatched === true
                ? 'Sensör kimliği anakart EFS kaydıyla aynı'
                : dh.fpUidMatched === false || dh.fpCalibrationOk === false
                ? 'Ekran/modül yetkisiz değişmiş olabilir'
                : 'Parmak izi kaydı yaparak doğrulayın'}
            </span>
          </div>

          <div className="orig-metric-tile">
            <span className="orig-tile-label">
              <Camera size={13} className="inline-icon" /> Dokunmatik Çip &amp; Modüller
            </span>
            <strong className="orig-tile-val">
              {dh.touchIcVendor ? `${dh.touchIcVendor} Touch IC` : 'Standart Dokunmatik'}
            </strong>
            <span className="orig-tile-sub">
              {dh.activeCameraCount !== null ? `${dh.activeCameraCount} Kamera Aktif` : 'Kamera'} •{' '}
              {dh.totalSensorCount !== null ? `${dh.totalSensorCount} Sensör` : 'Sensörler'}{' '}
              {dh.hasProximitySensor && dh.hasLightSensor ? '(Yakınlık+Işık Aktif)' : ''}
            </span>
          </div>
        </div>
      </section>

      {/* 4 Main Grouped Cards (2x2 Grid) */}
      <div className="cards-grid-2x2">
        {/* 1. Kimlik ve Menşei */}
        <section className="card">
          <div className="card-header">
            <div className="card-title-group">
              <div className="card-icon icon-blue">
                <Globe2 size={20} />
              </div>
              <div>
                <h2>Kimlik ve Menşei</h2>
                <p className="card-subtitle">Üretim geçmişi ve Türkiye / Yurtdışı durumu</p>
              </div>
            </div>
            <span
              className={`status-pill ${
                isTr ? 'pill-green' : isForeign ? 'pill-amber' : 'pill-muted'
              }`}
            >
              {report.identity.originBadgeText}
            </span>
          </div>

          <div className="data-rows">
            <div className="data-row">
              <span className="data-label">Model Adı</span>
              <strong className="data-value">{report.identity.marketingName}</strong>
            </div>

            <div className="data-row">
              <span className="data-label">Model Kodu</span>
              <strong className="data-value mono">{report.identity.modelCode}</strong>
            </div>

            <div className="data-row">
              <span className="data-label">Seri Numarası</span>
              <div className="serial-copy-group">
                <strong className="data-value mono">{report.identity.serialNumber}</strong>
                <button
                  type="button"
                  className={`copy-chip ${copiedSerial ? 'copied' : ''}`}
                  onClick={handleCopySerial}
                  title="Seri numarasını panoya kopyala"
                >
                  {copiedSerial ? <Check size={14} /> : <Copy size={14} />}
                  <span>{copiedSerial ? 'Kopyalandı' : 'Kopyala'}</span>
                </button>
              </div>
            </div>

            <div className="data-row">
              <span className="data-label">Üretim Tarihi</span>
              <strong className="data-value">{report.identity.manufactureDateLabel}</strong>
            </div>

            <div className="data-row">
              <span className="data-label">Ülke / Bölge Kodu</span>
              <strong className="data-value">{report.identity.cscCountryLabel}</strong>
            </div>
          </div>

          <div className="card-footer-note">
            <span>{report.identity.originDetailText}</span>
            <button
              type="button"
              className="inline-link-btn"
              onClick={() => openExternalLink(EDEVLET_IMEI_URL)}
            >
              <span>e-Devlet IMEI Sorgula</span>
              <ExternalLink size={13} />
            </button>
          </div>
        </section>

        {/* 2. Güvenlik ve Müdahale Durumu */}
        <section className="card">
          <div className="card-header">
            <div className="card-title-group">
              <div
                className={`card-icon ${
                  report.security.knoxTripped ||
                  report.security.bootloaderLocked === false ||
                  report.security.isRooted
                    ? 'icon-red'
                    : 'icon-green'
                }`}
              >
                {report.security.knoxTripped ? (
                  <ShieldAlert size={20} />
                ) : (
                  <ShieldCheck size={20} />
                )}
              </div>
              <div>
                <h2>Güvenlik ve Müdahale Durumu</h2>
                <p className="card-subtitle">Knox sayacı, kilit ve yazılım bütünlüğü</p>
              </div>
            </div>
            <span
              className={`status-pill ${
                report.security.knoxTripped ||
                report.security.bootloaderLocked === false ||
                report.security.isRooted
                  ? 'pill-red'
                  : 'pill-green'
              }`}
            >
              {report.security.knoxTripped ||
              report.security.bootloaderLocked === false ||
              report.security.isRooted
                ? 'Müdahale Var'
                : 'Orijinal / Güvenli'}
            </span>
          </div>

          <div className="data-rows">
            <div className="data-row">
              <span className="data-label">Knox Güvenlik Sayacı</span>
              <span
                className={`indicator-badge ${
                  report.security.knoxTripped === true
                    ? 'ind-red'
                    : report.security.knoxTripped === false
                    ? 'ind-green'
                    : 'ind-muted'
                }`}
              >
                {report.security.knoxTripped === true
                  ? 'Bozulmuş — Müdahale Görmüş (0x1)'
                  : report.security.knoxTripped === false
                  ? 'Orijinal — Müdahalesiz (0x0)'
                  : 'Okunamadı'}
              </span>
            </div>

            <div className="data-row">
              <span className="data-label">Önyükleyici (Bootloader) Kilidi</span>
              <span
                className={`indicator-badge ${
                  report.security.bootloaderLocked === false
                    ? 'ind-red'
                    : report.security.bootloaderLocked === true
                    ? 'ind-green'
                    : 'ind-muted'
                }`}
              >
                {report.security.bootloaderLocked === false ? (
                  <>
                    <LockOpen size={13} />
                    <span>Kilit Açık (Güvensiz)</span>
                  </>
                ) : report.security.bootloaderLocked === true ? (
                  <>
                    <Lock size={13} />
                    <span>Kilitli (Fabrika Ayarında)</span>
                  </>
                ) : (
                  <span>Doğrulanamadı</span>
                )}
              </span>
            </div>

            <div className="data-row">
              <span className="data-label">Root (Yetkisiz Erişim)</span>
              <span
                className={`indicator-badge ${
                  report.security.isRooted ? 'ind-red' : 'ind-green'
                }`}
              >
                {report.security.isRooted ? 'Root Tespit Edildi' : 'Yok (Temiz)'}
              </span>
            </div>

            <div className="data-row">
              <span className="data-label">Sistem Yazılımı</span>
              <span
                className={`indicator-badge ${
                  !report.security.isOfficialRom ? 'ind-red' : 'ind-green'
                }`}
              >
                {report.security.isOfficialRom
                  ? 'Resmi Samsung Yazılımı'
                  : 'Resmi Olmayan / Test Yazılımı'}
              </span>
            </div>
          </div>

          <div className="card-footer-note">
            <span>
              {report.security.knoxTripped
                ? 'Uyarı: Knox 0x1 olan cihazlarda Güvenli Klasör, Samsung Pass ve Samsung Wallet kalıcı olarak devre dışıdır.'
                : 'Knox 0x0 değeri, cihaza bugüne kadar root veya yetkisiz yazılım müdahalesi yapılmadığını doğrular.'}
            </span>
          </div>
        </section>

        {/* 3. Batarya Durumu */}
        <section className="card">
          <div className="card-header">
            <div className="card-title-group">
              <div className="card-icon icon-green">
                <BatteryCharging size={20} />
              </div>
              <div>
                <h2>Batarya Durumu</h2>
                <p className="card-subtitle">Pil sağlığı, şarj döngüsü ve kalibrasyon</p>
              </div>
            </div>
            <span
              className={`status-pill ${
                batteryPct === null
                  ? 'pill-blue'
                  : batteryPct >= 85
                  ? 'pill-green'
                  : batteryPct >= 78
                  ? 'pill-amber'
                  : 'pill-red'
              }`}
            >
              {report.battery.healthStatusLabel}
            </span>
          </div>

          <div className="metric-highlight-box">
            <div className="metric-highlight-top">
              <span>Tahmini Pil Sağlığı</span>
              <strong className="metric-big-number">
                {batteryPct !== null ? `%${batteryPct}` : report.battery.healthStatusLabel}
              </strong>
            </div>
            {batteryPct !== null && (
              <div className="progress-track" aria-label="Pil sağlığı çubuğu">
                <div
                  className={`progress-fill ${batteryBarColor}`}
                  style={{ width: `${Math.min(100, Math.max(5, batteryPct))}%` }}
                />
              </div>
            )}
          </div>

          <div className="battery-stats-grid">
            <div className="mini-stat-box">
              <span className="mini-stat-label">Şarj Döngüsü</span>
              <strong className="mini-stat-val">
                {report.battery.cycleCount !== null
                  ? `${report.battery.cycleCount} Kez`
                  : 'Gizli'}
              </strong>
              <span className="mini-stat-sub">Toplam tam şarj sayısı</span>
            </div>

            <div className="mini-stat-box">
              <span className="mini-stat-label">Anlık Şarj Seviyesi</span>
              <strong className="mini-stat-val">%{report.battery.currentLevelPercent}</strong>
              <span className="mini-stat-sub">{report.battery.chargingSource}</span>
            </div>

            <div className="mini-stat-box">
              <span className="mini-stat-label">Anlık Sıcaklık</span>
              <strong className="mini-stat-val">
                <Thermometer size={15} className="inline-icon" />
                {report.battery.temperatureCelsius.toFixed(1)} °C
              </strong>
              <span className="mini-stat-sub">
                {report.battery.calibrationDateLabel
                  ? `Kalibrasyon: ${report.battery.calibrationDateLabel}`
                  : report.battery.temperatureCelsius >= 41
                  ? 'Normalden Sıcak'
                  : 'İdeal Aralığında'}
              </span>
            </div>
          </div>
        </section>

        {/* 4. Depolama */}
        <section className="card">
          <div className="card-header">
            <div className="card-title-group">
              <div className="card-icon icon-purple">
                <HardDrive size={20} />
              </div>
              <div>
                <h2>Depolama</h2>
                <p className="card-subtitle">Toplam kapasite ve doluluk oranı</p>
              </div>
            </div>
            <span className="status-pill pill-blue">
              {report.storage.marketingCapacityGb} GB Modeli
            </span>
          </div>

          <div className="metric-highlight-box">
            <div className="metric-highlight-top">
              <span>Doluluk Oranı (%{report.storage.usedPercent})</span>
              <strong className="metric-big-number">
                {report.storage.usedGb} GB{' '}
                <span className="metric-unit">/ {report.storage.marketingCapacityGb} GB</span>
              </strong>
            </div>
            <div className="progress-track" aria-label="Depolama doluluk çubuğu">
              <div
                className={`progress-fill ${storageBarColor}`}
                style={{ width: `${report.storage.usedPercent}%` }}
              />
            </div>
          </div>

          <div className="data-rows">
            <div className="data-row">
              <span className="data-label">Donanım Kapasitesi</span>
              <strong className="data-value">{report.storage.marketingCapacityGb} GB</strong>
            </div>
            <div className="data-row">
              <span className="data-label">Dolu Alan</span>
              <strong className="data-value">{report.storage.usedGb} GB</strong>
            </div>
            <div className="data-row">
              <span className="data-label">Kullanılabilir Boş Alan</span>
              <strong className="data-value text-green">{report.storage.freeGb} GB</strong>
            </div>
          </div>
        </section>
      </div>

      {/* Forced Hardware Tests & Physical Checklist */}
      <PhysicalChecklist
        items={physicalChecks}
        expertNote={expertNote}
        isDemo={report.isDemo}
        hasBarometer={report.displayHardware.hasBarometer}
        companionInstalled={companionInstalled}
        apkTelemetry={apkTelemetry}
        onUpdateStatus={onUpdateCheckStatus}
        onUpdateNote={onUpdateExpertNote}
        onReset={onResetChecks}
        onRefreshDevice={onRefresh}
      />
    </div>
  );
};
