import React, { useMemo } from 'react';
import {
  BtkVerificationStatus,
  CompanionApkTelemetry,
  CosmeticAssessment,
  DeviceInspectionReport,
  PhysicalCheckItem,
  ReportTemplateMode,
  YubisComplianceData,
} from '../shared/types';
import { BTK_STATUS_LABELS } from '../shared/riskEngine';
import { buildReportVerificationQr } from '../shared/offlineQrSvg';
import { evaluatePostWipeVerification } from '../shared/dataWipeCert';
import { TURKEY_REGULATIONS_2026 } from '../shared/turkeyRegulations';

interface ReportSheetProps {
  report: DeviceInspectionReport;
  physicalChecks: PhysicalCheckItem[];
  expertNote: string;
  apkTelemetry?: CompanionApkTelemetry | null;
  imei1?: string;
  imei2?: string;
  btkStatus?: BtkVerificationStatus;
  cosmeticAssessment?: CosmeticAssessment | null;
  templateMode?: ReportTemplateMode;
  yubisData?: YubisComplianceData | null;
  thirdPartyAppCount?: number | null;
}

export function formatTurkishDateTime(iso: string): string {
  try {
    const d = new Date(iso);
    return new Intl.DateTimeFormat('tr-TR', {
      dateStyle: 'long',
      timeStyle: 'short',
    }).format(d);
  } catch {
    return iso;
  }
}

export const ReportSheet: React.FC<ReportSheetProps> = React.memo(({
  report,
  physicalChecks,
  expertNote,
  apkTelemetry,
  imei1 = '',
  imei2 = '',
  btkStatus = 'unchecked',
  cosmeticAssessment = null,
  templateMode = 'standard',
  yubisData = null,
  thirdPartyAppCount = null,
}) => {
  const checkedPhysical = physicalChecks.filter((item) => item.status !== 'unchecked');
  const dh = report.displayHardware;
  const displayImei1 = (imei1 || report.identity.imei1 || '').trim();
  const displayImei2 = (imei2 || report.identity.imei2 || '').trim();
  const qr = useMemo(
    () =>
      buildReportVerificationQr({
        reportId: report.id,
        modelCode: report.identity.modelCode,
        serialNumber: report.identity.serialNumber,
        imei1: displayImei1,
        score: report.score,
        verdict: report.verdict,
        inspectedAtIso: report.inspectedAtIso,
        template: templateMode,
        cosmeticGrade: cosmeticAssessment?.grade,
      }),
    [
      report.id,
      report.identity.modelCode,
      report.identity.serialNumber,
      displayImei1,
      report.score,
      report.verdict,
      report.inspectedAtIso,
      templateMode,
      cosmeticAssessment?.grade,
    ]
  );

  if (templateMode === 'wipe_cert') {
    const postWipe = evaluatePostWipeVerification({
      security: report.security,
      accounts: report.accounts,
      privacyAudit: report.privacyAudit,
      stability: report.stability,
      thirdPartyAppCount: thirdPartyAppCount ?? report.security.thirdPartyAppCount ?? null,
    });
    return (
      <article className="report-paper" aria-label="SamCheck NIST SP 800-88 Veri Silme Sertifikası">
        <header className="report-header">
          <div className="report-brand">
            <div className="report-logo-mark">SC</div>
            <div>
              <h1>VERİ SİLME VE CİHAZ ARINDIRMA SERTİFİKASI</h1>
              <p>{postWipe.standardReference} • Satış Öncesi Doğrulanmış Fabrika Sıfırlaması Belgesi</p>
            </div>
          </div>
          <div className="report-meta">
            <div>
              <span>Sertifika No:</span>
              <strong>{report.id}-WIPE</strong>
            </div>
            <div>
              <span>Tarih / Saat:</span>
              <strong>{formatTurkishDateTime(report.inspectedAtIso)}</strong>
            </div>
          </div>
        </header>

        <section className={`report-verdict-box ${postWipe.verified ? 'report-verdict-clean' : 'report-verdict-attention'}`}>
          <div>
            <span className="report-verdict-eyebrow">SİLME DOĞRULAMA SONUCU</span>
            <h2>{postWipe.verified ? 'VERİ SİLME DOĞRULANDI (TEMİZ)' : 'DOĞRULAMA EKSİK — KONTROL GEREKİR'}</h2>
            <p>{postWipe.summary}</p>
          </div>
          <div className="report-score-box">
            <span>Standart</span>
            <strong style={{ fontSize: 15 }}>{postWipe.verified ? 'PURGE ✓' : 'BEKLİYOR'}</strong>
          </div>
        </section>

        <section className="report-box report-full-box">
          <h3>1. Arındırılan Cihaz Bilgileri ve Yöntem</h3>
          <dl className="report-dl">
            <div>
              <dt>Model</dt>
              <dd>{report.identity.marketingName} ({report.identity.modelCode})</dd>
            </div>
            <div>
              <dt>Seri Numarası</dt>
              <dd className="mono">{report.identity.serialNumber}</dd>
            </div>
            <div>
              <dt>IMEI 1</dt>
              <dd className="mono">{displayImei1 || 'Belirtilmedi'}</dd>
            </div>
            <div>
              <dt>Uygulanan Yöntem</dt>
              <dd><strong>{postWipe.methodLabel}</strong></dd>
            </div>
          </dl>
        </section>

        <section className="report-box report-full-box">
          <h3>2. Sıfırlama Sonrası Doğrulama Kontrolleri</h3>
          <ul className="report-findings-list">
            {postWipe.checks.map((chk) => (
              <li key={chk.id} className={`report-finding-item ${chk.passed ? 'rf-good' : 'rf-warning'}`}>
                <strong>{chk.passed ? '✓ ' : '⚠ '}{chk.label}:</strong> <span>{chk.detail}</span>
              </li>
            ))}
          </ul>
        </section>

        <footer className="report-footer">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
            <p style={{ margin: 0 }}>
              Bu sertifika SamCheck tarafından {postWipe.standardReference} ilkelerine göre cihazın
              şifreleme, hesap, profil ve uygulama kayıtları okunarak çevrimdışı oluşturulmuştur.
              <br />
              <strong>SHA-256 Doğrulama Özeti:</strong> <span className="mono">{qr.shortHash}</span>
            </p>
            <div style={{ textAlign: 'center', flexShrink: 0 }}>
              <svg
                width={76}
                height={76}
                viewBox={qr.svg.viewBox}
                role="img"
                aria-label={`Çevrimdışı QR Doğrulama Kodu ${qr.shortHash}`}
                style={{ background: '#fff', border: '1px solid #cbd5e1', borderRadius: 4, display: 'block' }}
              >
                <rect width="100%" height="100%" fill="#ffffff" />
                <path d={qr.svg.pathD} fill="#0f172a" />
              </svg>
              <span className="mono" style={{ fontSize: 9, color: '#475569' }}>{qr.shortHash}</span>
            </div>
          </div>
          <div className="report-signatures">
            <div>Teslim Eden / İşlemi Yapan İmza</div>
            <div>Teslim Alan / Alıcı İmza</div>
          </div>
        </footer>
      </article>
    );
  }
  const kgUpper = (report.security.knoxGuardState || '').trim().toUpperCase();
  const isKgRisky =
    kgUpper === 'LOCKED' ||
    kgUpper === 'PRENORMAL' ||
    kgUpper === 'ACTIVE' ||
    kgUpper === 'BLINKING';

  const verdictClass =
    report.verdict === 'clean'
      ? 'report-verdict-clean'
      : report.verdict === 'risky'
      ? 'report-verdict-risky'
      : 'report-verdict-attention';

  return (
    <article className="report-paper" aria-label="SamCheck Resmi Ekspertiz Raporu">
      {/* Header */}
      <header className="report-header">
        <div className="report-brand">
          <div className="report-logo-mark">SC</div>
          <div>
            <h1>
              {templateMode === 'yubis'
                ? 'SAMCHECK KURUMSAL / YÜBİS (TS 13906) EKSPERTİZ RAPORU'
                : 'SAMCHECK CİHAZ EKSPERTİZ RAPORU'}
            </h1>
            <p>
              {templateMode === 'yubis'
                ? `${TURKEY_REGULATIONS_2026.yubisEffectiveDateLabel} Yenilenmiş Ürünler Yönetmeliği (YÜBİS / TS 13906) Uyumlu Ekspertiz Belgesi`
                : 'Samsung İkinci El Yazılım, Ekran Orijinalliği, Menşei ve Batarya Analiz Belgesi'}
            </p>
          </div>
        </div>
        <div className="report-meta">
          <div>
            <span>Rapor No:</span>
            <strong>{report.id}</strong>
          </div>
          <div>
            <span>Tarih / Saat:</span>
            <strong>{formatTurkishDateTime(report.inspectedAtIso)}</strong>
          </div>
          {report.isDemo && <div className="report-demo-tag">ÖRNEK (DEMO) VERİSİ</div>}
        </div>
      </header>

      {/* Overall Summary Banner */}
      <section className={`report-verdict-box ${verdictClass}`}>
        <div>
          <span className="report-verdict-eyebrow">GENEL EKSPERTİZ SONUCU</span>
          <h2>{report.verdictTitle}</h2>
          <p>{report.verdictSubtitle}</p>
        </div>
        <div className="report-score-box">
          <span>Güven Endeksi</span>
          <strong>{report.score}/100</strong>
        </div>
      </section>

      {/* 2x2 Main Data Tables */}
      <div className="report-grid-2col">
        <section className="report-box">
          <h3>1. Kimlik ve Menşei Bilgileri</h3>
          <dl className="report-dl">
            <div>
              <dt>Model Adı</dt>
              <dd>{report.identity.marketingName}</dd>
            </div>
            <div>
              <dt>Model Kodu</dt>
              <dd>{report.identity.modelCode}</dd>
            </div>
            <div>
              <dt>Seri Numarası</dt>
              <dd className="mono">{report.identity.serialNumber}</dd>
            </div>
            <div>
              <dt>Üretim Tarihi</dt>
              <dd>{report.identity.manufactureDateLabel}</dd>
            </div>
            {report.identity.rfCalDateLabel && (
              <div>
                <dt>Anakart RF Kalibrasyon</dt>
                <dd
                  className={
                    report.findings.some((f) => f.id === 'motherboard-case-date-mismatch')
                      ? 'r-bad'
                      : ''
                  }
                >
                  {report.identity.rfCalDateLabel}
                </dd>
              </div>
            )}
            <div>
              <dt>Menşei Durumu</dt>
              <dd className={report.identity.origin === 'FOREIGN' ? 'r-bad' : report.identity.origin === 'TR_OFFICIAL' ? 'r-good' : 'r-muted'}>
                <strong>{report.identity.originBadgeText}</strong> ({report.identity.cscCountryLabel})
              </dd>
            </div>
            <div>
              <dt>IMEI 1</dt>
              <dd className={displayImei1 ? 'mono' : 'r-muted'}>
                {displayImei1 || 'Belirtilmedi (*#06# ile kontrol edin)'}
              </dd>
            </div>
            {displayImei2 && (
              <div>
                <dt>IMEI 2</dt>
                <dd className="mono">{displayImei2}</dd>
              </div>
            )}
            <div>
              <dt>BTK / e-Devlet Kayıt Durumu</dt>
              <dd
                className={
                  btkStatus === 'registered_tr'
                    ? 'r-good'
                    : btkStatus === 'cloned_or_blacklisted' || btkStatus === 'unregistered'
                    ? 'r-bad'
                    : 'r-muted'
                }
              >
                {BTK_STATUS_LABELS[btkStatus]}
              </dd>
            </div>
            {cosmeticAssessment && (
              <div>
                <dt>Kozmetik Sınıf (CTIA V5.1) &amp; LDI</dt>
                <dd className={cosmeticAssessment.grade === 'D' ? 'r-bad' : cosmeticAssessment.grade === 'A+' || cosmeticAssessment.grade === 'A' ? 'r-good' : ''}>
                  <strong>Sınıf {cosmeticAssessment.grade}</strong> • LDI:{' '}
                  {cosmeticAssessment.simTrayLdi === 'pink_red_triggered'
                    ? 'PEMBE/KIRMIZI (SIVI TEMASI!)'
                    : cosmeticAssessment.simTrayLdi === 'white_dry'
                    ? 'Beyaz (Kuru)'
                    : 'Bakılmadı'}
                </dd>
              </div>
            )}
          </dl>
        </section>

        <section className="report-box">
          <h3>2. Güvenlik ve Müdahale Kontrolü</h3>
          <dl className="report-dl">
            <div>
              <dt>Knox Güvenlik Sayacı</dt>
              <dd
                className={
                  report.security.knoxTripped === true
                    ? 'r-bad'
                    : report.security.knoxTripped === false
                    ? 'r-good'
                    : 'r-muted'
                }
              >
                {report.security.knoxTripped === true
                  ? 'BOZULMUŞ / MÜDAHALELİ (0x1)'
                  : report.security.knoxTripped === false
                  ? 'ORİJİNAL / MÜDAHALESİZ (0x0)'
                  : 'Okunamadı'}
              </dd>
            </div>
            <div>
              <dt>Önyükleyici (Bootloader)</dt>
              <dd
                className={
                  report.security.bootloaderLocked === false
                    ? 'r-bad'
                    : report.security.bootloaderLocked === true
                    ? 'r-good'
                    : 'r-muted'
                }
              >
                {report.security.bootloaderLocked === false
                  ? 'AÇIK (Kilidi Kaldırılmış)'
                  : report.security.bootloaderLocked === true
                  ? 'KİLİTLİ (Fabrika Güvenliğinde)'
                  : 'Doğrulanamadı'}
              </dd>
            </div>
            <div>
              <dt>Root &amp; SELinux</dt>
              <dd
                className={
                  report.security.isRooted || report.security.selinuxEnforcing === false
                    ? 'r-bad'
                    : 'r-good'
                }
              >
                {report.security.isRooted ? 'ROOT VAR (Riskli)' : 'Root Yok'} • SELinux:{' '}
                {report.security.selinuxEnforcing === true
                  ? 'Enforcing'
                  : report.security.selinuxEnforcing === false
                  ? 'PERMISSIVE!'
                  : 'Bilinmiyor'}
              </dd>
            </div>
            <div>
              <dt>Knox Guard / Kurumsal Kilit</dt>
              <dd className={report.security.mdmOwnerDetected || isKgRisky ? 'r-bad' : 'r-good'}>
                {report.security.mdmOwnerDetected
                  ? 'KURUMSAL MDM AKTİF (RİSKLİ!)'
                  : isKgRisky
                  ? `KNOX GUARD KİLİTLİ (${report.security.knoxGuardState})`
                  : 'Yok (Serbest Cihaz)'}
              </dd>
            </div>
            <div>
              <dt>Yazılım Orijinalliği &amp; FOTA</dt>
              <dd
                className={
                  !report.security.isOfficialRom ||
                  report.software.fotaStatus === 'higher_binary_downgrade_locked' ||
                  report.software.fotaStatus === 'unofficial_or_csc_mismatch'
                    ? 'r-bad'
                    : 'r-good'
                }
              >
                {!report.security.isOfficialRom
                  ? 'Özel / Test Yazılımı'
                  : report.software.fotaStatus === 'up_to_date'
                  ? 'En Güncel Resmi Samsung Yazılımı'
                  : report.software.fotaStatus === 'official_outdated'
                  ? `Resmi Yazılım (Yeni OTA: ${report.software.fotaLatestPda || 'Mevcut'})`
                  : report.software.fotaStatus === 'higher_binary_downgrade_locked'
                  ? `Geri Dönülemez Binary Bit (${report.software.binaryBit || '?'})`
                  : report.software.fotaStatus === 'unofficial_or_csc_mismatch'
                  ? 'Resmi OTA Listesinde Yok (CSC Uyumsuz)'
                  : 'Resmi Samsung Yazılımı'}
              </dd>
            </div>
            <div>
              <dt>Sistem Sürümü &amp; 2026 Desteği</dt>
              <dd>
                {report.software.oneUiVersion} • {report.software.androidVersion}
                {report.software.updateSupportLabel ? ` • ${report.software.updateSupportLabel}` : ''}
              </dd>
            </div>
            {report.stability && (
              <div>
                <dt>Sistem Kararlılığı (DropBox)</dt>
                <dd
                  className={
                    report.findings.some((f) => f.id === 'system-instability-crashes') ? 'r-bad' : 'r-good'
                  }
                >
                  {report.findings.some((f) => f.id === 'system-instability-crashes')
                    ? `Çökme Kaydı Var (LAST_KMSG: ${report.stability.dropboxLastKmsgCount})`
                    : 'Son sıfırlamadan beri çökme kaydı yok'}
                  {report.stability.bootCount !== null
                    ? ` • Açılış (sıfırlamadan beri): ${report.stability.bootCount}`
                    : ''}
                </dd>
              </div>
            )}
            {(report.privacyAudit || (apkTelemetry && typeof apkTelemetry.userCaCertCount === 'number')) && (
              <div>
                <dt>Gizlilik, Casus Yazılım &amp; CA</dt>
                <dd
                  className={
                    (report.privacyAudit?.stalkerwareMatches.length ?? 0) > 0 ||
                    (apkTelemetry?.userCaCertCount ?? 0) > 0 ||
                    report.findings.some(
                      (f) => f.id === 'privacy-suspicious-access' || f.id === 'samsung-find-remote-unlock'
                    )
                      ? 'r-bad'
                      : 'r-good'
                  }
                >
                  {(report.privacyAudit?.stalkerwareMatches.length ?? 0) > 0
                    ? `CASUS YAZILIM TESPİTİ (${report.privacyAudit!.stalkerwareMatches.length})`
                    : (apkTelemetry?.userCaCertCount ?? 0) > 0
                    ? `${apkTelemetry!.userCaCertCount} Kullanıcı CA Sertifikası Kurulu!`
                    : report.findings.some((f) => f.id === 'privacy-suspicious-access')
                    ? 'Şüpheli Erişim / Yönetici / VPN Mevcut'
                    : 'Casus yazılım ve kullanıcı CA sertifikası yok'}
                  {apkTelemetry?.widevineLevel ? ` • Widevine ${apkTelemetry.widevineLevel}` : ''}
                </dd>
              </div>
            )}
          </dl>
        </section>

        <section className="report-box">
          <h3>3. Batarya ve Depolama Durumu</h3>
          <dl className="report-dl">
            <div>
              <dt>Pil Sağlığı</dt>
              <dd
                className={
                  report.battery.fakeBatteryFlag ||
                  report.battery.androidHealthCode === 4 ||
                  (report.battery.healthPercent !== null && report.battery.healthPercent < 80)
                    ? 'r-bad'
                    : ''
                }
              >
                <strong>
                  {report.battery.healthPercent !== null
                    ? `%${report.battery.healthPercent} (${report.battery.healthStatusLabel})`
                    : report.battery.healthStatusLabel}
                </strong>
              </dd>
            </div>
            <div>
              <dt>Toplam Şarj Döngüsü</dt>
              <dd>
                {report.battery.cycleCount !== null
                  ? `${report.battery.cycleCount} / ${report.battery.ratedCycles ?? 1000} Döngü${
                      report.battery.cycleCountIsEstimatedRaw ? ' (Tahmini ham sayaç)' : ''
                    }`
                  : 'Cihaz Tarafından Bildirilmedi'}
              </dd>
            </div>
            {(report.battery.firstUseDateLabel || report.battery.calibrationDateLabel) && (
              <div>
                <dt>Pil İlk Kullanım / Kalibrasyon</dt>
                <dd>
                  {report.battery.firstUseDateLabel || report.battery.calibrationDateLabel}
                  {report.battery.maxTempHistoryCelsius !== null &&
                  report.battery.maxTempHistoryCelsius !== undefined
                    ? ` • Maks. Sıcaklık: ${report.battery.maxTempHistoryCelsius.toFixed(1)} °C`
                    : ''}
                </dd>
              </div>
            )}
            {report.connectivity && (
              <div>
                <dt>USB Hızı &amp; Sıvı / LDI Notu</dt>
                <dd className={report.connectivity.usbMoistureDetected ? 'r-bad' : ''}>
                  {report.connectivity.usbConnectionSpeed === 'usb3'
                    ? 'USB 3.x (SuperSpeed)'
                    : report.connectivity.usbConnectionSpeed === 'usb2'
                    ? 'USB 2.0'
                    : 'Standart USB'}
                  {report.connectivity.usbMoistureDetected
                    ? ' • AKTİF NEM ALGILANDI!'
                    : ' • Aktif nem yok (SIM tepsisi LDI etiketi gözle kontrol edilmelidir)'}
                </dd>
              </div>
            )}
            <div>
              <dt>Anlık Şarj / Sıcaklık / Voltaj</dt>
              <dd
                className={
                  report.battery.temperatureCelsius !== null &&
                  (report.battery.temperatureCelsius >= 41 || report.battery.temperatureCelsius <= 5)
                    ? 'r-bad'
                    : ''
                }
              >
                %{report.battery.currentLevelPercent} •{' '}
                {report.battery.temperatureCelsius !== null
                  ? `${report.battery.temperatureCelsius.toFixed(1)} °C`
                  : 'Okunamadı'}
                {report.battery.voltageMv ? ` • ${(report.battery.voltageMv / 1000).toFixed(2)}V` : ''}
              </dd>
            </div>
            <div>
              <dt>Depolama Alanı</dt>
              <dd className={report.storage.readFailed ? 'r-muted' : ''}>
                {report.storage.readFailed
                  ? 'Okunamadı'
                  : `${report.storage.marketingCapacityGb} GB (${report.storage.usedGb} GB Dolu / %${report.storage.usedPercent})`}
              </dd>
            </div>
          </dl>
        </section>

        <section className="report-box">
          <h3>4. Ekran ve Donanım Orijinalliği</h3>
          <dl className="report-dl">
            <div>
              <dt>Panel &amp; Çözünürlük</dt>
              <dd className={dh.resolutionDowngradeSuspected ? 'r-bad' : ''}>
                {dh.expectedPanelType} ({dh.resolution})
              </dd>
            </div>
            <div>
              <dt>Yenileme Hızı (Hz)</dt>
              <dd
                className={
                  dh.hzMismatch
                    ? 'r-bad'
                    : dh.reportedMaxHz !== null &&
                      dh.expectedMaxHz !== null &&
                      dh.expectedMaxHz >= 90 &&
                      dh.reportedMaxHz >= dh.expectedMaxHz
                    ? 'r-good'
                    : 'r-muted'
                }
              >
                {dh.reportedMaxHz ? `${dh.reportedMaxHz} Hz` : 'Okunamadı'}
                {dh.expectedMaxHz ? ` / Fabrika ${dh.expectedMaxHz} Hz` : ''}
              </dd>
            </div>
            <div>
              <dt>Parmak İzi (EFS Eşleşmesi)</dt>
              <dd
                className={
                  dh.fpUidMatched === false || dh.fpCalibrationOk === false
                    ? 'r-bad'
                    : dh.fpUidMatched === true
                    ? 'r-good'
                    : 'r-muted'
                }
              >
                {dh.fpUidMatched === true && dh.fpCalibrationOk !== false
                  ? `Orijinal Eşleşti (${dh.fpSensorModel || 'FOD'})`
                  : dh.fpUidMatched === false
                  ? 'UID Uyuşmazlığı (Değişmiş!)'
                  : dh.fpCalibrationOk === false
                  ? 'Kalibrasyon Hatası!'
                  : dh.hasUnderDisplayFpExpected
                  ? 'Otomatik Okunamadı (Elden Test Edin)'
                  : 'Standart / Kapasitif'}
              </dd>
            </div>
            <div>
              <dt>Dokunmatik Çipi &amp; Kamera</dt>
              <dd>
                {dh.touchIcVendor || dh.kernelTouchControllerName || 'Standart IC'}
                {dh.kernelMaxTouchSlots ? ` (${dh.kernelMaxTouchSlots} parmak)` : ''} •{' '}
                {dh.activeCameraCount !== null ? `${dh.activeCameraCount} Kamera` : '-'}
                {dh.gpuGlesLine ? ` • ${dh.gpuGlesLine}` : ''}
              </dd>
            </div>
            {apkTelemetry && (
              <>
                <div>
                  <dt>APK Ekran &amp; Çoklu Dokunuş</dt>
                  <dd
                    className={
                      apkTelemetry.touchPass === false
                        ? 'r-bad'
                        : apkTelemetry.touchGridPassed && apkTelemetry.maxTouchPoints >= 5
                        ? 'r-good'
                        : ''
                    }
                  >
                    {apkTelemetry.physicalInches}&quot; ({apkTelemetry.xdpi}×{apkTelemetry.ydpi}{' '}
                    DPI) • {apkTelemetry.maxTouchPoints} Parmak • %{apkTelemetry.edgeCoveragePercent}{' '}
                    Izgara
                  </dd>
                </div>
                <div>
                  <dt>APK Sensör / Mikrofon / OIS</dt>
                  <dd>
                    Yakınlık: {apkTelemetry.proximityPassed ? 'Sağlam' : '-'} • Mikrofon:{' '}
                    {apkTelemetry.micPassed ? `${apkTelemetry.maxMicDb} dB` : '-'} • OIS:{' '}
                    {apkTelemetry.hasHardwareOis ? 'Var' : 'Yok'}
                  </dd>
                </div>
                {(apkTelemetry.socModel || apkTelemetry.totalRamMb) && (
                  <div>
                    <dt>SoC / GPU / RAM / NFC</dt>
                    <dd>
                      {apkTelemetry.socModel || '-'} • {apkTelemetry.gpuRenderer || '-'} •{' '}
                      {apkTelemetry.totalRamMb
                        ? `${(apkTelemetry.totalRamMb / 1024).toFixed(1)} GB`
                        : '-'}{' '}
                      • NFC: {apkTelemetry.hasNfc ? 'Var' : 'Yok'}
                    </dd>
                  </div>
                )}
                {apkTelemetry.autoStressCompleted && (
                  <div>
                    <dt>Otomatik Stres Testi (v3.0)</dt>
                    <dd
                      className={
                        apkTelemetry.storageIntegrityOk === false ||
                        apkTelemetry.ramIntegrityOk === false ||
                        apkTelemetry.cameraLiveOpenPassed === false ||
                        (apkTelemetry.stressVoltSagMv ?? 0) >= 280
                          ? 'r-bad'
                          : 'r-good'
                      }
                    >
                      Kısma: %{apkTelemetry.cpuThrottlePercent ?? 0} • Voltaj Δ
                      {apkTelemetry.stressVoltSagMv ?? 0} mV • UFS{' '}
                      {apkTelemetry.storageWriteMbps ?? '-'}/{apkTelemetry.storageReadMbps ?? '-'}{' '}
                      MB/s
                      {(apkTelemetry.storageRand4kIops ?? 0) > 0
                        ? ` (4KB: ${apkTelemetry.storageRand4kIops} IOPS)`
                        : ''}{' '}
                      • Kamera:{apkTelemetry.cameraLiveOpenPassed ? 'OK' : 'HATA'}
                      {(apkTelemetry.physicalCameraTotalCount ?? 0) > 0
                        ? ` (${apkTelemetry.physicalCameraOpenedCount ?? 0}/${apkTelemetry.physicalCameraTotalCount} lens)`
                        : ''}{' '}
                      • Akustik:{apkTelemetry.acousticLoopbackPassed ? 'OK' : 'Uyarı'}
                      {typeof apkTelemetry.speakerThdPercent === 'number' &&
                      apkTelemetry.speakerThdPercent >= 0
                        ? ` (THD %${apkTelemetry.speakerThdPercent.toFixed(1)})`
                        : ''}
                    </dd>
                  </div>
                )}
                {(apkTelemetry.oledCurrentMeasured ||
                  apkTelemetry.gnssPermissionGranted ||
                  apkTelemetry.nfcTagDetected ||
                  apkTelemetry.hasMagnetometer ||
                  apkTelemetry.hasHingeSensor ||
                  apkTelemetry.wirelessChargingDetected) && (
                  <div>
                    <dt>Derin Ölçümler (OLED / GPS / NFC / Pusula)</dt>
                    <dd>
                      {[
                        apkTelemetry.oledCurrentMeasured
                          ? `OLED Δ+${apkTelemetry.oledDeltaCurrentMa ?? 0} mA`
                          : null,
                        apkTelemetry.gnssPermissionGranted
                          ? `GPS: ${apkTelemetry.gnssVisibleSatellites ?? 0} uydu`
                          : null,
                        apkTelemetry.nfcTagDetected ? 'NFC Kart ✓' : null,
                        apkTelemetry.hasMagnetometer && typeof apkTelemetry.magneticFieldUt === 'number'
                          ? `Pusula: ${apkTelemetry.magneticFieldUt} µT`
                          : null,
                        apkTelemetry.hasHingeSensor && typeof apkTelemetry.hingeAngleDeg === 'number'
                          ? `Menteşe: ${apkTelemetry.hingeAngleDeg}° (${apkTelemetry.displayCount ?? 1} ekran)`
                          : null,
                        apkTelemetry.wirelessChargingDetected ? 'Qi Şarj ✓' : null,
                      ]
                        .filter(Boolean)
                        .join(' • ')}
                    </dd>
                  </div>
                )}
              </>
            )}
          </dl>
        </section>
      </div>

      {/* Smart Risk Findings */}
      <section className="report-box report-full-box">
        <h3>5. Akıllı Ekspertiz Yorumları ve Uyarılar</h3>
        <ul className="report-findings-list">
          {report.findings.map((f) => (
            <li key={f.id} className={`report-finding-item rf-${f.severity}`}>
              <strong>{f.title}:</strong> <span>{f.description}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* Physical Checklist Results */}
      {(checkedPhysical.length > 0 || expertNote.trim().length > 0) && (
        <section className="report-box report-full-box">
          <h3>6. Fiziksel Muayene ve Zorlamalı Test Sonuçları</h3>
          {checkedPhysical.length > 0 && (
            <div className="report-checklist-grid">
              {physicalChecks.map((item) => (
                <div key={item.id} className="report-check-cell">
                  <span>{item.label}</span>
                  <strong
                    className={
                      item.status === 'pass'
                        ? 'r-good'
                        : item.status === 'fail'
                        ? 'r-bad'
                        : 'r-muted'
                    }
                  >
                    {item.status === 'pass'
                      ? 'SAĞLAM'
                      : item.status === 'fail'
                      ? 'KUSURLU'
                      : 'Kontrol Edilmedi'}
                  </strong>
                </div>
              ))}
            </div>
          )}
          {expertNote.trim().length > 0 && (
            <div className="report-note-box">
              <strong>Ekspertiz Notu:</strong> {expertNote.trim()}
            </div>
          )}
        </section>
      )}

      {/* YÜBİS / TS 13906 Corporate Compliance Section (TASK-018) */}
      {templateMode === 'yubis' && (
        <section className="report-box report-full-box">
          <h3>7. 1 Ağustos 2026 YÜBİS / TS 13906 Kurumsal Uyumluluk &amp; KVKK (6698) Beyanı</h3>
          <dl className="report-dl">
            <div>
              <dt>e-Devlet Beyaz Liste / IMEI Teyidi</dt>
              <dd className={yubisData?.edevletWhitelistChecked ? 'r-good' : 'r-muted'}>
                {yubisData?.edevletWhitelistChecked ? 'Doğrulandı ✓' : 'İşaretlenmedi'}
              </dd>
            </div>
            <div>
              <dt>Son 1 Yıl Şebeke Kullanım Trafiği</dt>
              <dd className={yubisData?.oneYearNetworkTrafficChecked ? 'r-good' : 'r-muted'}>
                {yubisData?.oneYearNetworkTrafficChecked ? 'Teyit Edildi ✓' : 'İşaretlenmedi'}
              </dd>
            </div>
            <div>
              <dt>Aktif SIM Kart ile Test Çağrısı</dt>
              <dd className={yubisData?.activeSimCallTested ? 'r-good' : 'r-muted'}>
                {yubisData?.activeSimCallTested ? 'Başarılı ✓' : 'İşaretlenmedi'}
              </dd>
            </div>
            <div>
              <dt>CTIA V5.1 Kozmetik Sınıf &amp; LDI</dt>
              <dd>
                {cosmeticAssessment
                  ? `${cosmeticAssessment.gradeSummary} (LDI: ${
                      cosmeticAssessment.simTrayLdi === 'pink_red_triggered'
                        ? 'Tetiklenmiş!'
                        : cosmeticAssessment.simTrayLdi === 'white_dry'
                        ? 'Beyaz/Kuru'
                        : 'Bakılmadı'
                    })`
                  : 'Standart'}
              </dd>
            </div>
            <div>
              <dt>Değişen / Yenilenen Parça Beyanı</dt>
              <dd>{yubisData?.replacedPartsDeclaration?.trim() || 'Değişen parça bildirilmedi'}</dd>
            </div>
            <div>
              <dt>KVKK (6698 Sayılı Kanun) Beyanı</dt>
              <dd className={yubisData?.kvkk6698Accepted ? 'r-good' : 'r-muted'}>
                {yubisData?.kvkk6698Accepted
                  ? '6698 sayılı KVKK kapsamında önceki kullanıcı verilerinin silindiği ve kişisel veri aktarılmadığı beyan edilmiştir ✓'
                  : 'KVKK 6698 onayı bekleniyor'}
              </dd>
            </div>
          </dl>
        </section>
      )}

      <footer className="report-footer">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
          <p style={{ margin: 0 }}>
            Bu rapor SamCheck Masaüstü Ekspertiz Yazılımı tarafından cihazın anlık sistem kayıtları
            okunarak çevrimdışı oluşturulmuştur. Alım-satım öncesinde cihazda <strong>*#06#</strong> tuşlayarak
            görünen IMEI numarasını <strong>turkiye.gov.tr/imei-sorgulama</strong> adresinden
            doğrulamanız önerilir.
            <br />
            <strong>Çevrimdışı Bütünlük Özeti (SHA-256):</strong>{' '}
            <span className="mono">{qr.shortHash}</span>
          </p>
          <div style={{ textAlign: 'center', flexShrink: 0 }}>
            <svg
              width={76}
              height={76}
              viewBox={qr.svg.viewBox}
              role="img"
              aria-label={`Çevrimdışı QR Doğrulama Kodu ${qr.shortHash}`}
              style={{ background: '#fff', border: '1px solid #cbd5e1', borderRadius: 4, display: 'block' }}
            >
              <rect width="100%" height="100%" fill="#ffffff" />
              <path d={qr.svg.pathD} fill="#0f172a" />
            </svg>
            <span className="mono" style={{ fontSize: 9, color: '#475569' }}>{qr.shortHash}</span>
          </div>
        </div>
        <div className="report-signatures">
          <div>Satıcı / Teslim Eden İmza</div>
          <div>Alıcı / Kontrol Eden İmza</div>
        </div>
      </footer>
    </article>
  );
});
