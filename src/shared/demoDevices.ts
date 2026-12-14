import { DemoScenarioSummary, DeviceInspectionReport } from './types';
import { classifyOrigin, decodeManufactureDate } from './samsungDatabase';
import { buildInspectionReport } from './riskEngine';

export const DEMO_SCENARIOS: DemoScenarioSummary[] = [
  {
    id: 'clean-tr-s24u',
    label: 'Temiz Türkiye Cihazı (Galaxy S24 Ultra)',
    badge: 'Temiz Cihaz',
    shortDesc: 'Samsung Türkiye (TUR), Orijinal 120Hz AMOLED + FOD eşleşmeli, Knox 0x0',
  },
  {
    id: 'fake-screen-s22',
    label: 'Yan Sanayi Ekran Takılmış Cihaz (Galaxy S22)',
    badge: 'Ekran Şüpheli',
    shortDesc: '120Hz yerine 60Hz kopya ekran + Ekran altı parmak izi UID uyuşmazlığı',
  },
  {
    id: 'foreign-knox-s23u',
    label: 'Yurtdışı + Knox Bozuk Cihaz (Galaxy S23 Ultra)',
    badge: 'Yüksek Risk',
    shortDesc: 'Irak/Orta Doğu (MID) çıkışlı, Knox 0x1 tetiklenmiş (müdahaleli)',
  },
  {
    id: 'battery-replaced-s21',
    label: 'Eski Üretim + Düşük Döngülü (Galaxy S21 5G)',
    badge: 'Bilgi / Uyarı',
    shortDesc: '2021 TR cihazı ama pil yalnızca 24 döngüde — batarya değişimi tespiti',
  },
];

export function createDemoReport(scenarioId: string): DeviceInspectionReport {
  if (scenarioId === 'fake-screen-s22') {
    const modelCode = 'SM-S901E/DS';
    const serialNumber = 'R5CT812AB7Q'; // Ağustos 2022
    const mfg = decodeManufactureDate(serialNumber);
    const orig = classifyOrigin(modelCode, 'TUR', 'TR');

    return buildInspectionReport({
      id: 'DEMO-S22-FAKESCREEN',
      isDemo: true,
      demoScenarioName: 'Örnek Senaryo: Yan Sanayi Ekran Takılmış TR Cihazı',
      identity: {
        marketingName: 'Samsung Galaxy S22',
        modelCode,
        serialNumber,
        manufactureDateLabel: mfg.label,
        manufactureYear: mfg.year,
        manufactureMonth: mfg.month,
        ...orig,
      },
      software: {
        androidVersion: 'Android 14',
        oneUiVersion: 'One UI 6.1',
        buildNumber: 'UP1A.231005.007.S901EXXS9EXH1',
        securityPatchDate: '2025-08-01',
      },
      security: {
        knoxTripped: false,
        knoxRawValue: '0x0 (Orijinal)',
        bootloaderLocked: true,
        verifiedBootState: 'green',
        isRooted: false,
        isOfficialRom: true,
        selinuxEnforcing: true,
      },
      battery: {
        healthPercent: 84,
        healthStatusLabel: 'Orta (Normal Yıpranma)',
        cycleCount: 615,
        currentLevelPercent: 52,
        temperatureCelsius: 31.8,
        isCharging: true,
        chargingSource: 'USB Bilgisayar Bağlantısı',
        calibrationDateLabel: '14 Ağustos 2022',
        fakeBatteryFlag: false,
        voltageMv: 3890,
        currentMa: 420,
        designCapacityMah: 3700,
        chargeCounterMah: 1640,
        technology: 'Li-ion',
      },
      storage: {
        marketingCapacityGb: 128,
        totalUsableGb: 112.4,
        usedGb: 91.2,
        freeGb: 21.2,
        usedPercent: 81,
      },
      displayHardware: {
        screenVerdict: 'suspicious',
        screenVerdictLabel: 'Yan Sanayi / Müdahaleli Şüphesi',
        expectedPanelType: 'Dynamic AMOLED 2X',
        resolution: '1080 × 2340 px',
        densityDpi: 420,
        reportedMaxHz: 60,
        expectedMaxHz: 120,
        hzMismatch: true,
        touchIcVendor: 'Bilinmeyen / Jenerik IC',
        hasUnderDisplayFpExpected: true,
        fpSensorModel: 'QBT2000',
        fpUidMatched: false,
        fpCalibrationOk: false,
        activeCameraCount: 4,
        totalSensorCount: 24,
        hasProximitySensor: true,
        hasLightSensor: true,
        hasGyroscope: true,
        hasBarometer: true,
      },
    });
  }

  if (scenarioId === 'foreign-knox-s23u') {
    const modelCode = 'SM-S918B/DS';
    const serialNumber = 'R5CW419XK2P'; // Nisan 2023
    const mfg = decodeManufactureDate(serialNumber);
    const orig = classifyOrigin(modelCode, 'MID', 'IQ');

    return buildInspectionReport({
      id: 'DEMO-S23U-FOREIGN',
      isDemo: true,
      demoScenarioName: 'Örnek Senaryo: Yurtdışı ve Müdahale Görmüş Cihaz',
      identity: {
        marketingName: 'Samsung Galaxy S23 Ultra',
        modelCode,
        serialNumber,
        manufactureDateLabel: mfg.label,
        manufactureYear: mfg.year,
        manufactureMonth: mfg.month,
        ...orig,
      },
      software: {
        androidVersion: 'Android 14',
        oneUiVersion: 'One UI 6.1',
        buildNumber: 'UP1A.231005.007.S918BXXS6CXH7',
        securityPatchDate: '2024-09-01',
      },
      security: {
        knoxTripped: true,
        knoxRawValue: '0x1 (Tetiklenmiş)',
        bootloaderLocked: false,
        verifiedBootState: 'orange',
        isRooted: true,
        isOfficialRom: false,
        selinuxEnforcing: true,
      },
      battery: {
        healthPercent: 86,
        healthStatusLabel: 'İyi',
        cycleCount: 542,
        currentLevelPercent: 64,
        temperatureCelsius: 33.4,
        isCharging: true,
        chargingSource: 'USB Kablo',
        calibrationDateLabel: '18 Nisan 2023',
        fakeBatteryFlag: false,
        voltageMv: 4015,
        currentMa: 480,
        designCapacityMah: 5000,
        chargeCounterMah: 2790,
        technology: 'Li-ion',
      },
      storage: {
        marketingCapacityGb: 256,
        totalUsableGb: 235.4,
        usedGb: 168.2,
        freeGb: 67.2,
        usedPercent: 71,
      },
      displayHardware: {
        screenVerdict: 'original_likely',
        screenVerdictLabel: 'Donanım İmzası Orijinal',
        expectedPanelType: 'Dynamic AMOLED 2X',
        resolution: '1440 × 3088 px',
        densityDpi: 600,
        reportedMaxHz: 120,
        expectedMaxHz: 120,
        hzMismatch: false,
        touchIcVendor: 'SEC (Samsung)',
        hasUnderDisplayFpExpected: true,
        fpSensorModel: 'QBT2000',
        fpUidMatched: true,
        fpCalibrationOk: true,
        activeCameraCount: 5,
        totalSensorCount: 29,
        hasProximitySensor: true,
        hasLightSensor: true,
        hasGyroscope: true,
        hasBarometer: true,
      },
    });
  }

  if (scenarioId === 'battery-replaced-s21') {
    const modelCode = 'SM-G991B/DS';
    const serialNumber = 'R5CR308LM4Z'; // Mart 2021
    const mfg = decodeManufactureDate(serialNumber);
    const orig = classifyOrigin(modelCode, 'TUR', 'TR');

    return buildInspectionReport({
      id: 'DEMO-S21-BATTERY',
      isDemo: true,
      demoScenarioName: 'Örnek Senaryo: Bataryası Değişmiş Eski TR Cihazı',
      identity: {
        marketingName: 'Samsung Galaxy S21 5G',
        modelCode,
        serialNumber,
        manufactureDateLabel: mfg.label,
        manufactureYear: mfg.year,
        manufactureMonth: mfg.month,
        ...orig,
      },
      software: {
        androidVersion: 'Android 14',
        oneUiVersion: 'One UI 6.1',
        buildNumber: 'UP1A.231005.007.G991BXXSCGXJ2',
        securityPatchDate: '2025-11-01',
      },
      security: {
        knoxTripped: false,
        knoxRawValue: '0x0 (Orijinal)',
        bootloaderLocked: true,
        verifiedBootState: 'green',
        isRooted: false,
        isOfficialRom: true,
        selinuxEnforcing: true,
      },
      battery: {
        healthPercent: 99,
        healthStatusLabel: 'Mükemmel',
        cycleCount: 24,
        currentLevelPercent: 81,
        temperatureCelsius: 28.6,
        isCharging: true,
        chargingSource: 'USB Kablo',
        calibrationDateLabel: '12 Ekim 2026',
        fakeBatteryFlag: false,
        voltageMv: 4165,
        currentMa: 460,
        designCapacityMah: 4000,
        chargeCounterMah: 3210,
        technology: 'Li-ion',
      },
      storage: {
        marketingCapacityGb: 128,
        totalUsableGb: 112.8,
        usedGb: 79.4,
        freeGb: 33.4,
        usedPercent: 70,
      },
      displayHardware: {
        screenVerdict: 'original_likely',
        screenVerdictLabel: 'Donanım İmzası Orijinal',
        expectedPanelType: 'Dynamic AMOLED 2X',
        resolution: '1080 × 2400 px',
        densityDpi: 420,
        reportedMaxHz: 120,
        expectedMaxHz: 120,
        hzMismatch: false,
        touchIcVendor: 'SEC (Samsung)',
        hasUnderDisplayFpExpected: true,
        fpSensorModel: 'QBT2000',
        fpUidMatched: true,
        fpCalibrationOk: true,
        activeCameraCount: 4,
        totalSensorCount: 27,
        hasProximitySensor: true,
        hasLightSensor: true,
        hasGyroscope: true,
        hasBarometer: true,
      },
    });
  }

  // Default: clean-tr-s24u
  const modelCode = 'SM-S928B/DS';
  const serialNumber = 'R5CX614TR9K'; // Haziran 2024
  const mfg = decodeManufactureDate(serialNumber);
  const orig = classifyOrigin(modelCode, 'TUR', 'TR');

  return buildInspectionReport({
    id: 'DEMO-S24U-CLEAN',
    isDemo: true,
    demoScenarioName: 'Örnek Senaryo: Temiz Samsung Türkiye Cihazı',
    identity: {
      marketingName: 'Samsung Galaxy S24 Ultra',
      modelCode,
      serialNumber,
      manufactureDateLabel: mfg.label,
      manufactureYear: mfg.year,
      manufactureMonth: mfg.month,
      ...orig,
    },
    software: {
      androidVersion: 'Android 15',
      oneUiVersion: 'One UI 7.0',
      buildNumber: 'AP3A.240905.015.S928BXXU4BYB2',
      securityPatchDate: '2026-10-01',
    },
    security: {
      knoxTripped: false,
      knoxRawValue: '0x0 (Orijinal)',
      bootloaderLocked: true,
      verifiedBootState: 'green',
      isRooted: false,
      isOfficialRom: true,
      selinuxEnforcing: true,
    },
    battery: {
      healthPercent: 96,
      healthStatusLabel: 'Mükemmel',
      cycleCount: 184,
      currentLevelPercent: 78,
      temperatureCelsius: 29.2,
      isCharging: true,
      chargingSource: 'USB Kablo',
      calibrationDateLabel: '20 Haziran 2024',
      fakeBatteryFlag: false,
      voltageMv: 4148,
      currentMa: 495,
      designCapacityMah: 5000,
      chargeCounterMah: 3745,
      technology: 'Li-ion',
    },
    storage: {
      marketingCapacityGb: 512,
      totalUsableGb: 478.6,
      usedGb: 194.3,
      freeGb: 284.3,
      usedPercent: 41,
    },
    displayHardware: {
      screenVerdict: 'original_likely',
      screenVerdictLabel: 'Donanım İmzası Orijinal',
      expectedPanelType: 'Dynamic AMOLED 2X',
      resolution: '1440 × 3120 px',
      densityDpi: 600,
      reportedMaxHz: 120,
      expectedMaxHz: 120,
      hzMismatch: false,
      touchIcVendor: 'STM / SEC',
      hasUnderDisplayFpExpected: true,
      fpSensorModel: 'QFS4008 Ultrasonik',
      fpUidMatched: true,
      fpCalibrationOk: true,
      activeCameraCount: 5,
      totalSensorCount: 31,
      hasProximitySensor: true,
      hasLightSensor: true,
      hasGyroscope: true,
      hasBarometer: true,
    },
  });
}
