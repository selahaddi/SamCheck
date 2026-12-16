import * as fs from 'node:fs';
import * as path from 'node:path';

export type UsbConnectionSpeed = 'usb3' | 'usb2' | 'unknown';

export interface UsbSpeedParseResult {
  speed: UsbConnectionSpeed;
  rawSpeed: string | null;
}

export interface UsbMoistureParseResult {
  contaminantDetected: boolean;
  recentWaterLogCount: number;
}

/**
 * Parses Linux UDC sysfs speed string from `/sys/class/udc/<controller>/current_speed`.
 * `super-speed` / `super-speed-plus` => USB 3.x; `high-speed` / `full-speed` => USB 2.0.
 */
export function parseUdcSpeed(raw: string): UsbSpeedParseResult {
  const lines = (raw || '')
    .split('\n')
    .map((l) => l.trim().toLowerCase())
    .filter((l) => l.length > 0 && l !== 'unknown' && !l.includes('permission denied'));

  for (const line of lines) {
    if (line.includes('super-speed') || line.includes('superspeed')) {
      return { speed: 'usb3', rawSpeed: line };
    }
    if (line.includes('high-speed') || line.includes('full-speed') || line.includes('low-speed')) {
      return { speed: 'usb2', rawSpeed: line };
    }
  }
  return { speed: 'unknown', rawSpeed: lines[0] ?? null };
}

/**
 * Reads host-side USB enumeration speed on Linux via `/sys/bus/usb/devices` (100% SELinux-independent).
 * On Windows/macOS returns `unknown` without spawning slow host processes so ADB polling stays snappy.
 */
const hostUsbSpeedCache = new Map<
  string,
  { speed: UsbConnectionSpeed; rawSpeed: string | null; source: string | null; atMs: number }
>();

export function detectHostUsbSpeed(adbSerial: string): {
  speed: UsbConnectionSpeed;
  rawSpeed: string | null;
  source: string | null;
} {
  if (process.platform !== 'linux' || !adbSerial) {
    return { speed: 'unknown', rawSpeed: null, source: null };
  }
  const cached = hostUsbSpeedCache.get(adbSerial);
  if (cached && Date.now() - cached.atMs < 60_000) {
    return { speed: cached.speed, rawSpeed: cached.rawSpeed, source: cached.source };
  }
  const usbRoot = '/sys/bus/usb/devices';
  try {
    if (!fs.existsSync(usbRoot)) return { speed: 'unknown', rawSpeed: null, source: null };
    const entries = fs.readdirSync(usbRoot);
    const targetSerial = adbSerial.trim().toLowerCase();
    for (const entry of entries) {
      const serialPath = path.join(usbRoot, entry, 'serial');
      if (!fs.existsSync(serialPath)) continue;
      let devSerial = '';
      try {
        devSerial = fs.readFileSync(serialPath, 'utf8').trim().toLowerCase();
      } catch {
        continue;
      }
      if (devSerial !== targetSerial) continue;
      const speedPath = path.join(usbRoot, entry, 'speed');
      if (!fs.existsSync(speedPath)) continue;
      const speedRaw = fs.readFileSync(speedPath, 'utf8').trim();
      const speedMbps = parseInt(speedRaw, 10);
      if (!Number.isNaN(speedMbps)) {
        if (speedMbps >= 5000) {
          const res = { speed: 'usb3' as const, rawSpeed: `${speedMbps} Mbps`, source: 'Host USB' };
          hostUsbSpeedCache.set(adbSerial, { ...res, atMs: Date.now() });
          return res;
        }
        if (speedMbps > 0 && speedMbps <= 480) {
          const res = { speed: 'usb2' as const, rawSpeed: `${speedMbps} Mbps`, source: 'Host USB' };
          hostUsbSpeedCache.set(adbSerial, { ...res, atMs: Date.now() });
          return res;
        }
      }
    }
  } catch {
    // Non-fatal: fall back to UDC reading
  }
  const miss = { speed: 'unknown' as const, rawSpeed: null, source: null };
  hostUsbSpeedCache.set(adbSerial, { ...miss, atMs: Date.now() });
  return miss;
}

/**
 * Parses active USB-C contaminant/moisture state from `dumpsys usb` and recent PowerUI `logcat` lines.
 * Note: Android does not expose a factory-reset-persistent water damage counter without root;
 * this strictly reflects live/recent port moisture detection.
 */
export function parseUsbMoistureStatus(
  rawDumpsysUsb: string,
  rawLogcat: string
): UsbMoistureParseResult {
  const usbText = rawDumpsysUsb || '';
  const logText = rawLogcat || '';

  const dumpsysDetected =
    /CONTAMINANT_STATUS_DETECTED/i.test(usbText) ||
    /contaminantDetectionStatus\s*=\s*DETECTED/i.test(usbText) ||
    /isWaterDetected\s*[:=]\s*true/i.test(usbText);

  const waterLogMatches = logText.match(
    /SUPPORT_WATER_PROTECTION_POPUP|WaterProtectionAlertDialog|mBatteryWaterConnector|isWaterDetected\s*[:=]\s*true/gi
  );
  const recentWaterLogCount = waterLogMatches ? waterLogMatches.length : 0;

  return {
    contaminantDetected: dumpsysDetected,
    recentWaterLogCount,
  };
}
