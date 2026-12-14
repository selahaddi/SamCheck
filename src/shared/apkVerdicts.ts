import { CompanionApkTelemetry } from './types';

/**
 * Turns companion-APK telemetry into a checklist verdict (true = Sağlam, false = Kusurlu,
 * null = not decided yet).
 *
 * 1. A verdict the user gave on the phone always wins.
 * 2. Otherwise automatic measurements decide, but only towards "Sağlam": a failed automatic
 *    measurement can also come from a noisy room or a hand on the phone, so it leaves the item
 *    open for a manual look (the risk engine still reports the failed measurement as a finding).
 */
export function resolveApkVerdictForItem(itemId: string, tele: CompanionApkTelemetry): boolean | null {
  switch (itemId) {
    case 'amoled-black-burnin':
      // needs human eyes (burn-in / LCD bleed)
      return tele.amoledPass;

    case 'multitouch-edge':
      if (tele.touchPass !== null) return tele.touchPass;
      return tele.touchGridPassed && tele.maxTouchPoints >= 5 ? true : null;

    case 'proximity-light-sensors':
      if (tele.sensorsPass !== null) return tele.sensorsPass;
      return tele.proximityPassed && (tele.lightPassed || tele.gyroPassed) ? true : null;

    case 'earpiece-speaker':
      if (tele.audioPass !== null) return tele.audioPass;
      // loudspeaker heard by the mic + earpiece heard by the mic
      return tele.acousticLoopbackPassed === true && tele.earpieceAutoPassed === true ? true : null;

    case 'microphone-db':
      if (tele.micVerdict !== null) return tele.micVerdict;
      // bottom mic heard the loudspeaker tone; top mic must not have failed
      if (tele.acousticLoopbackPassed === true && tele.topMicAutoPassed !== false) return true;
      return tele.micPassed ? true : null;

    case 'buttons-vibration':
      if (tele.keysVibPass !== null) return tele.keysVibPass;
      return tele.volumeUpPressed &&
        tele.volumeDownPressed &&
        (tele.vibrationAutoVerified === true || tele.vibrationTriggered)
        ? true
        : null;

    case 'camera-torch-imei':
      if (tele.cameraTorchPass !== null) return tele.cameraTorchPass;
      // every camera opened live + camera service confirmed the torch switched on
      return tele.cameraLiveOpenPassed === true && tele.torchAutoVerified === true ? true : null;

    case 'body-chin-barometer':
      if (tele.bodySealPass !== null) return tele.bodySealPass;
      return tele.barometerSealPassed ? true : null;

    default:
      return null;
  }
}

/** Items that still need a human after the automatic + guided run (for the "what's left" hint). */
export const HUMAN_ONLY_ITEM_HINTS: Record<string, string> = {
  'amoled-black-burnin': 'Ekran yanığı / leke: telefondaki "Ekran" testinde renklere bakın',
  'multitouch-edge': 'Dokunmatik: telefondaki ızgarayı parmağınızla boyayın',
  'body-chin-barometer': 'Kasa ve alt çerçeve: gözle kontrol edin',
};
