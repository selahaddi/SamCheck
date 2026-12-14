import React from 'react';
import {
  CompanionApkTelemetry,
  DeviceInspectionReport,
  PhysicalCheckItem,
} from '../shared/types';

interface ReportSheetProps {
  report: DeviceInspectionReport;
  physicalChecks: PhysicalCheckItem[];
  expertNote: string;
  apkTelemetry?: CompanionApkTelemetry | null;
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

export const ReportSheet: React.FC<ReportSheetProps> = ({
  report,
  physicalChecks,
  expertNote,
  apkTelemetry,
}) => {
  const checkedPhysical = physicalChecks.filter((item) => item.status !== 'unchecked');
  const dh = report.displayHardware;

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
            <h1>SAMCHECK CİHAZ EKSPERTİZ RAPORU</h1>
            <p>Samsung İkinci El Yazılım, Ekran Orijinalliği, Menşei ve Batarya Analiz Belgesi</p>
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
            <div>
              <dt>Menşei Durumu</dt>
              <dd>
                <strong>{report.identity.originBadgeText}</strong> ({report.identity.cscCountryLabel})
              </dd>
            </div>
          </dl>
        </section>

        <section className="report-box">
          <h3>2. Güvenlik ve Müdahale Kontrolü</h3>
          <dl className="report-dl">
            <div>
              <dt>Knox Güvenlik Sayacı</dt>
              <dd className={report.security.knoxTripped ? 'r-bad' : 'r-good'}>
                {report.security.knoxTripped === true
                  ? 'BOZULMUŞ / MÜDAHALELİ (0x1)'
                  : report.security.knoxTripped === false
                  ? 'ORİJİNAL / MÜDAHALESİZ (0x0)'
                  : 'Okunamadı'}
              </dd>
            </div>
            <div>
              <dt>Önyükleyici (Bootloader)</dt>
              <dd className={report.security.bootloaderLocked === false ? 'r-bad' : 'r-good'}>
                {report.security.bootloaderLocked === false
                  ? 'AÇIK (Kilidi Kaldırılmış)'
                  : report.security.bootloaderLocked === true
                  ? 'KİLİTLİ (Fabrika Güvenliğinde)'
                  : 'Doğrulanamadı'}
              </dd>
            </div>
            <div>
              <dt>Root (Yetkisiz Erişim)</dt>
              <dd className={report.security.isRooted ? 'r-bad' : 'r-good'}>
                {report.security.isRooted ? 'TESPİT EDİLDİ (Riskli)' : 'YOK (Temiz)'}
              </dd>
            </div>
            <div>
              <dt>Yazılım Orijinalliği</dt>
              <dd className={!report.security.isOfficialRom ? 'r-bad' : 'r-good'}>
                {report.security.isOfficialRom ? 'Resmi Samsung Yazılımı' : 'Özel / Test Yazılımı'}
              </dd>
            </div>
            <div>
              <dt>Sistem Sürümü</dt>
              <dd>
                {report.software.oneUiVersion} • {report.software.androidVersion}
              </dd>
            </div>
          </dl>
        </section>

        <section className="report-box">
          <h3>3. Batarya ve Depolama Durumu</h3>
          <dl className="report-dl">
            <div>
              <dt>Pil Sağlığı</dt>
              <dd>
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
                  ? `${report.battery.cycleCount} Kez Şarj Edilmiş`
                  : 'Cihaz Tarafından Bildirilmedi'}
              </dd>
            </div>
            {report.battery.calibrationDateLabel && (
              <div>
                <dt>Batarya Kalibrasyon Tarihi</dt>
                <dd>{report.battery.calibrationDateLabel}</dd>
              </div>
            )}
            <div>
              <dt>Anlık Şarj / Sıcaklık</dt>
              <dd>
                %{report.battery.currentLevelPercent} •{' '}
                {report.battery.temperatureCelsius.toFixed(1)} °C
              </dd>
            </div>
            <div>
              <dt>Depolama Alanı</dt>
              <dd>
                {report.storage.marketingCapacityGb} GB ({report.storage.usedGb} GB Dolu / %
                {report.storage.usedPercent})
              </dd>
            </div>
          </dl>
        </section>

        <section className="report-box">
          <h3>4. Ekran ve Donanım Orijinalliği</h3>
          <dl className="report-dl">
            <div>
              <dt>Panel &amp; Çözünürlük</dt>
              <dd>
                {dh.expectedPanelType} ({dh.resolution})
              </dd>
            </div>
            <div>
              <dt>Yenileme Hızı (Hz)</dt>
              <dd className={dh.hzMismatch ? 'r-bad' : 'r-good'}>
                {dh.reportedMaxHz ? `${dh.reportedMaxHz} Hz` : '-'}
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
                    : ''
                }
              >
                {dh.fpUidMatched === true && dh.fpCalibrationOk !== false
                  ? `Orijinal Eşleşti (${dh.fpSensorModel || 'FOD'})`
                  : dh.fpUidMatched === false
                  ? 'UID Uyuşmazlığı (Değişmiş!)'
                  : dh.fpCalibrationOk === false
                  ? 'Kalibrasyon Hatası!'
                  : 'Standart / Kapasitif'}
              </dd>
            </div>
            <div>
              <dt>Dokunmatik Çipi &amp; Kamera</dt>
              <dd>
                {dh.touchIcVendor || 'Standart IC'} •{' '}
                {dh.activeCameraCount !== null ? `${dh.activeCameraCount} Kamera` : '-'}
              </dd>
            </div>
            {apkTelemetry && (
              <>
                <div>
                  <dt>APK Ekran &amp; Çoklu Dokunuş</dt>
                  <dd className="r-good">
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

      <footer className="report-footer">
        <p>
          Bu rapor SamCheck Masaüstü Ekspertiz Yazılımı tarafından cihazın anlık sistem kayıtları
          okunarak oluşturulmuştur. Alım-satım öncesinde cihazda <strong>*#06#</strong> tuşlayarak
          görünen IMEI numarasını <strong>turkiye.gov.tr/imei-sorgulama</strong> adresinden
          doğrulamanız önerilir.
        </p>
        <div className="report-signatures">
          <div>Satıcı / Teslim Eden İmza</div>
          <div>Alıcı / Kontrol Eden İmza</div>
        </div>
      </footer>
    </article>
  );
};
