import React, { useId } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FileText,
  HelpCircle,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  BtkVerificationStatus,
  CompanionApkTelemetry,
  DeviceInspectionReport,
  PhysicalCheckItem,
} from '../shared/types';
import { BTK_STATUS_LABELS } from '../shared/riskEngine';

interface VerificationReportViewProps {
  report: DeviceInspectionReport;
  physicalChecks: PhysicalCheckItem[];
  apkTelemetry?: CompanionApkTelemetry | null;
  imei1: string;
  btkStatus: BtkVerificationStatus;
  onOpenEdevlet: () => void;
  onOpenReportModal: () => void;
  onGoToTests: () => void;
}

type RowStatus = 'normal' | 'attention' | 'changed' | 'unknown';

interface VerificationRow {
  id: string;
  component: string;
  expected: string;
  actual: string;
  status: RowStatus;
  statusLabel: string;
}

export const VerificationReportView: React.FC<VerificationReportViewProps> = ({
  report,
  physicalChecks,
  apkTelemetry,
  imei1,
  btkStatus,
  onOpenEdevlet,
  onOpenReportModal,
  onGoToTests,
}) => {
  const captionId = useId();
  const dh = report.displayHardware;
  const kgUpper = (report.security.knoxGuardState || '').trim().toUpperCase();
  const isKgRisky =
    kgUpper === 'LOCKED' ||
    kgUpper === 'PRENORMAL' ||
    kgUpper === 'ACTIVE' ||
    kgUpper === 'BLINKING';

  const passChecks = physicalChecks.filter((c) => c.status === 'pass').length;
  const failChecks = physicalChecks.filter((c) => c.status === 'fail').length;
  const naChecks = physicalChecks.filter((c) => c.status === 'na').length;
  const doneChecks = passChecks + failChecks + naChecks;
  const conn = report.connectivity;
  const acc = report.accounts;

  const rows: VerificationRow[] = [
    {
      id: 'brand-model',
      component: 'Marka ve Model Doğrulaması',
      expected: 'Samsung Galaxy (SM-*)',
      actual: `${report.identity.marketingName} (${report.identity.modelCode})`,
      status: report.identity.isSamsungDevice === false ? 'changed' : 'normal',
      statusLabel: report.identity.isSamsungDevice === false ? 'Samsung Değil!' : 'Normal',
    },
    {
      id: 'origin-csc',
      component: 'Bölge Kodu (CSC) & SamFw Kontrolü',
      expected: 'Türkiye Resmi (TUR + Fabrika TUR)',
      actual: report.identity.cscCountryLabel,
      status: report.identity.cscTampered
        ? 'changed'
        : report.identity.origin === 'TR_OFFICIAL'
        ? 'normal'
        : report.identity.origin === 'FOREIGN'
        ? 'attention'
        : 'unknown',
      statusLabel: report.identity.cscTampered
        ? 'Bölge Değiştirilmiş!'
        : report.identity.origin === 'TR_OFFICIAL'
        ? 'Orijinal TR'
        : report.identity.origin === 'FOREIGN'
        ? 'Yurtdışı'
        : 'Doğrulanamadı',
    },
    {
      id: 'btk-imei',
      component: 'BTK / e-Devlet IMEI Kayıt Durumu',
      expected: 'Resmi İthalat Kayıtlı (15 Hane)',
      actual: `${imei1 || report.identity.imei1 || 'IMEI Girilmedi'} • ${BTK_STATUS_LABELS[btkStatus]}`,
      status:
        btkStatus === 'registered_tr'
          ? 'normal'
          : btkStatus === 'cloned_or_blacklisted'
          ? 'changed'
          : btkStatus === 'unregistered' || btkStatus === 'registered_passport'
          ? 'attention'
          : 'unknown',
      statusLabel:
        btkStatus === 'registered_tr'
          ? 'Kayıtlı (TR)'
          : btkStatus === 'cloned_or_blacklisted'
          ? 'Klon / İptal!'
          : btkStatus === 'registered_passport'
          ? 'Pasaport Kayıtlı'
          : btkStatus === 'unregistered'
          ? 'Kayıt Dışı'
          : 'Sorgulanmadı',
    },
    {
      id: 'mfg-date',
      component: 'Fabrika Üretim Tarihi',
      expected: 'Seri No / Fabrika Kaydı',
      actual: `${report.identity.manufactureDateLabel} (SN: ${report.identity.serialNumber})`,
      status: report.identity.manufactureYear ? 'normal' : 'unknown',
      statusLabel: report.identity.manufactureYear ? 'Okundu' : 'Okunamadı',
    },
    {
      id: 'knox',
      component: 'Knox Donanımsal Güvenlik Sigortası',
      expected: '0x0 (Müdahalesiz)',
      actual: report.security.knoxRawValue,
      status:
        report.security.knoxTripped === false
          ? 'normal'
          : report.security.knoxTripped === true
          ? 'changed'
          : 'attention',
      statusLabel:
        report.security.knoxTripped === false
          ? 'Normal (0x0)'
          : report.security.knoxTripped === true
          ? 'Bozulmuş (0x1)!'
          : 'Okunamadı',
    },
    {
      id: 'bootloader',
      component: 'Önyükleyici (Bootloader) & VBMeta',
      expected: 'Kilitli (Green / Locked)',
      actual:
        report.security.bootloaderLocked === true
          ? `Kilitli (${report.security.verifiedBootState})`
          : report.security.bootloaderLocked === false
          ? `AÇIK (${report.security.verifiedBootState})`
          : 'Doğrulanamadı',
      status:
        report.security.bootloaderLocked === false || report.security.vbmetaUnlocked === true
          ? 'changed'
          : report.security.bootloaderLocked === true
          ? 'normal'
          : 'unknown',
      statusLabel:
        report.security.bootloaderLocked === false || report.security.vbmetaUnlocked === true
          ? 'Kilit Açık!'
          : report.security.bootloaderLocked === true
          ? 'Kilitli'
          : 'Belirsiz',
    },
    {
      id: 'root-selinux',
      component: 'Root, Resmi Yazılım & SELinux',
      expected: 'Root Yok • Resmi ROM • Enforcing',
      actual: `${report.security.isRooted ? 'ROOT VAR' : 'Root Yok'} • ${
        report.security.isOfficialRom ? 'Resmi ROM' : 'Özel ROM'
      } • SELinux: ${
        report.security.selinuxEnforcing === true
          ? 'Enforcing'
          : report.security.selinuxEnforcing === false
          ? 'Permissive!'
          : 'Okunamadı'
      }`,
      status:
        report.security.isRooted ||
        !report.security.isOfficialRom ||
        report.security.selinuxEnforcing === false
          ? 'changed'
          : 'normal',
      statusLabel:
        report.security.isRooted ||
        !report.security.isOfficialRom ||
        report.security.selinuxEnforcing === false
          ? 'Müdahale Var!'
          : 'Orijinal',
    },
    {
      id: 'mdm-kg',
      component: 'Knox Guard / Kurumsal MDM Kilidi',
      expected: 'Kilitsiz / Serbest Cihaz',
      actual: report.security.mdmOwnerDetected
        ? 'Kurumsal Device Owner (MDM) Aktif!'
        : isKgRisky
        ? `Knox Guard: ${report.security.knoxGuardState}`
        : 'Yok (Serbest)',
      status: report.security.mdmOwnerDetected || isKgRisky ? 'changed' : 'normal',
      statusLabel: report.security.mdmOwnerDetected || isKgRisky ? 'Uzaktan Kilit Riski!' : 'Temiz',
    },
    {
      id: 'screen-hz',
      component: 'Ekran Paneli & Maksimum Yenileme Hızı',
      expected: `${dh.expectedPanelType} (${dh.expectedMaxHz ? `${dh.expectedMaxHz} Hz` : 'Model Bilinmiyor'})`,
      actual: dh.reportedMaxHz ? `${dh.reportedMaxHz} Hz Algılandı` : 'Otomatik Okunamadı',
      status: dh.hzMismatch
        ? 'changed'
        : dh.reportedMaxHz === null || dh.expectedMaxHz === null
        ? 'unknown'
        : dh.expectedMaxHz >= 90 && dh.reportedMaxHz >= dh.expectedMaxHz
        ? 'normal'
        : 'attention',
      statusLabel: dh.hzMismatch
        ? 'Düşük Hz / Yan Sanayi!'
        : dh.reportedMaxHz === null
        ? 'Okunamadı'
        : dh.expectedMaxHz !== null && dh.expectedMaxHz < 90
        ? '60 Hz (APK Testi Önerilir)'
        : 'Normal',
    },
    {
      id: 'screen-res',
      component: 'Ekran Doğal Çözünürlük Kontrolü',
      expected: dh.expectedMaxWidthPx ? `En az ${dh.expectedMaxWidthPx} px genişlik` : 'Standart Çözünürlük',
      actual: `${dh.resolution}${dh.densityDpi ? ` (${dh.densityDpi} DPI)` : ''}`,
      status: dh.resolutionDowngradeSuspected
        ? 'changed'
        : dh.resolution !== 'Bilinmiyor'
        ? 'normal'
        : 'unknown',
      statusLabel: dh.resolutionDowngradeSuspected ? 'Düşük Çözünürlük!' : 'Normal',
    },
    {
      id: 'fod-uid',
      component: 'Ekran Altı Parmak İzi (Sensor vs EFS UID)',
      expected: dh.hasUnderDisplayFpExpected ? 'Sensor UID = EFS UID, Kalibrasyon 0' : 'Yan Tuş / Kapasitif',
      actual:
        dh.fpUidMatched === true && dh.fpCalibrationOk !== false
          ? `Birebir Eşleşti (${dh.fpSensorModel || 'FOD'})`
          : dh.fpUidMatched === false
          ? 'UID UYUŞMAZLIĞI (Değişmiş!)'
          : dh.fpCalibrationOk === false
          ? 'Kalibrasyon Hatası!'
          : dh.hasUnderDisplayFpExpected
          ? 'Sistem Kısıtı / Elden Test Edin'
          : 'Ekran Altı Sensör Yok',
      status:
        dh.fpUidMatched === false || dh.fpCalibrationOk === false
          ? 'changed'
          : dh.fpUidMatched === true || !dh.hasUnderDisplayFpExpected
          ? 'normal'
          : 'unknown',
      statusLabel:
        dh.fpUidMatched === false || dh.fpCalibrationOk === false
          ? 'Değişmiş / Hatalı!'
          : dh.fpUidMatched === true
          ? 'Orijinal Eşleşme'
          : !dh.hasUnderDisplayFpExpected
          ? 'Normal'
          : 'Doğrulanamadı',
    },
    {
      id: 'touch-ic',
      component: 'Dokunmatik Kontrolcü (Touch IC) & APK Çoklu Dokunuş',
      expected: 'Samsung / SEC / STM / MELFAS (5–10 Parmak)',
      actual: `${dh.touchIcVendor || dh.kernelTouchControllerName || 'Standart IC'}${
        dh.kernelMaxTouchSlots ? ` • Çekirdek: ${dh.kernelMaxTouchSlots} Parmak` : ''
      }${
        apkTelemetry ? ` • APK: ${apkTelemetry.maxTouchPoints} Parmak / %${apkTelemetry.edgeCoveragePercent}` : ''
      }${
        apkTelemetry?.wirelessGhostTouchVerified === true && (apkTelemetry.wirelessGhostTouchEvents ?? 0) >= 1
          ? ` • PİLDE HAYALET DOKUNMA (${apkTelemetry.wirelessGhostTouchEvents ?? 1})!`
          : apkTelemetry?.wirelessGhostTouchVerified === true
          ? ' • Pilde Temiz ✓'
          : ''
      }`,
      status:
        apkTelemetry?.touchPass === false ||
        (apkTelemetry?.wirelessGhostTouchVerified === true &&
          (apkTelemetry.wirelessGhostTouchEvents ?? 0) >= 1)
          ? 'changed'
          : (dh.kernelMaxTouchSlots !== null &&
              dh.kernelMaxTouchSlots !== undefined &&
              dh.kernelMaxTouchSlots < 5) ||
            (apkTelemetry && !apkTelemetry.hasJazzhandMultitouch)
          ? 'attention'
          : 'normal',
      statusLabel:
        apkTelemetry?.wirelessGhostTouchVerified === true &&
        (apkTelemetry.wirelessGhostTouchEvents ?? 0) >= 1
          ? 'Hayalet Dokunma!'
          : apkTelemetry?.touchPass === false
          ? 'Kusurlu!'
          : dh.kernelMaxTouchSlots !== null &&
            dh.kernelMaxTouchSlots !== undefined &&
            dh.kernelMaxTouchSlots < 5
          ? `${dh.kernelMaxTouchSlots} Parmak (Düşük!)`
          : apkTelemetry && !apkTelemetry.hasJazzhandMultitouch
          ? 'Kısıtlı Sürücü'
          : 'Normal',
    },
    {
      id: 'battery-health',
      component: 'Batarya Sağlığı, Döngü & Orijinallik Bayrağı',
      expected: `%80+ Sağlık • Model Ömrü ~${report.battery.ratedCycles ?? 1000} Döngü`,
      actual: `${
        report.battery.healthPercent !== null
          ? `%${report.battery.healthPercent}`
          : report.battery.healthStatusLabel
      } • ${
        report.battery.cycleCount !== null
          ? `${report.battery.cycleCount} / ${report.battery.ratedCycles ?? 1000} Döngü`
          : 'Döngü Gizli'
      }${
        report.battery.maxTempHistoryCelsius && report.battery.maxTempHistoryCelsius >= 60
          ? ` • Maks ${report.battery.maxTempHistoryCelsius.toFixed(1)}°C`
          : ''
      }${report.battery.fakeBatteryFlag ? ' • SAHTE PİL BAYRAĞI!' : ''}`,
      status:
        report.battery.fakeBatteryFlag || report.battery.androidHealthCode === 4
          ? 'changed'
          : (report.battery.healthPercent !== null && report.battery.healthPercent < 80) ||
            (report.battery.cycleCount !== null &&
              report.battery.cycleCount >=
                ((report.battery.ratedCycles ?? 1000) >= 2000
                  ? 1600
                  : (report.battery.ratedCycles ?? 1000) >= 1000
                  ? 800
                  : 500)) ||
            (report.battery.maxTempHistoryCelsius !== null &&
              report.battery.maxTempHistoryCelsius !== undefined &&
              report.battery.maxTempHistoryCelsius >= 60)
          ? 'attention'
          : 'normal',
      statusLabel:
        report.battery.fakeBatteryFlag || report.battery.androidHealthCode === 4
          ? 'Sahte / Arızalı!'
          : (report.battery.healthPercent !== null && report.battery.healthPercent < 80) ||
            (report.battery.maxTempHistoryCelsius !== null &&
              report.battery.maxTempHistoryCelsius !== undefined &&
              report.battery.maxTempHistoryCelsius >= 60)
          ? 'Yıpranmış / Sıcaklık'
          : 'Normal',
    },
    ...(report.identity.rfCalDateLabel
      ? [
          {
            id: 'rfcal-date',
            component: 'Anakart RF Kalibrasyon Tarihi (ril.rfcal_date)',
            expected: `Kasa/Seri Üretimi (${report.identity.manufactureDateLabel}) ile Uyumlu`,
            actual: `${report.identity.rfCalDateLabel}${
              report.identity.rfCalDate2Raw ? ` (Hat 2: ${report.identity.rfCalDate2Raw})` : ''
            }`,
            status: (report.findings.some((f) => f.id === 'motherboard-case-date-mismatch')
              ? 'attention'
              : 'normal') as RowStatus,
            statusLabel: report.findings.some((f) => f.id === 'motherboard-case-date-mismatch')
              ? 'Tarih Uyuşmuyor!'
              : 'Uyumlu',
          },
        ]
      : []),
    ...(report.software.fotaStatus || report.software.updateSupportLabel
      ? [
          {
            id: 'fota-update-support',
            component: 'Resmi Yazılım (FOTA) & 2026 Güncelleme Ömrü',
            expected: 'Resmi OTA Uyumlu • Güncel Güvenlik Desteği',
            actual: `${
              report.software.fotaStatus === 'up_to_date'
                ? 'En Güncel Resmi OTA'
                : report.software.fotaStatus === 'official_outdated'
                ? `Resmi (Yeni Sürüm: ${report.software.fotaLatestPda || 'var'})`
                : report.software.fotaStatus === 'higher_binary_downgrade_locked'
                ? `Yüksek Binary Bit (${report.software.binaryBit || '?'})`
                : report.software.fotaStatus === 'unofficial_or_csc_mismatch'
                ? 'CSC / Resmi OTA Listesinde Yok'
                : 'Çevrimdışı'
            }${report.software.updateSupportLabel ? ` • ${report.software.updateSupportLabel}` : ''}`,
            status: (report.software.fotaStatus === 'higher_binary_downgrade_locked' ||
            report.software.fotaStatus === 'unofficial_or_csc_mismatch'
              ? 'attention'
              : report.software.updateCadence === 'eol'
              ? 'unknown'
              : 'normal') as RowStatus,
            statusLabel:
              report.software.fotaStatus === 'higher_binary_downgrade_locked'
                ? 'Geri Dönülemez Bit'
                : report.software.fotaStatus === 'unofficial_or_csc_mismatch'
                ? 'OTA Uyumsuz'
                : report.software.updateCadence === 'eol'
                ? 'Desteği Bitti (EOL)'
                : 'Resmi / Destekli',
          },
        ]
      : []),
    ...(report.stability
      ? [
          {
            id: 'system-stability',
            component: 'Sistem Kararlılığı & Çökme Geçmişi (DropBox)',
            expected: 'Çekirdek Çökmesi / Watchdog Yok',
            actual: `${
              report.stability.kernelPanicInBootReason ||
              report.stability.dropboxLastKmsgCount > 0 ||
              report.stability.dropboxWatchdogCount > 0
                ? `Çökme: ${report.stability.dropboxLastKmsgCount} LAST_KMSG, ${report.stability.dropboxWatchdogCount} Watchdog`
                : 'Son sıfırlamadan beri çökme kaydı yok'
            }${
              report.stability.bootCount !== null
                ? ` • Son sıfırlamadan beri açılış: ${report.stability.bootCount}`
                : ''
            }`,
            status: (report.findings.some((f) => f.id === 'system-instability-crashes')
              ? 'attention'
              : 'normal') as RowStatus,
            statusLabel: report.findings.some((f) => f.id === 'system-instability-crashes')
              ? 'Kararsızlık Riski!'
              : 'Temiz',
          },
        ]
      : []),
    {
      id: 'battery-temp',
      component: 'Batarya Sıcaklık Sensörü (NTC Thermistor)',
      expected: '15 °C – 40 °C Normal Çalışma',
      actual:
        report.battery.temperatureCelsius !== null
          ? `${report.battery.temperatureCelsius.toFixed(1)} °C`
          : 'Okunamadı',
      status:
        report.battery.temperatureCelsius !== null && report.battery.temperatureCelsius <= 0
          ? 'changed'
          : report.battery.temperatureCelsius !== null &&
            (report.battery.temperatureCelsius >= 41 || report.battery.temperatureCelsius <= 5)
          ? 'attention'
          : report.battery.temperatureCelsius !== null
          ? 'normal'
          : 'unknown',
      statusLabel:
        report.battery.temperatureCelsius !== null && report.battery.temperatureCelsius <= 0
          ? 'Sensör Kopuk / Arızalı!'
          : report.battery.temperatureCelsius !== null && report.battery.temperatureCelsius >= 41
          ? 'Aşırı Sıcak'
          : report.battery.temperatureCelsius !== null
          ? 'Normal'
          : 'Okunamadı',
    },
    {
      id: 'modem-imei-cert',
      component: 'Modem / Anabant & IMEI Sertifika Durumu',
      expected: 'Aktif Anabant • Sertifika PASS',
      actual: `${report.identity.basebandVersion || 'Standart'}${
        report.identity.imeiCertStatus ? ` • Sertifika: ${report.identity.imeiCertStatus}` : ''
      }`,
      status:
        report.identity.imeiCertStatus?.toUpperCase() === 'NG'
          ? 'changed'
          : report.identity.basebandVersion?.toLowerCase() === 'unknown'
          ? 'attention'
          : 'normal',
      statusLabel:
        report.identity.imeiCertStatus?.toUpperCase() === 'NG'
          ? 'Sertifika NG (Müdahale!)'
          : report.identity.basebandVersion?.toLowerCase() === 'unknown'
          ? 'Anabant Bilinmiyor'
          : 'Normal',
    },
    (() => {
      const att = report.security.hardwareAttestation;
      const hwOk =
        att?.status === 'verified' &&
        att.securityLevel !== 'Software' &&
        att.deviceLocked === true &&
        att.verifiedBootState === 'Verified';
      return {
        id: 'hw-attestation',
        component: 'Donanım İmzalı Doğrulama (Key Attestation)',
        expected: 'Kilitli + Verified (Google Kök İmzalı)',
        actual: !att
          ? 'Test APK açılınca otomatik yapılır'
          : att.status === 'verified'
          ? `${att.securityLevel} • Kilit: ${att.deviceLocked === false ? 'AÇIK' : att.deviceLocked ? 'Kilitli' : '?'} • Açılış: ${att.verifiedBootState ?? '?'}`
          : att.detail || att.status,
        status: (!att ? 'unknown' : hwOk ? 'normal' : att.status === 'parse_error' ? 'unknown' : 'changed') as RowStatus,
        statusLabel: !att
          ? 'Bekleniyor'
          : hwOk
          ? 'Kanıtlandı'
          : att.status === 'verified' && att.securityLevel === 'Software'
          ? 'Donanım Yok'
          : att.status === 'parse_error'
          ? 'Okunamadı'
          : 'Müdahale / Geçersiz!',
      };
    })(),
    ...(acc
      ? [
          {
            id: 'accounts-frp',
            component: 'Hesap Kilidi (Google FRP / Samsung)',
            expected: 'Hesap Yok (Sıfırlamaya Hazır)',
            actual: `Google: ${acc.googleAccountCount} • Samsung: ${acc.samsungAccountCount}`,
            status: (acc.googleAccountCount + acc.samsungAccountCount > 0 ? 'attention' : 'normal') as RowStatus,
            statusLabel:
              acc.googleAccountCount + acc.samsungAccountCount > 0 ? 'Hesap Açık!' : 'Kilit Yok',
          },
        ]
      : []),
    ...(conn
      ? [
          {
            id: 'sim-network',
            component: 'SIM & Şebeke (Modem / Anten)',
            expected: 'Şebekede (IN_SERVICE)',
            actual:
              conn.simInserted === false
                ? 'SIM Takılı Değil'
                : `${conn.voiceServiceState || 'Bilinmiyor'}${conn.networkType ? ` • ${conn.networkType}` : ''}${
                    conn.signalLevel !== null ? ` • Sinyal ${conn.signalLevel}/4` : ''
                  }`,
            status: (conn.simInserted !== true || conn.simLocked
              ? 'unknown'
              : conn.voiceServiceState === 'IN_SERVICE'
              ? 'normal'
              : 'attention') as RowStatus,
            statusLabel:
              conn.simInserted !== true
                ? 'Test Edilmedi'
                : conn.simLocked
                ? 'PIN Bekliyor'
                : conn.voiceServiceState === 'IN_SERVICE'
                ? 'Çalışıyor'
                : 'Şebeke Yok!',
          },
          {
            id: 'wifi-antenna',
            component: 'Wi-Fi Anten Testi (Otomatik Tarama)',
            expected: 'Çevredeki Ağlar Görülmeli',
            actual:
              conn.wifiNetworksFound === null
                ? 'Test sürüyor / desteklenmiyor'
                : `${conn.wifiNetworksFound} ağ${conn.wifiSaw5Ghz ? ' • 5 GHz var' : ''}${
                    conn.wifiStrongestRssi !== null ? ` • ${conn.wifiStrongestRssi} dBm` : ''
                  }`,
            status: (conn.wifiNetworksFound === null
              ? 'unknown'
              : conn.wifiNetworksFound > 0
              ? 'normal'
              : 'attention') as RowStatus,
            statusLabel:
              conn.wifiNetworksFound === null
                ? 'Bekleniyor'
                : conn.wifiNetworksFound > 0
                ? 'Çalışıyor'
                : 'Ağ Bulunamadı',
          },
          {
            id: 'bluetooth',
            component: 'Bluetooth Modülü',
            expected: 'Açılabilir (ON / OFF)',
            actual: conn.bluetoothState || 'Okunamadı',
            status: (conn.bluetoothState === 'ON' || conn.bluetoothState === 'OFF'
              ? 'normal'
              : 'unknown') as RowStatus,
            statusLabel: conn.bluetoothState === 'ON' ? 'Açık' : conn.bluetoothState === 'OFF' ? 'Kapalı' : 'Belirsiz',
          },
          {
            id: 'charging-port',
            component: 'Şarj Soketi, USB Veri Hızı & Nem Kontrolü',
            expected: conn.supportsUsb3Expected
              ? 'Pozitif Akım • USB 3.2 (Kablo/Port) • Kuru'
              : 'USB Bağlıyken Pozitif Akım • Kuru',
            actual: `${
              conn.chargingCurrentMa !== null ? `${conn.chargingCurrentMa} mA` : 'Akım ölçülemedi'
            }${
              conn.usbConnectionSpeed && conn.usbConnectionSpeed !== 'unknown'
                ? ` • ${conn.usbConnectionSpeed === 'usb3' ? 'USB 3.x' : 'USB 2.0'}`
                : ''
            }${conn.usbMoistureDetected ? ' • NEM ALGILANDI!' : ' • Nem yok (SIM tepsisi LDI gözle bakılmalı)'}`,
            status: (conn.usbMoistureDetected || conn.chargingPortOk === false
              ? 'attention'
              : conn.chargingPortOk === true
              ? 'normal'
              : 'unknown') as RowStatus,
            statusLabel: conn.usbMoistureDetected
              ? 'Nem / Sıvı Uyarısı!'
              : conn.chargingPortOk === true
              ? 'Şarj Oluyor'
              : conn.chargingPortOk === false
              ? 'Akım Yok!'
              : 'Pil Dolu / Ölçülemedi',
          },
        ]
      : []),
    {
      id: 'physical-tests',
      component: 'Fiziksel Donanım Testleri (8 Adım APK)',
      expected: '8/8 Sağlam',
      actual: `${doneChecks}/${physicalChecks.length} Test Edildi (${passChecks} Sağlam, ${failChecks} Kusurlu)`,
      status:
        failChecks > 0
          ? 'changed'
          : doneChecks === physicalChecks.length
          ? 'normal'
          : 'unknown',
      statusLabel:
        failChecks > 0
          ? `${failChecks} Parça Kusurlu!`
          : doneChecks === physicalChecks.length
          ? 'Tamamı Sağlam'
          : 'Eksik Test Var',
    },
    {
      id: 'apk-deep-hw',
      component: 'SoC / GPU / Widevine DRM & IMEI TAC Tutarlılığı',
      expected: 'Orijinal GPU • Widevine L1 • Samsung TAC',
      actual: `${apkTelemetry?.gpuRenderer || dh.gpuGlesLine || 'GPU okunamadı'}${
        apkTelemetry?.widevineLevel ? ` • Widevine: ${apkTelemetry.widevineLevel}` : ''
      }${
        apkTelemetry?.totalRamMb ? ` • ${(apkTelemetry.totalRamMb / 1024).toFixed(1)} GB RAM` : ''
      }${
        apkTelemetry?.biometricHwStatus ? ` • Biyometrik: ${apkTelemetry.biometricHwStatus}` : ''
      }`,
      status:
        report.findings.some(
          (f) =>
            f.id === 'replica-gpu-mismatch' ||
            f.id === 'widevine-l3-tampered' ||
            f.id === 'imei-tac-model-mismatch' ||
            f.id === 'efs-modem-corruption'
        ) || apkTelemetry?.biometricHwStatus === 'HW_UNAVAILABLE'
          ? 'changed'
          : report.findings.some((f) => f.id === 'widevine-l3-play-update')
          ? 'attention'
          : apkTelemetry || dh.gpuGlesLine
          ? 'normal'
          : 'unknown',
      statusLabel: report.findings.some((f) => f.id === 'replica-gpu-mismatch')
        ? 'Klon / Replika GPU!'
        : report.findings.some((f) => f.id === 'imei-tac-model-mismatch' || f.id === 'efs-modem-corruption')
        ? 'IMEI / EFS Uyuşmuyor!'
        : report.findings.some((f) => f.id === 'widevine-l3-tampered')
        ? 'Widevine L3 (Müdahale!)'
        : report.findings.some((f) => f.id === 'widevine-l3-play-update')
        ? 'Widevine L3 (Play Güncellemesi)'
        : apkTelemetry?.biometricHwStatus === 'HW_UNAVAILABLE'
        ? 'Biyometrik Donanım Arızalı!'
        : apkTelemetry || dh.gpuGlesLine
        ? 'Doğrulandı'
        : 'APK Bekleniyor',
    },
    ...(report.privacyAudit || (apkTelemetry && typeof apkTelemetry.userCaCertCount === 'number')
      ? [
          (() => {
            const pa = report.privacyAudit;
            const userCaCount = apkTelemetry?.userCaCertCount ?? 0;
            const stalkerCount = pa?.stalkerwareMatches.length ?? 0;
            const suspCount =
              (pa?.suspiciousAccessibilityServices.length ?? 0) +
              (pa?.suspiciousNotificationListeners.length ?? 0) +
              (pa?.suspiciousDeviceAdmins.length ?? 0) +
              (pa?.alwaysOnVpnApp ? 1 : 0);
            const hasRiskyFlag =
              Boolean(pa?.wirelessAdbEnabled) ||
              Boolean(pa?.fmmUnlockRecovery) ||
              (pa?.secondaryUsers.length ?? 0) > 0;
            const parts: string[] = [];
            if (stalkerCount > 0) parts.push(`${stalkerCount} casus yazılım`);
            if (userCaCount > 0) parts.push(`${userCaCount} kullanıcı CA sertifikası`);
            if (suspCount > 0) parts.push(`${suspCount} şüpheli erişim/yönetici`);
            if (pa?.wirelessAdbEnabled) parts.push('Kablosuz ADB açık');
            if (pa?.fmmUnlockRecovery) parts.push('Uzaktan kilit açma açık');
            if ((pa?.secondaryUsers.length ?? 0) > 0) parts.push(`${pa!.secondaryUsers.length} ek profil`);
            return {
              id: 'privacy-stalkerware',
              component: 'Gizlilik, Casus Yazılım & Kullanıcı Sertifikaları',
              expected: 'Casus Yazılım, Şüpheli Yönetici & Kullanıcı CA Yok',
              actual: parts.length > 0 ? parts.join(' • ') : 'Şüpheli takip/erişim bulgusu yok',
              status: (stalkerCount > 0 || userCaCount > 0
                ? 'changed'
                : suspCount > 0 || hasRiskyFlag
                ? 'attention'
                : 'normal') as RowStatus,
              statusLabel:
                stalkerCount > 0
                  ? 'Casus Yazılım!'
                  : userCaCount > 0
                  ? 'Kullanıcı CA Sertifikası!'
                  : suspCount > 0 || hasRiskyFlag
                  ? 'İnceleme Gerekir'
                  : 'Temiz',
            };
          })(),
        ]
      : []),
    {
      id: 'apk-auto-stress',
      component: 'Otomatik Stres (Voltaj Çökmesi, UFS NAND, RAM, Akustik, Kamera)',
      expected: 'ΔV < 200 mV • NAND/RAM Sağlam • Kamera/Ses OK',
      actual: apkTelemetry?.autoStressCompleted
        ? `Δ${apkTelemetry.stressVoltSagMv ?? 0} mV • CPU Kısma %${
            apkTelemetry.cpuThrottlePercent ?? 0
          } • UFS ${apkTelemetry.storageWriteMbps ?? '-'}/${
            apkTelemetry.storageReadMbps ?? '-'
          } MB/s • Kamera:${apkTelemetry.cameraLiveOpenPassed ? '✅' : '❌'} Akustik:${
            apkTelemetry.acousticLoopbackPassed ? '✅' : '⚠️'
          }`
        : 'Stres Testi Çalıştırılmadı',
      status: !apkTelemetry?.autoStressCompleted
        ? 'unknown'
        : apkTelemetry.storageIntegrityOk === false ||
          apkTelemetry.ramIntegrityOk === false ||
          apkTelemetry.cameraLiveOpenPassed === false ||
          (apkTelemetry.stressVoltSagMv ?? 0) >= 280
        ? 'changed'
        : (apkTelemetry.stressVoltSagMv ?? 0) >= 200 ||
          (apkTelemetry.cpuThrottlePercent ?? 0) >= 38 ||
          apkTelemetry.acousticLoopbackPassed === false ||
          apkTelemetry.vibrationAutoVerified === false
        ? 'attention'
        : 'normal',
      statusLabel: !apkTelemetry?.autoStressCompleted
        ? 'Test Edilmedi'
        : apkTelemetry.storageIntegrityOk === false ||
          apkTelemetry.ramIntegrityOk === false ||
          apkTelemetry.cameraLiveOpenPassed === false ||
          (apkTelemetry.stressVoltSagMv ?? 0) >= 280
        ? 'Kritik Donanım Riski!'
        : (apkTelemetry.stressVoltSagMv ?? 0) >= 200 ||
          (apkTelemetry.cpuThrottlePercent ?? 0) >= 38 ||
          apkTelemetry.acousticLoopbackPassed === false ||
          apkTelemetry.vibrationAutoVerified === false
        ? 'Uyarı Var'
        : 'Stres Geçti',
    },
    ...(apkTelemetry &&
    (apkTelemetry.oledCurrentMeasured ||
      (apkTelemetry.physicalCameraTotalCount ?? 0) > 0 ||
      (typeof apkTelemetry.speakerThdPercent === 'number' && apkTelemetry.speakerThdPercent >= 0) ||
      apkTelemetry.gnssPermissionGranted ||
      apkTelemetry.nfcTagDetected ||
      apkTelemetry.hasMagnetometer ||
      apkTelemetry.hasHingeSensor ||
      apkTelemetry.wirelessChargingDetected ||
      apkTelemetry.simNetworkLocked)
      ? [
          {
            id: 'faz3-deep-probes',
            component: 'Derin Donanım Ölçümleri (OLED Akım, Lensler, THD, GPS/NFC/Pusula)',
            expected: 'OLED Farkı • Tüm Lensler & AF • THD <%5 • Operatör Kilitsiz',
            actual: [
              apkTelemetry.oledCurrentMeasured
                ? `OLED Δ+${apkTelemetry.oledDeltaCurrentMa ?? 0} mA`
                : null,
              (apkTelemetry.physicalCameraTotalCount ?? 0) > 0
                ? `Lens: ${apkTelemetry.physicalCameraOpenedCount ?? 0}/${apkTelemetry.physicalCameraTotalCount}`
                : null,
              typeof apkTelemetry.speakerThdPercent === 'number' && apkTelemetry.speakerThdPercent >= 0
                ? `THD: %${apkTelemetry.speakerThdPercent.toFixed(1)}`
                : null,
              typeof apkTelemetry.stereoBalanceDiffDb === 'number' && apkTelemetry.stereoBalanceDiffDb >= 0
                ? `Stereo Δ${apkTelemetry.stereoBalanceDiffDb.toFixed(1)} dB`
                : null,
              apkTelemetry.gnssPermissionGranted
                ? `GPS: ${apkTelemetry.gnssVisibleSatellites ?? 0} uydu`
                : null,
              apkTelemetry.nfcTagDetected ? 'NFC Kart ✓' : null,
              apkTelemetry.hasMagnetometer && typeof apkTelemetry.magneticFieldUt === 'number'
                ? `Pusula: ${apkTelemetry.magneticFieldUt} µT`
                : null,
              apkTelemetry.hasHingeSensor && typeof apkTelemetry.hingeAngleDeg === 'number'
                ? `Menteşe: ${apkTelemetry.hingeAngleDeg}°`
                : null,
              apkTelemetry.wirelessChargingDetected ? 'Qi ✓' : null,
              (apkTelemetry.storageRand4kIops ?? 0) > 0
                ? `4KB: ${apkTelemetry.storageRand4kIops} IOPS`
                : null,
              apkTelemetry.simNetworkLocked ? 'SIM OPERATÖR KİLİTLİ!' : null,
            ]
              .filter(Boolean)
              .join(' • '),
            status: (apkTelemetry.simNetworkLocked ||
            report.findings.some((f) => f.id === 'sim-network-locked')
              ? 'changed'
              : report.findings.some(
                  (f) =>
                    f.id === 'oled-current-lcd-suspect' ||
                    f.id === 'physical-camera-lens-failed' ||
                    f.id === 'camera-autofocus-no-response' ||
                    f.id === 'speaker-thd-distortion' ||
                    f.id === 'stereo-balance-imbalance' ||
                    f.id === 'multi-mic-weak-channel' ||
                    f.id === 'magnetometer-abnormal' ||
                    f.id === 'storage-ufs-4k-slow'
                )
              ? 'attention'
              : 'normal') as RowStatus,
            statusLabel: apkTelemetry.simNetworkLocked
              ? 'SIM Kilitli!'
              : report.findings.some(
                  (f) =>
                    f.id === 'oled-current-lcd-suspect' ||
                    f.id === 'speaker-thd-distortion' ||
                    f.id === 'physical-camera-lens-failed'
                )
              ? 'Uyarı Var'
              : 'Doğrulandı',
          },
        ]
      : []),
  ];

  const normalCount = rows.filter((r) => r.status === 'normal').length;
  const attentionCount = rows.filter((r) => r.status === 'attention').length;
  const changedCount = rows.filter((r) => r.status === 'changed').length;

  return (
    <div className="pro-section-stack">
      {/* 3uTools-Style Verification Score Banner */}
      <section className={`verification-hero verdict-${report.verdict}`}>
        <div className="verification-hero-left">
          <div className="hero-verdict-badge">
            {report.verdict === 'clean' ? (
              <ShieldCheck size={18} />
            ) : report.verdict === 'risky' ? (
              <ShieldAlert size={18} />
            ) : (
              <AlertTriangle size={18} />
            )}
            <span>3uTools Tarzı Doğrulama Raporu • {report.verdictTitle}</span>
          </div>
          <h1>
            {report.identity.marketingName}{' '}
            <span className="muted-inline">({report.identity.modelCode})</span>
          </h1>
          <div className="verification-counters">
            <span className="v-chip v-normal">
              <CheckCircle2 size={14} /> {normalCount} Normal
            </span>
            <span className="v-chip v-warn">
              <AlertTriangle size={14} /> {attentionCount} Dikkat
            </span>
            <span className="v-chip v-bad">
              <ShieldAlert size={14} /> {changedCount} Riskli / Değişmiş
            </span>
          </div>
        </div>

        <div className="verification-hero-right">
          <div className="score-ring-box">
            <span className="score-label">Test Skoru</span>
            <strong className="score-number">{report.score}</strong>
            <span className="score-max">/ 100</span>
          </div>
          <div className="hero-action-stack">
            <button type="button" className="btn btn-primary" onClick={onOpenReportModal}>
              <FileText size={16} />
              <span>Resmi A4 PDF Al</span>
            </button>
            <button type="button" className="btn btn-outline-accent btn-sm" onClick={onOpenEdevlet}>
              <ExternalLink size={14} />
              <span>e-Devlet IMEI Penceresi</span>
            </button>
          </div>
        </div>
      </section>

      {/* Semantic Responsive Verification Table */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 id={captionId}>Bileşen Bazlı Fabrika vs Cihaz Karşılaştırma Tablosu</h2>
            <p className="card-subtitle">
              Her bir donanım ve yazılım imzası fabrika standartlarıyla karşılaştırılarak listelenir.
            </p>
          </div>
          {doneChecks < physicalChecks.length && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={onGoToTests}>
              Fiziksel Testlere Git ({doneChecks}/{physicalChecks.length})
            </button>
          )}
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-labelledby={captionId}
          className="verif-table-wrapper"
        >
          <table className="verif-table">
            <caption className="sr-only">
              Samsung cihaz donanım ve yazılım bileşen doğrulama tablosu
            </caption>
            <thead>
              <tr>
                <th scope="col">Bileşen / Kontrol</th>
                <th scope="col">Fabrika / Beklenen Değer</th>
                <th scope="col">Cihazdan Okunan Değer</th>
                <th scope="col">Sonuç</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className={`vrow-${row.status}`}>
                  <th scope="row">{row.component}</th>
                  <td data-label="Fabrika / Beklenen">{row.expected}</td>
                  <td data-label="Okunan Değer" className="v-actual-cell">
                    {row.actual}
                  </td>
                  <td data-label="Sonuç">
                    <span className={`v-badge vb-${row.status}`}>
                      {row.status === 'normal' ? (
                        <CheckCircle2 size={13} />
                      ) : row.status === 'changed' ? (
                        <ShieldAlert size={13} />
                      ) : row.status === 'attention' ? (
                        <AlertTriangle size={13} />
                      ) : (
                        <HelpCircle size={13} />
                      )}
                      <span>{row.statusLabel}</span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
