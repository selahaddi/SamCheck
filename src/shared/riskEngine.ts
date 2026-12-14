import {
  DeviceBattery,
  DeviceDisplayHardware,
  DeviceIdentity,
  DeviceInspectionReport,
  DeviceSecurity,
  DeviceSoftware,
  DeviceStorage,
  OverallVerdict,
  SmartRiskFinding,
} from './types';

export const EDEVLET_IMEI_URL = 'https://www.turkiye.gov.tr/imei-sorgulama';

export function evaluateDeviceRisks(params: {
  identity: DeviceIdentity;
  software: DeviceSoftware;
  security: DeviceSecurity;
  battery: DeviceBattery;
  storage: DeviceStorage;
  displayHardware: DeviceDisplayHardware;
  referenceDate?: Date;
}): {
  findings: SmartRiskFinding[];
  verdict: OverallVerdict;
  verdictTitle: string;
  verdictSubtitle: string;
  score: number;
} {
  const {
    identity,
    security,
    battery,
    displayHardware,
    referenceDate = new Date(),
  } = params;
  const findings: SmartRiskFinding[] = [];
  let score = 100;

  // 1. Screen Originality & Under-Display Fingerprint Forensics
  if (displayHardware.hzMismatch && displayHardware.expectedMaxHz && displayHardware.reportedMaxHz) {
    score -= 32;
    findings.push({
      id: 'screen-hz-mismatch',
      severity: 'critical',
      title: `Yan Sanayi Ekran Şüphesi: Fabrika ${displayHardware.expectedMaxHz} Hz Yerine Maksimum ${displayHardware.reportedMaxHz} Hz Algılandı`,
      description: `${identity.marketingName} orijinalde ${displayHardware.expectedMaxHz} Hz (${displayHardware.expectedPanelType}) panel ile üretilir; ancak takılı ekran sisteme en fazla ${displayHardware.reportedMaxHz} Hz bildiriyor. Cihaza düşük yenileme hızlı yan sanayi ekran takılmış olma ihtimali çok yüksektir.`,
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
    !displayHardware.hzMismatch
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

  // 2. Origin / Türkiye vs Yurtdışı check
  if (identity.origin === 'FOREIGN') {
    score -= 22;
    const isTamperedCsc = identity.cscCode === 'TUR' && identity.hardwareRegionHint !== null;
    findings.push({
      id: 'foreign-origin-imei',
      severity: isTamperedCsc ? 'critical' : 'warning',
      title: isTamperedCsc
        ? 'Yurtdışı Donanım — Bölge Kodu (TUR) Sonradan Değiştirilmiş'
        : 'Yurtdışı Cihazı — BTK / e-Devlet IMEI Kaydını Mutlaka Sorgulayın',
      description: isTamperedCsc
        ? `Cihazın yazılım bölge kodu Türkiye (TUR) görünse de model numarası (${identity.modelCode}) ${identity.hardwareRegionHint} olduğunu gösteriyor. Satın almadan önce *#06# ile ekrandaki IMEI numarasını e-Devlet üzerinden kontrol edin.`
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

  // 3. Knox Warranty Bit (0x1)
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
  }

  // 4. Bootloader & Root / Unofficial ROM checks
  if (security.bootloaderLocked === false) {
    score -= 25;
    findings.push({
      id: 'bootloader-unlocked',
      severity: 'critical',
      title: 'Önyükleyici (Bootloader) Kilidi Açık',
      description:
        'Telefonun fabrika güvenlik kilidi (Bootloader) açık bırakılmış. Bu durum cihazın yazılımının değiştirilebildiğini, resmi OTA güncellemelerini alamayabileceğini ve bankacılık uygulamalarında güvenlik uyarısı verebileceğini gösterir.',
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
        'Sistem dosyalarında yönetici (su/root) erişimi veya imzasız yazılım izi bulundu. İkinci el kullanımda kişisel veri güvenliği ve şebeke sıfırlama risklerine karşı dikkatli olunmalıdır (sıfırlama sonrası şebeke gidebilir).',
    });
  }

  // 5. Fake battery flag from Samsung kernel driver
  if (battery.fakeBatteryFlag === true) {
    score -= 25;
    findings.push({
      id: 'fake-battery-driver-flag',
      severity: 'critical',
      title: 'Sistem Sürücüsü Orijinal Olmayan Batarya Uyarısı Bildiriyor',
      description:
        'Samsung güç yönetimi sürücüsünde (USE_FAKE_BATTERY) yan sanayi / kimliği doğrulanamayan batarya bayrağı aktif görünüyor.',
    });
  }

  // 6. Device age vs Battery Cycle anomaly ("Batarya değişmiş olabilir")
  let ageMonths: number | null = null;
  if (identity.manufactureYear !== null) {
    const mMonth = identity.manufactureMonth ?? 6;
    ageMonths =
      (referenceDate.getFullYear() - identity.manufactureYear) * 12 +
      (referenceDate.getMonth() + 1 - mMonth);
  }

  if (ageMonths !== null && ageMonths >= 18 && battery.cycleCount !== null) {
    if (battery.cycleCount < 75) {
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
      findings.push({
        id: 'battery-likely-replaced',
        severity: 'info',
        title: 'Bilgi Notu: Pil Yaşına Göre Çok Yeni Görünüyor (Batarya Değişmiş Olabilir)',
        description: `Cihaz ${identity.manufactureDateLabel} üretimli olmasına karşın pil sağlığı %${battery.healthPercent} ve döngü sayısı ${battery.cycleCount}. Batarya sonradan değiştirilmiş veya cihaz çok az kullanılmış olabilir.`,
      });
    }
  }

  // 7. Battery wear & high cycle warnings
  if (battery.healthPercent !== null && battery.healthPercent < 80) {
    score -= 15;
    findings.push({
      id: 'battery-worn-health',
      severity: 'warning',
      title: `Pil Sağlığı Düşük (%${battery.healthPercent}) — Yakında Batarya Değişimi Gerekebilir`,
      description:
        'Batarya kapasitesi fabrika değerinin %80 altına inmiş. Günlük kullanımda ekran süresi hissedilir biçimde kısalacaktır; pazarlıkta batarya değişim maliyetini göz önünde bulundurun.',
    });
  } else if (battery.cycleCount !== null && battery.cycleCount >= 800) {
    score -= 12;
    findings.push({
      id: 'battery-high-cycles',
      severity: 'warning',
      title: `Yüksek Şarj Döngüsü (${battery.cycleCount} Kez Şarj Edilmiş)`,
      description:
        battery.healthPercent !== null
          ? `Telefon bugüne kadar ${battery.cycleCount} tam şarj döngüsü tamamlamış (sistem pil sağlığı beyanı %${battery.healthPercent}). Yüksek döngülü bataryalarda yoğun yük altında ani yüzdelik düşüşler yaşanabilir.`
          : 'Telefon bugüne kadar 800 döngünün üzerinde şarj edilmiş. Lityum-iyon bataryalar bu seviyeden sonra daha hızlı kapasite kaybedebilir.',
    });
  } else if (
    battery.healthPercent !== null &&
    battery.healthPercent >= 90 &&
    (battery.cycleCount === null || battery.cycleCount < 500)
  ) {
    findings.push({
      id: 'battery-healthy',
      severity: 'good',
      title: `Batarya Kondisyonu Çok İyi (%${battery.healthPercent})`,
      description:
        battery.cycleCount !== null
          ? `Pil sağlığı %${battery.healthPercent} seviyesinde ve ${battery.cycleCount} şarj döngüsünde. Batarya günlük kullanım için oldukça sağlıklı durumda.`
          : `Pil sağlığı %${battery.healthPercent} seviyesinde ölçüldü.`,
    });
  }

  // 8. Battery temperature check
  if (battery.temperatureCelsius >= 41) {
    score -= 10;
    findings.push({
      id: 'battery-hot',
      severity: 'warning',
      title: `Cihaz Normalden Sıcak (${battery.temperatureCelsius.toFixed(1)} °C)`,
      description:
        'Batarya sıcaklığı şu an 41 °C üzerinde. Hızlı şarjdan yeni çıkarılmadıysa arka planda aşırı güç tüketimi veya anakart/pil ısınma sorunu olup olmadığını kontrol edin.',
    });
  }

  score = Math.max(10, Math.min(100, score));

  const hasCritical = findings.some((f) => f.severity === 'critical');
  const hasWarning = findings.some((f) => f.severity === 'warning');

  let verdict: OverallVerdict = 'clean';
  let verdictTitle = 'Temiz Cihaz';
  let verdictSubtitle =
    'Yazılımsal müdahale ve yan sanayi ekran izine rastlanmadı; menşei, güvenlik ve batarya verileri sağlıklı.';

  if (hasCritical) {
    verdict = 'risky';
    verdictTitle = 'Yüksek Risk / Müdahale Var';
    verdictSubtitle =
      'Cihazda yazılımsal güvenlik müdahalesi, yan sanayi ekran/modül uyuşmazlığı veya kritik menşei sorunu tespit edildi.';
  } else if (hasWarning) {
    verdict = 'attention';
    verdictTitle = 'Dikkat Gerektiriyor';
    verdictSubtitle =
      'Satın almadan veya teslim etmeden önce aşağıdaki akıllı risk uyarılarını ve fiziksel ekran testini inceleyin.';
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
    referenceDate: now,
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
    findings: evaluation.findings,
  };
}
