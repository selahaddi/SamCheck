import React, { useId, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Download,
  ExternalLink,
  PackageSearch,
  Power,
  ShieldAlert,
  Smartphone,
  Terminal,
  Wrench,
} from 'lucide-react';
import {
  BtkVerificationStatus,
  DeviceInspectionReport,
  PackageScanResult,
  ToolboxActionType,
} from '../shared/types';
import { BTK_STATUS_LABELS } from '../shared/riskEngine';
import { validateImeiLuhn } from '../shared/samsungDatabase';
import {
  capturePhoneScreenshot,
  openExternalLink,
  openIntegratedEdevletWindow,
  savePhoneScreenshot,
  triggerForcedHardwareTest,
  triggerToolboxAction,
} from '../lib/bridge';
import { TURKEY_REGULATIONS_2026 } from '../shared/turkeyRegulations';
import { evaluatePostWipeVerification, evaluatePreWipeReadiness } from '../shared/dataWipeCert';

interface ToolboxViewProps {
  report: DeviceInspectionReport;
  imei1: string;
  imei2: string;
  btkStatus: BtkVerificationStatus;
  onUpdateImei1: (val: string) => void;
  onUpdateImei2: (val: string) => void;
  onUpdateBtkStatus: (status: BtkVerificationStatus) => void;
  /** Installed-app scan result, kept in App so it feeds the score and the PDF report. */
  pkgResult: PackageScanResult | null;
  pkgBusy: boolean;
  onScanPackages: () => void;
  /** Archived (history) report: show data but never write to the live inspection. */
  readOnly?: boolean;
  /** Opens the PDF report dialog pre-selected on the NIST SP 800-88 Data Wipe Certificate */
  onOpenWipeCertificate?: () => void;
}

export const ToolboxView: React.FC<ToolboxViewProps> = ({
  report,
  imei1,
  imei2,
  btkStatus,
  onUpdateImei1,
  onUpdateImei2,
  onUpdateBtkStatus,
  pkgResult,
  pkgBusy,
  onScanPackages,
  readOnly = false,
  onOpenWipeCertificate,
}) => {
  const actionsLocked = report.isDemo || readOnly;
  const imei1Id = useId();
  const imei2Id = useId();
  const [imei1Blurred, setImei1Blurred] = useState(false);
  const [edevletFeedback, setEdevletFeedback] = useState<string | null>(null);

  const [screenshotUrl, setScreenshotUrl] = useState<string | null>(null);
  const [screenshotBusy, setScreenshotBusy] = useState(false);
  const [screenshotMsg, setScreenshotMsg] = useState<string | null>(null);


  const [toolBusy, setToolBusy] = useState<string | null>(null);
  const [toolMsg, setToolMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pendingReboot, setPendingReboot] = useState<ToolboxActionType | null>(null);

  const imei1Check = validateImeiLuhn(imei1);
  const showImei1Err = imei1Blurred && imei1.trim().length > 0 && !imei1Check.valid;

  const handleOpenEdevlet = async (targetImei: string) => {
    const res = await openIntegratedEdevletWindow(targetImei);
    if (res.copiedImei) {
      setEdevletFeedback(
        `Resmi e-Devlet penceresi açıldı ve ${res.copiedImei} panoya kopyalandı! Açılan pencerede Ctrl+V yapıp güvenlik kodunu girerek sorgulayın, ardından aşağıdan sonucu seçin.`
      );
    } else {
      setEdevletFeedback(
        'Resmi e-Devlet IMEI sorgulama penceresi açıldı. Telefondan *#06# ile gördüğünüz 15 haneli IMEI numarasını girip sorguladıktan sonra sonucu aşağıdan işaretleyin.'
      );
    }
  };

  const handleCaptureScreenshot = async () => {
    setScreenshotBusy(true);
    setScreenshotMsg(null);
    const res = await capturePhoneScreenshot();
    setScreenshotBusy(false);
    if (res.ok && res.dataUrl) {
      setScreenshotUrl(res.dataUrl);
      setScreenshotMsg('Canlı ekran görüntüsü başarıyla alındı.');
    } else {
      setScreenshotMsg(res.error || 'Ekran görüntüsü alınamadı.');
    }
  };

  const handleSaveScreenshot = async () => {
    if (!screenshotUrl) return;
    const slug = report.identity.modelCode.replace(/[^a-zA-Z0-9-]/g, '');
    const res = await savePhoneScreenshot(
      screenshotUrl,
      `SamCheck-Ekran-${slug}-${new Date().toISOString().slice(0, 10)}.png`
    );
    if (res.saved && res.filePath) {
      setScreenshotMsg(`Kaydedildi: ${res.filePath}`);
    } else if (res.error) {
      setScreenshotMsg(`Hata: ${res.error}`);
    }
  };


  const handleQuickAction = async (
    key: string,
    fn: () => Promise<{ ok: boolean; message: string }>
  ) => {
    setToolBusy(key);
    setToolMsg(null);
    const res = await fn();
    setToolMsg({ ok: res.ok, text: res.message });
    setToolBusy(null);
  };

  const btkOptions: Array<{
    value: BtkVerificationStatus;
    label: string;
    tone: string;
  }> = [
    { value: 'registered_tr', label: 'Kayıtlı (Resmi İthalat TR)', tone: 'btk-good' },
    { value: 'registered_passport', label: 'Pasaport / Yolcu Kayıtlı', tone: 'btk-warn' },
    { value: 'unregistered', label: 'Kayıt Dışı / Süreli', tone: 'btk-warn' },
    { value: 'cloned_or_blacklisted', label: 'Klonlanmış / Çalıntı / İptal', tone: 'btk-bad' },
    { value: 'unchecked', label: 'Henüz Sorgulanmadı', tone: 'btk-muted' },
  ];

  return (
    <div className="pro-section-stack">
      {/* 1. Integrated Official e-Devlet BTK IMEI Center */}
      <section className="card">
        <div className="card-header">
          <div className="card-title-group">
            <div className="card-icon icon-blue">
              <ExternalLink size={20} />
            </div>
            <div>
              <h2>e-Devlet IMEI sorgusu</h2>
              <p className="card-subtitle">
                IMEI otomatik doldurulur; doğrulama kodunu girip Sorgula'ya basmanız yeterli. Sonuç
                okunur ve aşağıda seçilir — yanlışsa elle değiştirebilirsiniz.
              </p>
            </div>
          </div>
          <span
            className={`status-pill ${
              btkStatus === 'registered_tr'
                ? 'pill-green'
                : btkStatus === 'cloned_or_blacklisted'
                ? 'pill-red'
                : btkStatus === 'unchecked'
                ? 'pill-muted'
                : 'pill-amber'
            }`}
          >
            {BTK_STATUS_LABELS[btkStatus]}
          </span>
        </div>

        <div className="imei-inputs-grid">
          <div className="imei-field">
            <label htmlFor={imei1Id}>IMEI 1 (15 Rakam — *#06#)</label>
            <div className="inline-input-action">
              <input
                id={imei1Id}
                type="text"
                inputMode="numeric"
                maxLength={15}
                pattern="[0-9]{15}"
                placeholder="35xxxxxxxxxxxxx"
                value={imei1}
                aria-invalid={showImei1Err ? 'true' : 'false'}
                className={`imei-input ${
                  showImei1Err
                    ? 'imei-invalid'
                    : imei1.length === 15 && imei1Check.valid
                    ? 'imei-valid'
                    : ''
                }`}
                readOnly={readOnly}
                onChange={(e) => onUpdateImei1(e.target.value.replace(/\D/g, '').slice(0, 15))}
                onBlur={() => setImei1Blurred(true)}
              />
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => handleOpenEdevlet(imei1)}
              >
                <ExternalLink size={14} />
                <span>e-Devlet&apos;te Sorgula</span>
              </button>
            </div>
            {showImei1Err && <span className="imei-error-text">{imei1Check.reason}</span>}
          </div>

          <div className="imei-field">
            <label htmlFor={imei2Id}>IMEI 2 (Çift SIM / eSIM — İsteğe bağlı)</label>
            <div className="inline-input-action">
              <input
                id={imei2Id}
                type="text"
                inputMode="numeric"
                maxLength={15}
                pattern="[0-9]{15}"
                placeholder="İkinci IMEI varsa girin"
                value={imei2}
                className="imei-input"
                readOnly={readOnly}
                onChange={(e) => onUpdateImei2(e.target.value.replace(/\D/g, '').slice(0, 15))}
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={actionsLocked}
                onClick={() =>
                  handleQuickAction('imei-dial', () =>
                    triggerForcedHardwareTest('open_imei_dialer')
                  )
                }
              >
                <Smartphone size={14} />
                <span>*#06# Aç</span>
              </button>
            </div>
          </div>
        </div>

        {edevletFeedback && <div className="forced-feedback fb-ok top-gap">{edevletFeedback}</div>}

        <div className="btk-selector-block">
          <span className="btk-selector-label">
            Sorgu sonucu (rapora ve puana işlenir — 2026 IMEI harcı:{' '}
            <strong>{TURKEY_REGULATIONS_2026.imeiRegistrationFeeFormatted}</strong>, pasaport kaydında{' '}
            <strong>{TURKEY_REGULATIONS_2026.passportSimLockCalendarYears} takvim yılı</strong> tek kimlik hat kilidi):
          </span>
          <div className="btk-pills-row">
            {btkOptions.map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={`btk-pill ${opt.tone} ${btkStatus === opt.value ? 'active' : ''}`}
                disabled={readOnly}
                onClick={() => onUpdateBtkStatus(opt.value)}
              >
                {opt.label}
              </button>
            ))}
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => void openExternalLink(TURKEY_REGULATIONS_2026.samsungTurkeyWarrantyUrl)}
              title="Resmi Samsung Türkiye Garanti Sorgulama sayfasını tarayıcıda açar"
            >
              <ExternalLink size={14} />
              <span>Samsung Türkiye Garanti Sorgula</span>
            </button>
          </div>
        </div>
      </section>

      <div className="cards-grid-2x2">
        {/* 2. Live Screenshot Tool */}
        <section className="card">
          <div className="card-header">
            <div className="card-title-group">
              <div className="card-icon icon-purple">
                <Camera size={20} />
              </div>
              <div>
                <h2>Canlı Telefon Ekran Görüntüsü</h2>
                <p className="card-subtitle">
                  Telefon ekranını (örn. *#06# veya Ayarlar) kanıt olarak PNG kaydedin
                </p>
              </div>
            </div>
          </div>

          <div className="toolbox-btn-row">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={actionsLocked || screenshotBusy}
              onClick={handleCaptureScreenshot}
            >
              <Camera size={15} />
              <span>{screenshotBusy ? 'Alınıyor...' : 'Ekran Görüntüsü Al'}</span>
            </button>
            {screenshotUrl && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleSaveScreenshot}
              >
                <Download size={15} />
                <span>PNG Olarak Kaydet</span>
              </button>
            )}
          </div>

          {screenshotMsg && <div className="forced-feedback fb-ok top-gap">{screenshotMsg}</div>}

          {screenshotUrl && (
            <div className="screenshot-preview-box">
              <img src={screenshotUrl} alt="Telefondan alınan canlı ekran görüntüsü" />
            </div>
          )}
        </section>

        {/* 3. Suspicious & Installed Packages Scanner */}
        <section className="card">
          <div className="card-header">
            <div className="card-title-group">
              <div className="card-icon icon-green">
                <PackageSearch size={20} />
              </div>
              <div>
                <h2>Gizli Root / Yama Uygulaması Tarayıcı</h2>
                <p className="card-subtitle">
                  Kurulu 3. parti uygulamalarda Magisk, KernelSU, LSPosed, Fake GPS tarar
                </p>
              </div>
            </div>
          </div>

          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={actionsLocked || pkgBusy}
            onClick={onScanPackages}
          >
            <PackageSearch size={15} />
            <span>{pkgBusy ? 'Taranıyor...' : 'Kurulu Uygulamaları Tara'}</span>
          </button>

          {pkgResult && (
            <div className="pkg-result-area">
              {!pkgResult.ok ? (
                <div className="forced-feedback fb-warn">{pkgResult.error}</div>
              ) : (
                <>
                  <div
                    className={`forced-feedback ${
                      pkgResult.suspiciousApps.length > 0 ? 'fb-warn' : 'fb-ok'
                    }`}
                  >
                    {pkgResult.suspiciousApps.length > 0 ? (
                      <>
                        <ShieldAlert size={15} className="inline-icon" />{' '}
                        <strong>
                          {pkgResult.suspiciousApps.length} Şüpheli Uygulama Tespit Edildi!
                        </strong>{' '}
                        (Toplam {pkgResult.totalCount} kullanıcı uygulaması)
                      </>
                    ) : (
                      <>
                        <CheckCircle2 size={15} className="inline-icon" /> Şüpheli root/yama
                        uygulamasına rastlanmadı ({pkgResult.totalCount} uygulama tarandı).
                      </>
                    )}
                  </div>

                  {pkgResult.suspiciousApps.length > 0 && (
                    <ul className="pkg-suspicious-list">
                      {pkgResult.suspiciousApps.map((app) => (
                        <li key={app.packageName}>
                          <strong className="mono">{app.packageName}</strong>
                          <span>{app.suspiciousReason}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {pkgResult.apps.length > 0 && (
                    <details className="pkg-all-details">
                      <summary>Tüm kurulu kullanıcı uygulamalarını gör ({pkgResult.totalCount})</summary>
                      <div className="pkg-chips">
                        {pkgResult.apps.map((a) => (
                          <span key={a.packageName} className="meta-chip mono">
                            {a.packageName}
                          </span>
                        ))}
                      </div>
                    </details>
                  )}
                </>
              )}
            </div>
          )}

          {report.privacyAudit && (
            <div className="pkg-result-area" style={{ marginTop: 12 }}>
              <div
                className={`forced-feedback ${
                  report.privacyAudit.stalkerwareMatches.length > 0 ||
                  report.privacyAudit.suspiciousAccessibilityServices.length > 0 ||
                  report.privacyAudit.suspiciousNotificationListeners.length > 0 ||
                  report.privacyAudit.suspiciousDeviceAdmins.length > 0 ||
                  Boolean(report.privacyAudit.alwaysOnVpnApp) ||
                  report.privacyAudit.wirelessAdbEnabled ||
                  report.privacyAudit.fmmUnlockRecovery === true
                    ? 'fb-warn'
                    : 'fb-ok'
                }`}
              >
                <strong>Otomatik Gizlilik &amp; Casus Yazılım Denetimi:</strong>{' '}
                {report.privacyAudit.stalkerwareMatches.length > 0
                  ? `${report.privacyAudit.stalkerwareMatches.length} bilinen takip/casus yazılım tespit edildi!`
                  : report.privacyAudit.suspiciousAccessibilityServices.length +
                      report.privacyAudit.suspiciousNotificationListeners.length +
                      report.privacyAudit.suspiciousDeviceAdmins.length >
                    0
                  ? `${
                      report.privacyAudit.suspiciousAccessibilityServices.length +
                      report.privacyAudit.suspiciousNotificationListeners.length +
                      report.privacyAudit.suspiciousDeviceAdmins.length
                    } şüpheli erişilebilirlik / bildirim / cihaz yöneticisi izni bulundu.`
                  : 'Şüpheli takip uygulaması veya yetkili erişim iznine rastlanmadı.'}
                {report.privacyAudit.wirelessAdbEnabled ? ' • Kablosuz ADB AÇIK!' : ''}
                {report.privacyAudit.fmmUnlockRecovery === true
                  ? ' • Samsung Find Uzaktan Kilit Açma AÇIK!'
                  : ''}
                {report.privacyAudit.secondaryUsers.length > 0
                  ? ` • ${report.privacyAudit.secondaryUsers.length} ek kullanıcı/iş profili mevcut.`
                  : ''}
                {report.privacyAudit.sideloadedPackages.length > 0
                  ? ` • ${report.privacyAudit.sideloadedPackages.length} mağaza dışı (APK) uygulama.`
                  : ''}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* 4. Samsung Quick Service Codes & Safe Power Modes */}
      <section className="card">
        <div className="card-header">
          <div className="card-title-group">
            <div className="card-icon icon-blue">
              <Wrench size={20} />
            </div>
            <div>
              <h2>Samsung Servis Kodları &amp; Güvenli Güç Modları</h2>
              <p className="card-subtitle">
                Tek tıkla Samsung gizli tanılama menüleri ve onaylı yeniden başlatma araçları
              </p>
            </div>
          </div>
        </div>

        <div className="toolbox-btn-row">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={actionsLocked || toolBusy !== null}
            onClick={() =>
              handleQuickAction('star0', () => triggerForcedHardwareTest('open_factory_dialer'))
            }
          >
            <Terminal size={14} />
            <span>*#0*# Samsung Test Menüsü</span>
          </button>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={actionsLocked || toolBusy !== null}
            onClick={() =>
              handleQuickAction('star1234', () => triggerToolboxAction('open_software_dialer'))
            }
          >
            <Terminal size={14} />
            <span>*#1234# Yazılım (AP/CP/CSC)</span>
          </button>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={actionsLocked || toolBusy !== null}
            onClick={() =>
              handleQuickAction('batset', () => triggerToolboxAction('open_battery_settings'))
            }
          >
            <Smartphone size={14} />
            <span>Pil &amp; Cihaz Bakımı Ayarı</span>
          </button>
        </div>

        <div className="power-tools-row">
          <span className="power-label">
            <Power size={14} /> Güç &amp; Servis Modları (Çift Onaylı):
          </span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={actionsLocked || toolBusy !== null}
            onClick={() => setPendingReboot('reboot_normal')}
          >
            Normal Yeniden Başlat
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={actionsLocked || toolBusy !== null}
            onClick={() => setPendingReboot('reboot_recovery')}
          >
            Recovery (Kurtarma) Modu
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={actionsLocked || toolBusy !== null}
            onClick={() => setPendingReboot('reboot_download')}
          >
            Download (Odin) Modu
          </button>
        </div>

        {pendingReboot && (
          <div className="reboot-confirm-box" role="alert">
            <div>
              <AlertTriangle size={16} className="inline-icon" />{' '}
              <strong>
                {pendingReboot === 'reboot_normal'
                  ? 'Telefonu yeniden başlatmak istediğinize emin misiniz?'
                  : pendingReboot === 'reboot_recovery'
                  ? 'Telefonu Recovery (Kurtarma) modunda açmak istediğinize emin misiniz?'
                  : 'Telefonu Download (Odin) modunda açmak istediğinize emin misiniz?'}
              </strong>
            </div>
            <div className="toolbox-btn-row">
              <button
                type="button"
                className="btn btn-amber btn-sm"
                onClick={async () => {
                  const act = pendingReboot;
                  setPendingReboot(null);
                  await handleQuickAction(act, () => triggerToolboxAction(act));
                }}
              >
                Evet, Uygula
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setPendingReboot(null)}
              >
                Vazgeç
              </button>
            </div>
          </div>
        )}

        {toolMsg && (
          <div className={`forced-feedback ${toolMsg.ok ? 'fb-ok' : 'fb-warn'} top-gap`}>
            {toolMsg.text}
          </div>
        )}
      </section>

      {/* 5. NIST SP 800-88 Rev. 2 / IEEE 2883 Pre-Sale Safe Wipe & Data Wipe Certificate (TASK-019) */}
      {(() => {
        const preWipe = evaluatePreWipeReadiness({
          security: report.security,
          accounts: report.accounts,
          privacyAudit: report.privacyAudit,
        });
        const postWipe = evaluatePostWipeVerification({
          security: report.security,
          accounts: report.accounts,
          privacyAudit: report.privacyAudit,
          stability: report.stability,
          thirdPartyAppCount:
            pkgResult?.ok ? pkgResult.totalCount : report.security.thirdPartyAppCount ?? null,
        });
        return (
          <section className="card">
            <div className="card-header">
              <div className="card-title-group">
                <div className="card-icon icon-purple">
                  <ShieldAlert size={20} />
                </div>
                <div>
                  <h2>Satış Öncesi Güvenli Sıfırlama &amp; Veri Silme Sertifikası (NIST SP 800-88)</h2>
                  <p className="card-subtitle">
                    Google FRP ve Samsung Bul kilitlerini sıfırlama öncesi kontrol eder, sıfırlama sonrası PDF Veri Silme Sertifikası oluşturur
                  </p>
                </div>
              </div>
              <span
                className={`status-pill ${
                  postWipe.verified ? 'pill-green' : preWipe.readyToWipe ? 'pill-blue' : 'pill-red'
                }`}
              >
                {postWipe.verified
                  ? 'Sıfırlama Doğrulandı ✓'
                  : preWipe.readyToWipe
                  ? 'Sıfırlamaya Hazır'
                  : 'Açık Kilit Var!'}
              </span>
            </div>

            {!preWipe.readyToWipe ? (
              <div className="forced-feedback fb-warn">
                <strong>Sıfırlama Engeli — Önce Kilitleri Kaldırın:</strong>
                <ul style={{ margin: '6px 0 0 18px', padding: 0 }}>
                  {preWipe.blockers.map((b, i) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>
              </div>
            ) : (
              <div className="forced-feedback fb-ok">
                <strong>Sıfırlama Öncesi Kontrol Temiz:</strong> Açık Google (FRP), Samsung hesabı veya
                Samsung Bul kilidi görünmüyor. Şifreleme:{' '}
                <strong>{report.security.cryptoState || 'Bilinmiyor'}</strong>.
              </div>
            )}

            <div style={{ marginTop: 10, fontSize: 13, lineHeight: 1.55 }}>
              <strong>Telefonu Fabrika Ayarlarına Sıfırlama Adımları (Sade Rehber):</strong>
              <ol style={{ margin: '4px 0 8px 18px', padding: 0 }}>
                <li>Yukarıda açık Google/Samsung hesabı varsa önce çıkış yapın.</li>
                <li>Telefonda <strong>Ayarlar &gt; Genel yönetim &gt; Sıfırla &gt; Fabrika ayarlarına sıfırla</strong> yolunu izleyin.</li>
                <li>Telefon açıldıktan sonra USB ile tekrar bağlayın ve aşağıdan <strong>Veri Silme Sertifikası (PDF)</strong> oluşturun.</li>
              </ol>
            </div>

            <div className="toolbox-btn-row" style={{ marginTop: 8 }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => onOpenWipeCertificate?.()}
              >
                <CheckCircle2 size={15} />
                <span>Veri Silme Sertifikası (PDF) Önizle</span>
              </button>
              <span style={{ fontSize: 12.2, opacity: 0.85 }}>
                {postWipe.verified
                  ? '0 hesap • 0 3. parti uygulama • Kriptografik silme (Purge) doğrulandı.'
                  : postWipe.summary}
              </span>
            </div>
          </section>
        );
      })()}
    </div>
  );
};
