import http from 'node:http';
import crypto from 'node:crypto';
import { CompanionApkTelemetry } from '../src/shared/types';

export const APK_TELEMETRY_PORT = 18923;
const MAX_TELEMETRY_BODY_BYTES = 256 * 1024;

/**
 * Per-session secret handed to the companion APK via `am start --es session_token`.
 * HTTP pushes without it are rejected, so a web page or another local program cannot
 * inject fake "all tests passed" telemetry. (The ADB file channel is read directly from
 * the phone and does not need it.)
 */
export const TELEMETRY_SESSION_TOKEN = crypto.randomBytes(16).toString('hex');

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

      // v3.0 Deep Hardware Forensics
      socModel: typeof p.socModel === 'string' ? p.socModel : undefined,
      gpuRenderer: typeof p.gpuRenderer === 'string' ? p.gpuRenderer : undefined,
      cpuCores: typeof p.cpuCores === 'number' ? p.cpuCores : undefined,
      cpuMaxMhz: typeof p.cpuMaxMhz === 'number' ? p.cpuMaxMhz : undefined,
      totalRamMb: typeof p.totalRamMb === 'number' ? p.totalRamMb : undefined,
      availRamMb: typeof p.availRamMb === 'number' ? p.availRamMb : undefined,
      supportedDisplayModes:
        typeof p.supportedDisplayModes === 'string' ? p.supportedDisplayModes : undefined,
      maxSupportedModeHz:
        typeof p.maxSupportedModeHz === 'number' ? p.maxSupportedModeHz : undefined,
      hdrMaxNits: typeof p.hdrMaxNits === 'number' ? p.hdrMaxNits : undefined,
      hdrMinNits: typeof p.hdrMinNits === 'number' ? p.hdrMinNits : undefined,
      cameraDetailsSummary:
        typeof p.cameraDetailsSummary === 'string' ? p.cameraDetailsSummary : undefined,
      totalSensorsApk: typeof p.totalSensorsApk === 'number' ? p.totalSensorsApk : undefined,
      hasNfc: typeof p.hasNfc === 'boolean' ? p.hasNfc : undefined,
      nfcEnabled: typeof p.nfcEnabled === 'boolean' ? p.nfcEnabled : undefined,
      hasWifi5Ghz: typeof p.hasWifi5Ghz === 'boolean' ? p.hasWifi5Ghz : undefined,
      hasWifi6Ghz: typeof p.hasWifi6Ghz === 'boolean' ? p.hasWifi6Ghz : undefined,
      wifiLinkMbps: typeof p.wifiLinkMbps === 'number' ? p.wifiLinkMbps : undefined,
      wifiRssiDbm: typeof p.wifiRssiDbm === 'number' ? p.wifiRssiDbm : undefined,
      hasBluetooth: typeof p.hasBluetooth === 'boolean' ? p.hasBluetooth : undefined,
      hasBle5Phy: typeof p.hasBle5Phy === 'boolean' ? p.hasBle5Phy : undefined,
      hasGps: typeof p.hasGps === 'boolean' ? p.hasGps : undefined,
      biometricHwStatus:
        typeof p.biometricHwStatus === 'string' ? p.biometricHwStatus : undefined,

      // v3.0 Automatic Stress & Self-Test Telemetry
      autoStressRunning: Boolean(p.autoStressRunning),
      autoStressProgress: Number(p.autoStressProgress) || 0,
      autoStressStage: typeof p.autoStressStage === 'string' ? p.autoStressStage : undefined,
      autoStressCompleted: Boolean(p.autoStressCompleted),
      cpuStressScore: typeof p.cpuStressScore === 'number' ? p.cpuStressScore : undefined,
      cpuThrottlePercent:
        typeof p.cpuThrottlePercent === 'number' ? p.cpuThrottlePercent : undefined,
      stressStartTempC: typeof p.stressStartTempC === 'number' ? p.stressStartTempC : undefined,
      stressPeakTempC: typeof p.stressPeakTempC === 'number' ? p.stressPeakTempC : undefined,
      stressTempDeltaC: typeof p.stressTempDeltaC === 'number' ? p.stressTempDeltaC : undefined,
      stressStartVoltMv: typeof p.stressStartVoltMv === 'number' ? p.stressStartVoltMv : undefined,
      stressMinVoltMv: typeof p.stressMinVoltMv === 'number' ? p.stressMinVoltMv : undefined,
      stressVoltSagMv: typeof p.stressVoltSagMv === 'number' ? p.stressVoltSagMv : undefined,
      stressBatteryDropPct:
        typeof p.stressBatteryDropPct === 'number' ? p.stressBatteryDropPct : undefined,
      storageWriteMbps: typeof p.storageWriteMbps === 'number' ? p.storageWriteMbps : undefined,
      storageReadMbps: typeof p.storageReadMbps === 'number' ? p.storageReadMbps : undefined,
      storageIntegrityOk:
        typeof p.storageIntegrityOk === 'boolean' ? p.storageIntegrityOk : null,
      ramBandwidthMbps: typeof p.ramBandwidthMbps === 'number' ? p.ramBandwidthMbps : undefined,
      ramIntegrityOk: typeof p.ramIntegrityOk === 'boolean' ? p.ramIntegrityOk : null,
      acousticLoopbackPassed:
        typeof p.acousticLoopbackPassed === 'boolean' ? p.acousticLoopbackPassed : null,
      acousticToneSnrDb: typeof p.acousticToneSnrDb === 'number' ? p.acousticToneSnrDb : undefined,
      vibrationAutoVerified:
        typeof p.vibrationAutoVerified === 'boolean' ? p.vibrationAutoVerified : null,
      earpieceAutoPassed: typeof p.earpieceAutoPassed === 'boolean' ? p.earpieceAutoPassed : null,
      earpieceToneSnrDb: typeof p.earpieceToneSnrDb === 'number' ? p.earpieceToneSnrDb : undefined,
      topMicAutoPassed: typeof p.topMicAutoPassed === 'boolean' ? p.topMicAutoPassed : null,
      topMicToneSnrDb: typeof p.topMicToneSnrDb === 'number' ? p.topMicToneSnrDb : undefined,
      torchAutoVerified: typeof p.torchAutoVerified === 'boolean' ? p.torchAutoVerified : null,
      guidedStageDone: p.guidedStageDone === true,
      vibrationAccelPeak:
        typeof p.vibrationAccelPeak === 'number' ? p.vibrationAccelPeak : undefined,
      cameraLiveOpenPassed:
        typeof p.cameraLiveOpenPassed === 'boolean' ? p.cameraLiveOpenPassed : null,
      cameraLiveOpenedCount:
        typeof p.cameraLiveOpenedCount === 'number' ? p.cameraLiveOpenedCount : undefined,
      cameraLiveError: typeof p.cameraLiveError === 'string' ? p.cameraLiveError : undefined,
      stressOnBattery: typeof p.stressOnBattery === 'boolean' ? p.stressOnBattery : null,
      stressPeakDrawMa: typeof p.stressPeakDrawMa === 'number' ? p.stressPeakDrawMa : undefined,
      stressVoltChanges: typeof p.stressVoltChanges === 'number' ? p.stressVoltChanges : undefined,
      attestationChain:
        Array.isArray(p.attestationChain) &&
        p.attestationChain.length <= 10 &&
        p.attestationChain.every((c: unknown) => typeof c === 'string' && c.length < 16384)
          ? (p.attestationChain as string[])
          : undefined,
      attestationChallenge:
        typeof p.attestationChallenge === 'string' && /^[0-9a-f]{16,128}$/i.test(p.attestationChallenge)
          ? p.attestationChallenge
          : undefined,
      attestationError:
        typeof p.attestationError === 'string' ? p.attestationError.slice(0, 300) : undefined,

      updatedAtIso: new Date().toISOString(),
    };
    return latestApkTelemetry;
  } catch {
    return latestApkTelemetry;
  }
}

/**
 * Returns an HTTP status code to reject with, or null when the request is acceptable.
 * - Browsers always send an Origin header on cross-site POSTs: the APK never does.
 * - Requiring application/json forces a CORS preflight which this server never approves.
 * - The session token proves the sender was launched by this SamCheck instance.
 */
export function validateTelemetryRequest(headers: http.IncomingHttpHeaders): number | null {
  if (headers.origin) return 403;
  const contentType = String(headers['content-type'] || '').toLowerCase();
  if (!contentType.startsWith('application/json')) return 415;
  const token = headers['x-samcheck-token'];
  if (token !== TELEMETRY_SESSION_TOKEN) return 401;
  return null;
}

export async function ensureApkTelemetryServer(): Promise<number> {
  if (serverInstance) {
    return APK_TELEMETRY_PORT;
  }

  return new Promise((resolve, reject) => {
    const srv = http.createServer((req, res) => {
      if (req.method === 'POST' && req.url?.startsWith('/apk-telemetry')) {
        const rejection = validateTelemetryRequest(req.headers);
        if (rejection) {
          res.writeHead(rejection, { 'Content-Type': 'application/json' });
          res.end('{"ok":false}');
          req.resume();
          return;
        }
        const chunks: Buffer[] = [];
        let size = 0;
        let aborted = false;
        req.on('data', (chunk: Buffer) => {
          if (aborted) return;
          size += chunk.length;
          if (size > MAX_TELEMETRY_BODY_BYTES) {
            aborted = true;
            res.writeHead(413, { 'Content-Type': 'application/json' });
            res.end('{"ok":false}');
            req.destroy();
            return;
          }
          chunks.push(chunk);
        });
        req.on('end', () => {
          if (aborted) return;
          ingestApkTelemetryPayload(Buffer.concat(chunks).toString('utf8'));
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
