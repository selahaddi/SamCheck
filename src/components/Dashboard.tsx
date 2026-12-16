import React, { useId, useState } from 'react';
import {
  AlertTriangle,
  BatteryCharging,
  BookmarkCheck,
  BookmarkPlus,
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
  BtkVerificationStatus,
  ChecklistStatus,
  CompanionApkTelemetry,
  DeviceInspectionReport,
  PhysicalCheckItem,
  SidebarTabId,
} from '../shared/types';
import { BTK_STATUS_LABELS, EDEVLET_IMEI_URL } from '../shared/riskEngine';
import { validateImeiLuhn } from '../shared/samsungDatabase';
import { openExternalLink, openIntegratedEdevletWindow } from '../lib/bridge';
import { formatTurkishDateTime } from './ReportSheet';

interface DashboardProps {
  report: DeviceInspectionReport;
  companionInstalled?: boolean;
  apkTelemetry?: CompanionApkTelemetry | null;
  isRefreshing: boolean;
  onRefresh: () => void;
  onOpenReportModal: () => void;
  onExitDemo?: () => void;
  isHistoryView?: boolean;
  onExitHistory?: () => void;
  onSaveToHistory?: () => void;
  justSavedHistory?: boolean;
  imei1: string;
  imei2: string;
  btkStatus: BtkVerificationStatus;
  onUpdateImei1: (val: string) => void;
  onUpdateImei2: (val: string) => void;
  onUpdateBtkStatus: (status: BtkVerificationStatus) => void;
  onNavigateTab: (tab: SidebarTabId) => void;
  physicalChecks: PhysicalCheckItem[];
  expertNote: string;
  onUpdateCheckStatus: (id: string, status: ChecklistStatus) => void;
  onUpdateExpertNote: (note: string) => void;
  onResetChecks: () => void;
}

export const Dashboard: React.FC<DashboardProps> = ({
  report,
  isRefreshing,
  onRefresh,
  onOpenReportModal,
  onExitDemo,
  isHistoryView = false,
  onExitHistory,
  onSaveToHistory,
  justSavedHistory = false,
  imei1,
  imei2,
  btkStatus,
  onUpdateImei1,
  onUpdateImei2,
  onUpdateBtkStatus,
  onNavigateTab,
  physicalChecks,
  apkTelemetry,
}) => {
  const [copiedSerial, setCopiedSerial] = useState(false);
  const [imei1Blurred, setImei1Blurred] = useState(false);
  const [imei2Blurred, setImei2Blurred] = useState(false);
  const imei1InputId = useId();
  const imei2InputId = useId();

  const imei1Check = validateImeiLuhn(imei1);
  const imei2Check = validateImeiLuhn(imei2);
  const showImei1Error = imei1Blurred && imei1.trim().length > 0 && !imei1Check.valid;
  const showImei2Error = imei2Blurred && imei2.trim().length > 0 && !imei2Check.valid;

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
  const batteryCodeBad =
    report.battery.androidHealthCode === 4 ||
    report.battery.androidHealthCode === 3 ||
    report.battery.androidHealthCode === 5 ||
    report.battery.fakeBatteryFlag === true;
  const batteryBarColor =
    batteryCodeBad
      ? 'bar-red'
      : batteryPct === null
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
  const kgUpper = (report.security.knoxGuardState || '').trim().toUpperCase();
  const isKgRisky =
    kgUpper === 'LOCKED' ||
    kgUpper === 'PRENORMAL' ||
    kgUpper === 'ACTIVE' ||
    kgUpper === 'BLINKING';
  const hasSecurityDanger =
    report.security.knoxTripped === true ||
    report.security.bootloaderLocked === false ||
    report.security.isRooted ||
    !report.security.isOfficialRom ||
    report.security.selinuxEnforcing === false ||
    report.security.mdmOwnerDetected === true ||
    isKgRisky ||
    report.security.vbmetaUnlocked === true;

  const isTempHot =
    report.battery.temperatureCelsius !== null && report.battery.temperatureCelsius >= 41;
  const isTempColdAbnormal =
    report.battery.temperatureCelsius !== null && report.battery.temperatureCelsius <= 5;

  const SEVERITY_ORDER: Record<string, number> = { critical: 0, warning: 1, info: 2, good: 3 };
  const problemFindings = report.findings
    .filter((f) => f.severity !== 'good')
    .sort((x, y) => SEVERITY_ORDER[x.severity] - SEVERITY_ORDER[y.severity]);
  const goodFindings = report.findings.filter((f) => f.severity === 'good');

  const renderFinding = (finding: DeviceInspectionReport['findings'][number]) => {
    const Icon =
      finding.severity === 'critical'
        ? ShieldAlert
        : finding.severity === 'warning'
        ? AlertTriangle
        : finding.severity === 'good'
        ? CheckCircle2
        : Info;
    return (
      <article key={finding.id} className={`finding-card finding-${finding.severity}`}>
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
            onClick={() =>
              finding.actionUrl === EDEVLET_IMEI_URL
                ? openIntegratedEdevletWindow(imei1)
                : openExternalLink(finding.actionUrl!)
            }
          >
            <span>{finding.actionLabel}</span>
            <ExternalLink size={15} />
          </button>
        )}
      </article>
    );
  };

  return (
    <div className="dashboard-container">
      {/* Saved History Notice Bar */}
      {isHistoryView && (
        <div className="demo-active-banner">
          <div>
            <span className="demo-tag">KAYITLI GEÇMİŞ RAPORU</span>
            <strong>{report.identity.marketingName}</strong>
            <span className="demo-sub">
              — Önceden kaydedilmiş ekspertiz kaydını inceliyorsunuz. PDF çıktısı alabilir veya
              canlı görünüme dönebilirsiniz.
            </span>
          </div>
          {onExitHistory && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={onExitHistory}>
              Geçmişten Çık
            </button>
          )}
        </div>
      )}

      {/* Demo Mode Notice Bar */}
      {report.isDemo && !isHistoryView && (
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

            {onSaveToHistory && !isHistoryView && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={onSaveToHistory}>
                {justSavedHistory ? <BookmarkCheck size={15} /> : <BookmarkPlus size={15} />}
                <span>{justSavedHistory ? 'Geçmişe Kaydedildi' : 'Geçmişe Kaydet'}</span>
              </button>
            )}

            {!report.isDemo && !isHistoryView && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={onRefresh}
                disabled={isRefreshing}
              >
                <RefreshCw size={15} className={isRefreshing ? 'spin' : ''} />
                <span>Verileri Yenile</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Inspection steps: where we are and what to do next */}
      <InspectionSteps
        report={report}
        apkTelemetry={apkTelemetry ?? null}
        physicalChecks={physicalChecks}
        btkStatus={btkStatus}
        isHistoryView={isHistoryView}
        onNavigateTab={onNavigateTab}
        onOpenReportModal={onOpenReportModal}
      />

      {/* Findings: problems first, the good ones folded away */}
      <section className="smart-risk-section">
        <div className="section-heading-row">
          <div className="section-heading-left">
            <Sparkles size={19} className="text-accent" />
            <h2>Bulgular</h2>
          </div>
          <span className="section-caption">Önemliden önemsize doğru, sade Türkçe</span>
        </div>

        <div className="findings-stack">
          {problemFindings.length === 0 && (
            <p className="findings-empty">
              <CheckCircle2 size={16} /> Sorun bulunmadı.
            </p>
          )}
          {problemFindings.map(renderFinding)}
        </div>

        {goodFindings.length > 0 && (
          <details className="good-findings">
            <summary>
              <CheckCircle2 size={15} /> Sorunsuz bulunan kontroller ({goodFindings.length})
            </summary>
            <div className="findings-stack">{goodFindings.map(renderFinding)}</div>
          </details>
        )}
      </section>

      <div className="section-divider-title">
        <h2>Cihaz bilgileri</h2>
        <span>Kimlik, güvenlik, ekran, pil ve depolama ayrıntıları</span>
      </div>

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
          <div className={`orig-metric-tile ${dh.resolutionDowngradeSuspected ? 'tile-bad' : ''}`}>
            <span className="orig-tile-label">Fabrika Panel &amp; Çözünürlük</span>
            <strong className={`orig-tile-val ${dh.resolutionDowngradeSuspected ? 'text-red' : ''}`}>
              {dh.expectedPanelType}
            </strong>
            <span className="orig-tile-sub">
              {dh.resolution}
              {dh.densityDpi ? ` • ${dh.densityDpi} DPI` : ''}
              {dh.resolutionDowngradeSuspected && dh.expectedMaxWidthPx
                ? ` • Beklenen ${dh.expectedMaxWidthPx}p!`
                : ''}
            </span>
          </div>

          <div className={`orig-metric-tile ${dh.hzMismatch ? 'tile-bad' : ''}`}>
            <span className="orig-tile-label">Yenileme Hızı (Hz) Kontrolü</span>
            <strong
              className={`orig-tile-val ${
                dh.hzMismatch
                  ? 'text-red'
                  : dh.reportedMaxHz !== null &&
                    dh.expectedMaxHz !== null &&
                    dh.expectedMaxHz >= 90 &&
                    dh.reportedMaxHz >= dh.expectedMaxHz
                  ? 'text-green'
                  : ''
              }`}
            >
              {dh.reportedMaxHz ? `${dh.reportedMaxHz} Hz` : 'Okunamadı'}
              {dh.expectedMaxHz ? ` / Fabrika ${dh.expectedMaxHz} Hz` : ''}
            </strong>
            <span className="orig-tile-sub">
              {dh.hzMismatch
                ? 'Düşük Hz! Yan sanayi panel şüphesi'
                : dh.reportedMaxHz === null
                ? 'Otomatik okunamadı — APK testiyle teyit edin'
                : dh.expectedMaxHz === null
                ? 'Model fabrika Hz verisi kayıtlı değil'
                : dh.expectedMaxHz < 90
                ? '60 Hz model — orijinallik için Saf Siyah APK testi önerilir'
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

          {/* IMEI Recording & Luhn Verification for Official PDF Report */}
          <div className="imei-box">
            <div className="imei-box-header">
              <strong>IMEI Kaydı (Resmi PDF Raporu İçin)</strong>
              <span className="imei-hint">Telefonda *#06# tuşlayıp 15 haneli numarayı girin</span>
            </div>
            <div className="imei-inputs-grid">
              <div className="imei-field">
                <label htmlFor={imei1InputId}>IMEI 1</label>
                <input
                  id={imei1InputId}
                  type="text"
                  inputMode="numeric"
                  maxLength={15}
                  pattern="[0-9]{15}"
                  placeholder="35xxxxxxxxxxxxx (15 rakam)"
                  value={imei1}
                  disabled={isHistoryView}
                  aria-invalid={showImei1Error ? 'true' : 'false'}
                  aria-describedby={showImei1Error ? `${imei1InputId}-err` : undefined}
                  className={`imei-input ${
                    showImei1Error
                      ? 'imei-invalid'
                      : imei1.length === 15 && imei1Check.valid
                      ? 'imei-valid'
                      : ''
                  }`}
                  onChange={(e) => onUpdateImei1(e.target.value.replace(/\D/g, '').slice(0, 15))}
                  onBlur={() => setImei1Blurred(true)}
                />
                {showImei1Error && (
                  <span id={`${imei1InputId}-err`} className="imei-error-text">
                    {imei1Check.reason}
                  </span>
                )}
              </div>

              <div className="imei-field">
                <label htmlFor={imei2InputId}>IMEI 2 (Çift SIM / eSIM — İsteğe bağlı)</label>
                <input
                  id={imei2InputId}
                  type="text"
                  inputMode="numeric"
                  maxLength={15}
                  pattern="[0-9]{15}"
                  placeholder="İkinci IMEI varsa girin"
                  value={imei2}
                  disabled={isHistoryView}
                  aria-invalid={showImei2Error ? 'true' : 'false'}
                  aria-describedby={showImei2Error ? `${imei2InputId}-err` : undefined}
                  className={`imei-input ${
                    showImei2Error
                      ? 'imei-invalid'
                      : imei2.length === 15 && imei2Check.valid
                      ? 'imei-valid'
                      : ''
                  }`}
                  onChange={(e) => onUpdateImei2(e.target.value.replace(/\D/g, '').slice(0, 15))}
                  onBlur={() => setImei2Blurred(true)}
                />
                {showImei2Error && (
                  <span id={`${imei2InputId}-err`} className="imei-error-text">
                    {imei2Check.reason}
                  </span>
                )}
              </div>
            </div>
            <div className="btk-inline-row">
              <label htmlFor="overview-btk-select">BTK / e-Devlet Sonucu:</label>
              <select
                id="overview-btk-select"
                className="demo-select"
                value={btkStatus}
                disabled={isHistoryView}
                onChange={(e) => onUpdateBtkStatus(e.target.value as BtkVerificationStatus)}
              >
                {(Object.keys(BTK_STATUS_LABELS) as BtkVerificationStatus[]).map((k) => (
                  <option key={k} value={k}>
                    {BTK_STATUS_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="card-footer-note">
            <span>{report.identity.originDetailText}</span>
            <button
              type="button"
              className="inline-link-btn"
              onClick={() => openIntegratedEdevletWindow(imei1)}
            >
              <span>Yerleşik e-Devlet Penceresini Aç</span>
              <ExternalLink size={13} />
            </button>
          </div>
        </section>

        {/* 2. Güvenlik ve Müdahale Durumu */}
        <section className="card">
          <div className="card-header">
            <div className="card-title-group">
              <div className={`card-icon ${hasSecurityDanger ? 'icon-red' : 'icon-green'}`}>
                {hasSecurityDanger ? <ShieldAlert size={20} /> : <ShieldCheck size={20} />}
              </div>
              <div>
                <h2>Güvenlik ve Müdahale Durumu</h2>
                <p className="card-subtitle">Knox sayacı, MDM kilidi, SELinux ve yazılım bütünlüğü</p>
              </div>
            </div>
            <span
              className={`status-pill ${
                hasSecurityDanger
                  ? 'pill-red'
                  : report.security.knoxTripped === null
                  ? 'pill-amber'
                  : 'pill-green'
              }`}
            >
              {hasSecurityDanger
                ? 'Müdahale / Kilit Riski'
                : report.security.knoxTripped === null
                ? 'Kısmi Doğrulama'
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
              <span className="data-label">Root &amp; SELinux Koruması</span>
              <span
                className={`indicator-badge ${
                  report.security.isRooted || report.security.selinuxEnforcing === false
                    ? 'ind-red'
                    : 'ind-green'
                }`}
              >
                {report.security.isRooted
                  ? 'Root Tespit Edildi'
                  : report.security.selinuxEnforcing === false
                  ? 'SELinux Devre Dışı (Permissive)'
                  : report.security.selinuxEnforcing === true
                  ? 'Yok • SELinux Enforcing'
                  : 'Root Yok (Temiz)'}
              </span>
            </div>

            <div className="data-row">
              <span className="data-label">Knox Guard / Kurumsal MDM Kilidi</span>
              <span
                className={`indicator-badge ${
                  report.security.mdmOwnerDetected || isKgRisky ? 'ind-red' : 'ind-green'
                }`}
              >
                {report.security.mdmOwnerDetected
                  ? 'Kurumsal MDM Aktif (Riskli!)'
                  : isKgRisky
                  ? `Knox Guard Kilidi (${report.security.knoxGuardState})`
                  : 'Yok (Serbest Cihaz)'}
              </span>
            </div>

            <div className="data-row">
              <span className="data-label">Sistem Yazılımı &amp; FOTA</span>
              <span
                className={`indicator-badge ${
                  !report.security.isOfficialRom ||
                  report.software.fotaStatus === 'higher_binary_downgrade_locked' ||
                  report.software.fotaStatus === 'unofficial_or_csc_mismatch'
                    ? 'ind-red'
                    : 'ind-green'
                }`}
              >
                {!report.security.isOfficialRom
                  ? 'Resmi Olmayan / Test Yazılımı'
                  : report.software.fotaStatus === 'up_to_date'
                  ? 'En Güncel Resmi Yazılım'
                  : report.software.fotaStatus === 'official_outdated'
                  ? 'Resmi (Yeni Güncelleme Var)'
                  : report.software.fotaStatus === 'higher_binary_downgrade_locked'
                  ? `Yüksek Binary Bit (${report.software.binaryBit || '?'})`
                  : report.software.fotaStatus === 'unofficial_or_csc_mismatch'
                  ? 'CSC / Resmi OTA Uyumsuz'
                  : 'Resmi Samsung Yazılımı'}
              </span>
            </div>

            {report.software.updateSupportLabel && (
              <div className="data-row">
                <span className="data-label">Güvenlik Güncellemesi Ömrü (2026)</span>
                <span
                  className={`indicator-badge ${
                    report.software.updateCadence === 'eol'
                      ? 'ind-amber'
                      : report.software.updateCadence === 'monthly'
                      ? 'ind-green'
                      : 'ind-blue'
                  }`}
                >
                  {report.software.updateSupportLabel}
                </span>
              </div>
            )}
          </div>

          <div className="card-footer-note">
            <span>
              {report.security.knoxTripped === true
                ? 'Uyarı: Knox 0x1 olan cihazlarda Güvenli Klasör, Samsung Pass ve Samsung Wallet kalıcı olarak devre dışıdır.'
                : report.security.knoxTripped === null
                ? 'Not: Knox sayacı bu cihazdan otomatik okunamadı; cihazda Güvenli Klasör veya Samsung Pass açılıyor mu kontrol edin.'
                : hasSecurityDanger
                ? 'Uyarı: Knox 0x0 görünse de kilit, SELinux, MDM veya resmi olmayan yazılım riski tespit edildi.'
                : 'Knox 0x0 değeri, cihaza bugüne kadar root veya yetkisiz yazılım müdahalesi yapılmadığını doğrular.'}
            </span>
          </div>
        </section>

        {/* 3. Batarya Durumu */}
        <section className="card">
          <div className="card-header">
            <div className="card-title-group">
              <div className={`card-icon ${batteryCodeBad || isTempColdAbnormal ? 'icon-red' : 'icon-green'}`}>
                <BatteryCharging size={20} />
              </div>
              <div>
                <h2>Batarya Durumu</h2>
                <p className="card-subtitle">Pil sağlığı, şarj döngüsü ve kalibrasyon</p>
              </div>
            </div>
            <span
              className={`status-pill ${
                batteryCodeBad
                  ? 'pill-red'
                  : batteryPct === null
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
              <strong className={`mini-stat-val ${isTempHot || isTempColdAbnormal ? 'text-red' : ''}`}>
                <Thermometer size={15} className="inline-icon" />
                {report.battery.temperatureCelsius !== null
                  ? `${report.battery.temperatureCelsius.toFixed(1)} °C`
                  : 'Okunamadı'}
              </strong>
              <span className="mini-stat-sub">
                {isTempColdAbnormal
                  ? 'Sensör Arızalı / Kablo Kopuk!'
                  : isTempHot
                  ? 'Normalden Sıcak'
                  : report.battery.calibrationDateLabel
                  ? `Kalibrasyon: ${report.battery.calibrationDateLabel}`
                  : report.battery.temperatureCelsius === null
                  ? 'Sıcaklık verisi alınamadı'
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
                <p className="card-subtitle">Toplam kapasite ve kullanıcı alanı doluluğu</p>
              </div>
            </div>
            <span className="status-pill pill-blue">
              {report.storage.readFailed
                ? 'Okunamadı'
                : `${report.storage.marketingCapacityGb} GB Modeli`}
            </span>
          </div>

          {report.storage.readFailed ? (
            <div className="metric-highlight-box">
              <div className="metric-highlight-top">
                <span>Depolama Bilgisi</span>
                <strong className="metric-big-number">Okunamadı</strong>
              </div>
            </div>
          ) : (
            <>
              <div className="metric-highlight-box">
                <div className="metric-highlight-top">
                  <span>Kullanıcı Bölümü Doluluğu (%{report.storage.usedPercent})</span>
                  <strong className="metric-big-number">
                    {report.storage.usedGb} GB{' '}
                    <span className="metric-unit">/ {report.storage.totalUsableGb} GB</span>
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
                  <span className="data-label">Donanım Kapasitesi (Sistem Dahil)</span>
                  <strong className="data-value">{report.storage.marketingCapacityGb} GB</strong>
                </div>
                <div className="data-row">
                  <span className="data-label">Kullanılabilir Bölüm / Dolu Alan</span>
                  <strong className="data-value">
                    {report.storage.totalUsableGb} GB / {report.storage.usedGb} GB Dolu
                  </strong>
                </div>
                <div className="data-row">
                  <span className="data-label">Boş Alan</span>
                  <strong className="data-value text-green">{report.storage.freeGb} GB</strong>
                </div>
              </div>
            </>
          )}
        </section>
      </div>

    </div>
  );
};

interface InspectionStepsProps {
  report: DeviceInspectionReport;
  apkTelemetry: CompanionApkTelemetry | null;
  physicalChecks: PhysicalCheckItem[];
  btkStatus: BtkVerificationStatus;
  isHistoryView: boolean;
  onNavigateTab: (tab: SidebarTabId) => void;
  onOpenReportModal: () => void;
}

/** Four-step progress strip: each step says its state and offers the one action that moves it on. */
const InspectionSteps: React.FC<InspectionStepsProps> = ({
  report,
  apkTelemetry,
  physicalChecks,
  btkStatus,
  isHistoryView,
  onNavigateTab,
  onOpenReportModal,
}) => {
  const left = physicalChecks.filter((c) => c.status === 'unchecked').length;
  const failed = physicalChecks.filter((c) => c.status === 'fail').length;
  const autoDone = apkTelemetry?.autoStressCompleted === true;
  const autoRunning = apkTelemetry?.autoStressRunning === true;
  const btkBad = btkStatus === 'unregistered' || btkStatus === 'cloned_or_blacklisted';

  const steps: Array<{
    key: string;
    title: string;
    state: 'done' | 'todo' | 'warn' | 'active';
    status: string;
    action?: { label: string; onClick: () => void };
  }> = [
    {
      key: 'auto',
      title: 'Otomatik test',
      state: report.isDemo ? 'todo' : autoDone ? 'done' : autoRunning ? 'active' : 'todo',
      status: report.isDemo
        ? 'Örnek modda yok'
        : autoDone
        ? 'Tamamlandı'
        : autoRunning
        ? `Çalışıyor %${apkTelemetry?.autoStressProgress || 0}`
        : 'Başlatılmadı',
      action: !autoDone && !isHistoryView ? { label: 'Testlere git', onClick: () => onNavigateTab('tests') } : undefined,
    },
    {
      key: 'manual',
      title: 'Elle kontrol',
      state: failed > 0 ? 'warn' : left === 0 ? 'done' : 'todo',
      status: left === 0 ? (failed > 0 ? `${failed} kusurlu` : 'Tamamlandı') : `${left} madde kaldı`,
      action: left > 0 && !isHistoryView ? { label: 'Testlere git', onClick: () => onNavigateTab('tests') } : undefined,
    },
    {
      key: 'btk',
      title: 'e-Devlet IMEI',
      state: btkStatus === 'unchecked' ? 'todo' : btkBad ? 'warn' : 'done',
      status: BTK_STATUS_LABELS[btkStatus],
      action:
        btkStatus === 'unchecked' && !isHistoryView
          ? { label: 'Sorgula', onClick: () => onNavigateTab('toolbox') }
          : undefined,
    },
    {
      key: 'report',
      title: 'Rapor',
      state: left === 0 && btkStatus !== 'unchecked' ? 'active' : 'todo',
      status: 'PDF kaydedin',
      action: { label: 'Rapor / PDF', onClick: onOpenReportModal },
    },
  ];

  return (
    <section className="inspection-steps" aria-label="Ekspertiz adımları">
      {steps.map((st, i) => (
        <div key={st.key} className={`insp-step insp-${st.state}`}>
          <span className="insp-num">{st.state === 'done' ? <Check size={14} /> : i + 1}</span>
          <div className="insp-text">
            <strong>{st.title}</strong>
            <span>{st.status}</span>
          </div>
          {st.action && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={st.action.onClick}>
              {st.action.label}
            </button>
          )}
        </div>
      ))}
    </section>
  );
};
