import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import {
  AdbPollState,
  CompanionApkTelemetry,
  ConnectedAdbDevice,
  DeviceAccounts,
  DeviceConnectivity,
  DeviceDisplayHardware,
  DeviceInspectionReport,
  DeviceScreenshotResult,
  DeviceStability,
  ForcedActionResult,
  HardwareAttestationResult,
  ForcedTestActionType,
  InstalledAppInfo,
  KernelInputSessionState,
  PackageScanResult,
  ScreenOriginalityVerdict,
  ToolboxActionType,
} from '../src/shared/types';
import {
  classifyBatteryHealthLabel,
  classifyOrigin,
  decodeManufactureDate,
  formatOneUiVersion,
  formatYyyyMmDdTurkish,
  inferMarketingStorageGb,
  lookupModelSpec,
  parseFlexibleSamsungDate,
  resolveMarketingName,
  validateImeiLuhn,
} from '../src/shared/samsungDatabase';
import { buildInspectionReport } from '../src/shared/riskEngine';
import {
  APK_TELEMETRY_PORT,
  ensureApkTelemetryServer,
  getLatestApkTelemetry,
  ingestApkTelemetryPayload,
  resetApkTelemetry,
  setActiveTelemetrySerial,
  TELEMETRY_SESSION_TOKEN,
} from './phoneTestServer';
import { prefetchRevocationList, verifyAttestationChain } from './keyAttestation';
import {
  detectHostUsbSpeed,
  parseUdcSpeed,
  parseUsbMoistureStatus,
  UsbConnectionSpeed,
} from './usbSpeedService';
import { checkSamsungFotaVersion, extractBootloaderBinaryBit } from './fotaService';
import {
  getKernelInputSessionState,
  idleKernelInputState,
  parseGeteventDevices,
  startKernelInputSession,
  stopKernelInputSession,
} from './inputEventService';
import { parsePrivacyAuditOutput } from './privacyAuditService';
import crypto from 'node:crypto';

const execFileAsync = promisify(execFile);

export const COMPANION_PACKAGE = 'com.samcheck.companion';
export const COMPANION_ACTIVITY = 'com.samcheck.companion/.MainActivity';
export const COMPANION_REQUIRED_VERSION = 14;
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
    path.join(__dirname, '..', '..', '..', 'platform-tools', exeName),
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

function parseSamsungHealthMetric(raw: string | null): number | null {
  if (raw === null) return null;
  const parsedFloat = parseFloat(raw);
  if (Number.isNaN(parsedFloat) || parsedFloat <= 0) return null;
  if (parsedFloat <= 105) {
    return Math.min(100, Math.round(parsedFloat));
  }
  if (parsedFloat >= 500 && parsedFloat <= 10500) {
    // Some One UI builds report BSOH in hundredths (e.g., 9650 -> 97%)
    return Math.min(100, Math.round(parsedFloat / 100));
  }
  return null;
}

function parseYyyyMmDdUtcMs(raw: string | null): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[^0-9]/g, '');
  if (cleaned.length < 8) return null;
  const y = parseInt(cleaned.slice(0, 4), 10);
  const m = parseInt(cleaned.slice(4, 6), 10);
  const d = parseInt(cleaned.slice(6, 8), 10);
  if (y < 2012 || y > 2035 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  return Date.UTC(y, m - 1, d);
}

export interface BatteryParseOptions {
  /** Approximate device age in days (used to guard small unscaled mSavedBatteryUsage counters). */
  deviceAgeDays?: number | null;
  /** Sysfs /sys/class/power_supply/battery/battery_cycle value when available for cross-checking. */
  sysfsCycleCount?: number | null;
  referenceDate?: Date;
}

export function parseBatteryDumpsys(
  raw: string,
  options: BatteryParseOptions = {}
): {
  level: number;
  tempCelsius: number | null;
  healthPercent: number | null;
  healthSource: 'bsoh' | 'asoc' | null;
  bsohPercent: number | null;
  asocPercent: number | null;
  healthCode: number | undefined;
  cycleCount: number | null;
  cycleCountIsEstimatedRaw: boolean;
  isCharging: boolean;
  chargingSource: string;
  calibrationDateLabel: string | null;
  calibrationDateRaw: string | null;
  firstUseDateRaw: string | null;
  firstUseDateLabel: string | null;
  manufactureDateRaw: string | null;
  manufactureDateLabel: string | null;
  llbCurrentRaw: string | null;
  llbDiffWeeks: number | null;
  maxTempHistoryCelsius: number | null;
  fakeBatteryFlag: boolean | null;
  voltageMv: number | null;
  currentMa: number | null;
  chargeCounterMah: number | null;
  technology: string | null;
} {
  const getVal = (key: string): string | null => {
    const re = new RegExp(`^\\s*${key}:\\s*(.+)$`, 'mi');
    const m = raw.match(re);
    return m ? m[1].trim() : null;
  };

  const levelRaw = getVal('level');
  const level = levelRaw !== null ? parseInt(levelRaw, 10) || 0 : 0;

  // Preserve 0°C and negative values (e.g. -20.0°C broken NTC thermistor); never fake as 28.0°C!
  const tempRaw = getVal('temperature');
  let tempCelsius: number | null = null;
  if (tempRaw !== null) {
    const tempTenths = parseInt(tempRaw, 10);
    if (!Number.isNaN(tempTenths)) {
      tempCelsius = Math.round((tempTenths / 10) * 10) / 10;
    }
  }

  const healthRaw = getVal('health');
  const healthCode = healthRaw !== null ? parseInt(healthRaw, 10) : undefined;

  // One UI 6.1.1+ exposes mSavedBatteryBsoh as the primary health metric; under 80%/85% battery
  // protection, mSavedBatteryAsoc can drift 1–4 points lower, so BSOH takes priority when present.
  const bsohPercent = parseSamsungHealthMetric(getVal('mSavedBatteryBsoh'));
  const asocPercent = parseSamsungHealthMetric(getVal('mSavedBatteryAsoc'));
  let healthPercent: number | null = null;
  let healthSource: 'bsoh' | 'asoc' | null = null;
  if (bsohPercent !== null) {
    healthPercent = bsohPercent;
    healthSource = 'bsoh';
  } else if (asocPercent !== null) {
    healthPercent = asocPercent;
    healthSource = 'asoc';
  }

  const llbCalRawVal = getVal('LLB CAL');
  const llbCalParsed = parseFlexibleSamsungDate(llbCalRawVal);
  const calibrationDateLabel = llbCalParsed?.label ?? formatYyyyMmDdTurkish(llbCalRawVal);
  const calibrationDateRaw = llbCalParsed?.raw8 ?? null;

  const firstUseRawVal = getVal('battery FirstUseDate') ?? getVal('FirstUseDate');
  const firstUseParsed = parseFlexibleSamsungDate(firstUseRawVal);
  const firstUseDateRaw = firstUseParsed?.raw8 ?? null;
  const firstUseDateLabel = firstUseParsed?.label ?? null;

  const llbManRawVal = getVal('LLB MAN');
  const llbManParsed = parseFlexibleSamsungDate(llbManRawVal);
  const manufactureDateRaw = llbManParsed?.raw8 ?? null;
  const manufactureDateLabel = llbManParsed?.label ?? null;

  const llbCurrentRaw = getVal('LLB CURRENT');
  const llbDiffRaw = getVal('LLB DIFF');
  let llbDiffWeeks: number | null = null;
  if (llbDiffRaw !== null) {
    const diffNum = parseInt(llbDiffRaw, 10);
    if (!Number.isNaN(diffNum) && diffNum >= 0 && diffNum <= 1000) {
      llbDiffWeeks = diffNum;
    }
  }

  const maxTempRaw = getVal('mSavedBatteryMaxTemp');
  let maxTempHistoryCelsius: number | null = null;
  if (maxTempRaw !== null) {
    const mt = parseInt(maxTempRaw, 10);
    if (!Number.isNaN(mt) && mt > 0 && mt <= 1200) {
      maxTempHistoryCelsius = Math.round((mt / 10) * 10) / 10;
    }
  }

  const refMs = (options.referenceDate ?? new Date()).getTime();
  const llbCalMs = llbCalParsed?.utcMs ?? parseYyyyMmDdUtcMs(llbCalRawVal);
  const inferredAgeDays =
    llbCalMs !== null && refMs >= llbCalMs ? Math.floor((refMs - llbCalMs) / 86_400_000) : null;
  const effectiveAgeDays =
    options.deviceAgeDays !== undefined && options.deviceAgeDays !== null
      ? options.deviceAgeDays
      : inferredAgeDays;
  const sysfsCycle =
    options.sysfsCycleCount !== undefined &&
    options.sysfsCycleCount !== null &&
    options.sysfsCycleCount >= 0
      ? options.sysfsCycleCount
      : null;

  let cycleCount: number | null = null;
  let cycleCountIsEstimatedRaw = false;
  const samsungUsage = getVal('mSavedBatteryUsage');
  const androidCycle = getVal('Cycle count');
  if (samsungUsage !== null) {
    const usageVal = parseInt(samsungUsage, 10);
    if (!Number.isNaN(usageVal) && usageVal >= 0) {
      const scaled = Math.floor(usageVal / 100);
      if (sysfsCycle !== null && sysfsCycle > 0) {
        const matchesRawBetter =
          usageVal < 100 ||
          (usageVal < 1000 &&
            Math.abs(usageVal - sysfsCycle) <= Math.max(5, sysfsCycle * 0.15) &&
            Math.abs(scaled - sysfsCycle) > Math.max(10, sysfsCycle * 0.3));
        if (matchesRawBetter) {
          cycleCount = sysfsCycle;
          cycleCountIsEstimatedRaw = true;
        } else {
          cycleCount = scaled;
        }
      } else if (usageVal > 0 && usageVal < 100 && effectiveAgeDays !== null && effectiveAgeDays >= 60) {
        // Some S23/S24 and A-series builds report small integer counts directly (e.g. 33, 47)
        // instead of hundredths; avoid collapsing an aged device's cycle count to 0.
        cycleCount = usageVal;
        cycleCountIsEstimatedRaw = true;
      } else {
        cycleCount = scaled;
      }
    }
  } else if (androidCycle !== null) {
    const cVal = parseInt(androidCycle, 10);
    if (!Number.isNaN(cVal) && cVal >= 0) {
      cycleCount = cVal;
    }
  } else if (sysfsCycle !== null) {
    cycleCount = sysfsCycle;
  }

  const voltageRaw = getVal('voltage');
  let voltageMv: number | null = null;
  if (voltageRaw !== null) {
    const vNum = parseInt(voltageRaw, 10);
    if (!Number.isNaN(vNum) && vNum > 0) {
      voltageMv = vNum > 100000 ? Math.round(vNum / 1000) : vNum;
    }
  }

  const ccRaw = getVal('Charge counter');
  let chargeCounterMah: number | null = null;
  if (ccRaw !== null) {
    const ccNum = parseInt(ccRaw, 10);
    if (!Number.isNaN(ccNum) && ccNum > 0) {
      chargeCounterMah = ccNum > 50000 ? Math.round(ccNum / 1000) : ccNum;
    }
  }

  const currentRaw = getVal('current now') ?? getVal('current_now');
  let currentMa: number | null = null;
  if (currentRaw !== null) {
    const cNum = parseInt(currentRaw, 10);
    if (!Number.isNaN(cNum)) {
      currentMa = Math.abs(cNum) > 10000 ? Math.round(cNum / 1000) : cNum;
    }
  }

  const technology = getVal('technology');

  // ONLY read USE_FAKE_BATTERY. Never treat `IcAuthenticationResults: [false]` as an aftermarket
  // battery — stock factory-original Galaxy S23/S23+/S24 Ultra units routinely report `[false]`.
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
    tempCelsius,
    healthPercent,
    healthSource,
    bsohPercent,
    asocPercent,
    healthCode: Number.isNaN(healthCode as number) ? undefined : healthCode,
    cycleCount,
    cycleCountIsEstimatedRaw,
    isCharging,
    chargingSource,
    calibrationDateLabel,
    calibrationDateRaw,
    firstUseDateRaw,
    firstUseDateLabel,
    manufactureDateRaw,
    manufactureDateLabel,
    llbCurrentRaw,
    llbDiffWeeks,
    maxTempHistoryCelsius,
    fakeBatteryFlag,
    voltageMv,
    currentMa,
    chargeCounterMah,
    technology,
  };
}

export function parseImeiFromParcelOutput(raw: string): string | null {
  if (!raw || /Permission Denial|SecurityException|error/i.test(raw)) return null;
  const quotedChunks = [...raw.matchAll(/'([^']+)'/g)].map((m) => m[1]);
  const joined = quotedChunks.join('').replace(/[^0-9]/g, '');
  if (joined.length >= 15) {
    const candidate = joined.slice(0, 15);
    if (validateImeiLuhn(candidate).valid) return candidate;
  }
  const plainMatch = raw.match(/\b(\d{15})\b/);
  if (plainMatch && validateImeiLuhn(plainMatch[1]).valid) {
    return plainMatch[1];
  }
  return null;
}

export function parseSysfsBatteryFallback(raw: string): {
  healthPercent: number | null;
  cycleCount: number | null;
  currentMa: number | null;
  designCapacityMah: number | null;
  batteryTypeCode: string | null;
} {
  let healthPercent: number | null = null;
  let cycleCount: number | null = null;
  let currentMa: number | null = null;
  let designCapacityMah: number | null = null;
  let batteryTypeCode: string | null = null;
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (trimmed.startsWith('ASOC=')) {
      const val = parseInt(trimmed.slice(5).trim(), 10);
      if (!Number.isNaN(val) && val > 0 && val <= 105) {
        healthPercent = Math.min(100, val);
      }
    } else if (trimmed.startsWith('CYCLE=')) {
      const val = parseInt(trimmed.slice(6).trim(), 10);
      if (!Number.isNaN(val) && val >= 0) {
        cycleCount = val;
      }
    } else if (trimmed.startsWith('CURR=')) {
      const val = parseInt(trimmed.slice(5).trim(), 10);
      if (!Number.isNaN(val)) {
        currentMa = Math.abs(val) > 10000 ? Math.round(val / 1000) : val;
      }
    } else if (trimmed.startsWith('DESIGN=')) {
      const val = parseInt(trimmed.slice(7).trim(), 10);
      if (!Number.isNaN(val) && val > 500) {
        designCapacityMah = val > 20000 ? Math.round(val / 1000) : val;
      }
    } else if (trimmed.startsWith('BTYPE=')) {
      const val = trimmed.slice(6).trim();
      if (val.length >= 2 && val.length <= 40 && !/permission denied/i.test(val)) {
        batteryTypeCode = val;
      }
    }
  }
  return { healthPercent, cycleCount, currentMa, designCapacityMah, batteryTypeCode };
}

/**
 * Parses `sys.boot.reason`, `settings get global boot_count`, and filtered `dumpsys dropbox`
 * crash/reboot lines into a structured stability summary (root-free).
 */
export function parseStabilityDiagnostics(params: {
  rawBootReason: string;
  rawBootCount: string;
  rawDropbox: string;
  referenceDate?: Date;
}): DeviceStability {
  const bootReasonClean = (params.rawBootReason || '').trim() || null;
  const kernelPanicInBootReason = Boolean(
    bootReasonClean && /kernel_panic|watchdog|tz_err|modem_err|panic|ramdump/i.test(bootReasonClean)
  );

  const bootCountParsed = parseInt((params.rawBootCount || '').trim(), 10);
  const bootCount =
    !Number.isNaN(bootCountParsed) && bootCountParsed >= 0 ? bootCountParsed : null;

  const refMs = (params.referenceDate ?? new Date()).getTime();
  const sevenDaysMs = 7 * 86_400_000;
  let dropboxLastKmsgCount = 0;
  let dropboxRecent7dCrashCount = 0;
  let dropboxTombstoneCount = 0;
  let dropboxRestartCount = 0;
  let dropboxWatchdogCount = 0;
  const recentCrashSamples: string[] = [];

  const dropboxLines = (params.rawDropbox || '')
    .replace(/\r/g, '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const dropboxReadOk = !/Permission Denial|SecurityException/i.test(params.rawDropbox || '');

  for (const line of dropboxLines) {
    const isLastKmsg = /SYSTEM_LAST_KMSG/i.test(line);
    const isTombstone = /SYSTEM_TOMBSTONE/i.test(line);
    const isRestart = /SYSTEM_RESTART|system_server_crash/i.test(line);
    const isWatchdog = /watchdog/i.test(line);
    if (!isLastKmsg && !isTombstone && !isRestart && !isWatchdog) continue;

    if (isLastKmsg) dropboxLastKmsgCount++;
    if (isTombstone) dropboxTombstoneCount++;
    if (isRestart) dropboxRestartCount++;
    if (isWatchdog) dropboxWatchdogCount++;

    const tsMatch = line.match(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}:\d{2})/);
    let isRecent = false;
    if (tsMatch) {
      const parsedMs = Date.parse(`${tsMatch[1]}T${tsMatch[2]}Z`);
      if (!Number.isNaN(parsedMs) && refMs - parsedMs <= sevenDaysMs && parsedMs <= refMs + 86_400_000) {
        isRecent = true;
      }
    }
    if (isRecent && (isLastKmsg || isWatchdog || isRestart)) {
      dropboxRecent7dCrashCount++;
    }
    if (recentCrashSamples.length < 5) {
      recentCrashSamples.push(line.slice(0, 96));
    }
  }

  return {
    bootReason: bootReasonClean,
    bootCount,
    kernelPanicInBootReason,
    dropboxLastKmsgCount,
    dropboxRecent7dCrashCount,
    dropboxTombstoneCount,
    dropboxRestartCount,
    dropboxWatchdogCount,
    dropboxReadOk,
    recentCrashSamples,
  };
}

export function parseDfDataOutput(raw: string): {
  marketingCapacityGb: number;
  totalUsableGb: number;
  usedGb: number;
  freeGb: number;
  usedPercent: number;
  readFailed?: boolean;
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
        // df -k reports 1024-byte blocks (KiB); convert to GiB accurately (1024 * 1024 = 1,048,576)
        const totalUsableGb = Math.round((totalKb / 1_048_576) * 10) / 10;
        const usedGb = Math.round((usedKb / 1_048_576) * 10) / 10;
        const freeGb = Math.max(0, Math.round((availKb / 1_048_576) * 10) / 10);
        const usedPercent = Math.min(100, Math.max(1, Math.round((usedKb / totalKb) * 100)));
        const marketingCapacityGb = inferMarketingStorageGb(totalUsableGb);
        return {
          marketingCapacityGb,
          totalUsableGb,
          usedGb,
          freeGb,
          usedPercent,
          readFailed: false,
        };
      }
    }
  }

  return {
    marketingCapacityGb: 0,
    totalUsableGb: 0,
    usedGb: 0,
    freeGb: 0,
    usedPercent: 0,
    readFailed: true,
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
  const expectedMaxWidthPx = spec?.maxWidthPx ?? null;
  const hasUnderDisplayFpExpected = spec?.underDisplayFp ?? false;

  let resolution = 'Bilinmiyor';
  let reportedMaxWidthPx: number | null = null;
  const resMatch =
    rawDisplay.match(/real\s+(\d{3,4})\s*x\s*(\d{3,4})/i) ||
    rawDisplay.match(/Physical size:\s*(\d{3,4})x(\d{3,4})/i) ||
    rawDisplay.match(/width=(\d{3,4}),\s*height=(\d{3,4})/i);
  if (resMatch) {
    resolution = `${resMatch[1]} × ${resMatch[2]} px`;
    const wVal = Math.min(parseInt(resMatch[1], 10), parseInt(resMatch[2], 10));
    if (!Number.isNaN(wVal) && wVal >= 480) reportedMaxWidthPx = wVal;
  }

  // Scan all supported display modes to catch native QHD+ width (1440p) even if phone is set to FHD+ mode!
  const modeSizeMatches = [
    ...rawDisplay.matchAll(/width=(\d{3,4}),\s*height=(\d{3,4})/gi),
    ...rawDisplay.matchAll(/real\s+(\d{3,4})\s*x\s*(\d{3,4})/gi),
    ...rawDisplay.matchAll(/Physical size:\s*(\d{3,4})x(\d{3,4})/gi),
  ];
  for (const m of modeSizeMatches) {
    const a = parseInt(m[1], 10);
    const b = parseInt(m[2], 10);
    const shortSide = Math.min(a, b);
    if (!Number.isNaN(shortSide) && shortSide >= 480 && shortSide <= 2500) {
      if (reportedMaxWidthPx === null || shortSide > reportedMaxWidthPx) {
        reportedMaxWidthPx = shortSide;
      }
    }
  }

  const resolutionDowngradeSuspected =
    expectedMaxWidthPx !== null &&
    expectedMaxWidthPx >= 1440 &&
    reportedMaxWidthPx !== null &&
    reportedMaxWidthPx <= 1120;

  let densityDpi: number | null = null;
  const dpiMatch =
    rawDisplay.match(/density\s+(\d{3})\b/i) ||
    rawDisplay.match(/Physical density:\s*(\d{3})\b/i);
  if (dpiMatch) {
    densityDpi = parseInt(dpiMatch[1], 10);
  }

  const fpsMatches = [
    // Word-boundary guard: `maxRefreshRate=` / `minRefreshRate=` are app frame-rate POLICY limits
    // (e.g. 120 on a 60 Hz panel), not what the panel supports. Only mode fps / refreshRate count.
    ...rawDisplay.matchAll(/(?<![A-Za-z])(?:fps|refreshRate|vsyncRate)=([0-9]+(?:\.[0-9]+)?)/g),
  ];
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

  if (hzMismatch || resolutionDowngradeSuspected || fpUidMatched === false || fpCalibrationOk === false) {
    screenVerdict = 'suspicious';
    screenVerdictLabel = 'Yan Sanayi / Müdahaleli Ekran Şüphesi';
  } else if (fpUidMatched === true && fpCalibrationOk === true) {
    screenVerdict = 'original_likely';
    screenVerdictLabel = 'Donanım İmzası & FOD Eşleşmesi Orijinal';
  } else if (
    expectedMaxHz !== null &&
    expectedMaxHz >= 90 &&
    reportedMaxHz !== null &&
    reportedMaxHz >= expectedMaxHz
  ) {
    // Only 90Hz/120Hz panels provide high-Hz originality signal; 60Hz==60Hz cannot prove originality!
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
    expectedMaxWidthPx,
    reportedMaxWidthPx,
    resolutionDowngradeSuspected,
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

/**
 * `dumpsys device_policy` prints the owner on the lines BELOW the header:
 *   Device Owner:
 *     admin=ComponentInfo{com.mdm.agent/com.mdm.agent.AdminReceiver}
 *     name=...
 *     package=com.mdm.agent
 * Some builds print it inline (`Device Owner: admin=...` / `mDeviceOwner=...`).
 */
export function parseDeviceOwnerDetected(raw: string): boolean {
  if (!raw || !/device\s*owner/i.test(raw)) return false;
  const lines = raw.replace(/\r/g, '').split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (!/device\s*owner/i.test(lines[i])) continue;
    const block = lines.slice(i, i + 5).join('\n');
    if (/(admin=ComponentInfo\{[^}\s]+\}|package=[A-Za-z][\w.]+)/i.test(block)) return true;
    const inline = lines[i].match(/(?:Device Owner:|mDeviceOwner=)\s*(\S+)/i);
    if (inline && !/^(null|none|-|\{\})$/i.test(inline[1]) && /[a-z]\w*\.[a-z]/i.test(inline[1])) {
      return true;
    }
  }
  return false;
}

// ---------------------------------------------------------------------------------------------
// Static data cache, IMEI lookup, accounts (FRP), SIM/network, Bluetooth, Wi-Fi antenna test
// ---------------------------------------------------------------------------------------------

const STATIC_TTL_MS = 60_000;

interface StaticDeviceData {
  serial: string;
  readAtMs: number;
  rawDf: string;
  rawRootAndSelinux: string;
  rawDisplay: string;
  rawTouchVendor: string;
  rawFingerprint: string;
  rawCameras: string;
  rawSensors: string;
  rawStability: string;
  rawUsbSpeedAndMoisture: string;
  rawSurfaceFlingerAndInput: string;
  rawPrivacyAudit: string;
  imei1: string | null;
  imei2: string | null;
}

let staticCache: StaticDeviceData | null = null;

/**
 * `service call iphonesubinfo` transaction numbers differ between Android releases, so several
 * known variants are tried; only Luhn-valid 15-digit results are accepted.
 */
const IMEI1_CALL_VARIANTS = ['1', '4 i32 0 s16 com.android.shell', '2 s16 com.android.shell'];
const IMEI2_CALL_VARIANTS = ['4 i32 1 s16 com.android.shell', '3 i32 1', '5 i32 1 s16 com.android.shell'];

async function readImeiCandidates(serial: string, variants: string[], exclude?: string | null) {
  for (const v of variants) {
    const out = await runAdbSafe(['-s', serial, 'shell', `service call iphonesubinfo ${v} 2>/dev/null || true`], '', 2500);
    const imei = parseImeiFromParcelOutput(out);
    if (imei && imei !== exclude) return imei;
  }
  return null;
}

async function readStaticDeviceData(serial: string): Promise<StaticDeviceData> {
  const [
    rawDf,
    rawRootAndSelinux,
    rawDisplay,
    rawTouchVendor,
    rawFingerprint,
    rawCameras,
    rawSensors,
    rawSlots,
    rawStability,
    rawUsbSpeedAndMoisture,
    rawSurfaceFlingerAndInput,
    rawPrivacyAudit,
  ] = await Promise.all([
    runAdbSafe(['-s', serial, 'shell', 'df', '-k', '/data']),
    runAdbSafe(
      [
        '-s',
        serial,
        'shell',
        'echo "SU=$(which su 2>/dev/null || true)"; echo "SELINUX=$(getenforce 2>/dev/null || true)"; echo "MAGISK=$(pm list packages com.topjohnwu.magisk 2>/dev/null || true)"',
      ],
      ''
    ),
    runAdbSafe([
      '-s',
      serial,
      'shell',
      'wm size 2>/dev/null; wm density 2>/dev/null; dumpsys display 2>/dev/null | grep -iE "DisplayDeviceInfo|mBaseDisplayInfo|DisplayInfo|supportedModes|modes \\[\\{|real [0-9]+ x [0-9]+|density [0-9]+|fps=|refreshRate=|vsyncRate=" | head -n 80 || true',
    ]),
    runAdbSafe(['-s', serial, 'shell', 'cat /sys/class/sec/tsp/vendor 2>/dev/null || true']),
    runAdbSafe(['-s', serial, 'shell', 'dumpsys fingerprint 2>/dev/null | head -n 60 || true']),
    runAdbSafe([
      '-s',
      serial,
      'shell',
      'dumpsys media.camera 2>/dev/null | grep -i "Number of camera devices" | head -n 5 || true',
    ]),
    runAdbSafe([
      '-s',
      serial,
      'shell',
      'dumpsys sensorservice 2>/dev/null | grep -iE "Total [0-9]+ h/w sensors|proximity|light|gyroscope|pressure|barometer" | head -n 120 || true',
    ]),
    runAdbSafe(['-s', serial, 'shell', 'getprop ro.multisim.simslotcount'], '', 3000),
    runAdbSafe([
      '-s',
      serial,
      'shell',
      'echo "BOOT_REASON=$(getprop sys.boot.reason 2>/dev/null || getprop ro.boot.bootreason 2>/dev/null || true)"; echo "BOOT_COUNT=$(settings get global boot_count 2>/dev/null || true)"; echo "DROPBOX_START"; dumpsys dropbox 2>/dev/null | grep -E "SYSTEM_LAST_KMSG|SYSTEM_TOMBSTONE|SYSTEM_RESTART|system_server_crash|watchdog" | tail -n 60 || true',
    ]),
    runAdbSafe([
      '-s',
      serial,
      'shell',
      'echo "UDC_START"; cat /sys/class/udc/*/current_speed 2>/dev/null || true; echo "USB_START"; dumpsys usb 2>/dev/null | grep -iE "contaminant|isWaterDetected" | head -n 30 || true; echo "WATERLOG_START"; logcat -d -t 400 2>/dev/null | grep -iE "SUPPORT_WATER_PROTECTION_POPUP|WaterProtectionAlertDialog|mBatteryWaterConnector|isWaterDetected" | tail -n 20 || true',
    ]),
    runAdbSafe([
      '-s',
      serial,
      'shell',
      'echo "SF_START"; dumpsys SurfaceFlinger 2>/dev/null | grep -iE "GLES:|OpenGL" | head -n 5 || true; echo "GETEVENT_LP_START"; getevent -lp 2>/dev/null || true',
    ]),
    runAdbSafe([
      '-s',
      serial,
      'shell',
      'echo "ACC=$(settings get secure enabled_accessibility_services 2>/dev/null || true)"; echo "NOTIF=$(settings get secure enabled_notification_listeners 2>/dev/null || true)"; echo "VPN=$(settings get global always_on_vpn_app 2>/dev/null || true)"; echo "ADBWIFI=$(settings get global adb_wifi_enabled 2>/dev/null || true)"; echo "FMM_UNLOCK=$(settings get secure fmm_unlock_recovery 2>/dev/null || true)"; echo "FMM_COMM=$(settings get secure fmm_community_finding 2>/dev/null || true)"; echo "USERS_START"; pm list users 2>/dev/null || true; echo "PKGS_START"; pm list packages -3 -i 2>/dev/null || true; echo "ADMIN_START"; dumpsys device_policy 2>/dev/null | grep -i "ComponentInfo{" | head -n 40 || true',
    ]),
  ]);

  const imei1 = await readImeiCandidates(serial, IMEI1_CALL_VARIANTS);
  const slotCount = parseInt(rawSlots.trim(), 10);
  const imei2 =
    imei1 && (Number.isNaN(slotCount) || slotCount >= 2)
      ? await readImeiCandidates(serial, IMEI2_CALL_VARIANTS, imei1)
      : null;

  return {
    serial,
    readAtMs: Date.now(),
    rawDf,
    rawRootAndSelinux,
    rawDisplay,
    rawTouchVendor,
    rawFingerprint,
    rawCameras,
    rawSensors,
    rawStability,
    rawUsbSpeedAndMoisture,
    rawSurfaceFlingerAndInput,
    rawPrivacyAudit,
    imei1,
    imei2,
  };
}

/**
 * Parses `dumpsys content` "Accounts: N" block. Only account TYPES are kept; names (e-mail
 * addresses) are discarded here and never leave this function.
 */
export function parseSyncAccounts(raw: string): DeviceAccounts | null {
  const header = raw.match(/^\s*Accounts:\s*(\d+)\s*$/m);
  if (!header) return null;
  const declared = parseInt(header[1], 10);
  const afterHeader = raw.slice((header.index ?? 0) + header[0].length).split('\n');
  const types: string[] = [];
  for (const line of afterHeader) {
    const m = line.match(/^\s*Account\s+.+\s+u\d+\s+(\S+)\s*$/);
    if (m) {
      types.push(m[1]);
      if (types.length >= declared) break;
    }
  }
  return {
    readOk: true,
    totalAccountCount: Number.isNaN(declared) ? types.length : declared,
    googleAccountCount: types.filter((t) => t === 'com.google').length,
    samsungAccountCount: types.filter((t) => t === 'com.osp.app.signin').length,
  };
}

export interface WifiAntennaTestResult {
  testedAtIso: string;
  networksFound: number;
  saw5Ghz: boolean;
  saw24Ghz: boolean;
  strongestRssi: number | null;
  restoredDisabled: boolean;
}

export function parseWifiScanResults(raw: string): WifiAntennaTestResult | null {
  if (!/BSSID/i.test(raw) && !/No scan results/i.test(raw)) return null;
  let networksFound = 0;
  let saw5Ghz = false;
  let saw24Ghz = false;
  let strongestRssi: number | null = null;
  for (const line of raw.split('\n')) {
    const m = line.trim().match(/^([0-9a-f]{2}(?::[0-9a-f]{2}){5})\s+(\d{4})\s+(-?\d+)/i);
    if (!m) continue;
    networksFound++;
    const freq = parseInt(m[2], 10);
    const rssi = parseInt(m[3], 10);
    if (freq >= 4900) saw5Ghz = true;
    else if (freq >= 2400 && freq < 2500) saw24Ghz = true;
    if (strongestRssi === null || rssi > strongestRssi) strongestRssi = rssi;
  }
  return {
    testedAtIso: new Date().toISOString(),
    networksFound,
    saw5Ghz,
    saw24Ghz,
    strongestRssi,
    restoredDisabled: /STATUS=.*disabled/i.test(raw),
  };
}

const wifiTestBySerial = new Map<string, WifiAntennaTestResult>();
const wifiTestInFlight = new Set<string>();

/**
 * Turns Wi-Fi on only if it was off, scans, then puts it back exactly as it was.
 * Android 11+ (`cmd wifi`); older phones simply skip this test.
 */
async function runWifiAntennaTest(serial: string): Promise<WifiAntennaTestResult | null> {
  // Scan results are not always ready after the first scan: retry up to 3 times.
  const script =
    'S=$(cmd wifi status 2>/dev/null | head -n1); echo "STATUS=$S"; W=0; ' +
    'case "$S" in *disabled*) cmd wifi set-wifi-enabled enabled >/dev/null 2>&1; W=1; sleep 4;; esac; ' +
    'i=0; R=""; while [ $i -lt 3 ]; do cmd wifi start-scan >/dev/null 2>&1; sleep 5; ' +
    'R=$(cmd wifi list-scan-results 2>/dev/null); ' +
    'N=$(echo "$R" | grep -cE "^ *[0-9a-fA-F][0-9a-fA-F]:"); [ "$N" -gt 0 ] && break; i=$((i+1)); done; ' +
    'echo "$R"; ' +
    'if [ "$W" = 1 ]; then cmd wifi set-wifi-enabled disabled >/dev/null 2>&1; fi; true';
  const out = await runAdbSafe(['-s', serial, 'shell', script], '', 40000);
  if (!/STATUS=\S/.test(out)) return null;
  return parseWifiScanResults(out);
}

function scheduleWifiAntennaTest(serial: string): void {
  if (wifiTestBySerial.has(serial) || wifiTestInFlight.has(serial)) return;
  wifiTestInFlight.add(serial);
  runWifiAntennaTest(serial)
    .then((res) => {
      if (res) {
        wifiTestBySerial.set(serial, res);
        cachedAtMs = 0; // force the next poll to rebuild the report with the result
      }
    })
    .catch(() => {})
    .finally(() => wifiTestInFlight.delete(serial));
}

export function buildConnectivity(params: {
  props: Record<string, string>;
  rawTelephony: string;
  rawBluetooth: string;
  wifiTest: WifiAntennaTestResult | null;
  batteryLevel: number;
  usbPowered: boolean;
  currentMa: number | null;
  supportsUsb3Expected?: boolean;
  usbConnectionSpeed?: UsbConnectionSpeed;
  usbSpeedRaw?: string | null;
  usbSpeedSource?: string | null;
  usbMoistureDetected?: boolean;
  usbMoistureLogCount?: number;
}): DeviceConnectivity {
  const {
    props,
    rawTelephony,
    rawBluetooth,
    wifiTest,
    batteryLevel,
    usbPowered,
    currentMa,
    supportsUsb3Expected,
    usbConnectionSpeed,
    usbSpeedRaw,
    usbSpeedSource,
    usbMoistureDetected,
    usbMoistureLogCount,
  } = params;

  const slotRaw = parseInt(props['ro.multisim.simslotcount'] || props['ro.vendor.multisim.simslotcount'] || '', 10);
  const simStates = (props['gsm.sim.state'] || props['vendor.gsm.sim.state'] || '')
    .split(',')
    .map((x) => x.trim().toUpperCase())
    .filter(Boolean);
  const simInserted = simStates.length
    ? simStates.some((x) => x === 'LOADED' || x === 'READY' || x.includes('PIN') || x.includes('PUK') || x === 'NETWORK_LOCKED')
    : null;
  const simLocked = simStates.some((x) => x.includes('PIN') || x.includes('PUK') || x === 'NETWORK_LOCKED');
  const simNetworkLocked = simStates.some((x) => x === 'NETWORK_LOCKED');

  const voiceMatch = rawTelephony.match(/mVoiceRegState=\d+\((\w+)\)/);
  const dataMatch = rawTelephony.match(/mDataRegState=\d+\((\w+)\)/);
  const sigLine = rawTelephony.split('\n').find((l) => l.includes('mSignalStrength=')) || '';
  const levelMatch = sigLine.match(/\blevel=(\d)/);
  const ratMatch = rawTelephony.match(/getRilVoiceRadioTechnology=\d+\((\w+)\)/);

  const btEnabled = rawBluetooth.match(/enabled:\s*(true|false)/i);
  const btState = rawBluetooth.match(/state:\s*(\w+)/i);

  let chargingPortOk: boolean | null = null;
  if (usbPowered && currentMa !== null && batteryLevel < 100) {
    chargingPortOk = currentMa > 0;
  }

  return {
    simSlotCount: Number.isNaN(slotRaw) ? null : slotRaw,
    simState: simStates.join(', ') || null,
    simInserted,
    simLocked,
    simNetworkLocked,
    voiceServiceState: voiceMatch ? voiceMatch[1] : null,
    dataServiceState: dataMatch ? dataMatch[1] : null,
    signalLevel: levelMatch ? parseInt(levelMatch[1], 10) : null,
    networkType: ratMatch ? ratMatch[1] : null,
    bluetoothEnabled: btEnabled ? btEnabled[1].toLowerCase() === 'true' : null,
    bluetoothState: btState ? btState[1].toUpperCase() : null,
    wifiNetworksFound: wifiTest ? wifiTest.networksFound : null,
    wifiSaw5Ghz: wifiTest ? wifiTest.saw5Ghz : null,
    wifiStrongestRssi: wifiTest ? wifiTest.strongestRssi : null,
    chargingPortOk,
    chargingCurrentMa: usbPowered ? currentMa : null,
    supportsUsb3Expected,
    usbConnectionSpeed,
    usbSpeedRaw: usbSpeedRaw ?? null,
    usbSpeedSource: usbSpeedSource ?? null,
    usbMoistureDetected,
    usbMoistureLogCount,
  };
}

// ---------------------------------------------------------------- hardware key attestation

/** Fresh random challenge per phone per app session: an old/replayed chain can never match. */
const attestChallengeBySerial = new Map<string, string>();
function attestChallengeFor(serial: string): string {
  let c = attestChallengeBySerial.get(serial);
  if (!c) {
    c = crypto.randomBytes(16).toString('hex');
    attestChallengeBySerial.set(serial, c);
  }
  return c;
}

const attestationCache = new Map<string, HardwareAttestationResult>();

/** Verifies the APK's attestation chain (memoised) and returns it for the report. */
function resolveHardwareAttestation(
  serial: string,
  tele: CompanionApkTelemetry | null
): HardwareAttestationResult | null {
  if (!tele || !tele.attestationChain || tele.attestationChain.length === 0) return null;
  const expected = attestChallengeFor(serial);
  // A chain made for an earlier SamCheck session (app restarted) is simply stale, not tampering:
  // wait for the APK to answer this session's challenge instead of raising a false alarm.
  if (tele.attestationChallenge && tele.attestationChallenge.toLowerCase() !== expected) return null;
  const key = `${serial}:${tele.attestationChain[0].slice(-64)}`;
  const cached = attestationCache.get(key);
  if (cached && (cached.revocationChecked || cached.status !== 'verified')) return cached;
  prefetchRevocationList();
  const res = verifyAttestationChain(tele.attestationChain, expected);
  attestationCache.set(key, res);
  return res;
}

function withAttestation(
  report: DeviceInspectionReport,
  att: HardwareAttestationResult | null
): DeviceInspectionReport {
  if (!att || report.security.hardwareAttestation === att) return report;
  return { ...report, security: { ...report.security, hardwareAttestation: att } };
}

/** One stable report number per connected phone for the whole app session (PDF no. must not change). */
const reportIdBySerial = new Map<string, string>();
function stableReportId(adbSerial: string, serialNumber: string): string {
  let id = reportIdBySerial.get(adbSerial);
  if (!id) {
    id = `SAM-${serialNumber.slice(-6).toUpperCase()}-${Date.now().toString().slice(-4)}`;
    reportIdBySerial.set(adbSerial, id);
  }
  return id;
}

let cachedReportSerial: string | null = null;
let cachedReport: DeviceInspectionReport | null = null;
let cachedCompanionInstalled = false;
let cachedAtMs = 0;
let activeSerialForTests: string | null = null;
let tunnelEstablishedSerial: string | null = null;
const initializedSessionSerials = new Set<string>();
let activePollPromise: Promise<AdbPollState> | null = null;

export function parseAdbDevicesList(raw: string): ConnectedAdbDevice[] {
  const devices: ConnectedAdbDevice[] = [];
  const lines = raw
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('List of devices') && !l.startsWith('*'));

  for (const line of lines) {
    const parts = line.split(/\s+/);
    if (parts.length < 2) continue;
    const serial = parts[0];
    const state = parts[1];
    const modelMatch = line.match(/model:([^\s]+)/i);
    devices.push({
      serial,
      state,
      modelHint: modelMatch ? modelMatch[1].replace(/_/g, ' ') : undefined,
    });
  }
  return devices;
}

export function selectTargetAdbDevice(
  devices: ConnectedAdbDevice[],
  preferredSerial?: string
): ConnectedAdbDevice | null {
  if (devices.length === 0) return null;
  if (preferredSerial) {
    const exact = devices.find((d) => d.serial === preferredSerial);
    if (exact) return exact;
  }
  // Prefer ready physical USB devices (non-emulator) over offline/unauthorized/emulators
  const readyPhysical = devices.find(
    (d) => d.state === 'device' && !d.serial.startsWith('emulator-')
  );
  if (readyPhysical) return readyPhysical;

  const anyReady = devices.find((d) => d.state === 'device');
  if (anyReady) return anyReady;

  const anyUnauthorized = devices.find((d) => d.state === 'unauthorized');
  if (anyUnauthorized) return anyUnauthorized;

  return devices[0];
}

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
export const TELEMETRY_KEEP_MS = 2 * 60 * 60 * 1000;

/** True when the telemetry file was written by the APK for this serial within the last 2 hours. */
export function isRecentTelemetryOfDevice(raw: string, serial: string, nowMs: number): boolean {
  const text = (raw || '').trim();
  if (!text.startsWith('{')) return false;
  try {
    const p = JSON.parse(text) as { deviceSerial?: unknown; updatedAtMs?: unknown };
    const ts = Number(p.updatedAtMs);
    return (
      p.deviceSerial === serial &&
      Number.isFinite(ts) &&
      ts <= nowMs + 5 * 60 * 1000 &&
      nowMs - ts <= TELEMETRY_KEEP_MS
    );
  } catch {
    return false;
  }
}

async function pullLatestTelemetryFromDevice(serial: string): Promise<CompanionApkTelemetry | null> {
  const existing = getLatestApkTelemetry(serial);
  if (existing && Date.now() - existing.updatedAtMs < 3500) {
    return existing;
  }
  const rawFile = await runAdbSafe(
    ['-s', serial, 'shell', `cat ${TELEMETRY_DEVICE_PATH} 2>/dev/null || true`],
    '',
    3500
  );
  if (rawFile && rawFile.trim().startsWith('{')) {
    ingestApkTelemetryPayload(rawFile.trim(), serial);
  }
  return getLatestApkTelemetry(serial);
}

export const AUTO_BLOCKER_INSTALL_MESSAGE =
  'Telefonda "Otomatik Engelleyici" (Auto Blocker) veya USB kurulum kısıtlaması açık olduğu için SamCheck test uygulaması kurulamadı. Telefonda Ayarlar > Güvenlik ve gizlilik > Otomatik Engelleyici menüsünden geçici olarak kapatıp tekrar deneyin.';

/**
 * Translates raw `adb install` failure strings into plain Turkish guidance,
 * specifically catching One UI 6+ Auto Blocker and USB installation blocks.
 */
export function formatCompanionInstallError(rawError: string): string {
  const text = (rawError || '').trim();
  if (
    /INSTALL_FAILED_VERIFICATION_FAILURE|INSTALL_FAILED_USER_RESTRICTED|INSTALL_CANCELED_BY_USER|INSTALL_FAILED_BLOCKED_CROSS_DOWN|INSTALL_FAILED_ABORTED|Auto\s*Blocker|blocked by.*policy|USB\s*install.*blocked|SecurityException/i.test(
      text
    )
  ) {
    return AUTO_BLOCKER_INSTALL_MESSAGE;
  }
  return text ? `Test uygulaması telefona kurulamadı: ${text}` : 'Test uygulaması telefona kurulamadı.';
}

async function installCompanionApkRobust(serial: string, apkPath: string): Promise<void> {
  try {
    await runAdb(['-s', serial, 'install', '-r', '-g', apkPath], 25000);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    const stderr = String((err as { stderr?: unknown })?.stderr || '');
    const combined = `${msg} ${stderr}`;
    if (
      combined.includes('INSTALL_FAILED_UPDATE_INCOMPATIBLE') ||
      combined.includes('INSTALL_FAILED_VERSION_DOWNGRADE') ||
      combined.includes('signatures do not match')
    ) {
      await runAdbSafe(['-s', serial, 'uninstall', COMPANION_PACKAGE], '', 10000);
      try {
        await runAdb(['-s', serial, 'install', '-g', apkPath], 25000);
      } catch (retryErr: unknown) {
        const retryMsg = retryErr instanceof Error ? retryErr.message : String(retryErr);
        const retryStderr = String((retryErr as { stderr?: unknown })?.stderr || '');
        throw new Error(formatCompanionInstallError(`${retryMsg} ${retryStderr}`));
      }
    } else {
      throw new Error(formatCompanionInstallError(combined));
    }
  }
}

async function ensureCompanionInstalledAndTunnelled(serial: string): Promise<void> {
  const port = await ensureApkTelemetryServer();
  await runAdb(['-s', serial, 'reverse', `tcp:${port}`, `tcp:${port}`], 4000);
  tunnelEstablishedSerial = serial;

  const installedVer = await getInstalledCompanionVersion(serial);
  if (installedVer < COMPANION_REQUIRED_VERSION) {
    const apkPath = resolveCompanionApkPath();
    if (!fs.existsSync(apkPath)) {
      throw new Error(`SamCheck APK dosyası bulunamadı: ${apkPath}`);
    }
    await installCompanionApkRobust(serial, apkPath);
    cachedCompanionInstalled = true;
  } else {
    await runAdb([
      '-s',
      serial,
      'shell',
      `pm grant ${COMPANION_PACKAGE} android.permission.RECORD_AUDIO 2>/dev/null; pm grant ${COMPANION_PACKAGE} android.permission.CAMERA 2>/dev/null; pm grant ${COMPANION_PACKAGE} android.permission.ACCESS_FINE_LOCATION 2>/dev/null; pm grant ${COMPANION_PACKAGE} android.permission.ACCESS_COARSE_LOCATION 2>/dev/null; pm grant ${COMPANION_PACKAGE} android.permission.READ_PHONE_STATE 2>/dev/null || true`,
    ]).catch(() => {});
    cachedCompanionInstalled = true;
  }
}

export async function pollConnectedSamsungDevice(
  forceRefresh = false,
  preferredSerial?: string
): Promise<AdbPollState> {
  if (!forceRefresh && activePollPromise) {
    return activePollPromise;
  }
  const run = pollConnectedSamsungDeviceInternal(forceRefresh, preferredSerial);
  activePollPromise = run;
  try {
    return await run;
  } finally {
    if (activePollPromise === run) {
      activePollPromise = null;
    }
  }
}

async function pollConnectedSamsungDeviceInternal(
  forceRefresh = false,
  preferredSerial?: string
): Promise<AdbPollState> {
  let devicesOut: string;
  try {
    // Allow up to 10s on first run (Windows Defender scans adb.exe when daemon starts for the first time)
    devicesOut = await runAdb(['devices', '-l'], 10000);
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

  const availableDevices = parseAdbDevicesList(devicesOut);

  if (availableDevices.length === 0) {
    cachedReportSerial = null;
    cachedReport = null;
    cachedCompanionInstalled = false;
    activeSerialForTests = null;
    tunnelEstablishedSerial = null;
    setActiveTelemetrySerial(null);
    resetApkTelemetry();
    stopKernelInputSession(true);
    return { status: 'disconnected', availableDevices: [] };
  }

  const target = selectTargetAdbDevice(availableDevices, preferredSerial);
  if (!target) {
    return { status: 'disconnected', availableDevices };
  }

  const adbSerial = target.serial;
  const state = target.state;

  if (state === 'unauthorized') {
    cachedReportSerial = null;
    cachedReport = null;
    activeSerialForTests = null;
    tunnelEstablishedSerial = null;
    setActiveTelemetrySerial(null);
    return {
      status: 'unauthorized',
      adbSerial,
      availableDevices,
    };
  }

  if (state === 'offline' || state === 'connecting') {
    return {
      status: 'connecting',
      adbSerial,
      availableDevices,
    };
  }

  if (state !== 'device') {
    return {
      status: 'disconnected',
      availableDevices,
    };
  }

  // Device switch isolation: clear stale telemetry when switching to a different serial
  if (activeSerialForTests !== adbSerial) {
    activeSerialForTests = adbSerial;
    setActiveTelemetrySerial(adbSerial);
    stopKernelInputSession(true);
    tunnelEstablishedSerial = null;
    cachedReportSerial = null;
    cachedReport = null;
    cachedCompanionInstalled = false;
  }

  // First time seeing this phone in this session: results of THIS phone from the last 2 hours are
  // kept (SamCheck was restarted mid-inspection); anything older or from another serial is a
  // leftover from an earlier day / seller and is deleted.
  if (!initializedSessionSerials.has(adbSerial)) {
    initializedSessionSerials.add(adbSerial);
    resetApkTelemetry();
    const leftover = await runAdbSafe(
      ['-s', adbSerial, 'shell', `cat ${TELEMETRY_DEVICE_PATH} 2>/dev/null || true`],
      '',
      3500
    );
    if (isRecentTelemetryOfDevice(leftover, adbSerial, Date.now())) {
      ingestApkTelemetryPayload(leftover.trim(), adbSerial);
    } else {
      await runAdbSafe(['-s', adbSerial, 'shell', `rm -f ${TELEMETRY_DEVICE_PATH} || true`], '', 3000);
    }
  }

  // Establish USB reverse tunnel once per connected serial (not on every 1.5s poll!)
  if (tunnelEstablishedSerial !== adbSerial) {
    tunnelEstablishedSerial = adbSerial;
    ensureApkTelemetryServer()
      .then((port) => runAdb(['-s', adbSerial, 'reverse', `tcp:${port}`, `tcp:${port}`], 3000))
      .catch(() => {
        tunnelEstablishedSerial = null;
      });
  }

  const nowMs = Date.now();
  if (
    !forceRefresh &&
    cachedReport &&
    cachedReportSerial === adbSerial &&
    nowMs - cachedAtMs < 12000
  ) {
    const apkTelemetry = await pullLatestTelemetryFromDevice(adbSerial);
    cachedReport = withAttestation(cachedReport, resolveHardwareAttestation(adbSerial, apkTelemetry));
    return {
      status: 'connected',
      adbSerial,
      availableDevices,
      report: cachedReport,
      companionInstalled: cachedCompanionInstalled,
      apkTelemetry,
    };
  }

  try {
    // Values that never change while the phone is plugged in are read once (or on manual refresh)
    // instead of every 6 seconds: far fewer adb processes, less load on phone and PC.
    const staticStale =
      forceRefresh ||
      !staticCache ||
      staticCache.serial !== adbSerial ||
      nowMs - staticCache.readAtMs > STATIC_TTL_MS;
    if (staticStale) {
      staticCache = await readStaticDeviceData(adbSerial);
    }
    const st = staticCache as StaticDeviceData;
    const {
      rawDf,
      rawRootAndSelinux,
      rawDisplay,
      rawTouchVendor,
      rawFingerprint,
      rawCameras,
      rawSensors,
      rawStability,
      rawUsbSpeedAndMoisture,
      rawSurfaceFlingerAndInput,
      rawPrivacyAudit,
      imei1: staticImei1,
      imei2: staticImei2,
    } = st;

    const [
      rawProps,
      rawBattery,
      batchedDynamicOut,
      installedVersion,
      apkTelemetry,
    ] = await Promise.all([
      runAdb(['-s', adbSerial, 'shell', 'getprop']),
      runAdb(['-s', adbSerial, 'shell', 'dumpsys', 'battery']),
      runAdbSafe(
        [
          '-s',
          adbSerial,
          'shell',
          [
            'echo "ASOC=$(cat /sys/class/power_supply/battery/fg_asoc 2>/dev/null || true)"',
            'echo "CYCLE=$(cat /sys/class/power_supply/battery/battery_cycle 2>/dev/null || true)"',
            'echo "CURR=$(cat /sys/class/power_supply/battery/current_now 2>/dev/null || true)"',
            'echo "DESIGN=$(cat /sys/class/power_supply/battery/charge_full_design /sys/class/power_supply/battery/fg_fullcapnom 2>/dev/null | head -n 1 || true)"',
            'echo "BTYPE=$(cat /sys/class/power_supply/battery/batt_type 2>/dev/null || true)"',
            'echo "__TEL__"',
            'dumpsys telephony.registry 2>/dev/null | grep -m4 -E "mServiceState=|mSignalStrength=" || true',
            'echo "__BT__"',
            'dumpsys bluetooth_manager 2>/dev/null | grep -m3 -iE "^ *enabled:|^ *state:" || true',
            'echo "__ACC__"',
            'dumpsys content 2>/dev/null | grep -E "^ *Accounts: [0-9]+|^ *Account .+ u[0-9]+ [A-Za-z]" | head -n 80 || true',
            'echo "__DPM__"',
            'dumpsys device_policy 2>/dev/null | grep -iE -A4 "Device Owner" | head -n 30 || true',
          ].join('; '),
        ],
        ''
      ),
      getInstalledCompanionVersion(adbSerial),
      pullLatestTelemetryFromDevice(adbSerial),
    ]);
    const dynSplit = (marker: string, nextMarker: string | null): string => {
      const i = batchedDynamicOut.indexOf(marker);
      if (i < 0) return '';
      const start = i + marker.length;
      if (!nextMarker) return batchedDynamicOut.slice(start);
      const j = batchedDynamicOut.indexOf(nextMarker, start);
      return j < 0 ? batchedDynamicOut.slice(start) : batchedDynamicOut.slice(start, j);
    };
    const telIdx = batchedDynamicOut.indexOf('__TEL__');
    const sysfsOut = telIdx >= 0 ? batchedDynamicOut.slice(0, telIdx) : batchedDynamicOut;
    const rawTelephony = dynSplit('__TEL__', '__BT__');
    const rawBluetooth = dynSplit('__BT__', '__ACC__');
    const rawAccounts = dynSplit('__ACC__', '__DPM__');
    const rawDevicePolicy = dynSplit('__DPM__', null);

    const companionInstalled = installedVersion >= COMPANION_REQUIRED_VERSION;
    cachedCompanionInstalled = companionInstalled;

    const props = parseGetpropOutput(rawProps);

    const manufacturer =
      props['ro.product.manufacturer'] ||
      props['ro.product.vendor.manufacturer'] ||
      props['ro.product.brand'] ||
      '';
    const isSamsungDevice =
      manufacturer === '' || manufacturer.toLowerCase().includes('samsung');

    const modelCode =
      props['ro.product.model'] ||
      props['ro.product.vendor.model'] ||
      props['ro.product.system.model'] ||
      'SM-UNKNOWN';

    const marketingProp =
      props['ro.config.marketing_name'] ||
      props['ro.product.marketname'] ||
      props['ro.vendor.config.marketing_name'];

    const marketingName = resolveMarketingName(modelCode, marketingProp, manufacturer);

    const serialNumber =
      props['ril.serialnumber'] ||
      props['ro.serialno'] ||
      props['ro.boot.serialno'] ||
      adbSerial;

    const mfg = decodeManufactureDate(
      serialNumber,
      props['ril.manufacturedate'] || props['ril.rfcal_date']
    );

    let cscRaw =
      props['ro.csc.sales_code'] ||
      props['ril.sales_code'] ||
      props['persist.audio.sales_code'] ||
      '';
    if (!cscRaw && props['persist.sys.omc_etcpath']) {
      const segs = props['persist.sys.omc_etcpath'].split('/').filter(Boolean);
      const candidate = segs[segs.length - 1];
      if (candidate && candidate.length === 3) {
        cscRaw = candidate;
      }
    }

    // Bootloader / factory activation CSC — crucial for detecting SamFw CSC spoofing!
    const activatedCscRaw =
      props['ro.boot.activatedid'] || props['ro.boot.carrierid'] || '';

    if (!cscRaw && activatedCscRaw) {
      cscRaw = activatedCscRaw;
    }

    const originInfo = classifyOrigin(
      modelCode,
      cscRaw,
      props['ro.csc.countryiso_code'] || props['gsm.sim.operator.iso-country'],
      activatedCscRaw
    );

    const basebandVersion = props['gsm.version.baseband'] || null;
    const imeiCertStatus = props['ril.cert_status'] || props['ro.ril.cert_status'] || null;

    const warrantyRaw = (
      props['ro.boot.warranty_bit'] ||
      props['ro.warranty_bit'] ||
      props['ro.vendor.boot.warranty_bit'] ||
      ''
    ).trim();

    let knoxTripped: boolean | null = null;
    let knoxRawValue = 'Okunamadı';
    if (warrantyRaw !== '') {
      const wNum = warrantyRaw.toLowerCase().startsWith('0x')
        ? parseInt(warrantyRaw, 16)
        : parseInt(warrantyRaw, 10);
      if (!Number.isNaN(wNum)) {
        if (wNum === 0) {
          knoxTripped = false;
          knoxRawValue = '0x0 (Orijinal)';
        } else {
          knoxTripped = true;
          knoxRawValue = `0x${wNum.toString(16)} (Tetiklenmiş)`;
        }
      }
    }

    const flashLockedRaw = props['ro.boot.flash.locked'];
    const verifiedBootState = (props['ro.boot.verifiedbootstate'] || 'unknown').toLowerCase();
    let bootloaderLocked: boolean | null = null;
    if (flashLockedRaw === '1' || verifiedBootState === 'green') {
      bootloaderLocked = true;
    } else if (flashLockedRaw === '0' || verifiedBootState === 'orange') {
      bootloaderLocked = false;
    }

    const vbmetaState = (props['ro.boot.vbmeta.device_state'] || '').toLowerCase();
    const vbmetaUnlocked =
      vbmetaState === 'unlocked' ? true : vbmetaState === 'locked' ? false : null;

    const knoxGuardState =
      props['knox.kg.state'] ||
      props['ro.boot.kg.state'] ||
      props['persist.sys.knox.kg.state'] ||
      null;

    const mdmOwnerDetected = parseDeviceOwnerDetected(rawDevicePolicy);

    let suPath = '';
    let selinuxEnforcing: boolean | null = null;
    let hasMagiskPkg = false;
    for (const line of rawRootAndSelinux.split('\n')) {
      const trimmed = line.trim();
      if (trimmed.startsWith('SU=')) suPath = trimmed.slice(3).trim();
      else if (trimmed.startsWith('SELINUX=')) {
        const sVal = trimmed.slice(8).trim().toLowerCase();
        if (sVal === 'enforcing') selinuxEnforcing = true;
        else if (sVal === 'permissive' || sVal === 'disabled') selinuxEnforcing = false;
      } else if (trimmed.startsWith('MAGISK=')) {
        if (trimmed.includes('com.topjohnwu.magisk')) hasMagiskPkg = true;
      }
    }

    const buildTags = props['ro.build.tags'] || 'release-keys';
    const isOfficialRom = buildTags.includes('release-keys') && props['ro.debuggable'] !== '1';
    const isRooted = suPath.includes('/su') || hasMagiskPkg;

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

    const fallback = parseSysfsBatteryFallback(sysfsOut);
    const deviceAgeDays =
      mfg.year && mfg.month
        ? Math.max(0, Math.floor((nowMs - Date.UTC(mfg.year, mfg.month - 1, 15)) / 86_400_000))
        : null;
    const batParsed = parseBatteryDumpsys(rawBattery, {
      deviceAgeDays,
      sysfsCycleCount: fallback.cycleCount,
    });

    let healthPercent = batParsed.healthPercent;
    let healthSource = batParsed.healthSource;
    let asocPercent = batParsed.asocPercent;
    let cycleCount = batParsed.cycleCount;
    let currentMa = batParsed.currentMa;
    let designCapacityMah: number | null = null;

    if (healthPercent === null && fallback.healthPercent !== null) {
      healthPercent = fallback.healthPercent;
      healthSource = 'asoc';
      asocPercent = asocPercent ?? fallback.healthPercent;
    }
    if (cycleCount === null && fallback.cycleCount !== null) {
      cycleCount = fallback.cycleCount;
    }
    if (currentMa === null && fallback.currentMa !== null) {
      currentMa = fallback.currentMa;
    }
    if (fallback.designCapacityMah !== null) {
      designCapacityMah = fallback.designCapacityMah;
    }

    const imei1 =
      staticImei1 ||
      (props['ril.imei'] && validateImeiLuhn(props['ril.imei']).valid ? props['ril.imei'] : null);
    const imei2 = staticImei2 && staticImei2 !== imei1 ? staticImei2 : null;

    const modelSpec = lookupModelSpec(modelCode);
    const rfCal1 = parseFlexibleSamsungDate(props['ril.rfcal_date']);
    const rfCal2 = parseFlexibleSamsungDate(props['ril.rfcal_date2']);

    // Parse stability block (BOOT_REASON, BOOT_COUNT, DROPBOX)
    let rawBootReason = props['sys.boot.reason'] || props['ro.boot.bootreason'] || '';
    let rawBootCount = '';
    let rawDropbox = '';
    const dropboxIdx = rawStability.indexOf('DROPBOX_START');
    const stabilityHead = dropboxIdx >= 0 ? rawStability.slice(0, dropboxIdx) : rawStability;
    if (dropboxIdx >= 0) rawDropbox = rawStability.slice(dropboxIdx + 'DROPBOX_START'.length);
    for (const line of stabilityHead.split('\n')) {
      const t = line.trim();
      if (t.startsWith('BOOT_REASON=') && t.slice(12).trim()) rawBootReason = t.slice(12).trim();
      else if (t.startsWith('BOOT_COUNT=')) rawBootCount = t.slice(11).trim();
    }
    const stability = parseStabilityDiagnostics({
      rawBootReason,
      rawBootCount,
      rawDropbox,
    });

    // Parse USB speed (UDC + Linux host fallback) & moisture status
    const udcMatch = rawUsbSpeedAndMoisture.match(/UDC_START([\s\S]*?)USB_START/);
    const usbDumpMatch = rawUsbSpeedAndMoisture.match(/USB_START([\s\S]*?)WATERLOG_START/);
    const waterLogMatch = rawUsbSpeedAndMoisture.match(/WATERLOG_START([\s\S]*)$/);
    const udcSpeed = parseUdcSpeed(udcMatch ? udcMatch[1] : '');
    const hostUsb = detectHostUsbSpeed(adbSerial);
    const usbConnectionSpeed: UsbConnectionSpeed =
      hostUsb.speed !== 'unknown' ? hostUsb.speed : udcSpeed.speed;
    const usbSpeedRaw = hostUsb.speed !== 'unknown' ? hostUsb.rawSpeed : udcSpeed.rawSpeed;
    const usbSpeedSource =
      hostUsb.speed !== 'unknown'
        ? hostUsb.source
        : udcSpeed.speed !== 'unknown'
        ? 'Cihaz UDC'
        : null;
    const moisture = parseUsbMoistureStatus(
      usbDumpMatch ? usbDumpMatch[1] : '',
      waterLogMatch ? waterLogMatch[1] : ''
    );

    // Samsung FOTA official software verification (5s max timeout, cached, never blocks offline)
    const pdaVersion =
      (props['ro.build.PDA'] || props['ro.build.version.incremental'] || '').trim() || null;
    const binaryBitObj = extractBootloaderBinaryBit(pdaVersion);
    const fotaResult = isSamsungDevice
      ? await Promise.race([
          checkSamsungFotaVersion({
            modelCode,
            cscCode: originInfo.cscCode,
            devicePda: pdaVersion,
            timeoutMs: 5000,
          }),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 1800)),
        ])
      : null;

    const accounts = parseSyncAccounts(rawAccounts);
    const wifiTest = wifiTestBySerial.get(adbSerial) ?? null;
    const connectivity = buildConnectivity({
      props,
      rawTelephony,
      rawBluetooth,
      wifiTest,
      batteryLevel: batParsed.level,
      usbPowered: /USB powered:\s*true/i.test(rawBattery),
      currentMa,
      supportsUsb3Expected: modelSpec?.supportsUsb3,
      usbConnectionSpeed,
      usbSpeedRaw,
      usbSpeedSource,
      usbMoistureDetected: moisture.contaminantDetected,
      usbMoistureLogCount: moisture.recentWaterLogCount,
    });

    const storage = parseDfDataOutput(rawDf);
    const displayHardwareBase = parseDisplayHardwareForensics({
      modelCode,
      rawDisplay,
      rawTouchVendor,
      rawFingerprint,
      rawCameras,
      rawSensors,
    });

    // SurfaceFlinger GLES line + getevent -lp touch/switch inventory (TASK-008 / TASK-010)
    const sfMatch = rawSurfaceFlingerAndInput.match(/SF_START([\s\S]*?)GETEVENT_LP_START/);
    const geteventLpMatch = rawSurfaceFlingerAndInput.match(/GETEVENT_LP_START([\s\S]*)$/);
    const gpuGlesLine =
      (sfMatch ? sfMatch[1] : '')
        .split('\n')
        .map((l) => l.trim())
        .find((l) => /GLES:|OpenGL/i.test(l)) || null;
    const inputInv = parseGeteventDevices(geteventLpMatch ? geteventLpMatch[1] : '');
    const displayHardware: DeviceDisplayHardware = {
      ...displayHardwareBase,
      gpuGlesLine,
      kernelTouchControllerName: inputInv.touchControllerName,
      kernelMaxTouchSlots: inputInv.maxTouchSlots,
      hasSPenSwitch: inputInv.hasSPenSwitch,
      hasLidSwitch: inputInv.hasLidSwitch,
      hasHeadphoneSwitch: inputInv.hasHeadphoneSwitch,
    };

    // Privacy / Stalkerware / Samsung Find audit (TASK-011)
    const privacyHeadMatch = rawPrivacyAudit.match(/^([\s\S]*?)USERS_START/);
    const usersMatch = rawPrivacyAudit.match(/USERS_START([\s\S]*?)PKGS_START/);
    const pkgsMatch = rawPrivacyAudit.match(/PKGS_START([\s\S]*?)ADMIN_START/);
    const adminMatch = rawPrivacyAudit.match(/ADMIN_START([\s\S]*)$/);
    let rawAccessibility = '';
    let rawNotificationListeners = '';
    let rawAlwaysOnVpn = '';
    let rawAdbWifi = '';
    let rawFmmUnlock = '';
    let rawFmmCommunity = '';
    for (const line of (privacyHeadMatch ? privacyHeadMatch[1] : '').split('\n')) {
      const t = line.trim();
      if (t.startsWith('ACC=')) rawAccessibility = t.slice(4);
      else if (t.startsWith('NOTIF=')) rawNotificationListeners = t.slice(6);
      else if (t.startsWith('VPN=')) rawAlwaysOnVpn = t.slice(4);
      else if (t.startsWith('ADBWIFI=')) rawAdbWifi = t.slice(8);
      else if (t.startsWith('FMM_UNLOCK=')) rawFmmUnlock = t.slice(11);
      else if (t.startsWith('FMM_COMM=')) rawFmmCommunity = t.slice(9);
    }
    const rawThirdPartyPkgs = pkgsMatch ? pkgsMatch[1] : '';
    const thirdPartyAppCount = rawThirdPartyPkgs
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.startsWith('package:') && !l.startsWith(`package:${COMPANION_PACKAGE}`))
      .length;
    const privacyAudit = parsePrivacyAuditOutput({
      rawAccessibility,
      rawNotificationListeners,
      rawDevicePolicy: adminMatch ? adminMatch[1] : '',
      rawAlwaysOnVpn,
      rawUsers: usersMatch ? usersMatch[1] : '',
      rawThirdPartyInstallers: rawThirdPartyPkgs,
      rawAdbWifi,
      rawFmmUnlock,
      rawFmmCommunity,
    });

    const report = buildInspectionReport({
      id: stableReportId(adbSerial, serialNumber),
      isDemo: false,
      identity: {
        marketingName,
        modelCode,
        manufacturer: manufacturer || undefined,
        isSamsungDevice,
        serialNumber,
        manufactureDateLabel: mfg.label,
        manufactureYear: mfg.year,
        manufactureMonth: mfg.month,
        ...originInfo,
        imei1,
        imei2,
        basebandVersion,
        imeiCertStatus,
        rfCalDateRaw: rfCal1?.raw8 ?? null,
        rfCalDateLabel: rfCal1?.label ?? null,
        rfCalDate2Raw: rfCal2?.raw8 ?? null,
      },
      software: {
        androidVersion,
        oneUiVersion,
        buildNumber,
        securityPatchDate,
        pdaVersion,
        binaryBit: fotaResult?.binaryBit ?? binaryBitObj?.char ?? null,
        fotaStatus: fotaResult?.fotaStatus ?? 'offline_or_unavailable',
        fotaLatestPda: fotaResult?.fotaLatestPda ?? null,
        fotaSummary: fotaResult?.fotaSummary ?? null,
        updateCadence: modelSpec?.updateSupport?.cadence ?? 'unknown',
        updateSupportLabel: modelSpec?.updateSupport?.label ?? null,
      },
      security: {
        knoxTripped,
        knoxRawValue,
        bootloaderLocked,
        verifiedBootState,
        isRooted,
        isOfficialRom,
        selinuxEnforcing,
        knoxGuardState,
        mdmOwnerDetected,
        vbmetaUnlocked,
        cryptoState: (props['ro.crypto.state'] || '').trim() || null,
        thirdPartyAppCount: pkgsMatch ? thirdPartyAppCount : null,
        hardwareAttestation: resolveHardwareAttestation(adbSerial, apkTelemetry),
      },
      battery: {
        healthPercent,
        healthStatusLabel: classifyBatteryHealthLabel(healthPercent, batParsed.healthCode),
        healthSource,
        bsohPercent: batParsed.bsohPercent,
        asocPercent,
        androidHealthCode: batParsed.healthCode ?? null,
        cycleCount,
        cycleCountIsEstimatedRaw: batParsed.cycleCountIsEstimatedRaw,
        currentLevelPercent: batParsed.level,
        temperatureCelsius: batParsed.tempCelsius,
        isCharging: batParsed.isCharging,
        chargingSource: batParsed.chargingSource,
        calibrationDateLabel: batParsed.calibrationDateLabel,
        calibrationDateRaw: batParsed.calibrationDateRaw,
        firstUseDateRaw: batParsed.firstUseDateRaw,
        firstUseDateLabel: batParsed.firstUseDateLabel,
        manufactureDateRaw: batParsed.manufactureDateRaw,
        manufactureDateLabel: batParsed.manufactureDateLabel,
        llbCurrentRaw: batParsed.llbCurrentRaw,
        llbDiffWeeks: batParsed.llbDiffWeeks,
        maxTempHistoryCelsius: batParsed.maxTempHistoryCelsius,
        batteryTypeCode: fallback.batteryTypeCode,
        ratedCycles: modelSpec?.ratedCycles ?? null,
        fakeBatteryFlag: batParsed.fakeBatteryFlag,
        voltageMv: batParsed.voltageMv,
        currentMa,
        designCapacityMah,
        chargeCounterMah: batParsed.chargeCounterMah,
        technology: batParsed.technology,
      },
      storage,
      displayHardware,
      connectivity,
      accounts,
      stability,
      privacyAudit,
    });

    // Wi-Fi antenna test needs ~10 s and briefly toggles Wi-Fi: run it once per phone in background
    scheduleWifiAntennaTest(adbSerial);

    cachedReportSerial = adbSerial;
    cachedReport = report;
    cachedAtMs = nowMs;

    return {
      status: 'connected',
      adbSerial,
      availableDevices,
      report,
      companionInstalled,
      apkTelemetry,
    };
  } catch (err: unknown) {
    return {
      status: 'error',
      adbSerial,
      availableDevices,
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
    `input keyevent KEYCODE_WAKEUP; am start -W -n ${COMPANION_ACTIVITY} --es start_tab ${startTab} --es device_serial ${serial} --es session_token ${TELEMETRY_SESSION_TOKEN} --es attest_challenge ${attestChallengeFor(serial)}`,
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
      tunnelEstablishedSerial = serial;
      await installCompanionApkRobust(serial, apkPath);
      cachedCompanionInstalled = true;
      await runAdb([
        '-s',
        serial,
        'shell',
        `input keyevent KEYCODE_WAKEUP; am start -W -n ${COMPANION_ACTIVITY} --es start_tab dashboard --es device_serial ${serial} --es session_token ${TELEMETRY_SESSION_TOKEN} --es attest_challenge ${attestChallengeFor(serial)}`,
      ]);
      return {
        ok: true,
        companionInstalled: true,
        message:
          'SamCheck Test APK (v3.0) telefona kuruldu ve açıldı! Derin donanım analizi ve otomatik stres testleri anında buraya yansır.',
      };
    }

    if (action === 'uninstall_apk') {
      // End-of-inspection cleanup: nothing of SamCheck stays on the seller's phone
      await runAdb(['-s', serial, 'uninstall', COMPANION_PACKAGE], 10000).catch(() => '');
      await runAdb(['-s', serial, 'reverse', '--remove', `tcp:${APK_TELEMETRY_PORT}`], 4000).catch(() => '');
      await runAdb(['-s', serial, 'shell', 'rm -f /data/local/tmp/samcheck* 2>/dev/null; true'], 4000).catch(() => '');
      cachedCompanionInstalled = false;
      resetApkTelemetry();
      return {
        ok: true,
        companionInstalled: false,
        message:
          'Telefon temizlendi: SamCheck Test APK, test dosyaları ve bağlantı tüneli kaldırıldı. Son adım: telefonda Ayarlar > Geliştirici seçenekleri > "USB hata ayıklama" seçeneğini kapatın ve kabloyu çıkarın.',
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

    if (action === 'apk_auto_stress_test') {
      await launchApkWithTab(serial, 'stress');
      return {
        ok: true,
        companionInstalled: true,
        message:
          'Otomatik ekspertiz telefonda başladı (yaklaşık 1 dakika). Kamera, titreşim, hoparlör↔mikrofon, RAM, depolama ve donanım imzası otomatik ölçülüyor. Pil adımında telefon "ÇIKARIN" dediğinde USB kablosunu çıkarın, telefon titreyip "TEKRAR TAKIN" dediğinde (yaklaşık 20 sn sonra) geri takın. e-Devlet IMEI sorgusu IMEI doldurulmuş olarak açılıyor; yalnızca doğrulama kodunu girip Sorgula düğmesine basın — sonuç otomatik işlenir.',
      };
    }

    if (action === 'apk_ghost_touch_test') {
      await launchApkWithTab(serial, 'ghost_touch');
      return {
        ok: true,
        companionInstalled: true,
        message:
          'Telefonda kablosuz hayalet dokunma doğrulaması açıldı: USB kablosunu çıkarın ve 10 saniye boyunca ekrana hiç dokunmayın; bittiğinde kabloyu tekrar takın.',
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
    const rawMsg = err instanceof Error ? err.message : '';
    const isAlreadyFriendly =
      rawMsg === AUTO_BLOCKER_INSTALL_MESSAGE || rawMsg.startsWith('Test uygulaması telefona kurulamadı');
    return {
      ok: false,
      message: isAlreadyFriendly
        ? rawMsg
        : rawMsg
        ? `APK test komutu çalıştırılamadı: ${rawMsg}`
        : 'İşlem başlatılamadı.',
    };
  }
}

export async function captureDeviceScreenshot(): Promise<DeviceScreenshotResult> {
  const serial = activeSerialForTests;
  if (!serial) {
    return { ok: false, error: 'Ekran görüntüsü almak için USB ile gerçek cihaz bağlı olmalıdır.' };
  }
  try {
    const adbBin = resolveAdbExecutable();
    const { stdout } = await execFileAsync(adbBin, ['-s', serial, 'exec-out', 'screencap', '-p'], {
      timeout: 12000,
      maxBuffer: 25 * 1024 * 1024,
      encoding: 'buffer',
      windowsHide: true,
    });
    if (!stdout || stdout.length < 100) {
      return { ok: false, error: 'Telefondan ekran görüntüsü verisi alınamadı (ekran kilitli olabilir).' };
    }
    return {
      ok: true,
      dataUrl: `data:image/png;base64,${stdout.toString('base64')}`,
    };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? `Ekran görüntüsü alınamadı: ${err.message}` : 'Ekran görüntüsü alınamadı.',
    };
  }
}

const SUSPICIOUS_PACKAGE_RULES: Array<{
  pattern: RegExp;
  reason: string;
  level: 'critical' | 'warning';
}> = [
  { pattern: /magisk/i, reason: 'Magisk (Root yöneticisi)', level: 'critical' },
  { pattern: /kernelsu/i, reason: 'KernelSU (Çekirdek seviyesi root)', level: 'critical' },
  { pattern: /^me\.bmax\.apatch$|\bapatch\b/i, reason: 'APatch (Root aracı)', level: 'critical' },
  { pattern: /lsposed|edxposed|de\.robv\.android\.xposed/i, reason: 'LSPosed / Xposed (Sistem kanca/modül aracı)', level: 'critical' },
  { pattern: /hidemyapplist/i, reason: 'Hide My Applist (Root gizleme aracı)', level: 'critical' },
  { pattern: /^eu\.chainfire\.supersu|kingroot|kingoroot/i, reason: 'Eski Root yöneticisi', level: 'critical' },
  { pattern: /frida/i, reason: 'Frida (Uygulama enjeksiyon aracı)', level: 'critical' },
  { pattern: /luckypatcher|chelpus/i, reason: 'Lucky Patcher (Uygulama yamama aracı)', level: 'warning' },
  { pattern: /fakegps|mocklocation|lexa\.fakegps/i, reason: 'Sahte Konum (Fake GPS) aracı', level: 'warning' },
];

export function classifySuspiciousPackage(
  packageName: string
): { reason: string; level: 'critical' | 'warning' } | null {
  const rule = SUSPICIOUS_PACKAGE_RULES.find((r) => r.pattern.test(packageName));
  return rule ? { reason: rule.reason, level: rule.level } : null;
}

export async function scanInstalledPackages(): Promise<PackageScanResult> {
  const serial = activeSerialForTests;
  if (!serial) {
    return {
      ok: false,
      totalCount: 0,
      suspiciousApps: [],
      apps: [],
      error: 'Uygulama taraması için USB ile gerçek cihaz bağlı olmalıdır.',
    };
  }
  try {
    // -u also lists apps that were "uninstalled" but kept their data (common trick to hide root managers)
    const out = await runAdb(['-s', serial, 'shell', 'pm', 'list', 'packages', '-3', '-u'], 10000);
    const pkgNames = [
      ...new Set(
        out
          .split('\n')
          .map((l) => l.trim().replace(/^package:/, ''))
          .filter((p) => p.length > 0 && p !== COMPANION_PACKAGE)
      ),
    ].sort();

    const apps: InstalledAppInfo[] = pkgNames.map((packageName) => {
      const match = classifySuspiciousPackage(packageName);
      return {
        packageName,
        suspiciousReason: match?.reason,
        suspiciousLevel: match?.level,
      };
    });
    const suspiciousApps = apps.filter((a) => Boolean(a.suspiciousReason));
    return {
      ok: true,
      serial,
      totalCount: apps.length,
      suspiciousApps,
      apps,
    };
  } catch (err: unknown) {
    return {
      ok: false,
      totalCount: 0,
      suspiciousApps: [],
      apps: [],
      error: err instanceof Error ? err.message : 'Paket listesi okunamadı.',
    };
  }
}

export async function runToolboxAction(action: ToolboxActionType): Promise<ForcedActionResult> {
  const serial = activeSerialForTests;
  if (!serial) {
    return {
      ok: false,
      message: 'Bu aracı kullanmak için USB ile gerçek bir Samsung telefon bağlı olmalıdır.',
    };
  }
  try {
    if (action === 'open_software_dialer') {
      await runAdb([
        '-s',
        serial,
        'shell',
        'input keyevent KEYCODE_WAKEUP; am start -a android.intent.action.DIAL -d tel:*%231234%23',
      ]);
      return { ok: true, message: 'Telefonda *#1234# (AP / CP / CSC Yazılım Sürümü) ekranı açıldı.' };
    }
    if (action === 'open_battery_settings') {
      await runAdb([
        '-s',
        serial,
        'shell',
        'input keyevent KEYCODE_WAKEUP; am start -a android.intent.action.POWER_USAGE_SUMMARY',
      ]);
      return { ok: true, message: 'Telefonda Pil ve Cihaz Bakımı ekranı açıldı.' };
    }
    if (action === 'reboot_normal') {
      await runAdb(['-s', serial, 'reboot'], 8000);
      return { ok: true, message: 'Telefon normal olarak yeniden başlatılıyor...' };
    }
    if (action === 'reboot_recovery') {
      await runAdb(['-s', serial, 'reboot', 'recovery'], 8000);
      return { ok: true, message: 'Telefon Kurtarma Modunda (Recovery) yeniden başlatılıyor...' };
    }
    if (action === 'reboot_download') {
      await runAdb(['-s', serial, 'reboot', 'download'], 8000);
      return { ok: true, message: 'Telefon Download (Odin) Modunda yeniden başlatılıyor...' };
    }
    return { ok: false, message: 'Bilinmeyen araç komutu.' };
  } catch (err: unknown) {
    return {
      ok: false,
      message: err instanceof Error ? `Komut çalıştırılamadı: ${err.message}` : 'İşlem başarısız.',
    };
  }
}

export async function startKernelKeyTest(): Promise<KernelInputSessionState> {
  const serial = activeSerialForTests;
  if (!serial) {
    return {
      ...idleKernelInputState(),
      mode: 'keys',
      completed: true,
      message: 'Çekirdek tuş testi için USB ile gerçek bir telefon bağlı olmalıdır.',
    };
  }
  return startKernelInputSession({
    adbBin: resolveAdbExecutable(),
    serial,
    mode: 'keys',
    durationMs: 25_000,
  });
}

export async function startKernelGhostTouchTest(): Promise<KernelInputSessionState> {
  const serial = activeSerialForTests;
  if (!serial) {
    return {
      ...idleKernelInputState(),
      mode: 'ghost_touch',
      completed: true,
      ghostTouchVerdict: 'error',
      message: '15 sn temassız dokunmatik taraması için USB ile gerçek bir telefon bağlı olmalıdır.',
    };
  }
  return startKernelInputSession({
    adbBin: resolveAdbExecutable(),
    serial,
    mode: 'ghost_touch',
    durationMs: 15_000,
  });
}

export function pollKernelInputTest(): KernelInputSessionState {
  return getKernelInputSessionState(activeSerialForTests);
}

export function stopKernelInputTest(): KernelInputSessionState {
  return stopKernelInputSession(false);
}
