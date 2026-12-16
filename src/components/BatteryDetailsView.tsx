import React from 'react';
import {
  Activity,
  BatteryCharging,
  Calendar,
  Flame,
  Gauge,
  RefreshCw,
  ShieldAlert,
  Thermometer,
  Zap,
} from 'lucide-react';
import { DeviceInspectionReport } from '../shared/types';

interface BatteryDetailsViewProps {
  report: DeviceInspectionReport;
  isRefreshing: boolean;
  onRefresh: () => void;
}

export const BatteryDetailsView: React.FC<BatteryDetailsViewProps> = ({
  report,
  isRefreshing,
  onRefresh,
}) => {
  const b = report.battery;
  const pct = b.healthPercent;
  const estimatedFullMah =
    b.chargeCounterMah && b.currentLevelPercent > 5
      ? Math.round((b.chargeCounterMah * 100) / b.currentLevelPercent)
      : b.designCapacityMah && pct
      ? Math.round((b.designCapacityMah * pct) / 100)
      : null;

  const isTempHot = b.temperatureCelsius !== null && b.temperatureCelsius >= 41;
  const isTempColdBad = b.temperatureCelsius !== null && b.temperatureCelsius <= 5;
  const isFakeOrDead = b.fakeBatteryFlag === true || b.androidHealthCode === 4;
  const healthGaugeLabel =
    b.healthSource === 'bsoh'
      ? 'Pil Sağlığı (BSOH)'
      : b.healthSource === 'asoc'
      ? 'Pil Sağlığı (ASOC)'
      : 'Pil Sağlığı';
  const hasProtectionCalibrationDiff =
    b.bsohPercent !== null &&
    b.bsohPercent !== undefined &&
    b.asocPercent !== null &&
    b.asocPercent !== undefined &&
    Math.abs(b.bsohPercent - b.asocPercent) >= 3;

  const ratedCycles = b.ratedCycles ?? 1000;
  const highCycleThreshold = ratedCycles >= 2000 ? 1600 : ratedCycles >= 1000 ? 800 : 500;
  const cycleRatio = b.cycleCount !== null ? Math.min(100, (b.cycleCount / ratedCycles) * 100) : 0;
  const cycleTier =
    b.cycleCount === null
      ? { label: 'Cihaz Bildirmiyor', cls: 'pill-muted', pct: 0 }
      : b.cycleCount < Math.round(ratedCycles * 0.3)
      ? { label: 'Az Kullanılmış (Mükemmel)', cls: 'pill-green', pct: cycleRatio }
      : b.cycleCount < Math.round(ratedCycles * 0.6)
      ? { label: 'Normal Kullanım (İyi)', cls: 'pill-blue', pct: cycleRatio }
      : b.cycleCount < highCycleThreshold
      ? { label: 'Orta-Yüksek Kullanım', cls: 'pill-amber', pct: cycleRatio }
      : { label: 'Yüksek Döngü (Yıpranmış)', cls: 'pill-red', pct: 100 };

  return (
    <div className="pro-section-stack">
      <section className="card">
        <div className="card-header">
          <div className="card-title-group">
            <div className={`card-icon ${isFakeOrDead || isTempColdBad ? 'icon-red' : 'icon-green'}`}>
              <BatteryCharging size={22} />
            </div>
            <div>
              <h2>Detaylı Batarya &amp; Şarj Analizi (3uTools Pro Görünümü)</h2>
              <p className="card-subtitle">
                Canlı voltaj, şarj akımı, tasarım/kalan kapasite, döngü ömrü ve sıcaklık sensörü telemetrisi
              </p>
            </div>
          </div>
          {!report.isDemo && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onRefresh}
              disabled={isRefreshing}
            >
              <RefreshCw size={15} className={isRefreshing ? 'spin' : ''} />
              <span>Anlık Değerleri Yenile</span>
            </button>
          )}
        </div>

        {/* Big Top Battery Overview Strip */}
        <div className="battery-pro-hero">
          <div className="battery-pro-gauge">
            <span className="gauge-label">{healthGaugeLabel}</span>
            <strong
              className={`gauge-big ${
                isFakeOrDead
                  ? 'text-red'
                  : pct === null
                  ? ''
                  : pct >= 85
                  ? 'text-green'
                  : pct >= 78
                  ? 'text-amber'
                  : 'text-red'
              }`}
            >
              {pct !== null ? `%${pct}` : b.healthStatusLabel}
            </strong>
            <span className="gauge-sub">{b.healthStatusLabel}</span>
          </div>

          <div className="battery-pro-bars">
            <div className="metric-highlight-box">
              <div className="metric-highlight-top">
                <span>Anlık Şarj Seviyesi ({b.chargingSource})</span>
                <strong>%{b.currentLevelPercent}</strong>
              </div>
              <div className="progress-track">
                <div
                  className="progress-fill bar-green"
                  style={{ width: `${Math.min(100, Math.max(3, b.currentLevelPercent))}%` }}
                />
              </div>
            </div>

            <div className="metric-highlight-box">
              <div className="metric-highlight-top">
                <span>
                  Şarj Döngü Ömrü (
                  {b.cycleCount !== null
                    ? `${b.cycleCount} / ${ratedCycles} Döngü${b.cycleCountIsEstimatedRaw ? ' • Tahmini (ham sayaç)' : ''}`
                    : 'Gizli'}
                  )
                </span>
                <span className={`status-pill ${cycleTier.cls}`}>{cycleTier.label}</span>
              </div>
              {b.cycleCount !== null && (
                <div className="progress-track">
                  <div
                    className={`progress-fill ${
                      b.cycleCount >= highCycleThreshold
                        ? 'bar-red'
                        : b.cycleCount >= Math.round(ratedCycles * 0.6)
                        ? 'bar-amber'
                        : 'bar-blue'
                    }`}
                    style={{ width: `${Math.max(4, cycleTier.pct)}%` }}
                  />
                </div>
              )}
            </div>
          </div>
        </div>

        {hasProtectionCalibrationDiff && (
          <div className="battery-calibration-note" role="note">
            <strong>Pil Koruma Modu Notu:</strong> Bu cihazda birincil pil sağlığı{' '}
            <strong>%{b.bsohPercent}</strong> (BSOH), gösterge kalibrasyonu ise{' '}
            <strong>%{b.asocPercent}</strong> (ASOC) görünüyor. Uzun süre %80/%85 şarj sınırı
            (Pil Koruması) açık kullanıldığında iki değer arasında birkaç puan fark oluşması
            normaldir.
          </div>
        )}

        {/* 8 Deep Live Battery Metric Tiles */}
        <div className="battery-pro-grid">
          <div className="orig-metric-tile">
            <span className="orig-tile-label">
              <Zap size={13} className="inline-icon" /> Batarya Voltajı
            </span>
            <strong className="orig-tile-val">
              {b.voltageMv ? `${(b.voltageMv / 1000).toFixed(2)} V` : 'Okunamadı'}
            </strong>
            <span className="orig-tile-sub">
              {b.voltageMv ? `${b.voltageMv} mV (Normal: 3.60–4.45 V)` : 'Voltaj bilgisi gelmedi'}
            </span>
          </div>

          <div className="orig-metric-tile">
            <span className="orig-tile-label">
              <Activity size={13} className="inline-icon" /> Anlık Akım (Şarj / Tüketim)
            </span>
            <strong className="orig-tile-val">
              {b.currentMa !== null && b.currentMa !== undefined
                ? `${b.currentMa > 0 ? '+' : ''}${b.currentMa} mA`
                : 'Okunamadı'}
            </strong>
            <span className="orig-tile-sub">
              {b.isCharging ? 'USB / Adaptör akımı' : 'Anlık boşalma akımı'}
            </span>
          </div>

          <div className="orig-metric-tile">
            <span className="orig-tile-label">
              <Gauge size={13} className="inline-icon" /> Fabrika Tasarım Kapasitesi
            </span>
            <strong className="orig-tile-val">
              {b.designCapacityMah ? `${b.designCapacityMah} mAh` : 'Bildirilmedi'}
            </strong>
            <span className="orig-tile-sub">
              {b.technology ? `Pil Teknolojisi: ${b.technology}` : 'Lityum-İyon'}
            </span>
          </div>

          <div className="orig-metric-tile">
            <span className="orig-tile-label">
              <BatteryCharging size={13} className="inline-icon" /> Tahmini Güncel Tam Kapasite
            </span>
            <strong className="orig-tile-val">
              {estimatedFullMah ? `~${estimatedFullMah} mAh` : 'Hesaplanamadı'}
            </strong>
            <span className="orig-tile-sub">
              {b.chargeCounterMah
                ? `Şu an depolanan: ${b.chargeCounterMah} mAh`
                : 'Charge counter verisi bekleniyor'}
            </span>
          </div>

          <div className={`orig-metric-tile ${isTempHot || isTempColdBad ? 'tile-bad' : ''}`}>
            <span className="orig-tile-label">
              <Thermometer size={13} className="inline-icon" /> Sıcaklık &amp; NTC Sensörü
            </span>
            <strong className={`orig-tile-val ${isTempHot || isTempColdBad ? 'text-red' : 'text-green'}`}>
              {b.temperatureCelsius !== null ? `${b.temperatureCelsius.toFixed(1)} °C` : 'Okunamadı'}
            </strong>
            <span className="orig-tile-sub">
              {isTempColdBad
                ? 'Sensör arızalı / kablo kopuk!'
                : isTempHot
                ? 'Normalden sıcak (41 °C üstü)'
                : 'İdeal çalışma sıcaklığı'}
            </span>
          </div>

          <div className="orig-metric-tile">
            <span className="orig-tile-label">
              <Calendar size={13} className="inline-icon" /> Pil İlk Kullanım &amp; Kalibrasyon
            </span>
            <strong className="orig-tile-val">
              {b.firstUseDateLabel || b.calibrationDateLabel || 'Kayıt Yok'}
            </strong>
            <span className="orig-tile-sub">
              {b.manufactureDateLabel
                ? `Pil Üretim: ${b.manufactureDateLabel}`
                : b.llbDiffWeeks !== null && b.llbDiffWeeks !== undefined
                ? `Kalibrasyondan beri: ~${b.llbDiffWeeks} hafta`
                : `Cihaz Üretim: ${report.identity.manufactureDateLabel}`}
            </span>
          </div>

          <div
            className={`orig-metric-tile ${
              b.maxTempHistoryCelsius !== null &&
              b.maxTempHistoryCelsius !== undefined &&
              b.maxTempHistoryCelsius >= 60
                ? 'tile-bad'
                : ''
            }`}
          >
            <span className="orig-tile-label">
              <Thermometer size={13} className="inline-icon" /> Tarihsel Maks. Sıcaklık
            </span>
            <strong
              className={`orig-tile-val ${
                b.maxTempHistoryCelsius !== null &&
                b.maxTempHistoryCelsius !== undefined &&
                b.maxTempHistoryCelsius >= 60
                  ? 'text-red'
                  : ''
              }`}
            >
              {b.maxTempHistoryCelsius !== null && b.maxTempHistoryCelsius !== undefined
                ? `${b.maxTempHistoryCelsius.toFixed(1)} °C`
                : 'Kayıt Yok'}
            </strong>
            <span className="orig-tile-sub">
              {b.maxTempHistoryCelsius !== null &&
              b.maxTempHistoryCelsius !== undefined &&
              b.maxTempHistoryCelsius >= 60
                ? '60 °C üstü aşırı ısınma geçmişi!'
                : b.batteryTypeCode
                ? `Hücre kodu: ${b.batteryTypeCode}`
                : 'Normal termal geçmiş'}
            </span>
          </div>

          <div className={`orig-metric-tile ${b.fakeBatteryFlag ? 'tile-bad' : ''}`}>
            <span className="orig-tile-label">
              <ShieldAlert size={13} className="inline-icon" /> Orijinallik Sürücü Bayrağı
            </span>
            <strong className={`orig-tile-val ${b.fakeBatteryFlag ? 'text-red' : 'text-green'}`}>
              {b.fakeBatteryFlag === true
                ? 'YAN SANAYİ / SAHTE PİL!'
                : b.fakeBatteryFlag === false
                ? 'Orijinal (Temiz)'
                : 'Bildirilmedi'}
            </strong>
            <span className="orig-tile-sub">Samsung güç sürücüsü (USE_FAKE_BATTERY)</span>
          </div>

          <div className="orig-metric-tile">
            <span className="orig-tile-label">
              <Flame size={13} className="inline-icon" /> Şarj Gücü (Yaklaşık)
            </span>
            <strong className="orig-tile-val">
              {b.voltageMv && b.currentMa
                ? `${((b.voltageMv * Math.abs(b.currentMa)) / 1_000_000).toFixed(1)} W`
                : '-'}
            </strong>
            <span className="orig-tile-sub">{b.chargingSource}</span>
          </div>
        </div>
      </section>
    </div>
  );
};
