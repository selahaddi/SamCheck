import http from 'node:http';
import { CompanionApkTelemetry } from '../src/shared/types';

export const APK_TELEMETRY_PORT = 18923;

let serverInstance: http.Server | null = null;
let latestApkTelemetry: CompanionApkTelemetry | null = null;
let activeTelemetrySerial: string | null = null;

export function setActiveTelemetrySerial(serial: string | null): void {
  if (activeTelemetrySerial !== serial) {
    activeTelemetrySerial = serial;
    latestApkTelemetry = null;
  }
}

export function getLatestApkTelemetry(expectedSerial?: string): CompanionApkTelemetry | null {
  if (!latestApkTelemetry) return null;
  if (
    expectedSerial &&
    latestApkTelemetry.deviceSerial &&
    latestApkTelemetry.deviceSerial !== expectedSerial
  ) {
    return null;
  }
  return latestApkTelemetry;
}

export function resetApkTelemetry(): void {
  latestApkTelemetry = null;
}

export function ingestApkTelemetryPayload(
  rawJson: string,
  fallbackSerial?: string
): CompanionApkTelemetry | null {
  try {
    const p = JSON.parse(rawJson);
    const incomingSerial =
      (typeof p.deviceSerial === 'string' && p.deviceSerial.trim()) ||
      fallbackSerial ||
      activeTelemetrySerial ||
      undefined;

    // Ignore telemetry belonging to a different connected device
    if (activeTelemetrySerial && incomingSerial && incomingSerial !== activeTelemetrySerial) {
      return latestApkTelemetry;
    }

    const incomingMs = Number(p.updatedAtMs) || Date.now();
    // Do not overwrite newer state with stale data unless incoming is newer or equal
    if (
      latestApkTelemetry &&
      latestApkTelemetry.deviceSerial === incomingSerial &&
      incomingMs < latestApkTelemetry.updatedAtMs
    ) {
      return latestApkTelemetry;
    }

    latestApkTelemetry = {
      deviceSerial: incomingSerial,
      updatedAtMs: incomingMs,
      liveHz: Number(p.liveHz) || 0,
      physicalInches: Number(p.physicalInches) || 0,
      xdpi: Number(p.xdpi) || 0,
      ydpi: Number(p.ydpi) || 0,
      isHdrSupported: Boolean(p.isHdrSupported),
      isWideColorGamut: Boolean(p.isWideColorGamut),
      hasJazzhandMultitouch: Boolean(p.hasJazzhandMultitouch),

      completedColorSteps: Number(p.completedColorSteps) || 0,
      amoledPass: typeof p.amoledPass === 'boolean' ? p.amoledPass : null,

      maxTouchPoints: Number(p.maxTouchPoints) || 0,
      edgeCoveragePercent: Number(p.edgeCoveragePercent) || 0,
      touchGridPassed: Boolean(p.touchGridPassed),
      touchPass: typeof p.touchPass === 'boolean' ? p.touchPass : null,

      proximityPassed: Boolean(p.proximityPassed),
      lightPassed: Boolean(p.lightPassed),
      currentLux: Number(p.currentLux) || 0,
      gyroPassed: Boolean(p.gyroPassed),
      accelPassed: Boolean(p.accelPassed),
      sensorsPass: typeof p.sensorsPass === 'boolean' ? p.sensorsPass : null,

      earpiecePlayed: Boolean(p.earpiecePlayed),
      speakerPlayed: Boolean(p.speakerPlayed),
      audioPass: typeof p.audioPass === 'boolean' ? p.audioPass : null,

      micPassed: Boolean(p.micPassed),
      maxMicDb: Number(p.maxMicDb) || 0,
      micVerdict: typeof p.micVerdict === 'boolean' ? p.micVerdict : null,

      volumeUpPressed: Boolean(p.volumeUpPressed),
      volumeDownPressed: Boolean(p.volumeDownPressed),
      vibrationTriggered: Boolean(p.vibrationTriggered),
      keysVibPass: typeof p.keysVibPass === 'boolean' ? p.keysVibPass : null,

      cameraModuleCount: Number(p.cameraModuleCount) || 0,
      hasHardwareOis: Boolean(p.hasHardwareOis),
      torchTested: Boolean(p.torchTested),
      cameraTorchPass: typeof p.cameraTorchPass === 'boolean' ? p.cameraTorchPass : null,

      hasBarometer: Boolean(p.hasBarometer),
      currentHpa: Number(p.currentHpa) || 0,
      maxDeltaHpa: Number(p.maxDeltaHpa) || 0,
      barometerSealPassed: Boolean(p.barometerSealPassed),
      bodySealPass: typeof p.bodySealPass === 'boolean' ? p.bodySealPass : null,

      updatedAtIso: new Date().toISOString(),
    };
    return latestApkTelemetry;
  } catch {
    return latestApkTelemetry;
  }
}

export async function ensureApkTelemetryServer(): Promise<number> {
  if (serverInstance) {
    return APK_TELEMETRY_PORT;
  }

  return new Promise((resolve, reject) => {
    const srv = http.createServer((req, res) => {
      if (req.method === 'POST' && req.url?.startsWith('/apk-telemetry')) {
        let body = '';
        req.on('data', (chunk) => {
          body += chunk;
        });
        req.on('end', () => {
          ingestApkTelemetryPayload(body);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end('{"ok":true}');
        });
        return;
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('{"service":"samcheck-apk-telemetry"}');
    });

    srv.on('error', (err: NodeJS.ErrnoException) => {
      // If another instance already occupies 18923, don't block APK install/launch;
      // ADB file telemetry channel (samcheck_telemetry.json) still syncs 100% reliably!
      if (err.code === 'EADDRINUSE') {
        resolve(APK_TELEMETRY_PORT);
        return;
      }
      reject(err);
    });

    srv.listen(APK_TELEMETRY_PORT, '127.0.0.1', () => {
      serverInstance = srv;
      resolve(APK_TELEMETRY_PORT);
    });
  });
}
