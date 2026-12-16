import {
  BtkVerificationStatus,
  CompanionApkTelemetry,
  DeviceAccounts,
  DeviceBattery,
  DeviceConnectivity,
  DeviceDisplayHardware,
  DeviceIdentity,
  DeviceInspectionReport,
  DevicePrivacyAudit,
  DeviceSecurity,
  DeviceSoftware,
  DeviceStability,
  DeviceStorage,
  InstalledAppInfo,
  OverallVerdict,
  PhysicalCheckItem,
  SmartRiskFinding,
} from './types';
import { lookupModelSpec, parseFlexibleSamsungDate } from './samsungDatabase';
import { isCorruptOrTestImei, verifyImeiTacAgainstModel } from './tacDatabase';
import {
  classifySpeakerThd,
  classifyStereoBalance,
  evaluateOledCurrentDelta,
  isSamsungS20S21TelephotoRestricted,
} from './audioMetrics';
import { evaluateTurkeyBtkCrossCheck, TURKEY_REGULATIONS_2026 } from './turkeyRegulations';

export const EDEVLET_IMEI_URL = 'https://www.turkiye.gov.tr/imei-sorgulama';

export const BTK_STATUS_LABELS: Record<BtkVerificationStatus, string> = {
  unchecked: 'Henüz Sorgulanmadı',
  registered_tr: 'Kayıtlı (İthalat / Resmi TR)',
  registered_passport: 'Kayıtlı (Yolcu Beraberi / Pasaport)',
  unregistered: 'Kayıt Dışı / Geçici Süreli',
  cloned_or_blacklisted: 'Klonlanmış / Çalıntı / İptal!',
};

/**
 * Maps the text shown on the e-Devlet / BTK IMEI result page to a status.
 * Order matters: "kayıtlı değil" contains "kayıtlı", clone/stolen wins over everything.
 * Returns null when the page does not look like a result (e.g. still on the form / captcha).
 */
export function classifyBtkResultText(rawText: string): BtkVerificationStatus | null {
  const t = (rawText || '')
    .toLocaleLowerCase('tr-TR')
    .replace(/\s+/g, ' ');
  if (!t.trim()) return null;
  if (/klon|çalıntı|kayıp|kaçak|kara ?liste|iptal edil|kapatıl|bloke/.test(t)) {
    return 'cloned_or_blacklisted';
  }
  if (/kayıtsız|kayıt ?dışı|kayıtlı değil|kayıtlı olmayan|kaydı bulunama|kayıt bulunama/.test(t)) {
    return 'unregistered';
  }
  if (/yolcu beraberi|pasaport/.test(t)) return 'registered_passport';
  if (/(ithalat|üretim|imalat)[^.]{0,80}kayıt|kayıtlı|kayıt edil/.test(t)) return 'registered_tr';
  return null;
}

const CRITICAL_PHYSICAL_IDS = new Set([
  'amoled-black-burnin',
  'multitouch-edge',
  'earpiece-speaker',
  'microphone-db',
  'camera-torch-imei',
]);

export function evaluateDeviceRisks(params: {
  identity: DeviceIdentity;
  software: DeviceSoftware;
  security: DeviceSecurity;
  battery: DeviceBattery;
  storage: DeviceStorage;
  displayHardware: DeviceDisplayHardware;
  physicalChecks?: PhysicalCheckItem[];
  apkTelemetry?: CompanionApkTelemetry | null;
  btkStatus?: BtkVerificationStatus;
  referenceDate?: Date;
  /** Result of the installed-app scan; undefined = not scanned yet. */
  suspiciousApps?: InstalledAppInfo[];
  connectivity?: DeviceConnectivity;
  accounts?: DeviceAccounts | null;
  stability?: DeviceStability | null;
  privacyAudit?: DevicePrivacyAudit | null;
}): {
  findings: SmartRiskFinding[];
  verdict: OverallVerdict;
  verdictTitle: string;
  verdictSubtitle: string;
  score: number;
} {
  const {
    identity,
    software,
    security,
    battery,
    storage,
    displayHardware,
    physicalChecks = [],
    apkTelemetry = null,
    btkStatus = 'unchecked',
    referenceDate = new Date(),
    suspiciousApps,
    connectivity,
    accounts,
    stability = null,
    privacyAudit = null,
  } = params;
  const findings: SmartRiskFinding[] = [];
  let score = 100;

  // 0. Non-Samsung device warning
  if (identity.isSamsungDevice === false) {
    score -= 15;
    findings.push({
      id: 'non-samsung-device',
      severity: 'warning',
      title: `Bu Cihaz Samsung Değil (${identity.manufacturer || 'Farklı Marka'})`,
      description:
        'SamCheck özellikle Samsung cihazların Knox, bölge kodu (CSC) ve ekran parmak izi verileri için tasarlanmıştır. Bu cihazda Samsung’a özel güvenlik ve menşei kontrolleri uygulanamaz.',
    });
  }

  // 1. Screen Originality, Resolution Downgrade & Under-Display Fingerprint Forensics
  if (displayHardware.hzMismatch && displayHardware.expectedMaxHz && displayHardware.reportedMaxHz) {
    score -= 32;
    findings.push({
      id: 'screen-hz-mismatch',
      severity: 'critical',
      title: `Yan Sanayi Ekran Şüphesi: Fabrika ${displayHardware.expectedMaxHz} Hz Yerine Maksimum ${displayHardware.reportedMaxHz} Hz Algılandı`,
      description: `${identity.marketingName} orijinalde ${displayHardware.expectedMaxHz} Hz (${displayHardware.expectedPanelType}) panel ile üretilir; ancak takılı ekran sisteme en fazla ${displayHardware.reportedMaxHz} Hz bildiriyor. Cihaza düşük yenileme hızlı yan sanayi ekran takılmış olma ihtimali çok yüksektir.`,
    });
  }

  if (
    displayHardware.resolutionDowngradeSuspected &&
    displayHardware.expectedMaxWidthPx &&
    displayHardware.reportedMaxWidthPx
  ) {
    score -= 25;
    findings.push({
      id: 'screen-resolution-downgrade',
      severity: 'critical',
      title: `Yan Sanayi Panel Şüphesi: Fabrika ${displayHardware.expectedMaxWidthPx}p Yerine En Fazla ${displayHardware.reportedMaxWidthPx}p Destekleniyor`,
      description: `${identity.marketingName} orijinalde QHD+ (${displayHardware.expectedMaxWidthPx} px genişlik) ekran ile üretilir; ancak cihazdaki ekranın desteklediği en yüksek genişlik ${displayHardware.reportedMaxWidthPx} px görünüyor. Düşük çözünürlüklü yan sanayi ekran takılmış olabilir.`,
    });
  }

  if (displayHardware.fpUidMatched === false || displayHardware.fpCalibrationOk === false) {
    score -= 28;
    findings.push({
      id: 'fod-uid-mismatch',
      severity: 'critical',
      title: 'Ekran Altı Parmak İzi Kalibrasyon / Fabrika Kimlik (EFS UID) Uyuşmazlığı',
      description:
        displayHardware.fpUidMatched === false
          ? 'Ekran altı parmak izi okuyucusunun donanım kimliği (Sensor UID) ile anakarttaki fabrika kaydı (EFS UID) eşleşmiyor. Ekran veya parmak izi modülü yetkili servis kalibrasyonu yapılmadan değiştirilmiş.'
          : 'Ekran altı parmak izi sensörü kalibrasyon hatası bildiriyor. Yan sanayi ekran montajı veya hatalı ön cam değişimi parmak izi okuyucusunu devre dışı bırakmış olabilir.',
    });
  } else if (
    displayHardware.fpUidMatched === true &&
    displayHardware.fpCalibrationOk === true &&
    !displayHardware.hzMismatch &&
    !displayHardware.resolutionDowngradeSuspected
  ) {
    findings.push({
      id: 'screen-fod-original',
      severity: 'good',
      title: 'Ekran Altı Parmak İzi Fabrika Eşleşmesi ve Panel İmzası Doğrulandı',
      description: `Parmak izi sensör kimliği (${
        displayHardware.fpSensorModel || 'FOD'
      }) anakart EFS kaydıyla birebir eşleşiyor${
        displayHardware.touchIcVendor
          ? ` ve dokunmatik kontrolcü (${displayHardware.touchIcVendor}) aktif`
          : ''
      }. Yine de revize (ön cam değişimi) veya AMOLED yanığı kontrolü için aşağıdaki "%100 Parlaklık + Saf Siyah/Beyaz" testini çalıştırın.`,
    });
  }

  // APK multi-touch, biometric hardware & deep stress test forensics
  if (apkTelemetry) {
    if (!apkTelemetry.hasJazzhandMultitouch && identity.isSamsungDevice !== false) {
      // A software feature declaration, not proof of a replaced screen: inform, don't penalise
      findings.push({
        id: 'apk-limited-multitouch-driver',
        severity: 'info',
        title: 'Sınırlı Çoklu Dokunmatik Sürücüsü Algılandı',
        description:
          'Telefon yazılımı 5+ parmak çoklu dokunma özelliğini (Jazzhand) beyan etmiyor. Bazı modeller bunu fabrikadan beyan etmez; tek başına ekran değişimi kanıtı değildir. 2. testte 5-10 parmak basarak teyit edin.',
      });
    }

    if (apkTelemetry.biometricHwStatus === 'HW_UNAVAILABLE') {
      // Can also be returned temporarily (lock-out, sensor busy): critical only when the
      // ADB fingerprint forensics independently point to a replaced / uncalibrated sensor.
      const corroborated =
        displayHardware.fpUidMatched === false || displayHardware.fpCalibrationOk === false;
      score -= corroborated ? 22 : 10;
      findings.push({
        id: 'apk-biometric-hw-unavailable',
        severity: corroborated ? 'critical' : 'warning',
        title: 'Parmak İzi Sensör Donanımı Kullanılamıyor (HW_UNAVAILABLE)',
        description:
          'Android biyometrik servisi parmak izi okuyucu donanımının yanıt vermediğini bildiriyor. Ekran/sensör değişimi sırasında kablo zarar görmüş veya kalibrasyon bozulmuş olabilir. Geçici kilitlenme ihtimaline karşı Ayarlar > Biyometri bölümünden parmak izi eklemeyi deneyin.',
      });
    }

    let stressHadIssue = false;
    // Voltage sag only means something when measured on battery: on USB the charger props the
    // voltage up (hides a weak battery) and the reading is not trustworthy either way.
    // Samsung only lets apps see a voltage refreshed every ~10 s: if it never changed during the
    // load stage there is no real measurement (a "0 mV sag" would falsely look perfect).
    const voltFresh = apkTelemetry.stressVoltChanges === undefined || apkTelemetry.stressVoltChanges > 0;
    const sagReliable = apkTelemetry.stressOnBattery === true && voltFresh;

    if (apkTelemetry.autoStressCompleted && apkTelemetry.stressOnBattery === true && !voltFresh) {
      findings.push({
        id: 'apk-stress-volt-stale',
        severity: 'info',
        title: 'Pil Voltajı Yük Altında Ölçülemedi',
        description:
          'Kablo çıkarıldı ancak telefon ölçüm süresince voltaj değerini yenilemedi. Pil sağlığı için döngü sayısı ve kapasite sonuçlarına bakın; gerekirse otomatik testi tekrarlayıp kabloyu daha uzun süre çıkarılmış bırakın.',
      });
    }

    if (apkTelemetry.autoStressCompleted && apkTelemetry.stressOnBattery !== true) {
      findings.push({
        id: 'apk-stress-on-charger',
        severity: 'info',
        title: 'Pil Voltaj Testi Şarjdayken Yapıldı — Sonuç Kesin Değil',
        description:
          'Stres testinin pil aşamasında USB kablosu takılıydı; şarj akımı voltaj düşüşünü gizler. Kesin pil sonucu için testi tekrar başlatın ve telefon "ÇIKARIN" dediğinde kabloyu çıkarın, telefon titreyip "TEKRAR TAKIN" dediğinde geri takın.',
      });
    }

    if (
      sagReliable &&
      ((apkTelemetry.stressVoltSagMv !== undefined && apkTelemetry.stressVoltSagMv >= 280) ||
        (apkTelemetry.stressBatteryDropPct !== undefined && apkTelemetry.stressBatteryDropPct >= 4))
    ) {
      stressHadIssue = true;
      score -= 24;
      findings.push({
        id: 'apk-stress-voltage-sag',
        severity: 'critical',
        title: `Tam Yük Stres Testinde Ağır Batarya Voltaj Çökmesi (Δ${apkTelemetry.stressVoltSagMv ?? '?'} mV)`,
        description: `10 saniyelik tam CPU + parlaklık + flaş yükü altında batarya voltajı ${apkTelemetry.stressStartVoltMv ?? '?'} mV seviyesinden ${apkTelemetry.stressMinVoltMv ?? '?'} mV seviyesine çöktü (şarj düşüşü: %${apkTelemetry.stressBatteryDropPct ?? 0}). Pil sayacı sıfırlanmış olsa bile bu yüksek iç direnç, bataryanın ömrünü doldurduğunu veya kalitesiz yan sanayi pil takıldığını kanıtlar.`,
      });
    } else if (sagReliable && apkTelemetry.stressVoltSagMv !== undefined && apkTelemetry.stressVoltSagMv >= 200) {
      stressHadIssue = true;
      score -= 10;
      findings.push({
        id: 'apk-stress-voltage-sag-mild',
        severity: 'warning',
        title: `Yük Altında Orta Düzey Batarya Voltaj Düşüşü (Δ${apkTelemetry.stressVoltSagMv} mV)`,
        description:
          'Yoğun yük testinde batarya voltajında belirgin dalgalanma görüldü; pil yaşına bağlı iç direnç artışı başlamış olabilir.',
      });
    }

    if (
      (apkTelemetry.cpuThrottlePercent !== undefined && apkTelemetry.cpuThrottlePercent >= 38) ||
      (apkTelemetry.stressPeakTempC !== undefined && apkTelemetry.stressPeakTempC >= 46)
    ) {
      stressHadIssue = true;
      score -= 10;
      findings.push({
        id: 'apk-stress-thermal-throttle',
        severity: 'warning',
        title: `Stres Testinde Yüksek Isınma / Termal Kısma (%${apkTelemetry.cpuThrottlePercent ?? 0} Hız Düşüşü)`,
        description: `10 saniyelik tam yükte sıcaklık ${apkTelemetry.stressPeakTempC?.toFixed(1) ?? '?'} °C değerine çıktı ve işlemci performans kıstı. Cihazın termal soğutma bloğu veya anakart güç tüketimi kontrol edilmelidir.`,
      });
    }

    if (apkTelemetry.storageIntegrityOk === false) {
      stressHadIssue = true;
      score -= 30;
      findings.push({
        id: 'apk-storage-integrity-fail',
        severity: 'critical',
        title: 'Depolama (UFS / NAND) Veri Bütünlüğü Testi Başarısız!',
        description:
          '32 MB okuma/yazma testinde veri bozulması tespit edildi. Cihazın dahili depolama çipi (UFS/eMMC) arızalanmaya başlamış olabilir.',
      });
    }

    if (apkTelemetry.ramIntegrityOk === false) {
      stressHadIssue = true;
      score -= 30;
      findings.push({
        id: 'apk-ram-integrity-fail',
        severity: 'critical',
        title: 'RAM Bellek Bit Bütünlüğü Hatası Tespit Edildi!',
        description:
          'Bellek stres testinde yazılan bit deseni okunurken hata oluştu. Anakart RAM arızası riski çok yüksektir.',
      });
    }

    if (apkTelemetry.cameraLiveOpenPassed === false) {
      stressHadIssue = true;
      score -= 22;
      findings.push({
        id: 'apk-camera-live-open-fail',
        severity: 'critical',
        title: 'Kamera Modülü Canlı Donanım Açılış Testinde Yanıt Vermedi!',
        description: `Camera2 canlı açılış testinde hata alındı${apkTelemetry.cameraLiveError ? ` (${apkTelemetry.cameraLiveError})` : ''}. Kamera soketi kopuk, sıvı temaslı veya modül arızalı olabilir.`,
      });
    }

    if (apkTelemetry.autoStressCompleted && apkTelemetry.acousticLoopbackPassed === false) {
      stressHadIssue = true;
      score -= 12;
      findings.push({
        id: 'apk-acoustic-loopback-fail',
        severity: 'warning',
        title: 'Otomatik Akustik Döngü Testi Başarısız (Hoparlör ↔ Mikrofon)',
        description:
          'Hoparlörden çalınan 1000/2000 Hz test tonu mikrofondan yeterli netlikte algılanamadı. Hoparlör kısık veya alt mikrofon tıkanmış/arızalı olabilir.',
      });
    }

    if (apkTelemetry.autoStressCompleted && apkTelemetry.vibrationAutoVerified === false) {
      stressHadIssue = true;
      score -= 8;
      findings.push({
        id: 'apk-vibration-auto-fail',
        severity: 'warning',
        title: 'Titreşim Motoru İvmeölçer Tarafından Algılanmadı',
        description:
          'Otomatik titreşim darbesi sırasında ivmeölçer yeterli mekanik sarsıntı kaydetmedi. Titreşim motoru arızalı veya gevşemiş olabilir.',
      });
    }

    if (apkTelemetry.autoStressCompleted && !stressHadIssue) {
      findings.push({
        id: 'apk-auto-stress-passed',
        severity: 'good',
        title: 'Otomatik Tam Yük Stres & Donanım Testleri Başarıyla Geçti',
        description: `CPU Skor: ${apkTelemetry.cpuStressScore ?? '-'} (Kısma %${apkTelemetry.cpuThrottlePercent ?? 0}), Voltaj Çökmesi: Δ${apkTelemetry.stressVoltSagMv ?? 0} mV, Depolama: ${apkTelemetry.storageWriteMbps ?? '-'} / ${apkTelemetry.storageReadMbps ?? '-'} MB/s, Akustik Döngü, Titreşim ve Kamera donanımı doğrulandı.`,
      });
    }
  }

  // 2. Origin / Türkiye vs Yurtdışı & SamFw CSC Spoofing check
  if (identity.origin === 'FOREIGN') {
    const isTamperedCsc =
      Boolean(identity.cscTampered) ||
      (identity.cscCode === 'TUR' &&
        (identity.hardwareRegionHint !== null ||
          Boolean(identity.activatedCscCode && identity.activatedCscCode !== 'TUR')));
    score -= isTamperedCsc ? 28 : 22;
    findings.push({
      id: 'foreign-origin-imei',
      severity: isTamperedCsc ? 'critical' : 'warning',
      title: isTamperedCsc
        ? 'Yurtdışı Cihaz — Bölge Kodu (TUR) Sonradan Değiştirilmiş!'
        : 'Yurtdışı Cihazı — BTK / e-Devlet IMEI Kaydını Mutlaka Sorgulayın',
      description: isTamperedCsc
        ? identity.activatedCscCode && identity.activatedCscCode !== 'TUR'
          ? `Cihazın aktif yazılım bölge kodu Türkiye (TUR) görünse de fabrika ilk aktivasyon kodu "${identity.activatedCscCode}" (yurtdışı) olarak kayıtlıdır. Bölge kodu SamFw gibi bir araçla sonradan TUR yapılmış olabilir. Satın almadan önce *#06# ile ekrandaki IMEI numarasını mutlaka e-Devlet üzerinden sorgulayın.`
          : `Cihazın yazılım bölge kodu Türkiye (TUR) görünse de model numarası (${identity.modelCode}) ${identity.hardwareRegionHint} olduğunu gösteriyor. Satın almadan önce *#06# ile ekrandaki IMEI numarasını e-Devlet üzerinden kontrol edin.`
        : `Bu telefon Samsung Türkiye distribütör çıkışlı değil (${identity.cscCountryLabel}). Kayıtsız yurtdışı cihazlar Türkiye'de yıl içinde sınırlı süre şebeke alır; ayrıca sonradan "server kaydı / IMEI atma" yapılıp yapılmadığını görmek için telefonda *#06# tuşlayıp çıkan IMEI'yi e-Devlet'te sorgulayın.`,
      actionLabel: "e-Devlet IMEI Sorgulama'yı Aç",
      actionUrl: EDEVLET_IMEI_URL,
    });
  } else if (identity.origin === 'UNKNOWN') {
    score -= 10;
    findings.push({
      id: 'unknown-origin',
      severity: 'warning',
      title: 'Cihaz Menşei Otomatik Doğrulanamadı',
      description:
        'Telefonun ülke/bölge kodu (CSC) standart biçimde okunamadı. Garanti ve kayıt durumundan emin olmak için telefonda *#06# tuşlayarak IMEI numarasını e-Devlet üzerinden kontrol etmeniz önerilir.',
      actionLabel: "e-Devlet IMEI Sorgulama'yı Aç",
      actionUrl: EDEVLET_IMEI_URL,
    });
  } else {
    findings.push({
      id: 'tr-official-origin',
      severity: 'good',
      title: 'Samsung Türkiye (TUR) Bölge Kodu Doğrulandı',
      description:
        'Cihaz resmi Türkiye yazılım ve donanım varyantına sahip. Yine de ikinci el alımda fiziksel kutu/fatura üzerindeki IMEI ile telefonda *#06# ekranındaki IMEI numarasının birebir eşleştiğini teyit edin.',
      actionLabel: 'e-Devlet IMEI Kontrolü',
      actionUrl: EDEVLET_IMEI_URL,
    });
  }

  // 2b. IMEI Certificate & Baseband integrity
  if (identity.imeiCertStatus && identity.imeiCertStatus.toUpperCase() === 'NG') {
    score -= 35;
    findings.push({
      id: 'imei-cert-ng',
      severity: 'critical',
      title: 'IMEI Sertifika Durumu Hatalı (NG) — Şebeke / IMEI Müdahalesi Şüphesi',
      description:
        'Telefonun modem/şebeke sertifikası "NG" (geçersiz) bildiriyor. Cihaza sonradan IMEI yaması (Patch Certificate) yapılmış veya modem dosyası bozulmuş olabilir; fabrika sıfırlaması sonrası şebeke tamamen gidebilir.',
    });
  } else if (
    identity.basebandVersion !== undefined &&
    identity.basebandVersion !== null &&
    identity.basebandVersion.toLowerCase() === 'unknown'
  ) {
    score -= 15;
    findings.push({
      id: 'baseband-unknown',
      severity: 'warning',
      title: 'Modem / Anabant Sürümü Okunamıyor (Bilinmiyor)',
      description:
        'Cihazın şebeke modemi (Baseband) sürümü boş veya bilinmiyor dönüyor. Anakart şebeke arızası veya hatalı IMEI yazılımı riski için mutlaka SIM kart takıp arama testi yapın.',
    });
  }

  // 2c. BTK / e-Devlet User-Verified IMEI Registration Status
  if (btkStatus === 'cloned_or_blacklisted') {
    score -= 50;
    findings.push({
      id: 'btk-imei-blacklisted',
      severity: 'critical',
      title: 'BTK / e-Devlet: Klonlanmış, Çalıntı veya İptal Edilmiş IMEI!',
      description:
        'e-Devlet sorgusunda bu IMEI numarasının klonlandığı, çalıntı bildirimi aldığı veya BTK tarafından kapatıldığı işaretlendi. Bu cihaz Türkiye şebekelerinde kullanılamaz ve hukuki risk taşır.',
    });
  } else if (btkStatus === 'unregistered') {
    score -= 20;
    findings.push({
      id: 'btk-imei-unregistered',
      severity: 'warning',
      title: `BTK / e-Devlet: Kayıt Dışı IMEI (${TURKEY_REGULATIONS_2026.imeiRegistrationFeeFormatted} Harç Gerekir)`,
      description: `e-Devlet sorgusunda cihazın kayıt dışı olduğu doğrulandı. Kayıtsız cihazlar her IMEI yuvasında yılda en fazla ${TURKEY_REGULATIONS_2026.unregisteredUsageDaysPerImei} gün şebeke alır; yurda girişten itibaren ${TURKEY_REGULATIONS_2026.passportRegistrationDeadlineDays} gün içinde ${TURKEY_REGULATIONS_2026.imeiRegistrationFeeFormatted} IMEI kayıt harcı ödenmezse kapatılır.`,
    });
  } else if (btkStatus === 'registered_passport') {
    score -= 8;
  } else if (btkStatus === 'registered_tr') {
    findings.push({
      id: 'btk-imei-verified-tr',
      severity: 'good',
      title: 'BTK / e-Devlet: Resmi İthalat Kayıtlı IMEI Doğrulandı',
      description:
        'e-Devlet sorgusunda cihazın IMEI numarasının ithalat yoluyla resmi kayıtlı olduğu kullanıcı tarafından teyit edildi.',
    });
  }

  // 2d. Faz 4 (TASK-016) — 2026 Turkey BTK 3-year passport SIM lock & TUR CSC mismatch cross-check
  const trBtkCross = evaluateTurkeyBtkCrossCheck({
    btkStatus,
    cscCode: identity.cscCode,
    activatedCscCode: identity.activatedCscCode,
    origin: identity.origin,
  });
  score -= trBtkCross.scorePenalty;
  for (const f of trBtkCross.findings) {
    if (f.id === 'btk-unregistered-2026-cost') continue; // already merged above
    findings.push(f);
  }

  // 3. Knox Warranty Bit (0x1 / unreadable) & Knox Guard / MDM Lock
  if (security.knoxTripped === true) {
    score -= 40;
    findings.push({
      id: 'knox-tripped',
      severity: 'critical',
      title: 'Knox Güvenlik Sayacı Bozulmuş (Yazılımsal Müdahale Görmüş)',
      description:
        'Cihazın donanımsal Knox güvenlik sigortası (0x1) kalıcı olarak tetiklenmiş. Bu durum telefona daha önce root atıldığını, resmi olmayan yazılım yüklendiğini veya IMEI/sistem müdahalesi yapıldığını gösterir. Güvenli Klasör, Samsung Pass, Samsung Wallet ve bazı bankacılık güvenlik özellikleri bu cihazda kalıcı olarak çalışmaz.',
    });
  } else if (security.knoxTripped === false) {
    findings.push({
      id: 'knox-clean',
      severity: 'good',
      title: 'Knox Güvenlik Sayacı Orijinal (0x0 — Müdahalesiz)',
      description:
        'Cihazın donanımsal Knox güvenlik sayacı bozulmamış. Güvenli Klasör, Samsung Pass ve resmi yazılım bütünlüğü korunuyor.',
    });
  } else if (identity.isSamsungDevice !== false) {
    score -= 8;
    findings.push({
      id: 'knox-unreadable',
      severity: 'warning',
      title: 'Knox Güvenlik Sayacı Okunamadı — Manuel Teyit Önerilir',
      description:
        'Cihazın Knox garanti bayrağı (warranty_bit) sistemden okunamadı. Bazı gizlenmiş root yazılımları bu alanı silebilir; emin olmak için cihazda Güvenli Klasör veya Samsung Pass açılıyor mu kontrol edin.',
    });
  }

  const kgUpper = (security.knoxGuardState || '').trim().toUpperCase();
  const isKgRisky =
    kgUpper === 'LOCKED' ||
    kgUpper === 'PRENORMAL' ||
    kgUpper === 'ACTIVE' ||
    kgUpper === 'BLINKING';
  if (security.mdmOwnerDetected || isKgRisky) {
    score -= 45;
    findings.push({
      id: 'knox-guard-mdm-lock',
      severity: 'critical',
      title: security.mdmOwnerDetected
        ? 'Uzaktan Kilitlenme Riski: Kurumsal Cihaz Yönetimi (MDM / Device Owner) Aktif!'
        : `Uzaktan Kilitlenme Riski: Knox Guard Kilidi Tespit Edildi (${security.knoxGuardState})`,
      description:
        'Bu cihazda kurumsal yönetim (MDM) veya taksitli/operatör Knox Guard kilidi görünüyor. Faturası veya taksiti ödenmediğinde cihaz uzaktan kilitlenip tamamen kullanılamaz hale gelebilir. Kesinlikle resmi fatura ve kilit kaldırma teyidi olmadan satın almayın.',
    });
  }

  // 3b. Hardware-signed proof (Android Key Attestation): cannot be faked by hidden root
  const att = security.hardwareAttestation;
  if (att) {
    if (att.status === 'verified' && att.securityLevel && att.securityLevel !== 'Software') {
      const hwUnlocked =
        att.deviceLocked === false || (att.verifiedBootState !== null && att.verifiedBootState !== 'Verified');
      if (hwUnlocked) {
        const propsClaimLocked = security.bootloaderLocked !== false;
        score -= propsClaimLocked ? 35 : 5;
        findings.push({
          id: 'hw-attest-unlocked',
          severity: 'critical',
          title: propsClaimLocked
            ? 'Gizlenmiş Müdahale: Donanım İmzası Bootloader\'ın Açık Olduğunu Kanıtlıyor!'
            : 'Donanım İmzasıyla Teyit: Bootloader Açık / Doğrulanmamış Açılış',
          description: `Telefonun güvenli donanımı (${att.securityLevel}) Google zinciriyle imzalı olarak "kilit: ${
            att.deviceLocked === false ? 'AÇIK' : 'kilitli'
          }, açılış: ${att.verifiedBootState ?? '?'}" bildiriyor.${
            propsClaimLocked
              ? ' Sistem ayarları ise kilitli/temiz görünüyor; bu, root veya değiştirilmiş yazılımın gizlendiğini gösterir. Diğer "temiz" sonuçlara güvenmeyin.'
              : ''
          }`,
        });
      } else {
        findings.push({
          id: 'hw-attest-verified',
          severity: 'good',
          title: 'Donanım İmzalı Doğrulama Geçti (Kilitli + Doğrulanmış Açılış)',
          description: `Telefonun güvenli donanımı (${att.securityLevel}) bootloader'ın kilitli ve açılışın doğrulanmış olduğunu Google kök sertifikasına (${
            att.rootLabel
          }) bağlı imzayla kanıtladı${att.revocationChecked ? '; anahtar iptal listesinde değil' : ''}. Bu sonuç gizlenmiş root ile taklit edilemez.`,
        });
      }

      if (att.osPatchLevel && software.securityPatchDate) {
        const propPatch = software.securityPatchDate.replace(/\D/g, '').slice(0, 6);
        const hwPatch = String(att.osPatchLevel).slice(0, 6);
        if (propPatch.length === 6 && hwPatch.length === 6 && propPatch !== hwPatch) {
          score -= 12;
          findings.push({
            id: 'hw-attest-patch-mismatch',
            severity: 'warning',
            title: `Yazılım Sürüm Bilgisi Tutarsız (Sistem: ${propPatch.slice(0, 4)}-${propPatch.slice(4)} / Donanım: ${hwPatch.slice(0, 4)}-${hwPatch.slice(4)})`,
            description:
              'Sistemin gösterdiği güvenlik yaması tarihi ile güvenli donanımın imzaladığı tarih farklı. Sistem bilgileri değiştirilmiş (sahte sürüm) olabilir.',
          });
        }
      }
    } else if (att.status === 'verified') {
      findings.push({
        id: 'hw-attest-software-only',
        severity: 'info',
        title: 'Donanım Güvenli Bölgesi Bulunamadı (Yalnızca Yazılım Doğrulaması)',
        description: 'Bu cihaz anahtar doğrulamasını donanım yerine yazılımla yaptı; bootloader durumu donanımla kanıtlanamadı.',
      });
    } else if (att.status === 'revoked') {
      score -= 30;
      findings.push({
        id: 'hw-attest-revoked',
        severity: 'critical',
        title: 'Sahte Güvenlik Kanıtı: İptal Edilmiş (Sızdırılmış) Donanım Anahtarı!',
        description:
          'Cihazın sunduğu donanım anahtarı Google tarafından iptal edilmiş. Bu genellikle sızdırılmış bir "keybox" ile root gizleme yapıldığını gösterir.',
      });
    } else if (att.status !== 'parse_error') {
      score -= 15;
      findings.push({
        id: 'hw-attest-invalid',
        severity: 'warning',
        title: 'Donanım İmzalı Doğrulama Geçersiz',
        description: `Cihazın sunduğu güvenlik sertifikası doğrulanamadı (${
          att.detail || att.status
        }). Cihaz sahte bir güvenlik kanıtı üretiyor olabilir; bootloader ve root sonuçlarına temkinli yaklaşın.`,
      });
    }
  }

  // 4. Bootloader, VBMeta, SELinux & Root / Unofficial ROM checks
  if (security.bootloaderLocked === false) {
    score -= 25;
    findings.push({
      id: 'bootloader-unlocked',
      severity: 'critical',
      title: 'Önyükleyici (Bootloader) Kilidi Açık',
      description:
        'Telefonun fabrika güvenlik kilidi (Bootloader) açık bırakılmış. Bu durum cihazın yazılımının değiştirilebildiğini, resmi OTA güncellemelerini alamayabileceğini ve bankacılık uygulamalarında güvenlik uyarısı verebileceğini gösterir.',
    });
  } else if (security.vbmetaUnlocked === true) {
    score -= 20;
    findings.push({
      id: 'vbmeta-unlocked',
      severity: 'critical',
      title: 'Önyükleme Bütünlük Koruması (VBMeta) Devre Dışı',
      description:
        'Sistem açılış imza doğrulaması (vbmeta) kilitli değil. Cihazda yamalı yazılım veya yetkisiz sistem değişikliği bulunabilir.',
    });
  }

  if (security.isRooted || !security.isOfficialRom) {
    score -= 25;
    findings.push({
      id: 'root-or-custom-rom',
      severity: 'critical',
      title: security.isRooted
        ? 'Cihazda Root (Yetkisiz Yönetici Erişimi) Tespit Edildi'
        : 'Resmi Olmayan Test/Özel Yazılım Tespit Edildi',
      description:
        'Sistem dosyalarında yönetici (su/root/Magisk) erişimi veya imzasız yazılım izi bulundu. İkinci el kullanımda kişisel veri güvenliği ve şebeke sıfırlama risklerine karşı dikkatli olunmalıdır (sıfırlama sonrası şebeke gidebilir).',
    });
  }

  if (security.selinuxEnforcing === false) {
    score -= 22;
    findings.push({
      id: 'selinux-permissive',
      severity: 'critical',
      title: 'SELinux Güvenlik Koruması Devre Dışı (Permissive)',
      description:
        'Android çekirdek güvenliği (SELinux) koruma modunda değil. Bu durum cihaza özel çekirdek, gizli root veya IMEI müdahalesi yapıldığını gösterir.',
    });
  }

  // 4a. Signed-in accounts: Google = FRP lock after reset, Samsung = Reactivation Lock
  if (accounts && accounts.readOk) {
    const g = accounts.googleAccountCount;
    const sm = accounts.samsungAccountCount;
    if (g > 0 || sm > 0) {
      score -= 10;
      const parts = [
        g > 0 ? `${g} Google hesabı (sıfırlama sonrası FRP kilidi)` : null,
        sm > 0 ? `${sm} Samsung hesabı (Reactivation Lock / Find My Mobile)` : null,
      ].filter(Boolean);
      findings.push({
        id: 'accounts-frp-lock-risk',
        severity: 'warning',
        title: `Telefonda Hâlâ Hesap Açık: ${parts.join(' + ')}`,
        description:
          'Satıcının hesapları telefondan çıkarılmadan cihaz sıfırlanırsa telefon "Google doğrulaması / Samsung hesabı" ekranında kilitlenir ve yeni sahibi kullanamaz. Teslimden önce Ayarlar > Hesaplar ve yedekleme > Hesapları yönet bölümünden tüm hesaplar kaldırılmalı, ardından fabrika ayarlarına sıfırlanmalıdır.',
      });
    } else {
      findings.push({
        id: 'accounts-clean',
        severity: 'good',
        title: 'Google / Samsung Hesap Kilidi Yok',
        description:
          'Telefonda açık Google veya Samsung hesabı bulunmuyor; sıfırlama sonrası FRP / Reactivation Lock riski görünmüyor.',
      });
    }
  }

  // 4a-2. SIM / network, Wi-Fi antenna, Bluetooth, charging port
  if (connectivity) {
    if (connectivity.simInserted === false) {
      findings.push({
        id: 'network-no-sim',
        severity: 'info',
        title: 'SIM Kart Takılı Değil — Şebeke Testi Yapılamadı',
        description:
          'Şebeke (sinyal, arama) ve IMEI kaydı ile hat çalışıp çalışmadığını görmek için telefona bir SIM kart takıp sayfayı yenileyin.',
      });
    } else if (connectivity.simInserted === true && connectivity.simLocked) {
      findings.push({
        id: 'network-sim-locked',
        severity: 'info',
        title: 'SIM Kart PIN / Ağ Kilidi Bekliyor',
        description: 'SIM PIN kodunu girdikten sonra şebeke testi otomatik tamamlanır.',
      });
    } else if (connectivity.simInserted === true && connectivity.voiceServiceState) {
      if (connectivity.voiceServiceState === 'IN_SERVICE') {
        findings.push({
          id: 'network-in-service',
          severity: 'good',
          title: `SIM ve Şebeke Çalışıyor (${connectivity.networkType || 'Hücresel'}${
            connectivity.signalLevel !== null ? `, sinyal ${connectivity.signalLevel}/4` : ''
          })`,
          description:
            'Takılı SIM kart şebekeye kayıt oldu. Modem, anten ve IMEI şu an hat alıyor; yine de kısa bir arama testi yapmanız önerilir.',
        });
      } else {
        score -= 18;
        findings.push({
          id: 'network-no-service',
          severity: 'warning',
          title: `SIM Takılı Ama Şebeke Yok (${connectivity.voiceServiceState})`,
          description:
            'SIM kart okunuyor fakat telefon şebekeye kayıt olamıyor. IMEI kapatılmış/kayıtsız olabilir, modem veya anten arızalı olabilir. e-Devlet IMEI sorgusunu yapın ve başka bir SIM ile tekrar deneyin.',
          actionLabel: "e-Devlet IMEI Sorgulama'yı Aç",
          actionUrl: EDEVLET_IMEI_URL,
        });
      }
    }

    if (connectivity.wifiNetworksFound !== null) {
      if (connectivity.wifiNetworksFound === 0) {
        score -= 10;
        findings.push({
          id: 'wifi-antenna-no-networks',
          severity: 'warning',
          title: 'Wi-Fi Anten Testi: Hiç Kablosuz Ağ Bulunamadı',
          description:
            'Otomatik Wi-Fi taramasında çevrede hiçbir ağ görülmedi. Ortamda Wi-Fi yayını varsa Wi-Fi anteni veya çipi arızalı olabilir; bir modeme bağlanarak teyit edin.',
        });
      } else {
        findings.push({
          id: 'wifi-antenna-ok',
          severity: 'good',
          title: `Wi-Fi Anteni Çalışıyor (${connectivity.wifiNetworksFound} ağ bulundu${
            connectivity.wifiSaw5Ghz ? ', 5 GHz dahil' : ''
          })`,
          description: `Otomatik taramada ${connectivity.wifiNetworksFound} kablosuz ağ algılandı${
            connectivity.wifiStrongestRssi !== null
              ? ` (en güçlü sinyal ${connectivity.wifiStrongestRssi} dBm)`
              : ''
          }. Wi-Fi ayarınız test sonrası eski haline döndürüldü.`,
        });
      }
    }

    if (connectivity.bluetoothState && !['ON', 'OFF', 'TURNING_ON', 'TURNING_OFF', 'BLE_ON'].includes(connectivity.bluetoothState)) {
      findings.push({
        id: 'bluetooth-abnormal-state',
        severity: 'info',
        title: `Bluetooth Durumu Olağandışı (${connectivity.bluetoothState})`,
        description: 'Bluetooth ayarından açıp kapatarak ve bir kulaklığa bağlanarak teyit edin.',
      });
    }

    if (connectivity.chargingPortOk === false) {
      score -= 12;
      findings.push({
        id: 'charging-port-no-current',
        severity: 'warning',
        title: 'Şarj Soketi Akım Almıyor Olabilir',
        description: `Telefon USB'ye bağlı olduğu halde batarya şarj olmuyor (anlık akım ${
          connectivity.chargingCurrentMa ?? '?'
        } mA). Kablo/port temassızlığı, oksitlenmiş şarj soketi veya şarj entegresi arızası olabilir; adaptörle tekrar deneyin.`,
      });
    } else if (connectivity.chargingPortOk === true) {
      findings.push({
        id: 'charging-port-ok',
        severity: 'good',
        title: `Şarj Soketi Çalışıyor (+${connectivity.chargingCurrentMa ?? '?'} mA)`,
        description: 'USB bağlantısı üzerinden bataryaya şarj akımı ulaşıyor; şarj soketi ve entegresi akım iletiyor.',
      });
    }
  }

  // 4b. Root / hook / patch tools found by the installed-app scan
  if (suspiciousApps && suspiciousApps.length > 0) {
    const criticalApps = suspiciousApps.filter((a) => a.suspiciousLevel !== 'warning');
    const listText = suspiciousApps
      .map((a) => `${a.suspiciousReason || 'Şüpheli araç'} [${a.packageName}]`)
      .join(', ');
    const isCritical = criticalApps.length > 0;
    score -= isCritical ? 25 : 10;
    findings.push({
      id: 'suspicious-packages',
      severity: isCritical ? 'critical' : 'warning',
      title: isCritical
        ? `Root / Sistem Müdahale Aracı Kurulu (${criticalApps.length} uygulama)`
        : `Şüpheli Yardımcı Uygulama Kurulu (${suspiciousApps.length} uygulama)`,
      description: isCritical
        ? `Telefonda root yöneticisi veya sistem kanca/gizleme aracı bulundu: ${listText}. Bu araçlar Knox, bootloader ve root kontrollerini gizleyebilir; cihazdaki diğer "temiz" sonuçlara temkinli yaklaşın.`
        : `Telefonda şu uygulamalar bulundu: ${listText}. Tek başına donanım sorunu değildir ama cihazın yazılımla kurcalandığını gösterebilir.`,
    });
  }

  // 5. Fake battery flag & Android hardware health codes
  let batteryHasProblem = false;
  if (battery.fakeBatteryFlag === true) {
    batteryHasProblem = true;
    score -= 25;
    findings.push({
      id: 'fake-battery-driver-flag',
      severity: 'critical',
      title: 'Sistem Sürücüsü Orijinal Olmayan Batarya Uyarısı Bildiriyor',
      description:
        'Samsung güç yönetimi sürücüsünde (USE_FAKE_BATTERY) yan sanayi / kimliği doğrulanamayan batarya bayrağı aktif görünüyor.',
    });
  }

  if (battery.androidHealthCode === 4) {
    batteryHasProblem = true;
    score -= 25;
    findings.push({
      id: 'battery-dead-health-code',
      severity: 'critical',
      title: 'Sistem Bataryayı "Arızalı / Ölü" Olarak Bildiriyor',
      description:
        'Android güç servisi bataryada donanımsal arıza (Dead) raporluyor. Batarya değişimi gerektirecektir.',
    });
  } else if (battery.androidHealthCode === 3 || battery.androidHealthCode === 5) {
    batteryHasProblem = true;
    score -= 15;
    findings.push({
      id: 'battery-voltage-heat-code',
      severity: 'warning',
      title:
        battery.androidHealthCode === 5
          ? 'Batarya Aşırı Voltaj Uyarısı Bildiriyor'
          : 'Batarya Aşırı Isınma Uyarısı Bildiriyor',
      description:
        'Android pil servisi bataryada anormal voltaj veya ısı uyarısı kaydetmiş. Şarj entegresi ve batarya sağlığı teknik olarak kontrol edilmelidir.',
    });
  }

  // 6. Device age, Motherboard RF Calibration & Battery Date Cross-Checks (TASK-003 / TASK-004)
  let ageMonths: number | null = null;
  const deviceMfgMs =
    identity.manufactureYear !== null
      ? Date.UTC(identity.manufactureYear, (identity.manufactureMonth ?? 6) - 1, 15)
      : null;
  if (identity.manufactureYear !== null) {
    const mMonth = identity.manufactureMonth ?? 6;
    ageMonths =
      (referenceDate.getFullYear() - identity.manufactureYear) * 12 +
      (referenceDate.getMonth() + 1 - mMonth);
  }

  // 6a. Motherboard RF calibration date vs Case/Serial manufacture date (> 90 days mismatch)
  if (deviceMfgMs !== null && identity.rfCalDateRaw) {
    const rfParsed = parseFlexibleSamsungDate(identity.rfCalDateRaw);
    if (rfParsed) {
      const diffDays = Math.round(Math.abs(rfParsed.utcMs - deviceMfgMs) / 86_400_000);
      if (diffDays > 90) {
        score -= 12;
        findings.push({
          id: 'motherboard-case-date-mismatch',
          severity: 'warning',
          title: 'Anakart ve Kasa Üretim Tarihleri Uyuşmuyor (Anakart veya Kasa Değişimi Şüphesi)',
          description: `Seri numarası üretim tarihi (${identity.manufactureDateLabel}) ile anakart fabrika kalibrasyon tarihi (${rfParsed.label}) arasında yaklaşık ${diffDays} gün fark var. Cihazın anakartı veya dış kasası başka bir cihazdan aktarılmış/değiştirilmiş olabilir.`,
        });
      }
    }
  }

  // 6b. Historical battery peak thermal stress (mSavedBatteryMaxTemp >= 60.0°C)
  if (
    battery.maxTempHistoryCelsius !== null &&
    battery.maxTempHistoryCelsius !== undefined &&
    battery.maxTempHistoryCelsius >= 60
  ) {
    batteryHasProblem = true;
    score -= 8;
    findings.push({
      id: 'battery-max-temp-history',
      severity: 'warning',
      title: `Pil Geçmişte Aşırı Sıcaklığa Maruz Kalmış (${battery.maxTempHistoryCelsius.toFixed(1)} °C)`,
      description: `Samsung güç kaydına göre bu cihazın bataryası geçmişte ${battery.maxTempHistoryCelsius.toFixed(1)} °C tepe sıcaklığı görmüş (60 °C üzeri aşırı ısınma sınırıdır). Aşırı ısınma pil ömrünü ve şişme riskini artırır.`,
    });
  }

  // 6c. Battery manufacture date (LLB MAN) newer than phone manufacture date (> 45 days)
  let batteryLikelyReplaced = false;
  if (deviceMfgMs !== null && battery.manufactureDateRaw) {
    const llbManParsed = parseFlexibleSamsungDate(battery.manufactureDateRaw);
    if (llbManParsed && llbManParsed.utcMs - deviceMfgMs > 45 * 86_400_000) {
      batteryLikelyReplaced = true;
      score -= 6;
      findings.push({
        id: 'battery-manufactured-after-device',
        severity: 'info',
        title: `Pil Telefondan Daha Yeni Tarihte Üretilmiş (${llbManParsed.label}) — Pil Değiştirilmiş`,
        description: `Telefon ${identity.manufactureDateLabel} üretimli olmasına karşın takılı pilin üretim tarihi ${llbManParsed.label}. Pilin sonradan değiştirildiği anlaşılıyor; değişimin yetkili serviste orijinal pil ile yapılıp yapılmadığını satıcıya sorun.`,
      });
    }
  }

  // 6d. Battery counter reset / Self Repair Assistant suspicion (>= 18m old device, recent FirstUse/LLB CAL < 90d, < 30 cycles)
  let counterResetFlagged = false;
  if (ageMonths !== null && ageMonths >= 18 && battery.cycleCount !== null && battery.cycleCount < 30) {
    const recentDate =
      parseFlexibleSamsungDate(battery.firstUseDateRaw) ??
      parseFlexibleSamsungDate(battery.calibrationDateRaw);
    if (recentDate) {
      const daysSince = Math.floor((referenceDate.getTime() - recentDate.utcMs) / 86_400_000);
      if (daysSince >= -7 && daysSince <= 90) {
        batteryLikelyReplaced = true;
        counterResetFlagged = true;
        score -= 8;
        findings.push({
          id: 'battery-counter-reset-suspected',
          severity: 'warning',
          title: 'Pil Değişimi veya Sayaç Sıfırlaması Şüphesi',
          description: `Telefon ${identity.manufactureDateLabel} üretimli olmasına karşın pilin ilk kullanım/kalibrasyon tarihi çok yeni (${recentDate.label}) ve döngü sayısı yalnızca ${battery.cycleCount}. Pil yakın zamanda değiştirilmiş veya Self Repair Assistant üzerinden pil sayacı sıfırlanmış olabilir.`,
        });
      }
    }
  }

  if (!counterResetFlagged && ageMonths !== null && ageMonths >= 18 && battery.cycleCount !== null) {
    if (battery.cycleCount < 75) {
      batteryLikelyReplaced = true;
      score -= 6;
      findings.push({
        id: 'battery-replaced-low-cycle',
        severity: 'info',
        title: 'Bilgi Notu: Batarya Değişmiş veya Sayaç Sıfırlanmış Olabilir',
        description: `Telefon ${identity.manufactureDateLabel} üretimli (yaklaşık ${Math.floor(
          ageMonths / 12
        )} yıl ${ageMonths % 12} aylık) olmasına rağmen pil şarj döngüsü yalnızca ${
          battery.cycleCount
        } görünüyor. Cihazın bataryası yakın zamanda yenilenmiş olabilir; değişimin yetkili serviste orijinal batarya ile yapılıp yapılmadığını satıcıya sorun.`,
      });
    } else if (ageMonths >= 30 && battery.cycleCount < 160 && (battery.healthPercent ?? 0) >= 98) {
      batteryLikelyReplaced = true;
      findings.push({
        id: 'battery-likely-replaced',
        severity: 'info',
        title: 'Bilgi Notu: Pil Yaşına Göre Çok Yeni Görünüyor (Batarya Değişmiş Olabilir)',
        description: `Cihaz ${identity.manufactureDateLabel} üretimli olmasına karşın pil sağlığı %${battery.healthPercent} ve döngü sayısı ${battery.cycleCount}. Batarya sonradan değiştirilmiş veya cihaz çok az kullanılmış olabilir.`,
      });
    }
  }

  // 7. Battery wear & generational cycle life warnings (never contradict fake/dead/replaced battery!)
  const ratedCycles = battery.ratedCycles ?? lookupModelSpec(identity.modelCode)?.ratedCycles ?? 800;
  const highCycleThreshold = ratedCycles >= 2000 ? 1600 : ratedCycles >= 1000 ? 800 : 500;
  const healthyCycleLimit = Math.round(ratedCycles * 0.5);
  const isFactoryFresh =
    (ageMonths === null || ageMonths < 6) &&
    battery.cycleCount !== null &&
    battery.cycleCount <= 15 &&
    (battery.healthPercent === null || battery.healthPercent >= 99);

  if (battery.healthPercent !== null && battery.healthPercent < 80) {
    batteryHasProblem = true;
    score -= 15;
    findings.push({
      id: 'battery-worn-health',
      severity: 'warning',
      title: `Pil Sağlığı Düşük (%${battery.healthPercent}) — Yakında Batarya Değişimi Gerekebilir`,
      description:
        'Batarya kapasitesi fabrika değerinin %80 altına inmiş. Günlük kullanımda ekran süresi hissedilir biçimde kısalacaktır; pazarlıkta batarya değişim maliyetini göz önünde bulundurun.',
    });
  } else if (battery.cycleCount !== null && battery.cycleCount >= highCycleThreshold) {
    batteryHasProblem = true;
    score -= 12;
    findings.push({
      id: 'battery-high-cycles',
      severity: 'warning',
      title: `Yüksek Şarj Döngüsü (${battery.cycleCount} / ${ratedCycles} Döngü)`,
      description:
        battery.healthPercent !== null
          ? `Telefon bugüne kadar ${battery.cycleCount} tam şarj döngüsü tamamlamış (bu modelin tasarım pil ömrü ~${ratedCycles} döngü, sistem sağlık beyanı %${battery.healthPercent}). Yüksek döngülü bataryalarda yoğun yük altında ani yüzdelik düşüşler yaşanabilir.`
          : `Telefon bugüne kadar ${battery.cycleCount} döngü şarj edilmiş (model tasarım ömrü ~${ratedCycles} döngü). Lityum-iyon bataryalar bu seviyeden sonra daha hızlı kapasite kaybedebilir.`,
    });
  } else if (
    !batteryHasProblem &&
    !batteryLikelyReplaced &&
    battery.healthPercent !== null &&
    battery.healthPercent >= 90 &&
    (battery.cycleCount === null || battery.cycleCount < healthyCycleLimit || isFactoryFresh)
  ) {
    findings.push({
      id: 'battery-healthy',
      severity: 'good',
      title: isFactoryFresh
        ? `Batarya Sıfır Ayarında (%${battery.healthPercent})`
        : `Batarya Kondisyonu Çok İyi (%${battery.healthPercent})`,
      description: isFactoryFresh
        ? `Pil sağlığı %${battery.healthPercent} ve yalnızca ${battery.cycleCount} şarj döngüsünde (sıfır cihazlarda fabrika kalite kontrol testleri kaynaklı 15 döngüye kadar sayaç ve %99 sağlık tamamen normaldir).`
        : battery.cycleCount !== null
        ? `Pil sağlığı %${battery.healthPercent} seviyesinde ve ${battery.cycleCount} / ${ratedCycles} şarj döngüsünde. Batarya günlük kullanım için oldukça sağlıklı durumda.`
        : `Pil sağlığı %${battery.healthPercent} seviyesinde ölçüldü.`,
    });
  }

  // 8. Battery temperature check (both hot >= 41°C AND broken/cold NTC thermistor <= 5°C!)
  if (battery.temperatureCelsius !== null) {
    if (battery.temperatureCelsius >= 41) {
      score -= 10;
      findings.push({
        id: 'battery-hot',
        severity: 'warning',
        title: `Cihaz Normalden Sıcak (${battery.temperatureCelsius.toFixed(1)} °C)`,
        description:
          'Batarya sıcaklığı şu an 41 °C üzerinde. Hızlı şarjdan yeni çıkarılmadıysa arka planda aşırı güç tüketimi veya anakart/pil ısınma sorunu olup olmadığını kontrol edin.',
      });
    } else if (battery.temperatureCelsius <= 5) {
      const isBrokenSensor = battery.temperatureCelsius <= 0;
      score -= isBrokenSensor ? 22 : 10;
      findings.push({
        id: 'battery-thermistor-cold',
        severity: isBrokenSensor ? 'critical' : 'warning',
        title: `Batarya Sıcaklık Sensörü Anormal (${battery.temperatureCelsius.toFixed(1)} °C) — Kablo / Pil Sensör Arızası`,
        description:
          'Samsung cihazlarda 0 °C ve eksi sıcaklık okuması genellikle arka kapak veya pil değişimi sırasında kablosuz şarj / NFC ısı sensörü filminin takılmadığını, koptuğunu veya yan sanayi pilde ısı sensörü olmadığını gösterir. Cihaz şarj almayı durdurabilir.',
      });
    }
  }

  // 9. Storage read failure warning
  if (storage.readFailed) {
    findings.push({
      id: 'storage-read-failed',
      severity: 'info',
      title: 'Depolama Kapasitesi Otomatik Okunamadı',
      description:
        'Cihazın /data depolama bölümü okunamadı; toplam GB kapasitesini Ayarlar > Cihaz Bakımı > Depolama ekranından teyit edin.',
    });
  }

  // 9b. Hidden system crashes, kernel panic & watchdog restarts (TASK-005)
  if (stability) {
    const hasInstability =
      stability.kernelPanicInBootReason ||
      stability.dropboxWatchdogCount >= 1 ||
      stability.dropboxRecent7dCrashCount >= 2 ||
      stability.dropboxLastKmsgCount >= 2;
    if (hasInstability) {
      const severe =
        stability.kernelPanicInBootReason &&
        (stability.dropboxLastKmsgCount >= 2 || stability.dropboxRecent7dCrashCount >= 2);
      score -= severe ? 20 : 12;
      const parts: string[] = [];
      if (stability.kernelPanicInBootReason && stability.bootReason) {
        parts.push(`son açılış nedeni: ${stability.bootReason}`);
      }
      if (stability.dropboxLastKmsgCount > 0) {
        parts.push(`${stability.dropboxLastKmsgCount} çekirdek çökmesi (LAST_KMSG)`);
      }
      if (stability.dropboxWatchdogCount > 0) {
        parts.push(`${stability.dropboxWatchdogCount} donma/watchdog kaydı`);
      }
      if (stability.dropboxRecent7dCrashCount > 0) {
        parts.push(`son 7 günde ${stability.dropboxRecent7dCrashCount} sistem çökmesi`);
      }
      findings.push({
        id: 'system-instability-crashes',
        severity: severe ? 'critical' : 'warning',
        title: 'Telefon Geçmişinde Çekirdek Çökmesi / Beklenmedik Kapanma Kayıtları Var',
        description: `Sistem çökme günlüğünde kararsızlık izleri bulundu (${parts.join(', ')}). Anakart, bellek, depolama veya güç entegresinde rastgele yeniden başlatmaya yol açan bir arıza olabilir.`,
      });
    }
  }

  // 9c. USB-C moisture & SuperSpeed 3.x vs 2.0 check (TASK-006)
  if (connectivity?.usbMoistureDetected === true) {
    score -= 15;
    findings.push({
      id: 'usb-moisture-detected',
      severity: 'warning',
      title: 'Şarj Soketinde Aktif Nem / Sıvı Uyarısı Algılandı',
      description:
        'USB-C port denetleyicisi şu an nem veya yabancı madde (contaminant) tespit ediyor. Port içinde korozyon, sıvı kalıntısı veya takılı kalmış nem sensörü arızası olabilir; SIM tepsisindeki fiziksel sıvı temas etiketini de mutlaka gözle kontrol edin.',
    });
  } else if ((connectivity?.usbMoistureLogCount ?? 0) > 0) {
    findings.push({
      id: 'usb-moisture-recent-log',
      severity: 'info',
      title: 'Sistem Günlüğünde Yakın Tarihli USB Nem Uyarısı Görüldü',
      description:
        'Son sistem kayıtlarında şarj portu nem koruması olayları var. Nemli/kirli kablo veya port içi korozyon nedeniyle oluşabilir; SIM tepsisi yuvasındaki sıvı temas etiketini gözle kontrol edin.',
    });
  }

  if (connectivity?.supportsUsb3Expected === true && connectivity.usbConnectionSpeed === 'usb2') {
    findings.push({
      id: 'usb-speed-downgrade-check',
      severity: 'info',
      title: 'USB 3.2 Destekli Model Şu An USB 2.0 Hızında Bağlı (Kablo / Soket Kontrolü)',
      description: `${identity.marketingName} donanımsal olarak USB 3.2 yüksek hız destekler ancak şu an USB 2.0 (${connectivity.usbSpeedRaw || 'high-speed'}) hızında bağlı. Kullandığınız kablo (çoğu şarj kablosu USB 2.0’dır) veya bilgisayar portu USB 2.0 ise bu normaldir; mavi uçlu USB 3 kablo ve portla da 2.0 çıkıyorsa yan sanayi alt bord veya pin hasarı olabilir.`,
    });
  }

  // 9d. Samsung FOTA official software, binary bit & 2026 security update EOL (TASK-007)
  if (software.fotaStatus === 'higher_binary_downgrade_locked') {
    score -= 10;
    findings.push({
      id: 'fota-higher-binary-bit',
      severity: 'warning',
      title: `Bootloader Revizyonu (Bit ${software.binaryBit || '?'}) Resmi Sürümden Yüksek — Geri Dönülemez`,
      description:
        software.fotaSummary ||
        'Telefondaki bootloader binary revizyonu, aktif bölgenin en güncel resmi sürümünden daha yüksek; eski resmi sürüme geri dönüş donanımsal olarak engellenmiştir.',
    });
  } else if (software.fotaStatus === 'unofficial_or_csc_mismatch') {
    score -= 8;
    findings.push({
      id: 'fota-unofficial-or-csc-mismatch',
      severity: 'warning',
      title: 'Yüklü Yazılım Aktif Bölgenin (CSC) Resmi Güncelleme Listesinde Bulunamadı',
      description:
        software.fotaSummary ||
        'Cihazdaki yazılım kodu bu bölge kodunun resmi Samsung FOTA listesinde yer almıyor. Bölge kodu değiştirildiği için otomatik güncelleme alamıyor veya test/beta yazılım yüklü olabilir.',
    });
  }

  if (identity.isSamsungDevice !== false && software.updateCadence === 'eol') {
    findings.push({
      id: 'software-update-eol',
      severity: 'info',
      title: `Güvenlik Güncellemesi Desteği Sona Ermiş Model`,
      description: `${identity.marketingName}: ${
        software.updateSupportLabel || 'Samsung’un resmi güvenlik güncellemesi desteği sona ermiştir'
      }. Cihaz çalışmaya devam eder ancak artık yeni güvenlik yaması almayacaktır.`,
    });
  }

  // 9e. Faz 2 — Ghost touch wireless confirmation (TASK-009)
  if (apkTelemetry?.wirelessGhostTouchVerified === true) {
    const events = apkTelemetry.wirelessGhostTouchEvents ?? 0;
    if (events >= 1) {
      score -= 28;
      findings.push({
        id: 'ghost-touch-confirmed',
        severity: 'critical',
        title: `Hayalet Dokunma (Ghost Touch) Doğrulandı (${events} Kendiliğinden Dokunma)`,
        description:
          'USB kablosu çıkarılmışken (kablo paraziti olmadan) yapılan temassız taramada ekran kendiliğinden dokunma üretti. Bu durum arızalı dokunmatik sayısallaştırıcı veya düşük kaliteli yan sanayi ekranın güçlü belirtisidir.',
      });
    } else {
      findings.push({
        id: 'ghost-touch-clean',
        severity: 'good',
        title: 'Kablosuz Hayalet Dokunma Doğrulaması Temiz',
        description:
          'Kablo çıkarılmışken yapılan 10 saniyelik temassız taramada ekranda hiçbir kendiliğinden dokunma sinyali algılanmadı.',
      });
    }
  }

  // 9f. Faz 2 — Anti-Replica Multi-Signal Fusion, Widevine L1/L3, TAC & EFS (TASK-010)
  const gpuCombined = `${displayHardware.gpuGlesLine || ''} ${apkTelemetry?.gpuRenderer || ''}`.trim();
  const isFlagshipSamsung =
    identity.isSamsungDevice !== false &&
    /^SM-(S9|S7|G99|G98|G97|N98|N97|F9|F7)/i.test(identity.modelCode);
  if (
    isFlagshipSamsung &&
    gpuCombined &&
    /PowerVR|Mali-400|Mali-450|Mali-T7|Mali-T8|Adreno.*(30|40|50[0-8])/i.test(gpuCombined)
  ) {
    score -= 35;
    findings.push({
      id: 'replica-gpu-mismatch',
      severity: 'critical',
      title: 'Sahte / Replika Cihaz Şüphesi: Ekran Kartı (GPU) Bu Modele Ait Değil!',
      description: `${identity.marketingName} üst segment bir Samsung modeli olmasına karşın donanımdan okunan ekran kartı (${gpuCombined.slice(
        0,
        80
      )}) giriş seviyesi/replika bir yongaya ait görünüyor. Yazılımla model adı değiştirilmiş replika cihaz riski çok yüksektir.`,
    });
  }

  if (
    displayHardware.kernelMaxTouchSlots !== null &&
    displayHardware.kernelMaxTouchSlots !== undefined &&
    displayHardware.kernelMaxTouchSlots > 0 &&
    displayHardware.kernelMaxTouchSlots < 5
  ) {
    score -= 15;
    findings.push({
      id: 'low-multitouch-slots',
      severity: 'warning',
      title: `Düşük Çoklu Dokunma Kapasitesi (${displayHardware.kernelMaxTouchSlots} Parmak)`,
      description:
        'Orijinal Samsung panelleri en az 5–10 parmak çoklu dokunma destekler. Çekirdek dokunmatik sürücüsünün 5 parmaktan az kanal bildirmesi yan sanayi panel veya replika cihaz belirtisi olabilir.',
    });
  }

  if (apkTelemetry?.widevineLevel) {
    const wv = apkTelemetry.widevineLevel.trim().toUpperCase();
    if (wv === 'L3') {
      if (security.knoxTripped === true || security.bootloaderLocked === false) {
        score -= 10;
        findings.push({
          id: 'widevine-l3-tampered',
          severity: 'warning',
          title: 'Widevine Güvenlik Seviyesi L3’e Düşmüş (Yazılım Müdahalesi / HD Kısıtı)',
          description:
            'Cihazın DRM güvenlik seviyesi L1 yerine L3 görünüyor. Bootloader açılması veya yazılım müdahalesi nedeniyle dijital yayın platformlarında Full HD/HDR oynatma kısıtlanmış olabilir.',
        });
      } else {
        findings.push({
          id: 'widevine-l3-play-update',
          severity: 'info',
          title: 'Widevine L3 Görünüyor — Google Play Sistem Güncellemesi Kontrol Edin',
          description:
            'Knox 0x0 ve bootloader kilitli olmasına karşın Widevine L3 bildirildi. Stok Samsung cihazlarda güncel olmayan Google Play Sistem Güncellemesi geçici L3 gösterebilir; güncelleme sonrası tekrar kontrol edilmesi önerilir.',
        });
      }
    }
  }

  // IMEI TAC <-> Model check (CC-BY-SA 3.0 Osmocom TACDB + 2025-2026 Samsung TACs)
  let efsCorrupted = false;
  for (const imeiVal of [identity.imei1, identity.imei2]) {
    if (!imeiVal) continue;
    const tacRes = verifyImeiTacAgainstModel(imeiVal, identity.modelCode);
    if (tacRes.status === 'mismatch') {
      score -= 30;
      findings.push({
        id: 'imei-tac-model-mismatch',
        severity: 'critical',
        title: `Klonlanmış / Başka Cihaza Ait IMEI Şüphesi (TAC: ${tacRes.tac})`,
        description: tacRes.detail,
      });
      break;
    } else if (tacRes.status === 'corrupt_test_imei') {
      efsCorrupted = true;
    }
  }

  const basebandLower = (identity.basebandVersion || '').trim().toLowerCase();
  if (
    efsCorrupted ||
    basebandLower === 'unknown' ||
    basebandLower === 'none' ||
    isCorruptOrTestImei(identity.imei1) ||
    connectivity?.bluetoothState === 'ERROR'
  ) {
    score -= 30;
    findings.push({
      id: 'efs-modem-corruption',
      severity: 'critical',
      title: 'EFS / Modem Bölümü Hasarlı (Anabant veya Test IMEI Hatası)',
      description:
        'Anabant sürümü "unknown" dönüyor, IMEI bozuk/test (004999...) değerine düşmüş veya ağ donanımı başlatılamıyor. Hatalı yazılım/MDM müdahalesi sonucu cihazın şebeke kimliği (EFS) zarar görmüş olabilir.',
    });
  }

  // 9g. Faz 2 — Stalkerware, Hidden Profiles, User CA Certs (MITM) & Samsung Find / CVE-2026-21039 (TASK-011)
  if (privacyAudit?.readOk) {
    if (privacyAudit.stalkerwareMatches.length > 0) {
      score -= 25;
      findings.push({
        id: 'stalkerware-detected',
        severity: 'critical',
        title: `Casus / Gizli İzleme Uygulaması Tespit Edildi (${privacyAudit.stalkerwareMatches.length})`,
        description: `Telefonda bilinen casus/takip uygulaması imzası bulundu: ${privacyAudit.stalkerwareMatches.join(
          ', '
        )}. Cihazı kullanmadan önce mutlaka fabrika ayarlarına sıfırlayın.`,
      });
    }

    const privacySignals: string[] = [];
    if (privacyAudit.suspiciousAccessibilityServices.length > 0) {
      privacySignals.push(`Erişilebilirlik: ${privacyAudit.suspiciousAccessibilityServices.slice(0, 3).join(', ')}`);
    }
    if (privacyAudit.suspiciousNotificationListeners.length > 0) {
      privacySignals.push(`Bildirim Okuyucu: ${privacyAudit.suspiciousNotificationListeners.slice(0, 3).join(', ')}`);
    }
    if (privacyAudit.suspiciousDeviceAdmins.length > 0) {
      privacySignals.push(`Cihaz Yöneticisi: ${privacyAudit.suspiciousDeviceAdmins.slice(0, 3).join(', ')}`);
    }
    if (privacyAudit.alwaysOnVpnApp) {
      privacySignals.push(`Sürekli VPN: ${privacyAudit.alwaysOnVpnApp}`);
    }
    if (privacyAudit.secondaryUsers.length > 0) {
      privacySignals.push(`İkincil Kullanıcı/Profil: ${privacyAudit.secondaryUsers.join(', ')}`);
    }
    if (privacySignals.length > 0) {
      score -= 10;
      findings.push({
        id: 'privacy-suspicious-access',
        severity: 'warning',
        title: 'Özel Yetkili Uygulama, Sürekli VPN veya Gizli Kullanıcı Profili Bulundu',
        description: `Satın almadan önce kontrol edilmesi gereken gizlilik yetkileri açık: ${privacySignals.join(
          ' • '
        )}. Devir öncesi fabrika ayarlarına sıfırlama önerilir.`,
      });
    }

    if (privacyAudit.wirelessAdbEnabled) {
      score -= 6;
      findings.push({
        id: 'wireless-adb-enabled',
        severity: 'warning',
        title: 'Kablosuz Hata Ayıklama (Wireless ADB) Açık Kalmış',
        description:
          'Aynı Wi-Fi ağından cihaza uzaktan erişime izin veren Kablosuz Hata Ayıklama açık. Ekspertiz sonrası Geliştirici Seçenekleri altından mutlaka kapatın.',
      });
    }

    if (privacyAudit.fmmUnlockRecovery === true) {
      score -= 8;
      findings.push({
        id: 'samsung-find-remote-unlock',
        severity: 'warning',
        title: 'Samsung Bul (Uzaktan Kilit Açma / Takip) Ayarı Etkin',
        description:
          'Cihazda Samsung Bul (Find My Mobile) uzaktan yönetim özelliği açık görünüyor. Eski sahibin telefonu uzaktan kilitlememesi için devir öncesi Samsung hesabından çıkış yapılmalıdır.',
      });
    }
  }

  if ((apkTelemetry?.userCaCertCount ?? 0) > 0) {
    score -= 18;
    const subjects = (apkTelemetry?.userCaCertSubjects || []).slice(0, 3).join(', ');
    findings.push({
      id: 'user-ca-mitm-cert',
      severity: 'warning',
      title: `Kullanıcı Güvenlik Sertifikası (CA) Yüklü (${apkTelemetry?.userCaCertCount} Adet — Trafik Dinleme Riski)`,
      description: `Telefona sonradan kullanıcı kök sertifikası eklenmiş${
        subjects ? ` (${subjects})` : ''
      }. Normal son kullanıcı cihazlarında bulunmaz; şifreli internet trafiğini izlemek için kullanılmış olabileceğinden cihazı fabrika ayarlarına sıfırlamadan kullanmayın.`,
    });
  }

  // CVE-2026-21039 advisory: Samsung Settings Theft Protection patch before 2026-07-01
  if (
    identity.isSamsungDevice !== false &&
    software.updateCadence !== 'eol' &&
    /^\d{4}-\d{2}-\d{2}$/.test(software.securityPatchDate) &&
    software.securityPatchDate < '2026-07-01'
  ) {
    findings.push({
      id: 'cve-2026-21039-patch-advisory',
      severity: 'info',
      title: 'Temmuz 2026 Güvenlik Yaması Güncellemesi Önerilir',
      description: `Cihazın güvenlik yaması (${software.securityPatchDate}) Temmuz 2026 öncesinde. Samsung Hırsızlık Koruması güvenlik düzeltmesi (CVE-2026-21039) için cihazı teslim aldıktan sonra yazılım güncellemesi yapmanız önerilir.`,
    });
  }

  // 9h. Faz 3 — OLED vs Incell/LCD Current Delta, Real Choreographer Hz, Physical Camera Lenses + AF,
  // Speaker THD%/Stereo/Multi-Mic, GNSS/NFC/Compass/Foldable/Qi/UFS 4KB & SIM Network Lock (TASK-012..015)
  if (apkTelemetry) {
    // TASK-012: OLED vs Incell/LCD battery current difference on battery
    const oledEval = evaluateOledCurrentDelta({
      measured: apkTelemetry.oledCurrentMeasured,
      blackMa: apkTelemetry.oledBlackCurrentMa,
      whiteMa: apkTelemetry.oledWhiteCurrentMa,
      deltaMa: apkTelemetry.oledDeltaCurrentMa,
      expectedPanelType: displayHardware.expectedPanelType,
    });
    if (oledEval.verdict === 'lcd_suspected') {
      score -= 16;
      findings.push({
        id: 'oled-current-lcd-suspect',
        severity: 'warning',
        title: `Ekran Akım Farkı Çok Düşük (+${apkTelemetry.oledDeltaCurrentMa ?? 0} mA) — Yan Sanayi Incell/LCD Şüphesi`,
        description: `Pilde %100 parlaklıkta saf siyah (${apkTelemetry.oledBlackCurrentMa ?? 0} mA) ile saf beyaz (${apkTelemetry.oledWhiteCurrentMa ?? 0} mA) arasındaki akım farkı gerçek AMOLED panellerde beklenenden çok düşük. Yan sanayi Incell/LCD ekran takılmış olabilir; karanlık ortamda Saf Siyah testiyle doğrulayın.`,
      });
    } else if (oledEval.verdict === 'oled_confirmed') {
      findings.push({
        id: 'oled-current-verified',
        severity: 'good',
        title: `Gerçek AMOLED Akım Davranışı Doğrulandı (+${apkTelemetry.oledDeltaCurrentMa ?? 0} mA)`,
        description: `Pilde saf siyah (${apkTelemetry.oledBlackCurrentMa ?? 0} mA) ve saf beyaz (${apkTelemetry.oledWhiteCurrentMa ?? 0} mA) arasındaki güç çekişi farkı orijinal piksel-tabanlı OLED panel davranışıyla uyumlu.`,
      });
    }

    // TASK-012: Choreographer real Hz vs 60 Hz power-saving false-alarm protection
    if (
      displayHardware.expectedMaxHz !== null &&
      displayHardware.expectedMaxHz >= 90 &&
      (apkTelemetry.choreographerPeakHz ?? 0) > 0 &&
      (apkTelemetry.choreographerPeakHz ?? 0) <= 62 &&
      (apkTelemetry.displayRefreshSettingHz ?? 0) > 0 &&
      (apkTelemetry.displayRefreshSettingHz ?? 0) <= 62
    ) {
      findings.push({
        id: 'display-60hz-power-saving-mode',
        severity: 'info',
        title: 'Ekran Şu An 60 Hz (Standart / Güç Tasarrufu) Modunda',
        description: `Cihazın fabrika ekranı ${displayHardware.expectedMaxHz} Hz destekliyor ancak sistem ayarı şu an 60 Hz seçili olduğundan canlı akıcılık ${apkTelemetry.choreographerPeakHz} Hz ölçüldü. Bu bir arıza değildir; yüksek yenileme hızını test etmek için Ekran > Pürüzsüz Hareket ayarını Uyarlanabilir yapabilirsiniz.`,
      });
    }

    // TASK-013: Physical camera lenses (getPhysicalCameraIds) + AF trigger + S20/S21 telephoto restriction guard
    if (
      typeof apkTelemetry.physicalCameraTotalCount === 'number' &&
      apkTelemetry.physicalCameraTotalCount > 0
    ) {
      const total = apkTelemetry.physicalCameraTotalCount;
      const opened = apkTelemetry.physicalCameraOpenedCount ?? 0;
      if (opened < total) {
        if (isSamsungS20S21TelephotoRestricted(identity.modelCode) && opened >= 2) {
          findings.push({
            id: 'camera-s20-s21-telephoto-restricted',
            severity: 'info',
            title: 'Bilgi Notu: S20 / S21 Serisi Telefoto Lens Sistem Kısıtı',
            description: `Bu modelde (${identity.marketingName}) telefoto lens Samsung yazılım kısıtı nedeniyle 3. parti test uygulamalarına kapalıdır (${opened}/${total} lens doğrudan açıldı). Arıza değildir; stok Kamera uygulamasında 3x yakınlaştırmayı gözle kontrol edin.`,
          });
        } else {
          score -= 14;
          findings.push({
            id: 'physical-camera-lens-failed',
            severity: 'warning',
            title: `Bazı Fiziksel Kamera Lenslerinden Görüntü Alınamadı (${opened}/${total})`,
            description: `Erişilebilir kamera lenslerinin tamamı kare veremedi${
              apkTelemetry.physicalCameraFailedIds
                ? ` (yanıt vermeyen ID: ${apkTelemetry.physicalCameraFailedIds})`
                : ''
            }. Arka ultra geniş, telefoto veya ön kamera modülünde kopukluk/arıza olabilir; stok Kamera uygulamasında tüm zoom kademelerini kontrol edin.`,
          });
        }
      }
      if (
        (apkTelemetry.physicalCameraAfSupportedCount ?? 0) > 0 &&
        (apkTelemetry.physicalCameraAfPassedCount ?? 0) === 0
      ) {
        score -= 10;
        findings.push({
          id: 'camera-autofocus-no-response',
          severity: 'warning',
          title: 'Kamera Otomatik Odaklama (AF) Tepki Vermedi',
          description:
            'Odak destekli lenslere otomatik odak komutu gönderildi ancak 2 saniye içinde odak kilidi alınamadı. Lens motoru takılı kalmış olabilir; stok kamerada yakın ve uzak nesnelere netlemeyi gözle deneyin.',
        });
      }
    }

    // TASK-014: Speaker THD %, Stereo L/R balance & Built-in multi-mic targeting
    const thdEval = classifySpeakerThd(apkTelemetry.speakerThdPercent);
    if (thdEval.verdict === 'distortion') {
      score -= 12;
      findings.push({
        id: 'speaker-thd-distortion',
        severity: 'warning',
        title: `Hoparlörde Cızırtı / Harmonik Bozulma Tespit Edildi (%${apkTelemetry.speakerThdPercent?.toFixed(1)} THD)`,
        description:
          '1 kHz saf sinüs testinde %10 üzerinde harmonik bozulma ölçüldü. Hoparlör diyaframı yırtılmış veya hoparlör ızgarası kir/sıvı nedeniyle tıkanmış olabilir.',
      });
    } else if (thdEval.verdict === 'clean') {
      findings.push({
        id: 'speaker-thd-clean',
        severity: 'good',
        title: `Hoparlör Ses Temizliği (THD) Başarılı (%${apkTelemetry.speakerThdPercent?.toFixed(1)})`,
        description: '1 kHz akustik testte hoparlör cızırtı/bozulma oranı %5 altında ölçüldü.',
      });
    }

    const stereoEval = classifyStereoBalance(
      apkTelemetry.stereoLeftDb,
      apkTelemetry.stereoRightDb,
      apkTelemetry.stereoBalanceDiffDb
    );
    if (stereoEval.status === 'one_side_silent' || stereoEval.status === 'imbalanced') {
      score -= 10;
      findings.push({
        id: 'stereo-balance-imbalance',
        severity: 'warning',
        title: `Stereo Hoparlör Dengesizliği (${stereoEval.label})`,
        description:
          'Sol (üst ahize) ve sağ (alt ana hoparlör) kanalları arasında 12 dB üzerinde ses seviyesi farkı veya tek taraflı sessizlik algılandı. Üst veya alt hoparlör zayıf/tıkalı olabilir.',
      });
    }

    if (
      (apkTelemetry.builtinMicTotalCount ?? 0) >= 2 &&
      (apkTelemetry.builtinMicPassedCount ?? 0) < (apkTelemetry.builtinMicTotalCount ?? 0)
    ) {
      score -= 8;
      findings.push({
        id: 'multi-mic-weak-channel',
        severity: 'warning',
        title: `Bazı Dahili Mikrofon Kanalları Zayıf (${apkTelemetry.builtinMicPassedCount}/${apkTelemetry.builtinMicTotalCount})`,
        description: `Cihazdaki dahili mikrofonlar tek tek test edildi (${
          apkTelemetry.builtinMicSummary || 'ayrıntı yok'
        }). Alt veya üst/arka mikrofon deliği tıkanmış ya da arızalı olabilir.`,
      });
    }

    // TASK-015: GNSS/GPS (indoor-safe), NFC active tag, Magnetometer, Foldable hinge, UFS 4K fsync
    if ((apkTelemetry.gnssVisibleSatellites ?? 0) >= 4 && (apkTelemetry.gnssMaxCn0DbHz ?? 0) >= 25) {
      findings.push({
        id: 'gnss-signal-good',
        severity: 'good',
        title: `GPS / Uydu Anteni Sağlam (${apkTelemetry.gnssVisibleSatellites} Uydu, Maks ${apkTelemetry.gnssMaxCn0DbHz} dB-Hz)`,
        description: 'Cihazın uydu alıcısı güçlü sinyal yakaladı.',
      });
    } else if (apkTelemetry.gnssPermissionGranted && (apkTelemetry.gnssVisibleSatellites ?? 0) === 0) {
      findings.push({
        id: 'gnss-indoor-no-signal',
        severity: 'info',
        title: 'GPS Uydusu Kapalı Mekânda Algılanamadı (Arıza Değildir)',
        description:
          'Bina içinde uydu sinyali alınamaması normaldir. GPS antenini kesin doğrulamak için telefonu pencere kenarında veya açık alanda birkaç saniye tutun.',
      });
    }

    if (apkTelemetry.nfcTagDetected) {
      findings.push({
        id: 'nfc-tag-verified',
        severity: 'good',
        title: 'NFC Anteni Temassız Kartla Doğrulandı',
        description: `Temassız kart/etiket başarıyla okundu${
          apkTelemetry.nfcTagUidHex ? ` (UID: ${apkTelemetry.nfcTagUidHex})` : ''
        }. Arka kapak NFC bobini sağlam.`,
      });
    }

    if (
      apkTelemetry.hasMagnetometer &&
      typeof apkTelemetry.magneticFieldUt === 'number' &&
      apkTelemetry.magneticFieldUt >= 0 &&
      (apkTelemetry.magneticFieldUt < 10 || apkTelemetry.magneticFieldUt > 120)
    ) {
      score -= 6;
      findings.push({
        id: 'magnetometer-abnormal',
        severity: 'warning',
        title: `Pusula / Manyetometre Sensörü Olağandışı Değer (${apkTelemetry.magneticFieldUt} µT)`,
        description:
          'Normal Dünya manyetik alanı 20–75 µT aralığındadır. Mıknatıslı kılıf yoksa pusula sensörü donmuş veya kalibrasyonu bozuk olabilir.',
      });
    }

    if (typeof apkTelemetry.storageRand4kIops === 'number' && apkTelemetry.storageRand4kIops > 0 && apkTelemetry.storageRand4kIops < 150) {
      score -= 8;
      findings.push({
        id: 'storage-ufs-4k-slow',
        severity: 'warning',
        title: `Depolama 4 KB Rastgele Yazma Hızı Çok Düşük (${apkTelemetry.storageRand4kIops} IOPS)`,
        description:
          'UFS/NAND depolama yongasının küçük blok (4 KB fsync) hızı beklenenden düşük. Hafıza yongası yıpranmış veya depolama alanı kritik düzeyde dolu olabilir.',
      });
    }
  }

  // TASK-015: SIM Carrier / Network Lock (from APK TelephonyManager or ADB gsm.sim.state)
  if (apkTelemetry?.simNetworkLocked === true || connectivity?.simNetworkLocked === true) {
    score -= 30;
    findings.push({
      id: 'sim-network-locked',
      severity: 'critical',
      title: 'SIM Operatör Kilidi (Network Locked) Tespit Edildi!',
      description:
        'Takılı SIM kartta cihaz operatör kilidi (SIM_STATE_NETWORK_LOCKED) bildirdi. Yurtdışı operatör kilitli cihazlar Türkiye hatlarıyla çalışmayabilir.',
    });
  }

  // 10. Physical Checklist & APK Failed Hardware Tests MUST directly affect score & verdict!
  const failedPhysicalChecks = physicalChecks.filter((item) => item.status === 'fail');
  for (const item of failedPhysicalChecks) {
    const isCriticalDefect = CRITICAL_PHYSICAL_IDS.has(item.id);
    score -= isCriticalDefect ? 20 : 12;
    findings.push({
      id: `physical-fail-${item.id}`,
      severity: isCriticalDefect ? 'critical' : 'warning',
      title: `Fiziksel Donanım Kusuru: ${item.category} (${item.label})`,
      description: isCriticalDefect
        ? `Bu donanım testi "KUSURLU" olarak işaretlendi. Ekran, dokunmatik, ses, mikrofon veya kamera kusurları ikinci el cihaz değerini doğrudan düşürür ve onarım maliyeti gerektirir.`
        : `Bu fiziksel kontrol "KUSURLU" olarak işaretlendi. Satın alma öncesi sensör, fiziksel tuş veya kasa/çerçeve durumunu dikkate alın.`,
    });
  }

  // 11. Unfinished inspection: never call a phone "clean" before its physical tests are done
  const uncheckedPhysical = physicalChecks.filter((item) => item.status === 'unchecked');
  const inspectionIncomplete = physicalChecks.length > 0 && uncheckedPhysical.length > 0;
  if (inspectionIncomplete) {
    findings.push({
      id: 'physical-tests-incomplete',
      severity: 'info',
      title: `Donanım Testleri Tamamlanmadı (${uncheckedPhysical.length}/${physicalChecks.length} test yapılmadı)`,
      description: `Şu testler henüz yapılmadı: ${uncheckedPhysical
        .map((item) => item.category)
        .join(', ')}. Ekran, dokunmatik, ses ve kamera kusurları yalnızca bu testlerle anlaşılır; testler bitmeden cihaz "Temiz" sayılmaz.`,
    });
  }

  score = Math.max(10, Math.min(100, score));

  const hasCritical = findings.some((f) => f.severity === 'critical');
  const hasWarning = findings.some((f) => f.severity === 'warning');
  const hasPhysicalFails = failedPhysicalChecks.length > 0;

  let verdict: OverallVerdict = 'clean';
  let verdictTitle = 'Temiz Cihaz';
  let verdictSubtitle =
    'Yazılımsal müdahale ve yan sanayi ekran izine rastlanmadı; menşei, güvenlik ve batarya verileri sağlıklı.';

  if (hasCritical) {
    verdict = 'risky';
    verdictTitle = hasPhysicalFails
      ? 'Yüksek Risk / Donanım Kusuru Var'
      : 'Yüksek Risk / Müdahale Var';
    verdictSubtitle = hasPhysicalFails
      ? 'Fiziksel donanım testlerinde kritik kusur ve/veya yazılımsal güvenlik-ekran uyuşmazlığı tespit edildi.'
      : 'Cihazda yazılımsal güvenlik müdahalesi, yan sanayi ekran/modül uyuşmazlığı veya kritik menşei sorunu tespit edildi.';
  } else if (hasWarning) {
    verdict = 'attention';
    verdictTitle = 'Dikkat Gerektiriyor';
    verdictSubtitle =
      'Satın almadan veya teslim etmeden önce aşağıdaki akıllı risk uyarılarını ve fiziksel ekran testini inceleyin.';
  } else if (inspectionIncomplete) {
    verdict = 'attention';
    verdictTitle = 'Ekspertiz Tamamlanmadı';
    verdictSubtitle = `Yazılım ve güvenlik kontrollerinde sorun görünmüyor, ancak ${uncheckedPhysical.length} donanım testi henüz yapılmadı. Testleri tamamlayınca nihai karar verilecek.`;
  }

  const order: Record<SmartRiskFinding['severity'], number> = {
    critical: 0,
    warning: 1,
    info: 2,
    good: 3,
  };
  findings.sort((a, b) => order[a.severity] - order[b.severity]);

  return {
    findings,
    verdict,
    verdictTitle,
    verdictSubtitle,
    score,
  };
}

export function recomputeReportWithPhysicalChecks(
  baseReport: DeviceInspectionReport,
  physicalChecks: PhysicalCheckItem[],
  apkTelemetry?: CompanionApkTelemetry | null,
  btkStatus: BtkVerificationStatus = 'unchecked',
  suspiciousApps?: InstalledAppInfo[]
): DeviceInspectionReport {
  const evaluation = evaluateDeviceRisks({
    identity: baseReport.identity,
    software: baseReport.software,
    security: baseReport.security,
    battery: baseReport.battery,
    storage: baseReport.storage,
    displayHardware: baseReport.displayHardware,
    physicalChecks,
    apkTelemetry: apkTelemetry ?? null,
    btkStatus,
    referenceDate: new Date(baseReport.inspectedAtIso),
    suspiciousApps,
    connectivity: baseReport.connectivity,
    accounts: baseReport.accounts,
    stability: baseReport.stability,
    privacyAudit: baseReport.privacyAudit,
  });

  return {
    ...baseReport,
    verdict: evaluation.verdict,
    verdictTitle: evaluation.verdictTitle,
    verdictSubtitle: evaluation.verdictSubtitle,
    score: evaluation.score,
    findings: evaluation.findings,
  };
}

export function buildInspectionReport(params: {
  id: string;
  isDemo: boolean;
  demoScenarioName?: string;
  identity: DeviceIdentity;
  software: DeviceSoftware;
  security: DeviceSecurity;
  battery: DeviceBattery;
  storage: DeviceStorage;
  displayHardware: DeviceDisplayHardware;
  connectivity?: DeviceConnectivity;
  accounts?: DeviceAccounts | null;
  stability?: DeviceStability | null;
  privacyAudit?: DevicePrivacyAudit | null;
  physicalChecks?: PhysicalCheckItem[];
  apkTelemetry?: CompanionApkTelemetry | null;
  inspectedAt?: Date;
}): DeviceInspectionReport {
  const now = params.inspectedAt ?? new Date();
  const evaluation = evaluateDeviceRisks({
    identity: params.identity,
    software: params.software,
    security: params.security,
    battery: params.battery,
    storage: params.storage,
    displayHardware: params.displayHardware,
    physicalChecks: params.physicalChecks,
    apkTelemetry: params.apkTelemetry,
    referenceDate: now,
    connectivity: params.connectivity,
    accounts: params.accounts,
    stability: params.stability,
    privacyAudit: params.privacyAudit,
  });

  return {
    id: params.id,
    inspectedAtIso: now.toISOString(),
    isDemo: params.isDemo,
    demoScenarioName: params.demoScenarioName,
    verdict: evaluation.verdict,
    verdictTitle: evaluation.verdictTitle,
    verdictSubtitle: evaluation.verdictSubtitle,
    score: evaluation.score,
    identity: params.identity,
    software: params.software,
    security: params.security,
    battery: params.battery,
    storage: params.storage,
    displayHardware: params.displayHardware,
    connectivity: params.connectivity,
    accounts: params.accounts,
    stability: params.stability,
    privacyAudit: params.privacyAudit,
    findings: evaluation.findings,
  };
}
