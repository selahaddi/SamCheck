import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import {
  AdbPollState,
  CompanionApkTelemetry,
  DeviceDisplayHardware,
  DeviceInspectionReport,
  ForcedActionResult,
  ForcedTestActionType,
  ScreenOriginalityVerdict,
} from '../src/shared/types';
import {
  classifyBatteryHealthLabel,
  classifyOrigin,
  decodeManufactureDate,
  formatOneUiVersion,
  formatYyyyMmDdTurkish,
  inferMarketingStorageGb,
  lookupModelSpec,
  resolveMarketingName,
} from '../src/shared/samsungDatabase';
import { buildInspectionReport } from '../src/shared/riskEngine';
import {
  ensureApkTelemetryServer,
  getLatestApkTelemetry,
  ingestApkTelemetryPayload,
  resetApkTelemetry,
} from './phoneTestServer';

const execFileAsync = promisify(execFile);

export const COMPANION_PACKAGE = 'com.samcheck.companion';
export const COMPANION_ACTIVITY = 'com.samcheck.companion/.MainActivity';
export const COMPANION_REQUIRED_VERSION = 2;
const TELEMETRY_DEVICE_PATH =
  '/sdcard/Android/data/com.samcheck.companion/files/samcheck_telemetry.json';

function resolveCompanionApkPath(): string {
  const candidates = [
    path.join(__dirname, '..', '..', 'resources', 'samcheck-companion.apk'),
    path.join(process.cwd(), 'resources', 'samcheck-companion.apk'),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return candidates[0];
}

function resolveAdbExecutable(): string {
  const exeName = process.platform === 'win32' ? 'adb.exe' : 'adb';
  const home = os.homedir();
  const samcheckHome = process.env.SAMCHECK_HOME || path.join(home, '.samcheck');
  const candidates = [
    path.join(samcheckHome, 'platform-tools', exeName),
    path.join(home, '.samcheck', 'platform-tools', exeName),
    path.join(__dirname, '..', '..', 'platform-tools', exeName),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return exeName;
}

async function runAdb(args: string[], timeoutMs = 10000): Promise<string> {
  const adbBin = resolveAdbExecutable();
  const { stdout } = await execFileAsync(adbBin, args, {
    timeout: timeoutMs,
    maxBuffer: 8 * 1024 * 1024,
    windowsHide: true,
  });
  return stdout.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
}

/**
 * Runs an ADB command and still returns captured stdout even if a piped shell command
 * (such as `dumpsys ... | head -n 45`) exits with SIGPIPE / non-zero status.
 */
async function runAdbSafe(args: string[], fallback = '', timeoutMs = 8000): Promise<string> {
  try {
    return await runAdb(args, timeoutMs);
  } catch (err: unknown) {
    const partialStdout = (err as { stdout?: unknown })?.stdout;
    if (typeof partialStdout === 'string' && partialStdout.trim().length > 0) {
      return partialStdout.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    }
    return fallback;
  }
}

export function parseGetpropOutput(raw: string): Record<string, string> {
  const props: Record<string, string> = {};
  const regex = /^\[([^\]]+)\]:\s*\[([^\]]*)\]\s*$/gm;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(raw)) !== null) {
    props[match[1].trim()] = match[2].trim();
  }
  return props;
}

export function parseBatteryDumpsys(raw: string): {
  level: number;
  tempCelsius: number;
  healthPercent: number | null;
  healthCode: number | undefined;
  cycleCount: number | null;
  isCharging: boolean;
  chargingSource: string;
  calibrationDateLabel: string | null;
  fakeBatteryFlag: boolean | null;
} {
  const getVal = (key: string): string | null => {
    const re = new RegExp(`^\\s*${key}:\\s*(.+)$`, 'mi');
    const m = raw.match(re);
    return m ? m[1].trim() : null;
  };

  const level = parseInt(getVal('level') || '0', 10) || 0;
  const tempTenths = parseInt(getVal('temperature') || '280', 10) || 280;
  const healthCode = getVal('health') ? parseInt(getVal('health')!, 10) : undefined;

  const asocRaw = getVal('mSavedBatteryAsoc') ?? getVal('mSavedBatteryBsoh');
  let healthPercent: number | null = null;
  if (asocRaw !== null) {
    const parsed = parseInt(asocRaw, 10);
    if (!Number.isNaN(parsed) && parsed > 0 && parsed <= 105) {
      healthPercent = Math.min(100, parsed);
    }
  }

  let cycleCount: number | null = null;
  const samsungUsage = getVal('mSavedBatteryUsage');
  const androidCycle = getVal('Cycle count');
  if (samsungUsage !== null) {
    const usageVal = parseInt(samsungUsage, 10);
    if (!Number.isNaN(usageVal) && usageVal >= 0) {
      cycleCount = Math.floor(usageVal / 100);
    }
  } else if (androidCycle !== null) {
    const cVal = parseInt(androidCycle, 10);
    if (!Number.isNaN(cVal) && cVal >= 0) {
      cycleCount = cVal;
    }
  }

  const llbCalRaw = getVal('LLB CAL');
  const calibrationDateLabel = formatYyyyMmDdTurkish(llbCalRaw);

  const fakeRaw = getVal('USE_FAKE_BATTERY');
  const fakeBatteryFlag =
    fakeRaw === 'true' ? true : fakeRaw === 'false' ? false : null;

  const acPowered = getVal('AC powered') === 'true';
  const usbPowered = getVal('USB powered') === 'true';
  const wirelessPowered = getVal('Wireless powered') === 'true';
  const isCharging = acPowered || usbPowered || wirelessPowered;
  let chargingSource = 'Şarjda Değil';
  if (acPowered) chargingSource = 'Adaptör (Hızlı Şarj)';
  else if (usbPowered) chargingSource = 'USB Bilgisayar Bağlantısı';
  else if (wirelessPowered) chargingSource = 'Kablosuz Şarj';

  return {
    level,
    tempCelsius: Math.round((tempTenths / 10) * 10) / 10,
    healthPercent,
    healthCode,
    cycleCount,
    isCharging,
    chargingSource,
    calibrationDateLabel,
    fakeBatteryFlag,
  };
}

export function parseDfDataOutput(raw: string): {
  marketingCapacityGb: number;
  totalUsableGb: number;
  usedGb: number;
  freeGb: number;
  usedPercent: number;
} {
  const lines = raw
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.toLowerCase().startsWith('filesystem'));

  for (let i = lines.length - 1; i >= 0; i--) {
    const cols = lines[i].split(/\s+/);
    for (let c = 0; c <= cols.length - 3; c++) {
      const totalKb = parseInt(cols[c], 10);
      const usedKb = parseInt(cols[c + 1], 10);
      const availKb = parseInt(cols[c + 2], 10);
      if (
        !Number.isNaN(totalKb) &&
        !Number.isNaN(usedKb) &&
        !Number.isNaN(availKb) &&
        totalKb > 1_000_000
      ) {
        const totalUsableGb = Math.round((totalKb / 1_000_000) * 10) / 10;
        const usedGb = Math.round((usedKb / 1_000_000) * 10) / 10;
        const freeGb = Math.max(0, Math.round((availKb / 1_000_000) * 10) / 10);
        const usedPercent = Math.min(100, Math.max(1, Math.round((usedKb / totalKb) * 100)));
        const marketingCapacityGb = inferMarketingStorageGb(totalUsableGb);
        return {
          marketingCapacityGb,
          totalUsableGb,
          usedGb,
          freeGb,
          usedPercent,
        };
      }
    }
  }

  return {
    marketingCapacityGb: 128,
    totalUsableGb: 112,
    usedGb: 0,
    freeGb: 112,
    usedPercent: 0,
  };
}

export function parseDisplayHardwareForensics(params: {
  modelCode: string;
  rawDisplay: string;
  rawTouchVendor: string;
  rawFingerprint: string;
  rawCameras: string;
  rawSensors: string;
}): DeviceDisplayHardware {
  const {
    modelCode,
    rawDisplay,
    rawTouchVendor,
    rawFingerprint,
    rawCameras,
    rawSensors,
  } = params;

  const spec = lookupModelSpec(modelCode);
  const expectedPanelType = spec?.panel || 'Samsung AMOLED / PLS';
  const expectedMaxHz = spec?.maxHz ?? null;
  const hasUnderDisplayFpExpected = spec?.underDisplayFp ?? false;

  let resolution = 'Bilinmiyor';
  const resMatch =
    rawDisplay.match(/real\s+(\d{3,4})\s*x\s*(\d{3,4})/i) ||
    rawDisplay.match(/width=(\d{3,4}),\s*height=(\d{3,4})/i);
  if (resMatch) {
    resolution = `${resMatch[1]} × ${resMatch[2]} px`;
  }

  let densityDpi: number | null = null;
  const dpiMatch = rawDisplay.match(/density\s+(\d{3})\b/i);
  if (dpiMatch) {
    densityDpi = parseInt(dpiMatch[1], 10);
  }

  const fpsMatches = [...rawDisplay.matchAll(/(?:fps|refreshRate)=([0-9]+(?:\.[0-9]+)?)/gi)];
  let reportedMaxHz: number | null = null;
  for (const m of fpsMatches) {
    const val = Math.round(parseFloat(m[1]));
    if (!Number.isNaN(val) && val >= 30 && val <= 240) {
      if (reportedMaxHz === null || val > reportedMaxHz) {
        reportedMaxHz = val;
      }
    }
  }

  const hzMismatch =
    expectedMaxHz !== null &&
    reportedMaxHz !== null &&
    expectedMaxHz >= 90 &&
    reportedMaxHz < expectedMaxHz - 8;

  const cleanedVendor = rawTouchVendor.trim().split('\n')[0]?.trim() || '';
  const touchIcVendor =
    cleanedVendor.length >= 2 && cleanedVendor.length <= 24 ? cleanedVendor : null;

  let fpSensorModel: string | null = null;
  const prodMatch = rawFingerprint.match(/Product ID\s*:\s*([A-Za-z0-9_-]+)/i);
  if (prodMatch) {
    fpSensorModel = prodMatch[1].trim();
  }

  let fpUidMatched: boolean | null = null;
  const sensorUidMatch = rawFingerprint.match(/Sensor UID\s*:\s*([^,\n]+)/i);
  const efsUidMatch = rawFingerprint.match(/EFS UID\s*:\s*([^,\n]+)/i);
  if (sensorUidMatch && efsUidMatch) {
    const sUid = sensorUidMatch[1].trim().toLowerCase();
    const eUid = efsUidMatch[1].trim().toLowerCase();
    if (sUid.length > 3 && eUid.length > 3 && sUid !== 'none' && eUid !== 'none') {
      fpUidMatched = sUid === eUid;
    }
  }

  let fpCalibrationOk: boolean | null = null;
  const calMatch = rawFingerprint.match(/Calibration\s*:\s*(-?\d+)/i);
  const statusMatch = rawFingerprint.match(/latest sensor status\s*:\s*(-?\d+)/i);
  if (calMatch) {
    const calCode = parseInt(calMatch[1], 10);
    const statusCode = statusMatch ? parseInt(statusMatch[1], 10) : 0;
    fpCalibrationOk = calCode === 0 && statusCode >= 0;
  }

  let activeCameraCount: number | null = null;
  const camMatch = rawCameras.match(/Number of camera devices:\s*(\d+)/i);
  if (camMatch) {
    activeCameraCount = parseInt(camMatch[1], 10);
  }

  let totalSensorCount: number | null = null;
  const totalSensMatch = rawSensors.match(/Total\s+(\d+)\s+h\/w sensors/i);
  if (totalSensMatch) {
    totalSensorCount = parseInt(totalSensMatch[1], 10);
  }
  const hasProximitySensor = /proximity/i.test(rawSensors);
  const hasLightSensor = /android\.sensor\.light|physical_light/i.test(rawSensors);
  const hasGyroscope = /android\.sensor\.gyroscope/i.test(rawSensors);
  const hasBarometer = /android\.sensor\.pressure|barometer/i.test(rawSensors);

  let screenVerdict: ScreenOriginalityVerdict = 'basic_verified';
  let screenVerdictLabel = 'Temel Panel Doğrulandı (APK Testi Önerilir)';

  if (hzMismatch || fpUidMatched === false || fpCalibrationOk === false) {
    screenVerdict = 'suspicious';
    screenVerdictLabel = 'Yan Sanayi / Müdahaleli Ekran Şüphesi';
  } else if (fpUidMatched === true && fpCalibrationOk === true) {
    screenVerdict = 'original_likely';
    screenVerdictLabel = 'Donanım İmzası & FOD Eşleşmesi Orijinal';
  } else if (expectedMaxHz !== null && reportedMaxHz !== null && reportedMaxHz >= expectedMaxHz) {
    screenVerdict = 'original_likely';
    screenVerdictLabel = `${reportedMaxHz} Hz Panel İmzası Doğrulandı`;
  }

  return {
    screenVerdict,
    screenVerdictLabel,
    expectedPanelType,
    resolution,
    densityDpi,
    reportedMaxHz,
    expectedMaxHz,
    hzMismatch,
    touchIcVendor,
    hasUnderDisplayFpExpected,
    fpSensorModel,
    fpUidMatched,
    fpCalibrationOk,
    activeCameraCount,
    totalSensorCount,
    hasProximitySensor,
    hasLightSensor,
    hasGyroscope,
    hasBarometer,
  };
}

let cachedReportSerial: string | null = null;
let cachedReport: DeviceInspectionReport | null = null;
let cachedCompanionInstalled = false;
let cachedAtMs = 0;
let activeSerialForTests: string | null = null;

async function getInstalledCompanionVersion(serial: string): Promise<number> {
  const out = await runAdbSafe(
    ['-s', serial, 'shell', `dumpsys package ${COMPANION_PACKAGE} | grep -m 1 versionCode || true`],
    '',
    5000
  );
  const m = out.match(/versionCode=(\d+)/);
  return m ? parseInt(m[1], 10) : 0;
}

/**
 * Dual-channel telemetry pull: reads app-external JSON file directly over ADB and merges with HTTP collector.
 * Guarantees 100% live feedback even if USB HTTP reverse tunnel is interrupted.
 */
async function pullLatestTelemetryFromDevice(serial: string): Promise<CompanionApkTelemetry | null> {
  const rawFile = await runAdbSafe(
    ['-s', serial, 'shell', `cat ${TELEMETRY_DEVICE_PATH} 2>/dev/null || true`],
    '',
    3500
  );
  if (rawFile && rawFile.trim().startsWith('{')) {
    ingestApkTelemetryPayload(rawFile.trim());
  }
  return getLatestApkTelemetry();
}

async function ensureCompanionInstalledAndTunnelled(serial: string): Promise<void> {
  const port = await ensureApkTelemetryServer();
  await runAdb(['-s', serial, 'reverse', `tcp:${port}`, `tcp:${port}`], 4000);

  const installedVer = await getInstalledCompanionVersion(serial);
  if (installedVer < COMPANION_REQUIRED_VERSION) {
    const apkPath = resolveCompanionApkPath();
    if (!fs.existsSync(apkPath)) {
      throw new Error(`SamCheck APK dosyası bulunamadı: ${apkPath}`);
    }
    await runAdb(['-s', serial, 'install', '-r', '-g', apkPath], 25000);
    cachedCompanionInstalled = true;
  } else {
    await runAdb([
      '-s',
      serial,
      'shell',
      `pm grant ${COMPANION_PACKAGE} android.permission.RECORD_AUDIO 2>/dev/null; pm grant ${COMPANION_PACKAGE} android.permission.CAMERA 2>/dev/null || true`,
    ]).catch(() => {});
    cachedCompanionInstalled = true;
  }
}

export async function pollConnectedSamsungDevice(forceRefresh = false): Promise<AdbPollState> {
  let devicesOut: string;
  try {
    // Allow up to 10s on first run (Windows Defender scans adb.exe when daemon starts for the first time)
    devicesOut = await runAdb(['devices'], 10000);
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'ENOENT') {
      return {
        status: 'adb_missing',
        errorMessage:
          'Sistemde ADB (Android Debug Bridge) aracı bulunamadı. Gerçek cihaz okumak için platform-tools kurulmalıdır.',
      };
    }
    return {
      status: 'error',
      errorMessage: 'ADB servisi başlatılamadı veya yanıt vermiyor.',
    };
  }

  const lines = devicesOut
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('List of devices') && !l.startsWith('*'));

  if (lines.length === 0) {
    cachedReportSerial = null;
    cachedReport = null;
    cachedCompanionInstalled = false;
    activeSerialForTests = null;
    resetApkTelemetry();
    return { status: 'disconnected' };
  }

  const parts = lines[0].split(/\s+/);
  const adbSerial = parts[0];
  const state = parts[1];

  if (state === 'unauthorized') {
    cachedReportSerial = null;
    cachedReport = null;
    activeSerialForTests = null;
    return {
      status: 'unauthorized',
      adbSerial,
    };
  }

  if (state === 'offline' || state === 'connecting') {
    return {
      status: 'connecting',
      adbSerial,
    };
  }

  if (state !== 'device') {
    return {
      status: 'disconnected',
    };
  }

  activeSerialForTests = adbSerial;

  // Keep USB reverse tunnel alive
  ensureApkTelemetryServer()
    .then((port) => runAdb(['-s', adbSerial, 'reverse', `tcp:${port}`, `tcp:${port}`], 3000))
    .catch(() => {});

  const nowMs = Date.now();
  if (
    !forceRefresh &&
    cachedReport &&
    cachedReportSerial === adbSerial &&
    nowMs - cachedAtMs < 6000
  ) {
    const apkTelemetry = await pullLatestTelemetryFromDevice(adbSerial);
    return {
      status: 'connected',
      adbSerial,
      report: cachedReport,
      companionInstalled: cachedCompanionInstalled,
      apkTelemetry,
    };
  }

  try {
    const [
      rawProps,
      rawBattery,
      rawDf,
      rawRootCheck,
      rawDisplay,
      rawTouchVendor,
      rawFingerprint,
      rawCameras,
      rawSensors,
      installedVersion,
      apkTelemetry,
    ] = await Promise.all([
      runAdb(['-s', adbSerial, 'shell', 'getprop']),
      runAdb(['-s', adbSerial, 'shell', 'dumpsys', 'battery']),
      runAdbSafe(['-s', adbSerial, 'shell', 'df', '-k', '/data']),
      runAdbSafe(['-s', adbSerial, 'shell', 'which su 2>/dev/null || echo clean'], 'clean'),
      runAdbSafe(['-s', adbSerial, 'shell', 'dumpsys display | head -n 45 || true']),
      runAdbSafe(['-s', adbSerial, 'shell', 'cat /sys/class/sec/tsp/vendor 2>/dev/null || true']),
      runAdbSafe(['-s', adbSerial, 'shell', 'dumpsys fingerprint 2>/dev/null | head -n 25 || true']),
      runAdbSafe([
        '-s',
        adbSerial,
        'shell',
        'dumpsys media.camera 2>/dev/null | head -n 12 || true',
      ]),
      runAdbSafe([
        '-s',
        adbSerial,
        'shell',
        'dumpsys sensorservice 2>/dev/null | head -n 90 || true',
      ]),
      getInstalledCompanionVersion(adbSerial),
      pullLatestTelemetryFromDevice(adbSerial),
    ]);

    const companionInstalled = installedVersion >= COMPANION_REQUIRED_VERSION;
    cachedCompanionInstalled = companionInstalled;

    const props = parseGetpropOutput(rawProps);

    const modelCode =
      props['ro.product.model'] ||
      props['ro.product.vendor.model'] ||
      props['ro.product.system.model'] ||
      'SM-UNKNOWN';

    const marketingProp =
      props['ro.config.marketing_name'] ||
      props['ro.product.marketname'] ||
      props['ro.vendor.config.marketing_name'];

    const marketingName = resolveMarketingName(modelCode, marketingProp);

    const serialNumber =
      props['ril.serialnumber'] ||
      props['ro.serialno'] ||
      props['ro.boot.serialno'] ||
      adbSerial;

    const mfg = decodeManufactureDate(serialNumber, props['ril.manufacturedate']);

    let cscRaw =
      props['ro.csc.sales_code'] ||
      props['ril.sales_code'] ||
      props['persist.audio.sales_code'] ||
      props['ro.boot.activatedid'] ||
      '';
    if (!cscRaw && props['persist.sys.omc_etcpath']) {
      const segs = props['persist.sys.omc_etcpath'].split('/').filter(Boolean);
      const candidate = segs[segs.length - 1];
      if (candidate && candidate.length === 3) {
        cscRaw = candidate;
      }
    }

    const originInfo = classifyOrigin(
      modelCode,
      cscRaw,
      props['ro.csc.countryiso_code'] || props['gsm.sim.operator.iso-country']
    );

    const warrantyRaw =
      props['ro.boot.warranty_bit'] ||
      props['ro.warranty_bit'] ||
      props['ro.vendor.boot.warranty_bit'] ||
      '';

    let knoxTripped: boolean | null = null;
    let knoxRawValue = 'Okunamadı';
    if (warrantyRaw === '0' || warrantyRaw === '0x0') {
      knoxTripped = false;
      knoxRawValue = '0x0 (Orijinal)';
    } else if (warrantyRaw === '1' || warrantyRaw === '0x1') {
      knoxTripped = true;
      knoxRawValue = '0x1 (Tetiklenmiş)';
    }

    const flashLockedRaw = props['ro.boot.flash.locked'];
    const verifiedBootState = (props['ro.boot.verifiedbootstate'] || 'unknown').toLowerCase();
    let bootloaderLocked: boolean | null = null;
    if (flashLockedRaw === '1' || verifiedBootState === 'green') {
      bootloaderLocked = true;
    } else if (flashLockedRaw === '0' || verifiedBootState === 'orange') {
      bootloaderLocked = false;
    }

    const buildTags = props['ro.build.tags'] || 'release-keys';
    const isOfficialRom = buildTags.includes('release-keys') && props['ro.debuggable'] !== '1';
    const rootTrimmed = rawRootCheck.trim();
    const isRooted = rootTrimmed !== '' && rootTrimmed !== 'clean' && rootTrimmed.includes('/su');

    const androidVersion = props['ro.build.version.release']
      ? `Android ${props['ro.build.version.release']}`
      : 'Android';
    const oneUiVersion = formatOneUiVersion(
      props['ro.build.version.oneui'],
      props['ro.build.version.sep']
    );
    const buildNumber =
      props['ro.build.display.id'] || props['ro.build.version.incremental'] || 'Bilinmiyor';
    const securityPatchDate = props['ro.build.version.security_patch'] || 'Bilinmiyor';

    const batParsed = parseBatteryDumpsys(rawBattery);

    let healthPercent = batParsed.healthPercent;
    let cycleCount = batParsed.cycleCount;
    if (healthPercent === null || cycleCount === null) {
      const sysfsOut = await runAdb([
        '-s',
        adbSerial,
        'shell',
        'cat /sys/class/power_supply/battery/fg_asoc /sys/class/power_supply/battery/battery_cycle 2>/dev/null || true',
      ]).catch(() => '');
      const nums = sysfsOut
        .split('\n')
        .map((s) => parseInt(s.trim(), 10))
        .filter((n) => !Number.isNaN(n));
      if (healthPercent === null && nums[0] !== undefined && nums[0] > 0 && nums[0] <= 100) {
        healthPercent = nums[0];
      }
      if (cycleCount === null && nums[1] !== undefined && nums[1] >= 0) {
        cycleCount = nums[1];
      }
    }

    const storage = parseDfDataOutput(rawDf);
    const displayHardware = parseDisplayHardwareForensics({
      modelCode,
      rawDisplay,
      rawTouchVendor,
      rawFingerprint,
      rawCameras,
      rawSensors,
    });

    const report = buildInspectionReport({
      id: `SAM-${serialNumber.slice(-6).toUpperCase()}-${Date.now().toString().slice(-4)}`,
      isDemo: false,
      identity: {
        marketingName,
        modelCode,
        serialNumber,
        manufactureDateLabel: mfg.label,
        manufactureYear: mfg.year,
        manufactureMonth: mfg.month,
        ...originInfo,
      },
      software: {
        androidVersion,
        oneUiVersion,
        buildNumber,
        securityPatchDate,
      },
      security: {
        knoxTripped,
        knoxRawValue,
        bootloaderLocked,
        verifiedBootState,
        isRooted,
        isOfficialRom,
        selinuxEnforcing: null,
      },
      battery: {
        healthPercent,
        healthStatusLabel: classifyBatteryHealthLabel(healthPercent, batParsed.healthCode),
        cycleCount,
        currentLevelPercent: batParsed.level,
        temperatureCelsius: batParsed.tempCelsius,
        isCharging: batParsed.isCharging,
        chargingSource: batParsed.chargingSource,
        calibrationDateLabel: batParsed.calibrationDateLabel,
        fakeBatteryFlag: batParsed.fakeBatteryFlag,
      },
      storage,
      displayHardware,
    });

    cachedReportSerial = adbSerial;
    cachedReport = report;
    cachedAtMs = nowMs;

    return {
      status: 'connected',
      adbSerial,
      report,
      companionInstalled,
      apkTelemetry,
    };
  } catch (err: unknown) {
    return {
      status: 'error',
      adbSerial,
      errorMessage:
        err instanceof Error
          ? `Cihaz verileri okunurken hata oluştu: ${err.message}`
          : 'Cihaz verileri okunamadı.',
    };
  }
}

async function launchApkWithTab(serial: string, startTab: string): Promise<void> {
  await ensureCompanionInstalledAndTunnelled(serial);
  await runAdb([
    '-s',
    serial,
    'shell',
    `input keyevent KEYCODE_WAKEUP; am start -W -n ${COMPANION_ACTIVITY} --es start_tab ${startTab}`,
  ]);
}

export async function runForcedHardwareTest(
  action: ForcedTestActionType
): Promise<ForcedActionResult> {
  const serial = activeSerialForTests;
  if (!serial) {
    return {
      ok: false,
      message: 'Bu işlemi başlatmak için gerçek bir Samsung telefon USB ile bağlı olmalıdır.',
    };
  }

  try {
    if (action === 'install_and_open_apk') {
      const apkPath = resolveCompanionApkPath();
      if (!fs.existsSync(apkPath)) {
        return { ok: false, message: `APK bulunamadı: ${apkPath}` };
      }
      const port = await ensureApkTelemetryServer();
      await runAdb(['-s', serial, 'reverse', `tcp:${port}`, `tcp:${port}`], 4000);
      await runAdb(['-s', serial, 'install', '-r', '-g', apkPath], 25000);
      cachedCompanionInstalled = true;
      await runAdb([
        '-s',
        serial,
        'shell',
        `input keyevent KEYCODE_WAKEUP; am start -W -n ${COMPANION_ACTIVITY} --es start_tab dashboard`,
      ]);
      return {
        ok: true,
        companionInstalled: true,
        message:
          'SamCheck Test APK (v2.0) telefona kuruldu ve açıldı! Telefondaki 8 testin sonuçları anında buraya yansır.',
      };
    }

    if (action === 'uninstall_apk') {
      await runAdb(['-s', serial, 'uninstall', COMPANION_PACKAGE], 10000);
      cachedCompanionInstalled = false;
      resetApkTelemetry();
      return {
        ok: true,
        companionInstalled: false,
        message: 'SamCheck Test APK telefondan tamamen kaldırıldı (cihaz temizlendi).',
      };
    }

    if (action === 'reset_apk_tests') {
      resetApkTelemetry();
      await runAdb(['-s', serial, 'shell', `rm -f ${TELEMETRY_DEVICE_PATH} || true`], 4000).catch(
        () => {}
      );
      if (cachedCompanionInstalled) {
        await launchApkWithTab(serial, 'reset').catch(() => {});
      }
      return { ok: true, message: 'Tüm APK test sonuçları sıfırlandı.' };
    }

    if (action === 'apk_amoled_test') {
      await launchApkWithTab(serial, 'amoled');
      return {
        ok: true,
        companionInstalled: true,
        message:
          '1. Test: Telefonda çentik dahil %100 parlaklıkla Saf Siyah / Renk testi açıldı. Renkleri gezip alttan Sağlam/Kusurlu seçin.',
      };
    }

    if (action === 'apk_touch_grid_test') {
      await launchApkWithTab(serial, 'touch');
      return {
        ok: true,
        companionInstalled: true,
        message:
          '2. Test: Telefonda 10 Parmak & *#0*# Çapraz (X) Izgara açıldı. Tüm kutuları boyayın ve 5-10 parmak basıp onaylayın.',
      };
    }

    if (action === 'apk_sensors_test') {
      await launchApkWithTab(serial, 'sensors');
      return {
        ok: true,
        companionInstalled: true,
        message:
          '3. Test: Sensörler ekranı açıldı — elinizi ahizeye yaklaştırıp çekin, ışığı kapatıp açın ve telefonu hafifçe sallayın.',
      };
    }

    if (action === 'apk_earpiece_test') {
      await launchApkWithTab(serial, 'earpiece');
      return {
        ok: true,
        companionInstalled: true,
        message:
          '4. Test: Üst konuşma ahizesinden test sesi çalınıyor — kulağınızı telefonun üst ahizesine dayayın.',
      };
    }

    if (action === 'apk_speaker_test') {
      await launchApkWithTab(serial, 'speaker');
      return {
        ok: true,
        companionInstalled: true,
        message: '4. Test: Ana dış hoparlörden test melodisi çalındı — sonucu telefondan veya buradan işaretleyin.',
      };
    }

    if (action === 'apk_mic_test') {
      await launchApkWithTab(serial, 'mic');
      return {
        ok: true,
        companionInstalled: true,
        message:
          '5. Test: Mikrofon 3 saniye dinleniyor — telefonun alt mikrofonuna konuşun veya üfleyin!',
      };
    }

    if (action === 'apk_vibration_test') {
      await launchApkWithTab(serial, 'vibrate');
      return {
        ok: true,
        companionInstalled: true,
        message:
          '6. Test: Titreşim darbesi gönderildi! Yan Ses (+) ve Ses (-) tuşlarına da basarak testi otomatik tamamlayın.',
      };
    }

    if (action === 'apk_camera_test') {
      await launchApkWithTab(serial, 'camera');
      return {
        ok: true,
        companionInstalled: true,
        message:
          '7. Test: Kamera, Fener ve IMEI kartı açıldı — feneri ve kameraları kontrol edip telefondan Sağlam/Kusurlu işaretleyin.',
      };
    }

    if (action === 'apk_torch_test') {
      await launchApkWithTab(serial, 'torch');
      return {
        ok: true,
        companionInstalled: true,
        message: '7. Test: Arka flaş (fener) tetiklendi.',
      };
    }

    if (action === 'apk_barometer_test') {
      await launchApkWithTab(serial, 'barometer');
      return {
        ok: true,
        companionInstalled: true,
        message:
          '8. Test: Kasa & Barometre kartı açıldı — barometreli modelse ekran ve arka kapağı iki parmakla hafifçe sıkın!',
      };
    }

    if (action === 'open_factory_dialer') {
      await runAdb([
        '-s',
        serial,
        'shell',
        'input keyevent KEYCODE_WAKEUP; am start -a android.intent.action.DIAL -d tel:*%230*%23',
      ]);
      return {
        ok: true,
        message:
          'Telefonun arama ekranına *#0*# gönderildi. Açılmazsa son karakteri silip tekrar # tuşuna basın.',
      };
    }

    if (action === 'open_imei_dialer') {
      await runAdb([
        '-s',
        serial,
        'shell',
        'input keyevent KEYCODE_WAKEUP; am start -a android.intent.action.DIAL -d tel:*%2306%23',
      ]);
      return {
        ok: true,
        message:
          'Telefonun arama ekranına *#06# gönderildi. Ekrandaki IMEI ile kasa/SIM tepsisi üzerindeki IMEI numarasını karşılaştırın.',
      };
    }

    return { ok: false, message: 'Bilinmeyen test komutu.' };
  } catch (err: unknown) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? `APK test komutu çalıştırılamadı: ${err.message}`
          : 'İşlem başlatılamadı.',
    };
  }
}
