import React from 'react';
import {
  Cable,
  ExternalLink,
  FlaskConical,
  RefreshCw,
  Settings,
  ShieldAlert,
  Smartphone,
  ToggleRight,
} from 'lucide-react';
import { ConnectionStatus, DemoScenarioSummary } from '../shared/types';
import { openExternalLink } from '../lib/bridge';

interface ConnectionGuideProps {
  status: ConnectionStatus;
  adbSerial?: string;
  errorMessage?: string;
  isPolling: boolean;
  onManualPoll: () => void;
  demoScenarios: DemoScenarioSummary[];
  onSelectDemo: (scenarioId: string) => void;
}

export const ConnectionGuide: React.FC<ConnectionGuideProps> = ({
  status,
  adbSerial,
  errorMessage,
  isPolling,
  onManualPoll,
  demoScenarios,
  onSelectDemo,
}) => {
  const isUnauthorized = status === 'unauthorized';
  const isConnecting = status === 'connecting';
  const isWindows =
    typeof navigator !== 'undefined' && /Win/i.test(navigator.userAgent || '');

  return (
    <div className="guide-wrapper">
      {/* Live authorization alert when phone is plugged in but waiting for screen permission */}
      {isUnauthorized && (
        <section className="auth-alert-banner" role="alert">
          <div className="auth-alert-icon">
            <Smartphone size={28} />
          </div>
          <div className="auth-alert-body">
            <div className="auth-alert-badge">TELEFON ALGILANDI • EKRAN ONAYI GEREKİYOR</div>
            <h2>Lütfen Telefonun Ekranından &ldquo;İzin Ver&rdquo; Seçeneğine Dokunun</h2>
            <p>
              Samsung cihazınız (<code>{adbSerial || 'USB Cihazı'}</code>) bilgisayara bağlandı.
              Telefonun ekran kilidini açın ve ekranda beliren{' '}
              <strong>&ldquo;USB hata ayıklamaya izin verilsin mi?&rdquo;</strong> penceresinde{' '}
              <strong>&ldquo;Bu bilgisayara her zaman izin ver&rdquo;</strong> kutucuğunu işaretleyip{' '}
              <strong>İzin Ver</strong> düğmesine basın.
            </p>
          </div>
          <button type="button" className="btn btn-amber" onClick={onManualPoll}>
            <RefreshCw size={16} className={isPolling ? 'spin' : ''} />
            <span>İzin Verdim, Kontrol Et</span>
          </button>
        </section>
      )}

      {status === 'adb_missing' && (
        <section className="error-alert-banner" role="alert">
          <ShieldAlert size={24} />
          <div>
            <strong>ADB Bağlantı Aracı Bulunamadı</strong>
            <p>{errorMessage}</p>
          </div>
        </section>
      )}

      {/* Hero Welcome Box */}
      <section className="guide-hero">
        <div className="guide-status-pill">
          <span
            className={`pulse-dot ${
              isUnauthorized ? 'dot-amber' : isConnecting ? 'dot-blue' : 'dot-muted'
            }`}
          />
          <span>
            {isUnauthorized
              ? 'Telefon bağlı — ekrandan onay bekleniyor...'
              : isConnecting
              ? 'Telefon ile bağlantı kuruluyor...'
              : 'USB kablosu ile Samsung telefon bekleniyor (otomatik algılanır)'}
          </span>
        </div>

        <h1>Samsung Telefonunuzu 3 Kolay Adımda Bağlayın</h1>
        <p className="guide-subtitle">
          SamCheck telefona hiçbir veri yazmaz ve hiçbir ayarı değiştirmez; yalnızca cihazın resmi
          kimlik, güvenlik ve batarya bilgilerini okur.
        </p>

        <div className="steps-grid">
          <article className="step-card">
            <div className="step-header">
              <span className="step-number">1. Adım</span>
              <div className="step-icon">
                <Settings size={20} />
              </div>
            </div>
            <h3>Geliştirici Modunu Açın</h3>
            <p>
              Telefonda <strong>Ayarlar &gt; Telefon Hakkında &gt; Yazılım Bilgileri</strong>{' '}
              menüsüne girin. <strong>Yapım numarası</strong> satırına arka arkaya{' '}
              <strong>7 kez</strong> dokunun.
            </p>
            <span className="step-tip">
              Ekranda &ldquo;Geliştirici modu etkinleştirildi&rdquo; yazısı çıkacaktır.
            </span>
          </article>

          <article className="step-card">
            <div className="step-header">
              <span className="step-number">2. Adım</span>
              <div className="step-icon">
                <ToggleRight size={20} />
              </div>
            </div>
            <h3>USB Hata Ayıklamayı Açın</h3>
            <p>
              <strong>Ayarlar</strong> ana menüsünün en altına inip yeni açılan{' '}
              <strong>Geliştirici seçenekleri</strong>ne girin ve{' '}
              <strong>USB hata ayıklama</strong> anahtarını açık konuma getirin.
            </p>
            <span className="step-tip">
              One UI 6 ve üzeri telefonlarda{' '}
              <strong>Ayarlar &gt; Güvenlik ve gizlilik &gt; Otomatik Engelleyici</strong> açıksa
              ekspertiz süresince kapatın (aksi hâlde USB üzerinden test uygulaması kurulamaz).
            </span>
          </article>

          <article className={`step-card ${isUnauthorized ? 'step-card-highlight' : ''}`}>
            <div className="step-header">
              <span className="step-number">3. Adım</span>
              <div className="step-icon">
                <Cable size={20} />
              </div>
            </div>
            <h3>Kabloyu Takın ve Onaylayın</h3>
            <p>
              Telefonu veri aktarımı destekleyen bir USB kablosuyla bilgisayara takın. Telefon
              ekranında çıkan onay penceresinde <strong>İzin Ver</strong>e dokunun.
            </p>
            <span className="step-tip">
              Onay verdiğiniz anda ekspertiz ekranı otomatik olarak açılır.
            </span>
          </article>
        </div>

        <div className="guide-actions">
          <button type="button" className="btn btn-primary" onClick={onManualPoll}>
            <RefreshCw size={16} className={isPolling ? 'spin' : ''} />
            <span>Cihazı Şimdi Tara</span>
          </button>

          {isWindows && (
            <button
              type="button"
              className="btn btn-outline-accent"
              onClick={() => openExternalLink('https://developer.samsung.com/android-usb-driver')}
              title="Windows bilgisayar telefonu görmüyorsa resmi Samsung USB sürücüsünü indirin"
            >
              <span>Windows Samsung USB Sürücüsü (Algılanmazsa Kurun)</span>
              <ExternalLink size={15} />
            </button>
          )}
        </div>
      </section>

      {/* Demo / Sample Device Scenarios */}
      <section className="demo-section">
        <div className="demo-section-header">
          <div className="demo-title-row">
            <FlaskConical size={18} className="text-accent" />
            <h2>Telefon Bağlı Değilken Örnek Ekspertiz Senaryolarını Deneyin</h2>
          </div>
          <p>
            Arayüzü, akıllı risk uyarılarını ve PDF rapor çıktısını hemen incelemek için aşağıdaki
            örnek cihazlardan birini seçebilirsiniz:
          </p>
        </div>

        <div className="demo-cards-grid">
          {demoScenarios.map((sc) => (
            <button
              key={sc.id}
              type="button"
              className="demo-card"
              onClick={() => onSelectDemo(sc.id)}
            >
              <div className="demo-card-top">
                <span
                  className={`demo-pill ${
                    sc.id.includes('clean')
                      ? 'pill-green'
                      : sc.id.includes('foreign')
                      ? 'pill-red'
                      : 'pill-amber'
                  }`}
                >
                  {sc.badge}
                </span>
                <span className="demo-try-link">İncele &rarr;</span>
              </div>
              <strong>{sc.label}</strong>
              <p>{sc.shortDesc}</p>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};
