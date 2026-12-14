import { CompanionApkTelemetry } from './types';

export interface ApkVerdictDetail {
  /** true = Sağlam, false = Kusurlu, null = not decided yet */
  verdict: boolean | null;
  /** true when the phone measured it by itself (no Sağlam/Kusurlu tap needed) */
  automatic: boolean;
}

/** Evidence the phone produced by itself for each checklist item (true = clearly working). */
function automaticEvidence(itemId: string, tele: CompanionApkTelemetry): boolean {
  switch (itemId) {
    case 'multitouch-edge':
      return tele.touchGridPassed && tele.maxTouchPoints >= 5;
    case 'proximity-light-sensors':
      return tele.proximityPassed && (tele.lightPassed || tele.gyroPassed);
    case 'earpiece-speaker':
      // loudspeaker heard by the mic + earpiece heard by the mic
      return tele.acousticLoopbackPassed === true && tele.earpieceAutoPassed === true;
    case 'microphone-db':
      // bottom mic heard the loudspeaker tone; top mic must not have failed
      return (tele.acousticLoopbackPassed === true && tele.topMicAutoPassed !== false) || tele.micPassed;
    case 'buttons-vibration':
      return (
        tele.volumeUpPressed &&
        tele.volumeDownPressed &&
        (tele.vibrationAutoVerified === true || tele.vibrationTriggered)
      );
    case 'camera-torch-imei':
      // every camera opened live + camera service confirmed the torch switched on
      return tele.cameraLiveOpenPassed === true && tele.torchAutoVerified === true;
    case 'body-chin-barometer':
      return tele.barometerSealPassed;
    default:
      // amoled-black-burnin: needs human eyes (burn-in / LCD bleed)
      return false;
  }
}

/** The Sağlam / Kusurlu answer given on the phone for each item. */
function phoneVerdict(itemId: string, tele: CompanionApkTelemetry): boolean | null {
  switch (itemId) {
    case 'amoled-black-burnin':
      return tele.amoledPass;
    case 'multitouch-edge':
      return tele.touchPass;
    case 'proximity-light-sensors':
      return tele.sensorsPass;
    case 'earpiece-speaker':
      return tele.audioPass;
    case 'microphone-db':
      return tele.micVerdict;
    case 'buttons-vibration':
      return tele.keysVibPass;
    case 'camera-torch-imei':
      return tele.cameraTorchPass;
    case 'body-chin-barometer':
      return tele.bodySealPass;
    default:
      return null;
  }
}

/**
 * Turns companion-APK telemetry into a checklist verdict.
 *
 * 1. "Kusurlu" given on the phone always wins.
 * 2. Automatic measurements decide, but only towards "Sağlam": a failed automatic measurement
 *    can also come from a noisy room or a hand on the phone, so it leaves the item open for a
 *    manual look (the risk engine still reports the failed measurement as a finding).
 * 3. Otherwise the "Sağlam" given on the phone.
 */
export function resolveApkVerdictDetail(itemId: string, tele: CompanionApkTelemetry): ApkVerdictDetail {
  const user = phoneVerdict(itemId, tele);
  if (user === false) return { verdict: false, automatic: false };
  if (automaticEvidence(itemId, tele)) return { verdict: true, automatic: true };
  if (user === true) return { verdict: true, automatic: false };
  return { verdict: null, automatic: false };
}

export function resolveApkVerdictForItem(itemId: string, tele: CompanionApkTelemetry): boolean | null {
  return resolveApkVerdictDetail(itemId, tele).verdict;
}

// ---------------------------------------------------------------- automatic measurement list

export type MeasurementStatus = 'pass' | 'fail' | 'missed' | 'na' | 'pending';

export interface AutoMeasurement {
  id: string;
  label: string;
  status: MeasurementStatus;
  /** short plain-Turkish result text */
  detail: string;
}

function boolRow(
  id: string,
  label: string,
  value: boolean | null | undefined,
  done: boolean,
  passText: string,
  failText: string,
  failStatus: MeasurementStatus = 'fail'
): AutoMeasurement {
  if (value === true) return { id, label, status: 'pass', detail: passText };
  if (value === false) return { id, label, status: failStatus, detail: failText };
  return done
    ? { id, label, status: 'na', detail: 'Ölçülemedi' }
    : { id, label, status: 'pending', detail: 'Otomatik testte ölçülecek' };
}

/** What the automatic run measured, as simple rows for the Tests page. */
export function buildAutoMeasurements(tele: CompanionApkTelemetry | null | undefined): AutoMeasurement[] {
  if (!tele) return [];
  const done = tele.autoStressCompleted === true;
  const guided = tele.guidedStageDone === true;
  const rows: AutoMeasurement[] = [];

  rows.push(
    boolRow(
      'cameras',
      'Kameralar',
      tele.cameraLiveOpenPassed,
      done,
      `${tele.cameraLiveOpenedCount || 1} kamera açıldı`,
      tele.cameraLiveError ? `Açılamadı: ${tele.cameraLiveError}` : 'Kamera açılamadı'
    )
  );
  rows.push(boolRow('torch', 'Arka fener', tele.torchAutoVerified, done, 'Yandı (sistem onayladı)', 'Fener açılamadı'));
  rows.push(
    boolRow('vibration', 'Titreşim motoru', tele.vibrationAutoVerified, done, 'Titreşim hissedildi (sensörle)', 'Titreşim algılanmadı', 'missed')
  );
  rows.push(
    boolRow(
      'speaker',
      'Ana hoparlör ve alt mikrofon',
      tele.acousticLoopbackPassed,
      done,
      'Ses duyuldu',
      'Ses net duyulmadı (ortam gürültüsü olabilir)',
      'missed'
    )
  );
  rows.push(
    boolRow('earpiece', 'Üst ahize (arama hoparlörü)', tele.earpieceAutoPassed, done, 'Ses duyuldu', 'Ses duyulmadı', 'missed')
  );
  rows.push(boolRow('topmic', 'Üst mikrofon', tele.topMicAutoPassed, done, 'Ses duyuldu', 'Ses duyulmadı', 'missed'));

  const keysOk = tele.volumeUpPressed && tele.volumeDownPressed;
  rows.push({
    id: 'keys',
    label: 'Ses + / Ses − tuşları',
    status: keysOk ? 'pass' : guided ? 'missed' : 'pending',
    detail: keysOk
      ? 'İki tuş da algılandı'
      : guided
      ? `Algılanmadı${tele.volumeUpPressed ? ' (Ses − çalışmıyor)' : tele.volumeDownPressed ? ' (Ses + çalışmıyor)' : ''} — tuşlar bozuk olabilir`
      : 'Otomatik testte sorulacak',
  });

  const sensor = (id: string, label: string, ok: boolean): AutoMeasurement => ({
    id,
    label,
    status: ok ? 'pass' : guided ? 'missed' : 'pending',
    detail: ok ? 'Tepki verdi' : guided ? 'Tepki algılanmadı' : 'Otomatik testte sorulacak',
  });
  rows.push(sensor('proximity', 'Yakınlık sensörü', tele.proximityPassed));
  rows.push(sensor('light', 'Işık sensörü', tele.lightPassed));
  rows.push(sensor('gyro', 'Jiroskop', tele.gyroPassed));

  rows.push(boolRow('ram', 'RAM bellek', tele.ramIntegrityOk, done, 'Hatasız', 'Bellek hatası bulundu!'));
  rows.push(boolRow('storage', 'Depolama', tele.storageIntegrityOk, done, 'Hatasız', 'Yazma/okuma hatası bulundu!'));

  let battery: AutoMeasurement;
  if (!done) {
    battery = { id: 'battery', label: 'Pil yük testi', status: 'pending', detail: 'Otomatik testte yapılacak' };
  } else if (tele.stressOnBattery !== true) {
    battery = { id: 'battery', label: 'Pil yük testi', status: 'na', detail: 'Kablo takılıyken yapıldı — kesin değil' };
  } else if (tele.stressVoltChanges === 0) {
    battery = { id: 'battery', label: 'Pil yük testi', status: 'na', detail: 'Telefon voltajı yenilemedi — ölçülemedi' };
  } else {
    const sag = tele.stressVoltSagMv ?? 0;
    battery = {
      id: 'battery',
      label: 'Pil yük testi',
      status: sag >= 280 ? 'fail' : sag >= 200 ? 'missed' : 'pass',
      detail: `Yükte voltaj düşüşü ${sag} mV${sag >= 280 ? ' — pil zayıf' : sag >= 200 ? ' — sınırda' : ''}`,
    };
  }
  rows.push(battery);
  return rows;
}
