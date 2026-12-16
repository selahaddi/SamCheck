import { describe, expect, it } from 'vitest';
import crypto from 'node:crypto';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BatteryDetailsView } from '../components/BatteryDetailsView';
import { ConnectionGuide } from '../components/ConnectionGuide';
import { PhysicalChecklist } from '../components/PhysicalChecklist';
import { ReportSheet } from '../components/ReportSheet';
import { ToolboxView } from '../components/ToolboxView';
import { VerificationReportView } from '../components/VerificationReportView';
import {
  classifyOrigin,
  decodeManufactureDate,
  formatOneUiVersion,
  inferMarketingStorageGb,
  lookupModelSpec,
  parseFlexibleSamsungDate,
  resolveMarketingName,
  validateImeiLuhn,
} from '../shared/samsungDatabase';
import {
  classifyBtkResultText,
  EDEVLET_IMEI_URL,
  evaluateDeviceRisks,
  recomputeReportWithPhysicalChecks,
} from '../shared/riskEngine';
import { createDemoReport } from '../shared/demoDevices';
import { resolveApkVerdictForItem } from '../shared/apkVerdicts';
import { DEFAULT_PHYSICAL_CHECKS } from '../shared/physicalChecklistData';
import {
  AUTO_BLOCKER_INSTALL_MESSAGE,
  classifySuspiciousPackage,
  formatCompanionInstallError,
  parseDeviceOwnerDetected,
  parseAdbDevicesList,
  parseBatteryDumpsys,
  parseDfDataOutput,
  parseDisplayHardwareForensics,
  parseGetpropOutput,
  parseImeiFromParcelOutput,
  parseStabilityDiagnostics,
  parseSysfsBatteryFallback,
  selectTargetAdbDevice,
} from '../../electron/adbService';
import {
  parseUdcSpeed,
  parseUsbMoistureStatus,
} from '../../electron/usbSpeedService';
import {
  evaluateFotaCompliance,
  extractBootloaderBinaryBit,
  parseFotaVersionXml,
} from '../../electron/fotaService';
import {
  TELEMETRY_SESSION_TOKEN,
  validateTelemetryRequest,
} from '../../electron/phoneTestServer';
import {
  KernelInputTracker,
  parseGeteventDevices,
  parseGeteventLine,
} from '../../electron/inputEventService';
import {
  isTrustedSystemOrAllowlistedPkg,
  parsePrivacyAuditOutput,
} from '../../electron/privacyAuditService';
import { isCorruptOrTestImei, verifyImeiTacAgainstModel } from '../shared/tacDatabase';
import {
  classifySpeakerThd,
  classifyStereoBalance,
  evaluateOledCurrentDelta,
  isSamsungS20S21TelephotoRestricted,
} from '../shared/audioMetrics';
import { evaluateTurkeyBtkCrossCheck, TURKEY_REGULATIONS_2026 } from '../shared/turkeyRegulations';
import { computeCtiaCosmeticGrade } from '../shared/cosmeticGrading';
import { buildReportVerificationQr, generateQrMatrix, sha256HexSync } from '../shared/offlineQrSvg';
import { evaluatePostWipeVerification, evaluatePreWipeReadiness } from '../shared/dataWipeCert';

const ALL_PASSED_CHECKS = DEFAULT_PHYSICAL_CHECKS.map((item) => ({ ...item, status: 'pass' as const }));

describe('SamCheck Samsung Database & Serial Decoder', () => {
  it('decodes Samsung 11-character serial numbers into Turkish month and year', () => {
    const s24 = decodeManufactureDate('R5CX614TR9K');
    expect(s24.year).toBe(2024);
    expect(s24.month).toBe(6);
    expect(s24.label).toBe('Haziran 2024');

    const a50 = decodeManufactureDate('R58M41KZL1T');
    expect(a50.year).toBe(2019);
    expect(a50.month).toBe(4);
    expect(a50.label).toBe('Nisan 2019');
  });

  it('classifies official TUR vs foreign CSC and detects CSC-tampered US hardware', () => {
    const tr = classifyOrigin('SM-S928B/DS', 'TUR', 'TR');
    expect(tr.origin).toBe('TR_OFFICIAL');

    const iraq = classifyOrigin('SM-S918B/DS', 'MID', 'IQ');
    expect(iraq.origin).toBe('FOREIGN');

    const tampered = classifyOrigin('SM-S928U', 'TUR', 'TR');
    expect(tampered.origin).toBe('FOREIGN');
    expect(tampered.hardwareRegionHint).toContain('ABD');
  });

  it('formats One UI version numbers and resolves marketing names including Galaxy A50', () => {
    expect(formatOneUiVersion('60100')).toBe('One UI 6.1');
    expect(formatOneUiVersion('', '120100')).toBe('One UI 3.1');
    expect(resolveMarketingName('SM-A505F')).toBe('Samsung Galaxy A50');
    expect(resolveMarketingName('SM-S928B/DS')).toBe('Samsung Galaxy S24 Ultra');
    expect(inferMarketingStorageGb(235.4)).toBe(256);
  });
});

describe('SamCheck ADB Output & Screen Originality Parsers', () => {
  it('parses getprop, Samsung dumpsys battery (ASOC, usage cycles, LLB CAL), and df /data', () => {
    const props = parseGetpropOutput(`
[ro.product.model]: [SM-A505F]
[ro.csc.sales_code]: [TUR]
[ro.boot.warranty_bit]: [0]
`);
    expect(props['ro.product.model']).toBe('SM-A505F');

    const bat = parseBatteryDumpsys(`
Current Battery Service state:
  USB powered: true
  level: 73
  health: 2
  temperature: 306
  USE_FAKE_BATTERY: false
  LLB CAL: 20190406
  mSavedBatteryAsoc: 91
  mSavedBatteryUsage: 261934
`);
    expect(bat.level).toBe(73);
    expect(bat.healthPercent).toBe(91);
    expect(bat.cycleCount).toBe(2619);
    expect(bat.calibrationDateLabel).toBe('6 Nisan 2019');
    expect(bat.fakeBatteryFlag).toBe(false);

    const df = parseDfDataOutput(`
Filesystem       1K-blocks     Used Available Use% Mounted on
/dev/block/dm-53 235412800 98412000 137000800  42% /data
`);
    expect(df.marketingCapacityGb).toBe(256);
    expect(df.usedPercent).toBe(42);

    // Also verify Windows CRLF (\r\n) adb.exe output parses identically
    const crlfProps = parseGetpropOutput(
      '[ro.product.model]: [SM-S928B]\r\n[ro.csc.sales_code]: [TUR]\r\n[ro.boot.warranty_bit]: [0]\r\n'
    );
    expect(crlfProps['ro.product.model']).toBe('SM-S928B');
    expect(crlfProps['ro.csc.sales_code']).toBe('TUR');

    const crlfBat = parseBatteryDumpsys(
      'Current Battery Service state:\r\n  USB powered: true\r\n  level: 88\r\n  temperature: 295\r\n  mSavedBatteryAsoc: 97\r\n  mSavedBatteryUsage: 14210\r\n'
    );
    expect(crlfBat.level).toBe(88);
    expect(crlfBat.healthPercent).toBe(97);
    expect(crlfBat.cycleCount).toBe(142);
  });

  it('verifies original FOD UID match on Galaxy A50 and detects 60Hz fake screen on 120Hz Galaxy S22', () => {
    const a50Display = parseDisplayHardwareForensics({
      modelCode: 'SM-A505F',
      rawDisplay:
        'mBaseDisplayInfo=DisplayInfo{"Yerleşik Ekran", real 1080 x 2340, modes [{id=1, width=1080, height=2340, fps=60.000004}], density 420}',
      rawTouchVendor: 'MELFAS\n',
      rawFingerprint:
        'sensor info : Product ID : ET713, Sensor UID : 04 03 2c 46 50 4e 37 36 39, EFS UID : 04 03 2c 46 50 4e 37 36 39, Module Test : 0, Calibration : 0',
      rawCameras: 'Number of camera devices: 3',
      rawSensors:
        'Total 23 h/w sensors\n0x01) TCS3701 Light | android.sensor.light\n0x02) STK3031 Proximity | com.samsung.sensor.physical_proximity\n0x03) ICM42605M Gyroscope | android.sensor.gyroscope',
    });

    expect(a50Display.screenVerdict).toBe('original_likely');
    expect(a50Display.fpUidMatched).toBe(true);
    expect(a50Display.fpCalibrationOk).toBe(true);
    expect(a50Display.touchIcVendor).toBe('MELFAS');
    expect(a50Display.hzMismatch).toBe(false);

    const fakeS22Display = parseDisplayHardwareForensics({
      modelCode: 'SM-S901E',
      rawDisplay: 'real 1080 x 2340, modes [{id=1, width=1080, height=2340, fps=60.0}], density 420',
      rawTouchVendor: '',
      rawFingerprint:
        'sensor info : Product ID : QBT2000, Sensor UID : 01 02 03 04, EFS UID : 99 88 77 66, Calibration : -1',
      rawCameras: 'Number of camera devices: 4',
      rawSensors: 'Total 25 h/w sensors',
    });

    expect(fakeS22Display.hzMismatch).toBe(true);
    expect(fakeS22Display.fpUidMatched).toBe(false);
    expect(fakeS22Display.screenVerdict).toBe('suspicious');
  });
});

describe('SamCheck Smart Risk Engine & Demo Scenarios', () => {
  it('flags clean TR devices as clean', () => {
    const clean = createDemoReport('clean-tr-s24u');
    expect(clean.verdict).toBe('clean');
  });

  it('flags fake replacement screen scenario with critical Hz and FOD UID warnings', () => {
    const fakeScreen = createDemoReport('fake-screen-s22');
    expect(fakeScreen.verdict).toBe('risky');
    expect(fakeScreen.findings.some((f) => f.id === 'screen-hz-mismatch')).toBe(true);
    expect(fakeScreen.findings.some((f) => f.id === 'fod-uid-mismatch')).toBe(true);
  });

  it('flags foreign Knox-tripped devices with e-Devlet link', () => {
    const risky = createDemoReport('foreign-knox-s23u');
    expect(risky.verdict).toBe('risky');
    const imeiWarning = risky.findings.find((f) => f.id === 'foreign-origin-imei');
    expect(imeiWarning?.actionUrl).toBe(EDEVLET_IMEI_URL);
  });

  it('detects potential battery replacement when old phone has unusually low cycle count and avoids contradicting healthy card', () => {
    const replaced = createDemoReport('battery-replaced-s21');
    const note = replaced.findings.find((f) => f.id === 'battery-replaced-low-cycle');
    expect(note).toBeDefined();
    expect(replaced.findings.some((f) => f.id === 'battery-healthy')).toBe(false);
  });

  it('lowers score and changes verdict from clean to risky when physical hardware tests fail', () => {
    const clean = createDemoReport('clean-tr-s24u');
    expect(clean.verdict).toBe('clean');
    expect(clean.score).toBe(100);

    const failedChecks = DEFAULT_PHYSICAL_CHECKS.map((item) =>
      item.id === 'amoled-black-burnin' || item.id === 'microphone-db'
        ? { ...item, status: 'fail' as const }
        : item
    );
    const updated = recomputeReportWithPhysicalChecks(clean, failedChecks);
    expect(updated.verdict).toBe('risky');
    expect(updated.score).toBeLessThanOrEqual(60);
    expect(updated.findings.some((f) => f.id === 'physical-fail-amoled-black-burnin')).toBe(true);
    expect(updated.findings.some((f) => f.id === 'physical-fail-microphone-db')).toBe(true);
  });

  it('detects SamFw CSC spoofing when active CSC is TUR but bootloader activatedid is foreign', () => {
    const spoofed = classifyOrigin('SM-S928B/DS', 'TUR', 'TR', 'MID');
    expect(spoofed.origin).toBe('FOREIGN');
    expect(spoofed.cscTampered).toBe(true);
    expect(spoofed.activatedCscCode).toBe('MID');
  });

  it('never misreads battery_cycle as healthPercent when fg_asoc is missing in sysfs fallback', () => {
    const res = parseSysfsBatteryFallback('ASOC=\nCYCLE=14\n');
    expect(res.healthPercent).toBeNull();
    expect(res.cycleCount).toBe(14);
  });

  it('preserves 0°C and negative thermistor readings and flags broken temperature sensor & dead battery', () => {
    const zeroTemp = parseBatteryDumpsys('level: 50\ntemperature: 0\nhealth: 4\n');
    expect(zeroTemp.tempCelsius).toBe(0);
    expect(zeroTemp.healthCode).toBe(4);

    const negTemp = parseBatteryDumpsys('level: 50\ntemperature: -200\nhealth: 2\n');
    expect(negTemp.tempCelsius).toBe(-20);

    const base = createDemoReport('clean-tr-s24u');
    const evalRes = evaluateDeviceRisks({
      ...base,
      battery: {
        ...base.battery,
        healthPercent: null,
        androidHealthCode: 4,
        temperatureCelsius: -20,
      },
    });
    expect(evalRes.verdict).toBe('risky');
    expect(evalRes.findings.some((f) => f.id === 'battery-dead-health-code')).toBe(true);
    expect(evalRes.findings.some((f) => f.id === 'battery-thermistor-cold')).toBe(true);
  });

  it('does not mark 60Hz phone as original_likely without FOD match, and catches QHD+ to FHD downgrade', () => {
    const a50NoFod = parseDisplayHardwareForensics({
      modelCode: 'SM-A505F',
      rawDisplay: 'real 1080 x 2340, modes [{id=1, width=1080, height=2340, fps=60.0}], density 420',
      rawTouchVendor: '',
      rawFingerprint: '',
      rawCameras: '',
      rawSensors: '',
    });
    expect(a50NoFod.screenVerdict).toBe('basic_verified');

    const fakeUltraFhd = parseDisplayHardwareForensics({
      modelCode: 'SM-S928B/DS',
      rawDisplay: 'real 1080 x 2340, modes [{id=1, width=1080, height=2340, fps=120.0}], density 420',
      rawTouchVendor: '',
      rawFingerprint: '',
      rawCameras: '',
      rawSensors: '',
    });
    expect(fakeUltraFhd.resolutionDowngradeSuspected).toBe(true);
    expect(fakeUltraFhd.screenVerdict).toBe('suspicious');
  });

  it('flags readFailed on empty df output instead of faking 128 GB, and prioritizes physical ready ADB device', () => {
    const badDf = parseDfDataOutput('');
    expect(badDf.readFailed).toBe(true);
    expect(badDf.marketingCapacityGb).toBe(0);

    const devs = parseAdbDevicesList(
      'List of devices attached\n192.168.1.9:5555 offline\nemulator-5554 device product:sdk\nR5CX614TR9K device model:SM_S928B\n'
    );
    expect(devs.length).toBe(3);
    const chosen = selectTargetAdbDevice(devs);
    expect(chosen?.serial).toBe('R5CX614TR9K');
  });

  it('supports 2025-2026 Samsung models, non-Samsung names, IMEI Luhn validation, and SELinux/MDM risks', () => {
    expect(resolveMarketingName('SM-A566B')).toBe('Samsung Galaxy A56 5G');
    expect(resolveMarketingName('SM-S948B')).toBe('Samsung Galaxy S26 Ultra');
    expect(resolveMarketingName('2312DRA50G', 'Redmi Note 13', 'Xiaomi')).toBe(
      'Xiaomi Redmi Note 13'
    );
    expect(decodeManufactureDate('R5CZ112AB3C').year).toBe(2026);
    expect(decodeManufactureDate('R5CA112AB3C').year).toBe(2027);

    expect(validateImeiLuhn('490154203237518').valid).toBe(true);
    expect(validateImeiLuhn('490154203237519').valid).toBe(false);
    expect(validateImeiLuhn('12345').valid).toBe(false);

    const base = createDemoReport('clean-tr-s24u');
    const secEval = evaluateDeviceRisks({
      ...base,
      security: {
        ...base.security,
        selinuxEnforcing: false,
        mdmOwnerDetected: true,
        knoxGuardState: 'Locked',
      },
    });
    expect(secEval.verdict).toBe('risky');
    expect(secEval.findings.some((f) => f.id === 'selinux-permissive')).toBe(true);
    expect(secEval.findings.some((f) => f.id === 'knox-guard-mdm-lock')).toBe(true);
  });

  it('parses deep battery voltage/current/design capacity, iphonesubinfo IMEI parcel, and BTK risk statuses', () => {
    const deepBat = parseBatteryDumpsys(
      'level: 78\ntemperature: 312\nvoltage: 4185\nCharge counter: 3745000\ntechnology: Li-ion\n'
    );
    expect(deepBat.voltageMv).toBe(4185);
    expect(deepBat.chargeCounterMah).toBe(3745);
    expect(deepBat.technology).toBe('Li-ion');

    const sysfsDeep = parseSysfsBatteryFallback('ASOC=95\nCYCLE=120\nCURR=495000\nDESIGN=5000000\n');
    expect(sysfsDeep.currentMa).toBe(495);
    expect(sysfsDeep.designCapacityMah).toBe(5000);

    const parcelOut = `Result: Parcel(
  0x00000000: 00000000 0000000f 00390034 00310030 '........4.9.0.1.'
  0x00000010: 00340035 00300032 00320033 00370033 '5.4.2.0.3.2.3.7.'
  0x00000020: 00310035 00000038                   '5.1.8...        ')`;
    expect(parseImeiFromParcelOutput(parcelOut)).toBe('490154203237518');
    expect(parseImeiFromParcelOutput('Permission Denial: getDeviceId')).toBeNull();

    const clean = createDemoReport('clean-tr-s24u');
    const cloned = recomputeReportWithPhysicalChecks(clean, DEFAULT_PHYSICAL_CHECKS, null, 'cloned_or_blacklisted');
    expect(cloned.verdict).toBe('risky');
    expect(cloned.score).toBeLessThanOrEqual(50);
    expect(cloned.findings.some((f) => f.id === 'btk-imei-blacklisted')).toBe(true);

    const verifiedTr = recomputeReportWithPhysicalChecks(clean, ALL_PASSED_CHECKS, null, 'registered_tr');
    expect(verifiedTr.verdict).toBe('clean');
    expect(verifiedTr.findings.some((f) => f.id === 'btk-imei-verified-tr')).toBe(true);
  });

  it('flags APK auto-stress voltage sag, NAND/RAM integrity failure, camera open failure, and biometric HW unavailability', () => {
    const clean = createDemoReport('clean-tr-s24u');
    const baseTele = {
      updatedAtMs: Date.now(),
      liveHz: 120,
      physicalInches: 6.8,
      xdpi: 500,
      ydpi: 500,
      isHdrSupported: true,
      isWideColorGamut: true,
      hasJazzhandMultitouch: true,
      completedColorSteps: 6,
      amoledPass: true,
      maxTouchPoints: 10,
      edgeCoveragePercent: 100,
      touchGridPassed: true,
      touchPass: true,
      proximityPassed: true,
      lightPassed: true,
      currentLux: 250,
      gyroPassed: true,
      accelPassed: true,
      sensorsPass: true,
      earpiecePlayed: true,
      speakerPlayed: true,
      audioPass: true,
      micPassed: true,
      maxMicDb: 68,
      micVerdict: true,
      volumeUpPressed: true,
      volumeDownPressed: true,
      vibrationTriggered: true,
      keysVibPass: true,
      cameraModuleCount: 5,
      hasHardwareOis: true,
      torchTested: true,
      cameraTorchPass: true,
      hasBarometer: true,
      currentHpa: 1013.2,
      maxDeltaHpa: 1.2,
      barometerSealPassed: true,
      bodySealPass: true,
      updatedAtIso: new Date().toISOString(),
    };

    const healthyStress = recomputeReportWithPhysicalChecks(clean, ALL_PASSED_CHECKS, {
      ...baseTele,
      biometricHwStatus: 'OK',
      autoStressCompleted: true,
      cpuStressScore: 4200,
      cpuThrottlePercent: 8,
      stressVoltSagMv: 95,
      stressBatteryDropPct: 1,
      storageWriteMbps: 420,
      storageReadMbps: 980,
      storageIntegrityOk: true,
      ramBandwidthMbps: 3400,
      ramIntegrityOk: true,
      acousticLoopbackPassed: true,
      vibrationAutoVerified: true,
      cameraLiveOpenPassed: true,
      cameraLiveOpenedCount: 2,
    });
    expect(healthyStress.verdict).toBe('clean');
    expect(healthyStress.findings.some((f) => f.id === 'apk-auto-stress-passed')).toBe(true);

    const failingStress = recomputeReportWithPhysicalChecks(clean, DEFAULT_PHYSICAL_CHECKS, {
      ...baseTele,
      biometricHwStatus: 'HW_UNAVAILABLE',
      autoStressCompleted: true,
      stressOnBattery: true,
      stressVoltSagMv: 320,
      stressStartVoltMv: 4050,
      stressMinVoltMv: 3730,
      storageIntegrityOk: false,
      ramIntegrityOk: false,
      cameraLiveOpenPassed: false,
      cameraLiveError: 'Camera #0 hata kodu: 4',
    });
    expect(failingStress.verdict).toBe('risky');
    expect(failingStress.findings.some((f) => f.id === 'apk-biometric-hw-unavailable')).toBe(true);
    expect(failingStress.findings.some((f) => f.id === 'apk-stress-voltage-sag')).toBe(true);
    expect(failingStress.findings.some((f) => f.id === 'apk-storage-integrity-fail')).toBe(true);
    expect(failingStress.findings.some((f) => f.id === 'apk-ram-integrity-fail')).toBe(true);
    expect(failingStress.findings.some((f) => f.id === 'apk-camera-live-open-fail')).toBe(true);
  });
});

describe('SamCheck v3.1.1 quick fixes', () => {
  it('never calls a phone "clean" before its physical tests are done', () => {
    const clean = createDemoReport('clean-tr-s24u');
    const unfinished = recomputeReportWithPhysicalChecks(clean, DEFAULT_PHYSICAL_CHECKS);
    expect(unfinished.verdict).toBe('attention');
    expect(unfinished.verdictTitle).toBe('Ekspertiz Tamamlanmadı');
    expect(unfinished.score).toBe(100);
    expect(unfinished.findings.some((f) => f.id === 'physical-tests-incomplete')).toBe(true);

    const finished = recomputeReportWithPhysicalChecks(clean, ALL_PASSED_CHECKS);
    expect(finished.verdict).toBe('clean');
    expect(finished.findings.some((f) => f.id === 'physical-tests-incomplete')).toBe(false);

    // "Not applicable" counts as done
    const withNa = ALL_PASSED_CHECKS.map((item) =>
      item.id === 'body-chin-barometer' ? { ...item, status: 'na' as const } : item
    );
    expect(recomputeReportWithPhysicalChecks(clean, withNa).verdict).toBe('clean');
  });

  it('treats unmeasured APK RAM/storage results (null) as unknown, never as hardware failure', () => {
    const clean = createDemoReport('clean-tr-s24u');
    const res = recomputeReportWithPhysicalChecks(clean, ALL_PASSED_CHECKS, {
      updatedAtMs: Date.now(),
      liveHz: 120, physicalInches: 6.8, xdpi: 500, ydpi: 500,
      isHdrSupported: true, isWideColorGamut: true, hasJazzhandMultitouch: true,
      completedColorSteps: 6, amoledPass: true, maxTouchPoints: 10, edgeCoveragePercent: 100,
      touchGridPassed: true, touchPass: true, proximityPassed: true, lightPassed: true,
      currentLux: 250, gyroPassed: true, accelPassed: true, sensorsPass: true,
      earpiecePlayed: true, speakerPlayed: true, audioPass: true, micPassed: true,
      maxMicDb: 68, micVerdict: true, volumeUpPressed: true, volumeDownPressed: true,
      vibrationTriggered: true, keysVibPass: true, cameraModuleCount: 5, hasHardwareOis: true,
      torchTested: true, cameraTorchPass: true, hasBarometer: true, currentHpa: 1013,
      maxDeltaHpa: 1.2, barometerSealPassed: true, bodySealPass: true,
      updatedAtIso: new Date().toISOString(),
      autoStressCompleted: true,
      storageIntegrityOk: null,
      ramIntegrityOk: null,
    });
    expect(res.findings.some((f) => f.id === 'apk-storage-integrity-fail')).toBe(false);
    expect(res.findings.some((f) => f.id === 'apk-ram-integrity-fail')).toBe(false);
  });

  it('detects MDM device owner printed on the lines below the "Device Owner:" header', () => {
    const multiLine = `  Device Owner:
    admin=ComponentInfo{com.mdm.agent/com.mdm.agent.AdminReceiver}
    name=
    package=com.mdm.agent`;
    expect(parseDeviceOwnerDetected(multiLine)).toBe(true);
    expect(parseDeviceOwnerDetected('  Device Owner: admin=ComponentInfo{com.x/.R}')).toBe(true);
    expect(parseDeviceOwnerDetected('')).toBe(false);
    expect(parseDeviceOwnerDetected('  Device Owner: null')).toBe(false);
    expect(parseDeviceOwnerDetected('  mDeviceOwner=null')).toBe(false);
    expect(parseDeviceOwnerDetected('  Device Owner:\n  Profile Owner (User 0):')).toBe(false);
  });

  it('classifies root tools without false positives and feeds them into the score', () => {
    expect(classifySuspiciousPackage('com.topjohnwu.magisk')?.level).toBe('critical');
    expect(classifySuspiciousPackage('com.tsng.hidemyapplist')?.level).toBe('critical');
    expect(classifySuspiciousPackage('com.lexa.fakegps')?.level).toBe('warning');
    // Former 'hma' substring rule matched harmless apps like these
    expect(classifySuspiciousPackage('com.shmail.app')).toBeNull();
    expect(classifySuspiciousPackage('com.ahmadullahpk.alldocumentreader')).toBeNull();

    const clean = createDemoReport('clean-tr-s24u');
    const rooted = recomputeReportWithPhysicalChecks(clean, ALL_PASSED_CHECKS, null, 'unchecked', [
      { packageName: 'com.topjohnwu.magisk', suspiciousReason: 'Magisk', suspiciousLevel: 'critical' },
    ]);
    expect(rooted.verdict).toBe('risky');
    expect(rooted.findings.some((f) => f.id === 'suspicious-packages' && f.severity === 'critical')).toBe(true);

    const gpsOnly = recomputeReportWithPhysicalChecks(clean, ALL_PASSED_CHECKS, null, 'unchecked', [
      { packageName: 'com.lexa.fakegps', suspiciousReason: 'Fake GPS', suspiciousLevel: 'warning' },
    ]);
    expect(gpsOnly.verdict).toBe('attention');

    const noApps = recomputeReportWithPhysicalChecks(clean, ALL_PASSED_CHECKS, null, 'unchecked', []);
    expect(noApps.verdict).toBe('clean');
  });

  it('rejects telemetry pushes from browsers or senders without the session token', () => {
    const ok = {
      'content-type': 'application/json; charset=utf-8',
      'x-samcheck-token': TELEMETRY_SESSION_TOKEN,
    };
    expect(validateTelemetryRequest(ok)).toBeNull();
    expect(validateTelemetryRequest({ ...ok, origin: 'https://evil.example' })).toBe(403);
    expect(validateTelemetryRequest({ ...ok, 'content-type': 'text/plain' })).toBe(415);
    expect(validateTelemetryRequest({ 'content-type': 'application/json' })).toBe(401);
    expect(validateTelemetryRequest({ ...ok, 'x-samcheck-token': 'wrong' })).toBe(401);
  });
});

// ---------------------------------------------------------------------------------------------
// Real-device fixtures (Galaxy A50 SM-A505F, Android 11) — personal data masked.
// ---------------------------------------------------------------------------------------------
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  buildConnectivity,
  parseSyncAccounts,
  parseWifiScanResults,
} from '../../electron/adbService';

const fx = (name: string) =>
  readFileSync(join(__dirname, 'fixtures', 'a50-sm-a505f-android11', name), 'utf8');

describe('SamCheck real-device fixtures (Galaxy A50, Android 11)', () => {
  it('reads 60 Hz from mode list and ignores the 120 Hz maxRefreshRate POLICY line', () => {
    const dh = parseDisplayHardwareForensics({
      modelCode: 'SM-A505F',
      rawDisplay: fx('display.txt'),
      rawTouchVendor: 'MELFAS',
      rawFingerprint: '',
      rawCameras: '',
      rawSensors: '',
    });
    expect(dh.reportedMaxHz).toBe(60);
    expect(dh.hzMismatch).toBe(false);
  });

  it('still catches a 60 Hz aftermarket panel on a 120 Hz model even with a 120 Hz policy line', () => {
    const dh = parseDisplayHardwareForensics({
      modelCode: 'SM-S901B',
      rawDisplay: fx('display.txt'),
      rawTouchVendor: '',
      rawFingerprint: '',
      rawCameras: '',
      rawSensors: '',
    });
    expect(dh.reportedMaxHz).toBe(60);
    expect(dh.hzMismatch).toBe(true);
  });

  it('counts Google / Samsung accounts from dumpsys content without keeping names', () => {
    const acc = parseSyncAccounts(fx('accounts.txt'));
    expect(acc).not.toBeNull();
    expect(acc!.totalAccountCount).toBe(11);
    expect(acc!.googleAccountCount).toBe(1);
    expect(acc!.samsungAccountCount).toBe(1);
    expect(JSON.stringify(acc)).not.toContain('kullanici');
    expect(parseSyncAccounts('')).toBeNull();
  });

  it('parses Wi-Fi antenna scan (2.4 + 5 GHz) and network / bluetooth / charging state', () => {
    const wifi = parseWifiScanResults(`STATUS=Wifi is disabled\n${fx('wifi-scan.txt')}`);
    expect(wifi!.networksFound).toBeGreaterThan(5);
    expect(wifi!.saw5Ghz).toBe(true);
    expect(wifi!.saw24Ghz).toBe(true);
    expect(parseWifiScanResults('STATUS=Wifi is enabled\nNo scan results')!.networksFound).toBe(0);

    const battery = parseBatteryDumpsys(fx('battery.txt'));
    const conn = buildConnectivity({
      props: { 'gsm.sim.state': 'LOADED', 'ro.multisim.simslotcount': '1' },
      rawTelephony: fx('telephony.txt'),
      rawBluetooth: fx('bluetooth.txt'),
      wifiTest: wifi,
      batteryLevel: 50,
      usbPowered: true,
      currentMa: battery.currentMa,
    });
    expect(conn.simInserted).toBe(true);
    expect(conn.voiceServiceState).toBe('IN_SERVICE');
    expect(conn.networkType).toBe('LTE');
    expect(conn.signalLevel).toBe(4);
    expect(conn.bluetoothState).toBe('ON');
    expect(conn.chargingPortOk).toBe(true);
    expect(battery.cycleCount).toBe(2619);
  });

  it('turns accounts, no-service SIM and dead charging port into findings', () => {
    const clean = createDemoReport('clean-tr-s24u');
    const base = {
      simSlotCount: 1, simState: 'LOADED', simInserted: true, simLocked: false,
      voiceServiceState: 'OUT_OF_SERVICE', dataServiceState: 'OUT_OF_SERVICE', signalLevel: 0,
      networkType: null, bluetoothEnabled: true, bluetoothState: 'ON',
      wifiNetworksFound: 0, wifiSaw5Ghz: false, wifiStrongestRssi: null,
      chargingPortOk: false, chargingCurrentMa: -300,
    };
    const res = recomputeReportWithPhysicalChecks(
      { ...clean, connectivity: base, accounts: { readOk: true, totalAccountCount: 2, googleAccountCount: 1, samsungAccountCount: 1 } },
      ALL_PASSED_CHECKS
    );
    const ids = res.findings.map((f) => f.id);
    expect(ids).toContain('accounts-frp-lock-risk');
    expect(ids).toContain('network-no-service');
    expect(ids).toContain('wifi-antenna-no-networks');
    expect(ids).toContain('charging-port-no-current');
    expect(res.verdict).toBe('attention');
  });

  it('treats unknown CSC on a phone in Turkey as "verify", not as foreign', () => {
    const o = classifyOrigin('SM-A505F', 'XYZ', 'TR');
    expect(o.origin).toBe('UNKNOWN');
    expect(classifyOrigin('SM-A505F', 'XYZ', 'DE').origin).toBe('FOREIGN');
  });
});

describe('SamCheck v3.2 hardware attestation & on-battery stress rules', () => {
  const clean = createDemoReport('clean-tr-s24u');
  const withAtt = (att: Record<string, unknown>) =>
    recomputeReportWithPhysicalChecks(
      {
        ...clean,
        security: {
          ...clean.security,
          hardwareAttestation: {
            status: 'verified',
            securityLevel: 'TrustedEnvironment',
            deviceLocked: true,
            verifiedBootState: 'Verified',
            osPatchLevel: null,
            rootLabel: 'Google Hardware Attestation Root (RSA)',
            revocationChecked: true,
            ...att,
          } as never,
        },
      },
      ALL_PASSED_CHECKS
    );

  it('confirms a locked, verified boot with a good finding', () => {
    const r = withAtt({});
    expect(r.verdict).toBe('clean');
    expect(r.findings.some((f) => f.id === 'hw-attest-verified')).toBe(true);
  });

  it('exposes hidden root: props say locked but hardware says unlocked', () => {
    const r = withAtt({ deviceLocked: false, verifiedBootState: 'Unverified' });
    expect(r.verdict).toBe('risky');
    const f = r.findings.find((x) => x.id === 'hw-attest-unlocked');
    expect(f?.title).toContain('Gizlenmiş');
  });

  it('flags revoked keys, invalid chains and patch-level mismatches', () => {
    expect(withAtt({ status: 'revoked' }).findings.some((f) => f.id === 'hw-attest-revoked')).toBe(true);
    expect(withAtt({ status: 'untrusted_root' }).findings.some((f) => f.id === 'hw-attest-invalid')).toBe(true);
    const patch = withAtt({ osPatchLevel: 202001 });
    expect(patch.findings.some((f) => f.id === 'hw-attest-patch-mismatch')).toBe(true);
  });

  it('only penalises voltage sag measured on battery, not on the USB charger', () => {
    const tele = {
      updatedAtMs: Date.now(), liveHz: 120, physicalInches: 6.8, xdpi: 500, ydpi: 500,
      isHdrSupported: true, isWideColorGamut: true, hasJazzhandMultitouch: true,
      completedColorSteps: 6, amoledPass: true, maxTouchPoints: 10, edgeCoveragePercent: 100,
      touchGridPassed: true, touchPass: true, proximityPassed: true, lightPassed: true,
      currentLux: 250, gyroPassed: true, accelPassed: true, sensorsPass: true,
      earpiecePlayed: true, speakerPlayed: true, audioPass: true, micPassed: true,
      maxMicDb: 68, micVerdict: true, volumeUpPressed: true, volumeDownPressed: true,
      vibrationTriggered: true, keysVibPass: true, cameraModuleCount: 5, hasHardwareOis: true,
      torchTested: true, cameraTorchPass: true, hasBarometer: true, currentHpa: 1013,
      maxDeltaHpa: 1.2, barometerSealPassed: true, bodySealPass: true,
      updatedAtIso: new Date().toISOString(), autoStressCompleted: true, stressVoltSagMv: 400,
    };
    const onCharger = recomputeReportWithPhysicalChecks(clean, ALL_PASSED_CHECKS, { ...tele, stressOnBattery: false });
    expect(onCharger.findings.some((f) => f.id === 'apk-stress-voltage-sag')).toBe(false);
    expect(onCharger.findings.some((f) => f.id === 'apk-stress-on-charger')).toBe(true);
    const onBattery = recomputeReportWithPhysicalChecks(clean, ALL_PASSED_CHECKS, { ...tele, stressOnBattery: true });
    expect(onBattery.findings.some((f) => f.id === 'apk-stress-voltage-sag')).toBe(true);
    const stale = recomputeReportWithPhysicalChecks(clean, ALL_PASSED_CHECKS, {
      ...tele,
      stressOnBattery: true,
      stressVoltChanges: 0,
    });
    expect(stale.findings.some((f) => f.id === 'apk-stress-voltage-sag')).toBe(false);
    expect(stale.findings.some((f) => f.id === 'apk-stress-volt-stale')).toBe(true);
  });
});

describe('e-Devlet IMEI result text classifier', () => {
  it('maps official wording to BTK statuses', () => {
    expect(classifyBtkResultText('IMEI numarası ithalat yoluyla kayıt edilmiştir.')).toBe('registered_tr');
    expect(classifyBtkResultText('Yolcu beraberi (pasaport) ile kayıtlıdır')).toBe('registered_passport');
    expect(classifyBtkResultText('Bu IMEI numarası kayıtlı değildir')).toBe('unregistered');
    expect(classifyBtkResultText('KAYITSIZ IMEI')).toBe('unregistered');
    expect(classifyBtkResultText('Kayıp/çalıntı nedeniyle kapatılmıştır')).toBe('cloned_or_blacklisted');
    expect(classifyBtkResultText('Klon IMEI tespit edildi')).toBe('cloned_or_blacklisted');
    expect(classifyBtkResultText('IMEI Numarası giriniz')).toBeNull();
  });
});

describe('automatic checklist verdicts from APK measurements', () => {
  const base = {
    amoledPass: null, touchPass: null, sensorsPass: null, audioPass: null, micVerdict: null,
    keysVibPass: null, cameraTorchPass: null, bodySealPass: null, touchGridPassed: false,
    maxTouchPoints: 0, proximityPassed: false, lightPassed: false, gyroPassed: false,
    micPassed: false, volumeUpPressed: false, volumeDownPressed: false, vibrationTriggered: false,
    barometerSealPassed: false,
  } as never as import('../shared/types').CompanionApkTelemetry;

  it('passes audio, mic, keys and camera items from automatic evidence', () => {
    const t = {
      ...base,
      acousticLoopbackPassed: true,
      earpieceAutoPassed: true,
      topMicAutoPassed: true,
      vibrationAutoVerified: true,
      volumeUpPressed: true,
      volumeDownPressed: true,
      cameraLiveOpenPassed: true,
      torchAutoVerified: true,
    };
    expect(resolveApkVerdictForItem('earpiece-speaker', t)).toBe(true);
    expect(resolveApkVerdictForItem('microphone-db', t)).toBe(true);
    expect(resolveApkVerdictForItem('buttons-vibration', t)).toBe(true);
    expect(resolveApkVerdictForItem('camera-torch-imei', t)).toBe(true);
    // visual-only items never auto-pass
    expect(resolveApkVerdictForItem('amoled-black-burnin', t)).toBeNull();
  });

  it('never marks an item faulty from a failed automatic measurement alone', () => {
    const t = {
      ...base,
      acousticLoopbackPassed: false,
      earpieceAutoPassed: false,
      topMicAutoPassed: false,
      cameraLiveOpenPassed: false,
      torchAutoVerified: false,
    };
    for (const id of ['earpiece-speaker', 'microphone-db', 'camera-torch-imei']) {
      expect(resolveApkVerdictForItem(id, t)).toBeNull();
    }
  });

  it("lets the user's own verdict on the phone win", () => {
    const t = { ...base, audioPass: false, acousticLoopbackPassed: true, earpieceAutoPassed: true };
    expect(resolveApkVerdictForItem('earpiece-speaker', t)).toBe(false);
  });
});

describe('keeping telemetry when SamCheck restarts mid-inspection', () => {
  it('keeps recent results of the same phone and drops old or foreign ones', async () => {
    const { isRecentTelemetryOfDevice } = await import('../../electron/adbService');
    const now = Date.UTC(2026, 11, 14, 16, 0, 0);
    const file = (serial: string, ageMs: number) =>
      JSON.stringify({ deviceSerial: serial, updatedAtMs: now - ageMs });
    expect(isRecentTelemetryOfDevice(file('ABC', 10 * 60 * 1000), 'ABC', now)).toBe(true);
    expect(isRecentTelemetryOfDevice(file('ABC', 3 * 60 * 60 * 1000), 'ABC', now)).toBe(false);
    expect(isRecentTelemetryOfDevice(file('XYZ', 60 * 1000), 'ABC', now)).toBe(false);
    expect(isRecentTelemetryOfDevice('', 'ABC', now)).toBe(false);
    expect(isRecentTelemetryOfDevice('{bozuk', 'ABC', now)).toBe(false);
  });
});

describe('Faz 0 (v3.3.2): battery accuracy fixes & Auto Blocker diagnostics', () => {
  it('prioritizes mSavedBatteryBsoh over mSavedBatteryAsoc on One UI 6.1.1+ and preserves both for drift note', () => {
    const oneUi7 = parseBatteryDumpsys(`
Current Battery Service state:
  level: 80
  health: 2
  temperature: 295
  mSavedBatteryAsoc: 94
  mSavedBatteryBsoh: 98.46
  mSavedBatteryUsage: 18520
`);
    expect(oneUi7.healthPercent).toBe(98);
    expect(oneUi7.healthSource).toBe('bsoh');
    expect(oneUi7.bsohPercent).toBe(98);
    expect(oneUi7.asocPercent).toBe(94);
    expect(Math.abs((oneUi7.bsohPercent ?? 0) - (oneUi7.asocPercent ?? 0))).toBeGreaterThanOrEqual(3);

    const legacyOneUi = parseBatteryDumpsys(`
Current Battery Service state:
  level: 65
  mSavedBatteryAsoc: 91
  mSavedBatteryUsage: 32010
`);
    expect(legacyOneUi.healthPercent).toBe(91);
    expect(legacyOneUi.healthSource).toBe('asoc');
    expect(legacyOneUi.bsohPercent).toBeNull();
    expect(legacyOneUi.asocPercent).toBe(91);
  });

  it('prevents small unscaled mSavedBatteryUsage counters from collapsing to 0 on aged devices', () => {
    const refDate = new Date('2026-12-16T00:00:00Z');
    // Aged phone reporting direct small integer (47) with no sysfs
    const agedRaw = parseBatteryDumpsys(
      'level: 70\n  LLB CAL: 20250601\n  mSavedBatteryUsage: 47\n',
      { referenceDate: refDate }
    );
    expect(agedRaw.cycleCount).toBe(47);
    expect(agedRaw.cycleCountIsEstimatedRaw).toBe(true);

    // Direct integer 125 cross-checked against sysfs battery_cycle=125 (must not divide to 1)
    const crossChecked = parseBatteryDumpsys('level: 70\n  mSavedBatteryUsage: 125\n', {
      deviceAgeDays: 200,
      sysfsCycleCount: 125,
      referenceDate: refDate,
    });
    expect(crossChecked.cycleCount).toBe(125);
    expect(crossChecked.cycleCountIsEstimatedRaw).toBe(true);

    // Brand-new phone (5 days old) with 47 hundredths = 0 cycles
    const brandNew = parseBatteryDumpsys('level: 95\n  mSavedBatteryUsage: 47\n', {
      deviceAgeDays: 5,
      referenceDate: refDate,
    });
    expect(brandNew.cycleCount).toBe(0);
    expect(brandNew.cycleCountIsEstimatedRaw).toBe(false);
  });

  it('never treats stock Samsung IcAuthenticationResults: [false] as an aftermarket battery', () => {
    const stockS24U = parseBatteryDumpsys(`
Current Battery Service state:
  level: 85
  health: 2
  temperature: 300
  IcAuthenticationResults: [false]
  mSavedBatteryBsoh: 99
  mSavedBatteryAsoc: 99
  mSavedBatteryUsage: 11200
`);
    expect(stockS24U.fakeBatteryFlag).toBeNull();

    const stockWithUseFakeFalse = parseBatteryDumpsys(`
  USE_FAKE_BATTERY: false
  IcAuthenticationResults: [false]
`);
    expect(stockWithUseFakeFalse.fakeBatteryFlag).toBe(false);
  });

  it('translates One UI 6+ Auto Blocker and USB install restriction errors to plain Turkish guidance', () => {
    const blocked1 = formatCompanionInstallError(
      'adb: failed to install samcheck.apk: Failure [INSTALL_FAILED_VERIFICATION_FAILURE]'
    );
    expect(blocked1).toBe(AUTO_BLOCKER_INSTALL_MESSAGE);
    expect(blocked1).toContain('Ayarlar > Güvenlik ve gizlilik > Otomatik Engelleyici');

    const blocked2 = formatCompanionInstallError(
      'Failure [INSTALL_FAILED_USER_RESTRICTED: Install canceled by user]'
    );
    expect(blocked2).toBe(AUTO_BLOCKER_INSTALL_MESSAGE);

    const otherErr = formatCompanionInstallError('Failure [INSTALL_FAILED_INSUFFICIENT_STORAGE]');
    expect(otherErr).not.toBe(AUTO_BLOCKER_INSTALL_MESSAGE);
    expect(otherErr).toContain('INSTALL_FAILED_INSUFFICIENT_STORAGE');
  });

  it('renders BSOH calibration drift note and raw cycle estimate in BatteryDetailsView and Auto Blocker path in ConnectionGuide', () => {
    const baseReport = createDemoReport('clean-tr-s24u');
    const htmlBattery = renderToStaticMarkup(
      React.createElement(BatteryDetailsView, {
        report: {
          ...baseReport,
          battery: {
            ...baseReport.battery,
            healthPercent: 98,
            healthSource: 'bsoh',
            bsohPercent: 98,
            asocPercent: 94,
            cycleCount: 47,
            cycleCountIsEstimatedRaw: true,
          },
        },
        isRefreshing: false,
        onRefresh: () => {},
      })
    );
    expect(htmlBattery).toContain('Pil Sağlığı (BSOH)');
    expect(htmlBattery).toContain('%80/%85');
    expect(htmlBattery).toContain('Tahmini (ham sayaç)');

    const htmlGuide = renderToStaticMarkup(
      React.createElement(ConnectionGuide, {
        status: 'disconnected',
        isPolling: false,
        onManualPoll: () => {},
        demoScenarios: [],
        onSelectDemo: () => {},
      })
    );
    expect(htmlGuide).toContain('Ayarlar &gt; Güvenlik ve gizlilik &gt; Otomatik Engelleyici');
  });
});

describe('Faz 1 (v3.4.0): deep battery, RF cal cross-check, stability, USB speed/moisture & FOTA/EOL', () => {
  it('TASK-003: parses FirstUseDate, LLB MAN/CAL/CURRENT/DIFF, mSavedBatteryMaxTemp, batt_type & generational ratedCycles', () => {
    const parsed = parseBatteryDumpsys(`
Current Battery Service state:
  level: 82
  health: 2
  temperature: 310
  mSavedBatteryBsoh: 97.4
  mSavedBatteryAsoc: 96
  mSavedBatteryUsage: 18500
  battery FirstUseDate: 20250214
  LLB MAN: 20250110
  LLB CAL: 20250214
  LLB CURRENT: YEAR2026M12D16
  LLB DIFF: 95
  mSavedBatteryMaxTemp: 624
`);
    expect(parsed.firstUseDateRaw).toBe('20250214');
    expect(parsed.firstUseDateLabel).toBe('14 Şubat 2025');
    expect(parsed.manufactureDateRaw).toBe('20250110');
    expect(parsed.manufactureDateLabel).toBe('10 Ocak 2025');
    expect(parsed.calibrationDateRaw).toBe('20250214');
    expect(parsed.llbCurrentRaw).toBe('YEAR2026M12D16');
    expect(parsed.llbDiffWeeks).toBe(95);
    expect(parsed.maxTempHistoryCelsius).toBe(62.4);

    const sysfs = parseSysfsBatteryFallback('ASOC=96\nCYCLE=185\nBTYPE=SDI_SDI_4900\n');
    expect(sysfs.batteryTypeCode).toBe('SDI_SDI_4900');

    // Generational cycle life: S25 Ultra (2000) vs S23 Ultra (500)
    expect(lookupModelSpec('SM-S938B/DS')?.ratedCycles).toBe(2000);
    expect(lookupModelSpec('SM-S918B/DS')?.ratedCycles).toBe(500);

    const base = createDemoReport('clean-tr-s24u');
    const hotHistory = evaluateDeviceRisks({
      ...base,
      battery: { ...base.battery, maxTempHistoryCelsius: 62.4 },
    });
    expect(hotHistory.findings.some((f) => f.id === 'battery-max-temp-history')).toBe(true);

    // 600 cycles on S25 Ultra (rated 2000) is NOT high-cycle warning, whereas on S23 Ultra (500) it IS
    const s25Ok = evaluateDeviceRisks({
      ...base,
      identity: { ...base.identity, modelCode: 'SM-S938B/DS', manufactureYear: 2025, manufactureMonth: 3 },
      battery: { ...base.battery, healthPercent: 95, cycleCount: 600, ratedCycles: 2000, maxTempHistoryCelsius: 40 },
      referenceDate: new Date('2026-12-16T00:00:00Z'),
    });
    expect(s25Ok.findings.some((f) => f.id === 'battery-high-cycles')).toBe(false);

    // Factory-new tolerance: <=15 cycles & 99% health on young device is healthy, never flagged replaced
    const brandNew = evaluateDeviceRisks({
      ...base,
      identity: { ...base.identity, modelCode: 'SM-S938B/DS', manufactureYear: 2026, manufactureMonth: 11 },
      battery: { ...base.battery, healthPercent: 99, cycleCount: 12, ratedCycles: 2000, maxTempHistoryCelsius: 36 },
      referenceDate: new Date('2026-12-16T00:00:00Z'),
    });
    expect(brandNew.findings.some((f) => f.id === 'battery-healthy')).toBe(true);
    expect(brandNew.findings.some((f) => f.id === 'battery-replaced-low-cycle')).toBe(false);
  });

  it('TASK-004: parses ril.rfcal_date formats and detects board/case mismatch, newer battery LLB MAN, and counter reset', () => {
    const d1 = parseFlexibleSamsungDate('20240614');
    const d2 = parseFlexibleSamsungDate('2024.06.14');
    expect(d1?.raw8).toBe('20240614');
    expect(d2?.raw8).toBe('20240614');
    expect(d2?.label).toBe('14 Haziran 2024');

    const base = createDemoReport('clean-tr-s24u');
    const ref = new Date('2026-12-16T00:00:00Z');

    // Motherboard calibrated 2025-11-10 vs serial June 2024 (>90 days)
    const boardSwap = evaluateDeviceRisks({
      ...base,
      identity: { ...base.identity, rfCalDateRaw: '20251110', rfCalDateLabel: '10 Kasım 2025' },
      referenceDate: ref,
    });
    expect(boardSwap.findings.some((f) => f.id === 'motherboard-case-date-mismatch')).toBe(true);

    // Battery manufactured AFTER phone (>45 days) -> replaced; BEFORE phone -> normal stock
    const newerBat = evaluateDeviceRisks({
      ...base,
      battery: { ...base.battery, manufactureDateRaw: '20250901', manufactureDateLabel: '1 Eylül 2025' },
      referenceDate: ref,
    });
    expect(newerBat.findings.some((f) => f.id === 'battery-manufactured-after-device')).toBe(true);

    const stockBat = evaluateDeviceRisks({
      ...base,
      battery: { ...base.battery, manufactureDateRaw: '20240415', manufactureDateLabel: '15 Nisan 2024' },
      referenceDate: ref,
    });
    expect(stockBat.findings.some((f) => f.id === 'battery-manufactured-after-device')).toBe(false);

    // Self Repair Assistant counter reset suspicion (>=18m old, recent FirstUseDate <90d, <30 cycles)
    const resetSuspect = evaluateDeviceRisks({
      ...base,
      identity: { ...base.identity, manufactureYear: 2023, manufactureMonth: 4, manufactureDateLabel: 'Nisan 2023', rfCalDateRaw: '20230412' },
      battery: { ...base.battery, cycleCount: 8, firstUseDateRaw: '20261120', firstUseDateLabel: '20 Kasım 2026' },
      referenceDate: ref,
    });
    expect(resetSuspect.findings.some((f) => f.id === 'battery-counter-reset-suspected')).toBe(true);
  });

  it('TASK-005: parses dropbox crashes, sys.boot.reason panic, boot_count and flags instability', () => {
    const ref = new Date('2026-12-16T12:00:00Z');
    const unstable = parseStabilityDiagnostics({
      rawBootReason: 'kernel_panic',
      rawBootCount: '42',
      rawDropbox: [
        '2026-12-15 10:12:00 SYSTEM_LAST_KMSG (text, 12410 bytes)',
        '2026-12-14 21:03:11 SYSTEM_LAST_KMSG (text, 9800 bytes)',
        '2026-12-12 08:00:00 SYSTEM_RESTART (text, 200 bytes)',
      ].join('\n'),
      referenceDate: ref,
    });
    expect(unstable.kernelPanicInBootReason).toBe(true);
    expect(unstable.bootCount).toBe(42);
    expect(unstable.dropboxLastKmsgCount).toBe(2);
    expect(unstable.dropboxRecent7dCrashCount).toBe(3);

    const base = createDemoReport('clean-tr-s24u');
    const evalUnstable = evaluateDeviceRisks({ ...base, stability: unstable });
    expect(evalUnstable.findings.some((f) => f.id === 'system-instability-crashes')).toBe(true);
    expect(evalUnstable.verdict).toBe('risky');
  });

  it('TASK-006: detects USB 3.x vs 2.0 speed, active moisture contaminant without false-failing USB 2.0 cables', () => {
    expect(lookupModelSpec('SM-S928B/DS')?.supportsUsb3).toBe(true);
    expect(lookupModelSpec('SM-A556E')?.supportsUsb3).toBe(false);
    expect(parseUdcSpeed('super-speed-plus\n').speed).toBe('usb3');
    expect(parseUdcSpeed('high-speed\n').speed).toBe('usb2');

    const wet = parseUsbMoistureStatus(
      'port0: contaminantDetectionStatus=CONTAMINANT_STATUS_DETECTED',
      'PowerUI: SUPPORT_WATER_PROTECTION_POPUP isWaterDetected=true'
    );
    expect(wet.contaminantDetected).toBe(true);
    expect(wet.recentWaterLogCount).toBeGreaterThan(0);

    const base = createDemoReport('clean-tr-s24u');
    const usb2Check = evaluateDeviceRisks({
      ...base,
      connectivity: {
        simSlotCount: 2,
        simState: 'ABSENT',
        simInserted: false,
        simLocked: false,
        voiceServiceState: null,
        dataServiceState: null,
        signalLevel: null,
        networkType: null,
        bluetoothEnabled: true,
        bluetoothState: 'ON',
        wifiNetworksFound: 4,
        wifiSaw5Ghz: true,
        wifiStrongestRssi: -52,
        chargingPortOk: true,
        chargingCurrentMa: 450,
        supportsUsb3Expected: true,
        usbConnectionSpeed: 'usb2',
        usbSpeedRaw: 'high-speed',
        usbMoistureDetected: false,
        usbMoistureLogCount: 0,
      },
    });
    const speedNote = usb2Check.findings.find((f) => f.id === 'usb-speed-downgrade-check');
    expect(speedNote?.severity).toBe('info');
    expect(usb2Check.verdict).toBe('clean');
  });

  it('TASK-007: parses Samsung FOTA version.xml, bootloader binary bit, 2026 EOL database & renders PDF/UI cleanly', () => {
    expect(extractBootloaderBinaryBit('S928BXXS6DZG1')).toEqual({ char: '6', value: 6 });
    expect(extractBootloaderBinaryBit('S931BXXUDDZJB')).toEqual({ char: 'D', value: 13 });

    const xml = parseFotaVersionXml(`
      <versioninfo>
        <firmware><version>
          <latest o="15">S928BXXS6DZG1/S928BOJM6DZG1/S928BXXS6DZG1</latest>
          <upgrade>
            <value>S928BXXU5CYE2/S928BOJM5CYE2/S928BXXU5CYE2</value>
          </upgrade>
        </version></firmware>
      </versioninfo>
    `);
    expect(xml.latestPda).toBe('S928BXXS6DZG1');
    expect(xml.upgradePdas).toContain('S928BXXU5CYE2');

    expect(
      evaluateFotaCompliance({ devicePda: 'S928BXXS6DZG1', csc: 'TUR', xml }).fotaStatus
    ).toBe('up_to_date');
    expect(
      evaluateFotaCompliance({ devicePda: 'S928BXXU5CYE2', csc: 'TUR', xml }).fotaStatus
    ).toBe('official_outdated');
    expect(
      evaluateFotaCompliance({ devicePda: 'S928BXXU7EZA1', csc: 'TUR', xml }).fotaStatus
    ).toBe('higher_binary_downgrade_locked');
    expect(
      evaluateFotaCompliance({ devicePda: 'S928BXXS6CSTM', csc: 'TUR', xml }).fotaStatus
    ).toBe('unofficial_or_csc_mismatch');
    expect(
      evaluateFotaCompliance({
        devicePda: 'S928BXXS6DZG1',
        csc: 'XXX',
        xml: parseFotaVersionXml('<Error><Code>AccessDenied</Code></Error>'),
      }).fotaStatus
    ).toBe('unofficial_or_csc_mismatch');
    expect(
      evaluateFotaCompliance({ devicePda: 'S928BXXS6DZG1', csc: 'TUR', xml: null }).fotaStatus
    ).toBe('offline_or_unavailable');

    // 2026 security update scope
    expect(lookupModelSpec('SM-G991B')?.updateSupport?.cadence).toBe('eol');
    expect(lookupModelSpec('SM-S928B/DS')?.updateSupport?.cadence).toBe('monthly');
    expect(lookupModelSpec('SM-S901B')?.updateSupport?.cadence).toBe('quarterly');

    // Render verification for PDF ReportSheet & VerificationReportView
    const demo = createDemoReport('clean-tr-s24u');
    const pdfHtml = renderToStaticMarkup(
      React.createElement(ReportSheet, {
        report: demo,
        physicalChecks: ALL_PASSED_CHECKS,
        expertNote: '',
      })
    );
    expect(pdfHtml).toContain('Anakart RF Kalibrasyon');
    expect(pdfHtml).toContain('Aylık Güvenlik Güncellemesi');
    expect(pdfHtml).toContain('Son sıfırlamadan beri çökme kaydı yok');

    const verifyHtml = renderToStaticMarkup(
      React.createElement(VerificationReportView, {
        report: demo,
        physicalChecks: ALL_PASSED_CHECKS,
        imei1: '',
        btkStatus: 'unchecked',
        onOpenEdevlet: () => {},
        onOpenReportModal: () => {},
        onGoToTests: () => {},
      })
    );
    expect(verifyHtml).toContain('Anakart RF Kalibrasyon Tarihi');
    expect(verifyHtml).toContain('Resmi Yazılım (FOTA)');
    expect(verifyHtml).toContain('Sistem Kararlılığı');
  });
});

describe('Faz 2 (v3.5.0): kernel getevent, Widevine/GPU/TAC/EFS & privacy/stalkerware audit', () => {
  it('TASK-008: parses getevent -lp devices, tracks DOWN+UP & stuck keys, hardware switches, and 15s ghost-touch flow', () => {
    const rawLp = `
add device 1: /dev/input/event2
  name:     "gpio_keys"
  events:
    KEY (0001): KEY_VOLUMEDOWN  KEY_VOLUMEUP  KEY_POWER
    SW  (0005): SW_LID*
add device 2: /dev/input/event4
  name:     "sec_touchscreen"
  events:
    KEY (0001): BTN_TOUCH
    ABS (0003): ABS_MT_SLOT           : value 0, min 0, max 9, fuzz 0, flat 0, resolution 0
                ABS_MT_TRACKING_ID    : value 0, min 0, max 65535, fuzz 0, flat 0, resolution 0
add device 3: /dev/input/event5
  name:     "sec_e-pen"
  events:
    SW  (0005): SW_PEN_INSERTED*
`;
    const inv = parseGeteventDevices(rawLp);
    expect(inv.keyDevicePaths).toContain('/dev/input/event2');
    expect(inv.touchDevicePath).toBe('/dev/input/event4');
    expect(inv.touchControllerName).toBe('sec_touchscreen');
    expect(inv.maxTouchSlots).toBe(10);
    expect(inv.hasSPenSwitch).toBe(true);
    expect(inv.hasLidSwitch).toBe(true);
    expect(inv.hasHeadphoneSwitch).toBe(false);

    // Key tracker: Vol+ & Vol- press+release ok, Power pressed but stuck down
    const keyTracker = new KernelInputTracker('keys', inv);
    keyTracker.feedLine('[  100.100] /dev/input/event2: EV_KEY       KEY_VOLUMEUP         DOWN');
    keyTracker.feedLine('[  100.200] /dev/input/event2: EV_KEY       KEY_VOLUMEUP         UP');
    keyTracker.feedLine('[  100.300] /dev/input/event2: EV_KEY       KEY_VOLUMEDOWN       DOWN');
    keyTracker.feedLine('[  100.400] /dev/input/event2: EV_KEY       KEY_VOLUMEDOWN       UP');
    keyTracker.feedLine('[  100.500] /dev/input/event2: EV_KEY       KEY_POWER            DOWN');
    keyTracker.feedLine('[  100.600] /dev/input/event5: EV_SW        SW_PEN_INSERTED      00000000');

    const keySnap = keyTracker.snapshot({
      serial: 'TESTSER',
      running: false,
      completed: true,
      startedAtMs: 0,
      durationMs: 25_000,
    });
    expect(keySnap.keys.volumeUp.pressedOk).toBe(true);
    expect(keySnap.keys.volumeDown.pressedOk).toBe(true);
    expect(keySnap.keys.power.stuckDown).toBe(true);
    expect(keySnap.switches.sPenToggled).toBe(true);
    expect(keySnap.message).toContain('Güç');
    expect(keySnap.message).toContain('takılı');

    // Ghost-touch tracker: clean vs USB touch -> needs_wireless_verify
    const cleanGhost = new KernelInputTracker('ghost_touch', inv);
    const cleanSnap = cleanGhost.snapshot({
      serial: 'TESTSER',
      running: false,
      completed: true,
      startedAtMs: 0,
      durationMs: 15_000,
    });
    expect(cleanSnap.ghostTouchVerdict).toBe('pass');

    const noisyGhost = new KernelInputTracker('ghost_touch', inv);
    noisyGhost.feedLine('[  200.100] /dev/input/event4: EV_KEY       BTN_TOUCH            DOWN');
    const noisySnap = noisyGhost.snapshot({
      serial: 'TESTSER',
      running: false,
      completed: true,
      startedAtMs: 0,
      durationMs: 15_000,
    });
    expect(noisySnap.ghostTouchEvents).toBe(1);
    expect(noisySnap.ghostTouchVerdict).toBe('needs_wireless_verify');
    expect(parseGeteventLine('[  200.100] EV_KEY       BTN_TOUCH            DOWN')?.code).toBe('BTN_TOUCH');

    // Risk engine: confirmed wireless ghost touch -> critical; clean wireless verify -> positive
    const base = createDemoReport('clean-tr-s24u');
    const teleBase = {
      updatedAtMs: Date.now(),
      liveHz: 120,
      physicalInches: 6.8,
      xdpi: 500,
      ydpi: 500,
      isHdrSupported: true,
      isWideColorGamut: true,
      hasJazzhandMultitouch: true,
      completedColorSteps: 6,
      amoledPass: null as boolean | null,
      maxTouchPoints: 10,
      edgeCoveragePercent: 100,
      touchGridPassed: true,
      touchPass: null as boolean | null,
      proximityPassed: true,
      lightPassed: true,
      currentLux: 200,
      gyroPassed: true,
      accelPassed: true,
      sensorsPass: null as boolean | null,
      earpiecePlayed: true,
      speakerPlayed: true,
      audioPass: null as boolean | null,
      micPassed: true,
      maxMicDb: 68,
      micVerdict: null as boolean | null,
      volumeUpPressed: true,
      volumeDownPressed: true,
      vibrationTriggered: true,
      keysVibPass: null as boolean | null,
      cameraModuleCount: 5,
      hasHardwareOis: true,
      torchTested: true,
      cameraTorchPass: null as boolean | null,
      hasBarometer: true,
      currentHpa: 1012,
      maxDeltaHpa: 1.8,
      barometerSealPassed: true,
      bodySealPass: null as boolean | null,
      updatedAtIso: new Date().toISOString(),
    };
    const confirmedGhost = evaluateDeviceRisks({
      ...base,
      apkTelemetry: { ...teleBase, wirelessGhostTouchVerified: true, wirelessGhostTouchEvents: 3 },
    });
    expect(confirmedGhost.findings.some((f) => f.id === 'ghost-touch-confirmed')).toBe(true);
    expect(confirmedGhost.verdict).toBe('risky');

    const cleanWireless = evaluateDeviceRisks({
      ...base,
      apkTelemetry: { ...teleBase, wirelessGhostTouchVerified: true, wirelessGhostTouchEvents: 0 },
    });
    expect(cleanWireless.findings.some((f) => f.id === 'ghost-touch-clean')).toBe(true);
  });

  it('TASK-009: detects replica GPU, low multitouch slots, and Widevine L3 false-alarm protection (Knox 0x0 vs 0x1)', () => {
    const base = createDemoReport('clean-tr-s24u');
    const teleBase = {
      updatedAtMs: Date.now(),
      liveHz: 120,
      physicalInches: 6.8,
      xdpi: 500,
      ydpi: 500,
      isHdrSupported: true,
      isWideColorGamut: true,
      hasJazzhandMultitouch: true,
      completedColorSteps: 6,
      amoledPass: null as boolean | null,
      maxTouchPoints: 10,
      edgeCoveragePercent: 100,
      touchGridPassed: true,
      touchPass: null as boolean | null,
      proximityPassed: true,
      lightPassed: true,
      currentLux: 200,
      gyroPassed: true,
      accelPassed: true,
      sensorsPass: null as boolean | null,
      earpiecePlayed: true,
      speakerPlayed: true,
      audioPass: null as boolean | null,
      micPassed: true,
      maxMicDb: 68,
      micVerdict: null as boolean | null,
      volumeUpPressed: true,
      volumeDownPressed: true,
      vibrationTriggered: true,
      keysVibPass: null as boolean | null,
      cameraModuleCount: 5,
      hasHardwareOis: true,
      torchTested: true,
      cameraTorchPass: null as boolean | null,
      hasBarometer: true,
      currentHpa: 1012,
      maxDeltaHpa: 1.8,
      barometerSealPassed: true,
      bodySealPass: null as boolean | null,
      updatedAtIso: new Date().toISOString(),
    };

    // Flagship S24 Ultra with PowerVR GE8320 GPU -> replica critical finding
    const replicaEval = evaluateDeviceRisks({
      ...base,
      displayHardware: {
        ...base.displayHardware,
        gpuGlesLine: 'Imagination Technologies, PowerVR Rogue GE8320, OpenGL ES 3.2',
        kernelMaxTouchSlots: 2,
      },
    });
    expect(replicaEval.findings.some((f) => f.id === 'replica-gpu-mismatch')).toBe(true);
    expect(replicaEval.findings.some((f) => f.id === 'low-multitouch-slots')).toBe(true);
    expect(replicaEval.verdict).toBe('risky');

    // Widevine L3 with Knox 0x0 + locked bootloader -> warning ONLY (Play System Update advice), NOT tampering
    const l3Safe = evaluateDeviceRisks({
      ...base,
      security: { ...base.security, knoxTripped: false, bootloaderLocked: true },
      apkTelemetry: { ...teleBase, widevineLevel: 'L3' },
    });
    expect(l3Safe.findings.some((f) => f.id === 'widevine-l3-play-update')).toBe(true);
    expect(l3Safe.findings.some((f) => f.id === 'widevine-l3-tampered')).toBe(false);

    // Widevine L3 with Knox 0x1 -> critical tampering
    const l3Tampered = evaluateDeviceRisks({
      ...base,
      security: { ...base.security, knoxTripped: true, bootloaderLocked: false },
      apkTelemetry: { ...teleBase, widevineLevel: 'L3' },
    });
    expect(l3Tampered.findings.some((f) => f.id === 'widevine-l3-tampered')).toBe(true);
  });

  it('TASK-010: verifies IMEI TAC against Samsung model (Nokia/Samsung mismatch, corrupt 004999, unknown neutral) and EFS corruption', () => {
    const makeLuhnImei = (tac8: string, snr6 = '123456'): string => {
      const base14 = `${tac8}${snr6}`;
      let sum = 0;
      for (let i = 0; i < 14; i++) {
        let d = parseInt(base14[i], 10);
        if (i % 2 === 1) {
          d *= 2;
          if (d > 9) d -= 9;
        }
        sum += d;
      }
      const check = (10 - (sum % 10)) % 10;
      return `${base14}${check}`;
    };

    expect(isCorruptOrTestImei('004999010640000')).toBe(true);
    expect(isCorruptOrTestImei('000000000000000')).toBe(true);
    expect(isCorruptOrTestImei(makeLuhnImei('35001604'))).toBe(false);

    // Matching S24 Ultra TAC (35001604)
    expect(verifyImeiTacAgainstModel(makeLuhnImei('35001604'), 'SM-S928B/DS').status).toBe('matched');
    // Old Nokia 105 TAC (35197706) planted onto S24 Ultra -> mismatch
    const nokiaImei = makeLuhnImei('35197706');
    const nokiaRes = verifyImeiTacAgainstModel(nokiaImei, 'SM-S928B/DS');
    expect(nokiaRes.status).toBe('mismatch');
    expect(nokiaRes.matchedBrand).toBe('Nokia');
    // Old Samsung J7 TAC (35896107) planted onto S24 Ultra -> mismatch
    const j7Res = verifyImeiTacAgainstModel(makeLuhnImei('35896107'), 'SM-S928B/DS');
    expect(j7Res.status).toBe('mismatch');
    expect(j7Res.matchedModel).toContain('J7');
    // Corrupt/test 004999 -> corrupt_test_imei
    expect(verifyImeiTacAgainstModel('004999010640000', 'SM-S928B/DS').status).toBe('corrupt_test_imei');
    // Brand-new unknown TAC -> unknown (neutral, zero false alarm)
    const unknownImei = makeLuhnImei('35998877');
    expect(verifyImeiTacAgainstModel(unknownImei, 'SM-S948B/DS').status).toBe('unknown');

    const base = createDemoReport('clean-tr-s24u');
    const nokiaPlanted = evaluateDeviceRisks({
      ...base,
      identity: { ...base.identity, imei1: nokiaImei },
    });
    expect(nokiaPlanted.findings.some((f) => f.id === 'imei-tac-model-mismatch')).toBe(true);
    expect(nokiaPlanted.verdict).toBe('risky');

    const efsCorrupt = evaluateDeviceRisks({
      ...base,
      identity: { ...base.identity, imei1: '004999010640000', basebandVersion: 'unknown' },
    });
    expect(efsCorrupt.findings.some((f) => f.id === 'efs-modem-corruption')).toBe(true);

    // Unknown future TAC does NOT create false alarm
    const unknownTac = evaluateDeviceRisks({
      ...base,
      identity: { ...base.identity, imei1: unknownImei },
    });
    expect(unknownTac.findings.some((f) => f.id === 'imei-tac-model-mismatch')).toBe(false);
    expect(unknownTac.findings.some((f) => f.id === 'efs-modem-corruption')).toBe(false);
  });

  it('TASK-011: audits stalkerware, allowlists password managers, checks Wireless ADB/FMM/User CA/CVE-2026-21039 & renders UI', () => {
    expect(isTrustedSystemOrAllowlistedPkg('com.x8bit.bitwarden')).toBe(true);
    expect(isTrustedSystemOrAllowlistedPkg('com.agilebits.onepassword')).toBe(true);
    expect(isTrustedSystemOrAllowlistedPkg('com.samsung.android.app.talkback')).toBe(true);
    expect(isTrustedSystemOrAllowlistedPkg('com.spy.hidden.tracker')).toBe(false);

    const audit = parsePrivacyAuditOutput({
      rawAccessibility: 'com.x8bit.bitwarden/com.x8bit.bitwarden.Accessibility:com.spy.hidden.tracker/.Svc',
      rawNotificationListeners: 'com.google.android.apps.nexuslauncher/.Notif:com.rogue.reader/.Listener',
      rawDevicePolicy:
        'Enabled Device Admins (User 0):\n  ComponentInfo{com.spy.hidden.tracker/.AdminReceiver}\n  ComponentInfo{com.google.android.gms/.mdm.receivers.MdmDeviceAdminReceiver}',
      rawAlwaysOnVpn: 'com.weird.proxy',
      rawUsers: 'Users:\n  UserInfo{0:Sahip:c13} running\n  UserInfo{10:Is Profili:1030} running',
      rawThirdPartyInstallers:
        'package:com.mspy.android installer=null\npackage:com.x8bit.bitwarden installer=com.android.vending\npackage:com.sideload.unknown installer=com.google.android.packageinstaller',
      rawAdbWifi: '1',
      rawFmmUnlock: '1',
      rawFmmCommunity: '1',
    });
    // Bitwarden is allowlisted, spy tracker is flagged
    expect(audit.suspiciousAccessibilityServices).toEqual(['com.spy.hidden.tracker']);
    expect(audit.suspiciousNotificationListeners).toEqual(['com.rogue.reader']);
    expect(audit.suspiciousDeviceAdmins).toEqual(['com.spy.hidden.tracker']);
    expect(audit.alwaysOnVpnApp).toBe('com.weird.proxy');
    expect(audit.wirelessAdbEnabled).toBe(true);
    expect(audit.fmmUnlockRecovery).toBe(true);
    expect(audit.secondaryUsers).toHaveLength(1);
    expect(audit.stalkerwareMatches.some((s) => s.includes('com.mspy.android'))).toBe(true);
    expect(audit.sideloadedPackages).toContain('com.sideload.unknown');
    expect(audit.sideloadedPackages).not.toContain('com.x8bit.bitwarden');

    const base = createDemoReport('clean-tr-s24u');
    const riskyPrivacy = evaluateDeviceRisks({
      ...base,
      software: { ...base.software, securityPatchDate: '2025-11-01' },
      privacyAudit: audit,
      apkTelemetry: {
        updatedAtMs: Date.now(),
        liveHz: 120,
        physicalInches: 6.8,
        xdpi: 500,
        ydpi: 500,
        isHdrSupported: true,
        isWideColorGamut: true,
        hasJazzhandMultitouch: true,
        completedColorSteps: 6,
        amoledPass: null,
        maxTouchPoints: 10,
        edgeCoveragePercent: 100,
        touchGridPassed: true,
        touchPass: null,
        proximityPassed: true,
        lightPassed: true,
        currentLux: 200,
        gyroPassed: true,
        accelPassed: true,
        sensorsPass: null,
        earpiecePlayed: true,
        speakerPlayed: true,
        audioPass: null,
        micPassed: true,
        maxMicDb: 68,
        micVerdict: null,
        volumeUpPressed: true,
        volumeDownPressed: true,
        vibrationTriggered: true,
        keysVibPass: null,
        cameraModuleCount: 5,
        hasHardwareOis: true,
        torchTested: true,
        cameraTorchPass: null,
        hasBarometer: true,
        currentHpa: 1012,
        maxDeltaHpa: 1.8,
        barometerSealPassed: true,
        bodySealPass: null,
        updatedAtIso: new Date().toISOString(),
        widevineLevel: 'L1',
        userCaCertCount: 1,
        userCaCertSubjects: ['CN=ProxyCorp Root CA'],
      },
    });
    expect(riskyPrivacy.findings.some((f) => f.id === 'stalkerware-detected')).toBe(true);
    expect(riskyPrivacy.findings.some((f) => f.id === 'privacy-suspicious-access')).toBe(true);
    expect(riskyPrivacy.findings.some((f) => f.id === 'wireless-adb-enabled')).toBe(true);
    expect(riskyPrivacy.findings.some((f) => f.id === 'samsung-find-remote-unlock')).toBe(true);
    expect(riskyPrivacy.findings.some((f) => f.id === 'user-ca-mitm-cert')).toBe(true);
    expect(riskyPrivacy.findings.some((f) => f.id === 'cve-2026-21039-patch-advisory')).toBe(true);

    // Render checks for PhysicalChecklist, ToolboxView, VerificationReportView & ReportSheet
    const reportWithPrivacy = { ...base, privacyAudit: audit, findings: riskyPrivacy.findings };
    const checklistHtml = renderToStaticMarkup(
      React.createElement(PhysicalChecklist, {
        items: ALL_PASSED_CHECKS,
        expertNote: '',
        isDemo: false,
        hasBarometer: true,
        onUpdateStatus: () => {},
        onUpdateNote: () => {},
        onReset: () => {},
        onRefreshDevice: () => {},
      })
    );
    expect(checklistHtml).toContain('Çekirdek Tuş Testi');
    expect(checklistHtml).toContain('15 sn Hayalet Dokunma');

    const toolboxHtml = renderToStaticMarkup(
      React.createElement(ToolboxView, {
        report: reportWithPrivacy,
        imei1: '',
        imei2: '',
        btkStatus: 'unchecked',
        onUpdateImei1: () => {},
        onUpdateImei2: () => {},
        onUpdateBtkStatus: () => {},
        pkgResult: null,
        pkgBusy: false,
        onScanPackages: () => {},
      })
    );
    expect(toolboxHtml).toContain('Otomatik Gizlilik');

    const verifyHtml = renderToStaticMarkup(
      React.createElement(VerificationReportView, {
        report: reportWithPrivacy,
        physicalChecks: ALL_PASSED_CHECKS,
        imei1: '',
        btkStatus: 'unchecked',
        onOpenEdevlet: () => {},
        onOpenReportModal: () => {},
        onGoToTests: () => {},
      })
    );
    expect(verifyHtml).toContain('Widevine DRM');
    expect(verifyHtml).toContain('Gizlilik, Casus Yazılım');

    const pdfHtml = renderToStaticMarkup(
      React.createElement(ReportSheet, {
        report: reportWithPrivacy,
        physicalChecks: ALL_PASSED_CHECKS,
        expertNote: '',
      })
    );
    expect(pdfHtml).toContain('Gizlilik, Casus Yazılım');
  });
});

describe('Faz 3 (v3.6.0): OLED current delta, physical camera lenses + AF, speaker THD/stereo/multi-mic & GNSS/NFC/compass/fold/Qi/4KB/SIM', () => {
  const makeTele = (overrides: Record<string, unknown> = {}) => ({
    updatedAtMs: Date.now(),
    updatedAtIso: new Date().toISOString(),
    liveHz: 120,
    physicalInches: 6.8,
    xdpi: 500,
    ydpi: 500,
    isHdrSupported: true,
    isWideColorGamut: true,
    hasJazzhandMultitouch: true,
    completedColorSteps: 8,
    amoledPass: null as boolean | null,
    maxTouchPoints: 10,
    edgeCoveragePercent: 100,
    touchGridPassed: true,
    touchPass: null as boolean | null,
    proximityPassed: true,
    lightPassed: true,
    currentLux: 200,
    gyroPassed: true,
    accelPassed: true,
    sensorsPass: null as boolean | null,
    earpiecePlayed: true,
    speakerPlayed: true,
    audioPass: null as boolean | null,
    micPassed: true,
    maxMicDb: 68,
    micVerdict: null as boolean | null,
    volumeUpPressed: true,
    volumeDownPressed: true,
    vibrationTriggered: true,
    keysVibPass: null as boolean | null,
    cameraModuleCount: 5,
    hasHardwareOis: true,
    torchTested: true,
    cameraTorchPass: null as boolean | null,
    hasBarometer: true,
    currentHpa: 1012,
    maxDeltaHpa: 1.8,
    barometerSealPassed: true,
    bodySealPass: null as boolean | null,
    ...overrides,
  });

  it('TASK-012: distinguishes OLED vs Incell/LCD current delta, skips PLS LCD models & protects 60 Hz power-saving mode', () => {
    expect(
      evaluateOledCurrentDelta({
        measured: true,
        blackMa: 160,
        whiteMa: 420,
        deltaMa: 260,
        expectedPanelType: 'Dynamic AMOLED 2X',
      }).verdict
    ).toBe('oled_confirmed');

    expect(
      evaluateOledCurrentDelta({
        measured: true,
        blackMa: 340,
        whiteMa: 355,
        deltaMa: 15,
        expectedPanelType: 'Dynamic AMOLED 2X',
      }).verdict
    ).toBe('lcd_suspected');

    // PLS LCD model skipped without false alarm
    expect(
      evaluateOledCurrentDelta({
        measured: true,
        blackMa: 340,
        whiteMa: 350,
        deltaMa: 10,
        expectedPanelType: 'PLS LCD',
      }).verdict
    ).toBe('skipped_lcd_model');

    expect(evaluateOledCurrentDelta({ measured: false, expectedPanelType: 'Dynamic AMOLED 2X' }).verdict).toBe(
      'unmeasured'
    );

    const base = createDemoReport('clean-tr-s24u');
    const incellSuspect = evaluateDeviceRisks({
      ...base,
      apkTelemetry: makeTele({
        oledCurrentMeasured: true,
        oledBlackCurrentMa: 340,
        oledWhiteCurrentMa: 355,
        oledDeltaCurrentMa: 15,
      }),
    });
    expect(incellSuspect.findings.some((f) => f.id === 'oled-current-lcd-suspect')).toBe(true);

    // 60 Hz power saving setting -> info note, NOT panel defect
    const powerSaving60 = evaluateDeviceRisks({
      ...base,
      apkTelemetry: makeTele({
        choreographerPeakHz: 60,
        displayRefreshSettingHz: 60,
      }),
    });
    expect(powerSaving60.findings.some((f) => f.id === 'display-60hz-power-saving-mode')).toBe(true);
    expect(powerSaving60.verdict).toBe('clean');
  });

  it('TASK-013: evaluates physical camera lenses + AF trigger and protects S20/S21 telephoto restriction', () => {
    expect(isSamsungS20S21TelephotoRestricted('SM-G991B/DS')).toBe(true);
    expect(isSamsungS20S21TelephotoRestricted('SM-G990E')).toBe(true);
    expect(isSamsungS20S21TelephotoRestricted('SM-G988B')).toBe(true);
    expect(isSamsungS20S21TelephotoRestricted('SM-S928B/DS')).toBe(false);

    const base = createDemoReport('clean-tr-s24u');
    // S24 Ultra missing a physical lens + AF failure -> warning
    const s24Missing = evaluateDeviceRisks({
      ...base,
      apkTelemetry: makeTele({
        physicalCameraTotalCount: 5,
        physicalCameraOpenedCount: 3,
        physicalCameraFailedIds: '0.4,0.5',
        physicalCameraAfSupportedCount: 3,
        physicalCameraAfPassedCount: 0,
      }),
    });
    expect(s24Missing.findings.some((f) => f.id === 'physical-camera-lens-failed')).toBe(true);
    expect(s24Missing.findings.some((f) => f.id === 'camera-autofocus-no-response')).toBe(true);

    // S21 with 2/3 lenses open -> protected info note, NOT failure!
    const s21Restricted = evaluateDeviceRisks({
      ...base,
      identity: { ...base.identity, modelCode: 'SM-G991B/DS', marketingName: 'Galaxy S21 5G' },
      apkTelemetry: makeTele({
        physicalCameraTotalCount: 3,
        physicalCameraOpenedCount: 2,
        physicalCameraFailedIds: '0.2',
        physicalCameraAfSupportedCount: 2,
        physicalCameraAfPassedCount: 2,
      }),
    });
    expect(s21Restricted.findings.some((f) => f.id === 'camera-s20-s21-telephoto-restricted')).toBe(true);
    expect(s21Restricted.findings.some((f) => f.id === 'physical-camera-lens-failed')).toBe(false);
  });

  it('TASK-014: evaluates speaker THD % (<5% clean, >10% distortion), stereo L/R balance (>12 dB) & multi-mic channels', () => {
    expect(classifySpeakerThd(2.4).verdict).toBe('clean');
    expect(classifySpeakerThd(7.5).verdict).toBe('mild');
    expect(classifySpeakerThd(14.2).verdict).toBe('distortion');

    expect(classifyStereoBalance(58, 55, 3).status).toBe('balanced');
    expect(classifyStereoBalance(60, 44, 16).status).toBe('imbalanced');
    expect(classifyStereoBalance(55, 10, 45).status).toBe('one_side_silent');

    const base = createDemoReport('clean-tr-s24u');
    const distorted = evaluateDeviceRisks({
      ...base,
      apkTelemetry: makeTele({
        speakerThdPercent: 14.2,
        stereoLeftDb: 62,
        stereoRightDb: 45,
        stereoBalanceDiffDb: 17,
        builtinMicTotalCount: 3,
        builtinMicPassedCount: 2,
        builtinMicSummary: 'bottom:OK, top:OK, back:Zayıf',
      }),
    });
    expect(distorted.findings.some((f) => f.id === 'speaker-thd-distortion')).toBe(true);
    expect(distorted.findings.some((f) => f.id === 'stereo-balance-imbalance')).toBe(true);
    expect(distorted.findings.some((f) => f.id === 'multi-mic-weak-channel')).toBe(true);
  });

  it('TASK-015: handles GNSS indoor safety, NFC UID, compass, foldable hinge, Qi, UFS 4KB IOPS, SIM lock & renders UI/PDF', () => {
    const base = createDemoReport('clean-tr-s24u');
    // Indoor 0 satellites is NOT a failure
    const indoor = evaluateDeviceRisks({
      ...base,
      apkTelemetry: makeTele({
        gnssPermissionGranted: true,
        gnssVisibleSatellites: 0,
        gnssMaxCn0DbHz: 0,
        nfcTagDetected: true,
        nfcTagUidHex: '04A1B2C3',
        hasMagnetometer: true,
        magneticFieldUt: 45.2,
        magnetometerPassed: true,
        hasHingeSensor: true,
        hingeAngleDeg: 180,
        hingeMinAngleDeg: 0,
        hingeMaxAngleDeg: 180,
        displayCount: 2,
        wirelessChargingDetected: true,
        storageRand4kIops: 950,
      }),
    });
    expect(indoor.findings.some((f) => f.id === 'gnss-indoor-no-signal')).toBe(true);
    expect(indoor.findings.some((f) => f.id === 'nfc-tag-verified')).toBe(true);
    expect(indoor.verdict).toBe('clean');

    // Abnormal compass + slow UFS 4K + SIM network locked -> critical
    const faulty = evaluateDeviceRisks({
      ...base,
      apkTelemetry: makeTele({
        hasMagnetometer: true,
        magneticFieldUt: 2.0,
        storageRand4kIops: 80,
        simNetworkLocked: true,
      }),
    });
    expect(faulty.findings.some((f) => f.id === 'magnetometer-abnormal')).toBe(true);
    expect(faulty.findings.some((f) => f.id === 'storage-ufs-4k-slow')).toBe(true);
    expect(faulty.findings.some((f) => f.id === 'sim-network-locked')).toBe(true);
    expect(faulty.verdict).toBe('risky');

    // Render verification in VerificationReportView & ReportSheet
    const teleFull = makeTele({
      autoStressCompleted: true,
      oledCurrentMeasured: true,
      oledBlackCurrentMa: 160,
      oledWhiteCurrentMa: 420,
      oledDeltaCurrentMa: 260,
      physicalCameraTotalCount: 5,
      physicalCameraOpenedCount: 5,
      physicalCameraAfSupportedCount: 4,
      physicalCameraAfPassedCount: 4,
      speakerThdPercent: 2.1,
      stereoBalanceDiffDb: 1.5,
      gnssPermissionGranted: true,
      gnssVisibleSatellites: 11,
      gnssMaxCn0DbHz: 38,
      nfcTagDetected: true,
      nfcTagUidHex: '04A1B2C3',
      hasMagnetometer: true,
      magneticFieldUt: 44.8,
      hasHingeSensor: true,
      hingeAngleDeg: 180,
      displayCount: 2,
      wirelessChargingDetected: true,
      storageRand4kIops: 820,
    });
    const verifyHtml = renderToStaticMarkup(
      React.createElement(VerificationReportView, {
        report: base,
        physicalChecks: ALL_PASSED_CHECKS,
        apkTelemetry: teleFull,
        imei1: '',
        btkStatus: 'unchecked',
        onOpenEdevlet: () => {},
        onOpenReportModal: () => {},
        onGoToTests: () => {},
      })
    );
    expect(verifyHtml).toContain('Derin Donanım Ölçümleri');
    expect(verifyHtml).toContain('OLED Δ+260 mA');
    expect(verifyHtml).toContain('THD: %2.1');
    expect(verifyHtml).toContain('NFC Kart');

    const pdfHtml = renderToStaticMarkup(
      React.createElement(ReportSheet, {
        report: base,
        physicalChecks: ALL_PASSED_CHECKS,
        expertNote: '',
        apkTelemetry: teleFull,
      })
    );
    expect(pdfHtml).toContain('Derin Ölçümler');
    expect(pdfHtml).toContain('4KB: 820 IOPS');
  });
});

describe('Faz 4 (v4.0.0): 2026 Turkey BTK/Warranty, CTIA V5.1 Cosmetic/LDI, YUBIS/TS 13906 Offline QR SHA-256 & NIST SP 800-88 Wipe Cert', () => {
  it('TASK-016: defines 2026 BTK constants (54.258 TL, 120d, 365d, 3y), flags passport 3y lock & TUR CSC mismatch, and renders Samsung TR warranty shortcut', () => {
    expect(TURKEY_REGULATIONS_2026.imeiRegistrationFeeTl).toBe(54258);
    expect(TURKEY_REGULATIONS_2026.unregisteredUsageDaysPerImei).toBe(120);
    expect(TURKEY_REGULATIONS_2026.passportRegistrationDeadlineDays).toBe(365);
    expect(TURKEY_REGULATIONS_2026.passportSimLockCalendarYears).toBe(3);

    const passportCross = evaluateTurkeyBtkCrossCheck({
      btkStatus: 'registered_passport',
      cscCode: 'TUR',
      origin: 'TR_OFFICIAL',
    });
    expect(passportCross.findings.some((f) => f.id === 'btk-passport-3year-lock')).toBe(true);
    expect(passportCross.findings.some((f) => f.id === 'btk-tur-csc-mismatch')).toBe(true);

    const base = createDemoReport('clean-tr-s24u');
    const evalPassportTur = evaluateDeviceRisks({
      ...base,
      btkStatus: 'registered_passport',
    });
    expect(evalPassportTur.findings.some((f) => f.id === 'btk-passport-3year-lock')).toBe(true);
    expect(evalPassportTur.findings.some((f) => f.id === 'btk-tur-csc-mismatch')).toBe(true);
    expect(evalPassportTur.verdict).toBe('risky');

    const toolboxHtml = renderToStaticMarkup(
      React.createElement(ToolboxView, {
        report: base,
        imei1: '',
        imei2: '',
        btkStatus: 'unchecked',
        onUpdateImei1: () => {},
        onUpdateImei2: () => {},
        onUpdateBtkStatus: () => {},
        pkgResult: null,
        pkgBusy: false,
        onScanPackages: () => {},
      })
    );
    expect(toolboxHtml).toContain('Samsung Türkiye Garanti Sorgula');
    expect(toolboxHtml).toContain('54.258 TL');
  });

  it('TASK-017: computes CTIA V5.1 cosmetic grades (A+/A/B/C/D), downgrades on triggered LDI or FRP/MDM lock & renders in Checklist + PDF', () => {
    expect(
      computeCtiaCosmeticGrade({
        screenGlass: 'mint',
        bodyFrame: 'mint',
        cameraGlass: 'mint',
        simTrayLdi: 'white_dry',
      }).grade
    ).toBe('A+');

    expect(
      computeCtiaCosmeticGrade({
        screenGlass: 'light_scratches',
        bodyFrame: 'minor_wear',
        cameraGlass: 'mint',
        simTrayLdi: 'white_dry',
      }).grade
    ).toBe('B');

    // Triggered pink/red SIM tray LDI -> Grade D
    const ldiWet = computeCtiaCosmeticGrade({
      screenGlass: 'mint',
      bodyFrame: 'mint',
      cameraGlass: 'mint',
      simTrayLdi: 'pink_red_triggered',
    });
    expect(ldiWet.grade).toBe('D');
    expect(ldiWet.downgradeReasons.some((r) => r.includes('LDI'))).toBe(true);

    // Active FRP/MDM lock downgrades mint device to at most Grade C
    const frpLocked = computeCtiaCosmeticGrade(
      { screenGlass: 'mint', bodyFrame: 'mint', cameraGlass: 'mint', simTrayLdi: 'white_dry' },
      { hasFrpOrMdmLock: true }
    );
    expect(frpLocked.grade).toBe('C');

    const base = createDemoReport('clean-tr-s24u');
    const checklistHtml = renderToStaticMarkup(
      React.createElement(PhysicalChecklist, {
        items: ALL_PASSED_CHECKS,
        expertNote: '',
        isDemo: false,
        hasBarometer: true,
        cosmeticAssessment: ldiWet,
        onUpdateStatus: () => {},
        onUpdateNote: () => {},
        onReset: () => {},
        onRefreshDevice: () => {},
      })
    );
    expect(checklistHtml).toContain('Kozmetik Durum (CTIA V5.1)');
    expect(checklistHtml).toContain('Sınıf: D');
  });

  it('TASK-018: computes exact FIPS 180-4 SHA-256, generates offline ISO 18004 QR SVG, and renders YUBIS / TS 13906 PDF template', () => {
    // Verify pure TS sha256HexSync matches Node crypto SHA-256 bit-for-bit
    const sample = 'SAMCHECK|ID=SC-TEST|M=SM-S928B|SC=96|V=clean';
    const expectedSha = crypto.createHash('sha256').update(sample, 'utf8').digest('hex');
    expect(sha256HexSync(sample)).toBe(expectedSha);

    const qrMat = generateQrMatrix(sample);
    expect(qrMat.version).toBeGreaterThanOrEqual(2);
    expect(qrMat.size).toBe(17 + qrMat.version * 4);

    const qrRes = buildReportVerificationQr({
      reportId: 'SC-2026-001',
      modelCode: 'SM-S928B/DS',
      serialNumber: 'R5CX614TR9K',
      imei1: '350016041234561',
      score: 96,
      verdict: 'clean',
      inspectedAtIso: '2026-12-16T17:00:00Z',
      template: 'yubis',
      cosmeticGrade: 'A+',
    });
    expect(qrRes.sha256).toHaveLength(64);
    expect(qrRes.svg.pathD.length).toBeGreaterThan(200);

    const base = createDemoReport('clean-tr-s24u');
    const yubisPdf = renderToStaticMarkup(
      React.createElement(ReportSheet, {
        report: base,
        physicalChecks: ALL_PASSED_CHECKS,
        expertNote: '',
        templateMode: 'yubis',
        cosmeticAssessment: computeCtiaCosmeticGrade({
          screenGlass: 'mint',
          bodyFrame: 'mint',
          cameraGlass: 'mint',
          simTrayLdi: 'white_dry',
        }),
        yubisData: {
          edevletWhitelistChecked: true,
          oneYearNetworkTrafficChecked: true,
          activeSimCallTested: true,
          replacedPartsDeclaration: 'Değişen parça yok (Orijinal)',
          kvkk6698Accepted: true,
        },
      })
    );
    expect(yubisPdf).toContain('YÜBİS (TS 13906)');
    expect(yubisPdf).toContain('e-Devlet Beyaz Liste');
    expect(yubisPdf).toContain('Son 1 Yıl Şebeke Kullanım Trafiği');
    expect(yubisPdf).toContain('Aktif SIM Kart ile Test Çağrısı');
    expect(yubisPdf).toContain('6698 sayılı KVKK');
    expect(yubisPdf).toContain('Çevrimdışı QR Doğrulama Kodu');
    expect(yubisPdf).toContain('<svg');
  });

  it('TASK-019: enforces pre-wipe FRP/Samsung Find blockers and verifies post-wipe NIST SP 800-88 Rev. 2 / IEEE 2883 PDF Certificate', () => {
    const base = createDemoReport('clean-tr-s24u');

    // Pre-wipe blocked when Google FRP & Samsung Find active
    const blocked = evaluatePreWipeReadiness({
      security: { ...base.security, cryptoState: 'encrypted' },
      accounts: { readOk: true, totalAccountCount: 2, googleAccountCount: 1, samsungAccountCount: 1 },
      privacyAudit: {
        readOk: true,
        suspiciousAccessibilityServices: [],
        suspiciousNotificationListeners: [],
        suspiciousDeviceAdmins: [],
        alwaysOnVpnApp: null,
        secondaryUsers: [],
        sideloadedPackages: [],
        stalkerwareMatches: [],
        wirelessAdbEnabled: false,
        fmmUnlockRecovery: true,
        fmmCommunityFinding: false,
      },
    });
    expect(blocked.readyToWipe).toBe(false);
    expect(blocked.blockers.length).toBeGreaterThanOrEqual(3);

    // Post-wipe clean verification (0 accounts, 0 user apps, encrypted, boot_count present)
    const wipedReport = {
      ...base,
      security: { ...base.security, cryptoState: 'encrypted', thirdPartyAppCount: 0 },
      accounts: { readOk: true, totalAccountCount: 0, googleAccountCount: 0, samsungAccountCount: 0 },
      stability: {
        bootReason: 'reboot',
        bootCount: 1,
        kernelPanicInBootReason: false,
        dropboxLastKmsgCount: 0,
        dropboxRecent7dCrashCount: 0,
        dropboxTombstoneCount: 0,
        dropboxRestartCount: 0,
        dropboxWatchdogCount: 0,
        dropboxReadOk: true,
        recentCrashSamples: [],
      },
    };
    const verified = evaluatePostWipeVerification({
      security: wipedReport.security,
      accounts: wipedReport.accounts,
      stability: wipedReport.stability,
      thirdPartyAppCount: 0,
    });
    expect(verified.verified).toBe(true);
    expect(verified.methodLabel).toContain('NIST SP 800-88 Rev. 2 Purge');

    const wipeCertPdf = renderToStaticMarkup(
      React.createElement(ReportSheet, {
        report: wipedReport,
        physicalChecks: ALL_PASSED_CHECKS,
        expertNote: '',
        templateMode: 'wipe_cert',
        thirdPartyAppCount: 0,
      })
    );
    expect(wipeCertPdf).toContain('VERİ SİLME VE CİHAZ ARINDIRMA SERTİFİKASI');
    expect(wipeCertPdf).toContain('VERİ SİLME DOĞRULANDI');
    expect(wipeCertPdf).toContain('NIST SP 800-88 Rev. 2');
    expect(wipeCertPdf).toContain('Çevrimdışı QR Doğrulama Kodu');
  });
});
