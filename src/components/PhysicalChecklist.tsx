import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  CircleDashed,
  Download,
  Hand,
  Loader2,
  MinusCircle,
  Play,
  RotateCcw,
  Sparkles,
  Square,
  Trash2,
  TriangleAlert,
  X,
  XCircle,
} from 'lucide-react';
import {
  ChecklistStatus,
  CompanionApkTelemetry,
  CosmeticAssessment,
  ForcedTestActionType,
  KernelInputSessionState,
  PhysicalCheckItem,
} from '../shared/types';
import { computeCtiaCosmeticGrade, DEFAULT_COSMETIC_ASSESSMENT } from '../shared/cosmeticGrading';
import {
  pollKernelInputBridge,
  startKernelGhostTouchBridge,
  startKernelKeySessionBridge,
  stopKernelInputBridge,
  triggerForcedHardwareTest,
} from '../lib/bridge';
import { AutoMeasurement, buildAutoMeasurements, MeasurementStatus } from '../shared/apkVerdicts';

interface PhysicalChecklistProps {
  items: PhysicalCheckItem[];
  expertNote: string;
  isDemo: boolean;
  hasBarometer: boolean;
  companionInstalled?: boolean;
  apkTelemetry?: CompanionApkTelemetry | null;
  onUpdateStatus: (id: string, status: ChecklistStatus) => void;
  onUpdateNote: (note: string) => void;
  onReset: () => void;
  onRefreshDevice: () => void;
  /** Called after the one-click automatic inspection started (e.g. opens e-Devlet with the IMEI) */
  onAutoInspectionStarted?: () => void;
  /** CTIA V5.1 cosmetic assessment & SIM tray physical LDI strip */
  cosmeticAssessment?: CosmeticAssessment;
  onUpdateCosmetic?: (next: CosmeticAssessment) => void;
  hasFrpOrMdmLock?: boolean;
}

/** Short titles + one-line instructions; the long original hint stays under "Nasıl yapılır?". */
const ITEM_TEXT: Record<string, { title: string; todo: string }> = {
  'amoled-black-burnin': {
    title: 'Ekran: leke, yanık, ışık sızması',
    todo: 'Telefonda renk testini açın; renkleri gezip leke, gölge veya kenardan ışık sızması arayın.',
  },
  'multitouch-edge': {
    title: 'Dokunmatik ekran',
    todo: 'Telefondaki ızgarayı parmağınızla boyayın; ölü bölge olmamalı.',
  },
  'proximity-light-sensors': {
    title: 'Yakınlık, ışık ve hareket sensörleri',
    todo: 'Elinizi ekranın üstüne yaklaştırın, ekranı kapatıp açın, telefonu çevirin.',
  },
  'earpiece-speaker': {
    title: 'Üst ahize ve ana hoparlör',
    todo: 'İki hoparlörü de çalıp sesin net, cızırtısız olduğunu dinleyin.',
  },
  'microphone-db': {
    title: 'Mikrofon',
    todo: 'Mikrofon testinde 3 saniye konuşun; ses çubuğu yükselmeli.',
  },
  'buttons-vibration': {
    title: 'Yan tuşlar ve titreşim',
    todo: 'Ses + ve Ses − tuşlarına basın; titreşimi hissedin.',
  },
  'camera-torch-imei': {
    title: 'Kamera ve fener',
    todo: 'Kamerayı açıp netlemeye bakın; feneri yakıp söndürün.',
  },
  'body-chin-barometer': {
    title: 'Kasa ve alt çerçeve',
    todo: 'Kasada çatlak, şişme, açıklık ve ekranın alt çerçevesinin normalden kalın olup olmadığına bakın.',
  },
};

const STATUS_ICON: Record<MeasurementStatus, React.ReactNode> = {
  pass: <CheckCircle2 size={16} />,
  fail: <XCircle size={16} />,
  missed: <TriangleAlert size={16} />,
  na: <MinusCircle size={16} />,
  pending: <CircleDashed size={16} />,
};

/** A warning shown on a manual item when the automatic run could not detect it. */
function autoHintFor(itemId: string, rows: AutoMeasurement[]): string | null {
  const find = (id: string) => rows.find((r) => r.id === id);
  const keys = find('keys');
  if (itemId === 'buttons-vibration' && keys?.status === 'missed') {
    return `Otomatik test: ${keys.detail}. Tuşa basınca tepki yoksa "Kusurlu" seçin.`;
  }
  if (itemId === 'proximity-light-sensors' && find('proximity')?.status === 'missed') {
    return 'Otomatik testte yakınlık sensörü tepki vermedi.';
  }
  if (itemId === 'earpiece-speaker' && (find('earpiece')?.status === 'missed' || find('speaker')?.status === 'missed')) {
    return 'Otomatik testte ses net duyulamadı; sessiz bir ortamda kulakla dinleyin.';
  }
  if (itemId === 'camera-torch-imei' && (find('cameras')?.status === 'fail' || find('torch')?.status === 'fail')) {
    return 'Otomatik testte kamera veya fener açılamadı.';
  }
  return null;
}

export const PhysicalChecklist: React.FC<PhysicalChecklistProps> = ({
  items,
  expertNote,
  isDemo,
  hasBarometer,
  companionInstalled = false,
  apkTelemetry,
  onUpdateStatus,
  onUpdateNote,
  onReset,
  onRefreshDevice,
  onAutoInspectionStarted,
  cosmeticAssessment,
  onUpdateCosmetic,
  hasFrpOrMdmLock = false,
}) => {
  const [runningKey, setRunningKey] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [actionFeedback, setActionFeedback] = useState<Record<string, { ok: boolean; text: string }>>({});
  const [kernelState, setKernelState] = useState<KernelInputSessionState | null>(null);

  useEffect(() => {
    if (!kernelState?.running) return;
    const id = window.setInterval(async () => {
      try {
        const next = await pollKernelInputBridge();
        setKernelState(next);
      } catch {
        // ignore transient poll errors
      }
    }, 400);
    return () => window.clearInterval(id);
  }, [kernelState?.running]);

  useEffect(() => {
    return () => {
      void stopKernelInputBridge().catch(() => undefined);
    };
  }, []);

  const startKernelKeys = async () => {
    setRunningKey('kernel_keys');
    try {
      const st = await startKernelKeySessionBridge();
      setKernelState(st);
    } finally {
      setRunningKey(null);
    }
  };

  const startKernelGhostTouch = async () => {
    setRunningKey('kernel_ghost_touch');
    try {
      const st = await startKernelGhostTouchBridge();
      setKernelState(st);
    } finally {
      setRunningKey(null);
    }
  };

  const stopKernelTest = async () => {
    const st = await stopKernelInputBridge();
    setKernelState(st);
  };

  const tele = apkTelemetry ?? null;
  const measurements = buildAutoMeasurements(tele);
  const autoItems = items.filter((i) => i.autoVerified && i.status !== 'unchecked');
  const manualItems = items.filter((i) => !(i.autoVerified && i.status !== 'unchecked'));
  const manualLeft = manualItems.filter((i) => i.status === 'unchecked').length;
  const failCount = items.filter((i) => i.status === 'fail').length;
  const running = Boolean(tele?.autoStressRunning);
  const busy = runningKey !== null;

  const runGlobal = async (action: 'install_and_open_apk' | 'uninstall_apk' | 'apk_auto_stress_test') => {
    setRunningKey(action);
    setBannerMsg(null);
    try {
      const res = await triggerForcedHardwareTest(action);
      setBannerMsg({ ok: res.ok, text: res.message });
      onRefreshDevice();
      if (res.ok && action === 'apk_auto_stress_test') onAutoInspectionStarted?.();
    } finally {
      setRunningKey(null);
    }
  };

  const runItemAction = async (itemId: string, action: ForcedTestActionType) => {
    setRunningKey(`${itemId}:${action}`);
    try {
      const res = await triggerForcedHardwareTest(action);
      setActionFeedback((prev) => ({ ...prev, [itemId]: { ok: res.ok, text: res.message } }));
      onRefreshDevice();
    } finally {
      setRunningKey(null);
    }
  };

  const resetAll = async () => {
    onReset();
    setActionFeedback({});
    setBannerMsg(null);
    if (!isDemo) {
      await triggerForcedHardwareTest('reset_apk_tests');
      onRefreshDevice();
    }
  };

  return (
    <div className="pro-section-stack tests-page">
      {/* ---------------- 1. Automatic test ---------------- */}
      <section className="card t-card">
        <div className="t-head">
          <span className="t-step">1</span>
          <div className="t-head-text">
            <h2>Otomatik test</h2>
            <p>
              Telefon kendi kendini ölçer (yaklaşık 3 dakika). Telefon titreyip bir şey istediğinde —
              tuşa basmak, kabloyu çıkarmak gibi — onu yapmanız yeterli.
            </p>
          </div>
          <div className="t-head-actions">
            <button
              type="button"
              className="btn btn-primary"
              disabled={isDemo || busy || running}
              onClick={() => runGlobal('apk_auto_stress_test')}
            >
              {running || runningKey === 'apk_auto_stress_test' ? (
                <Loader2 size={16} className="spin" />
              ) : (
                <Play size={16} />
              )}
              <span>
                {running
                  ? `Çalışıyor %${tele?.autoStressProgress || 0}`
                  : runningKey === 'apk_auto_stress_test'
                  ? 'Başlatılıyor...'
                  : tele?.autoStressCompleted
                  ? 'Yeniden Başlat'
                  : 'Otomatik Testi Başlat'}
              </span>
            </button>
            {!isDemo && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={busy}
                onClick={() => runGlobal('install_and_open_apk')}
                title="Test uygulamasını telefona kurar veya açar"
              >
                <Download size={14} />
                <span>{companionInstalled ? 'Test uygulamasını aç' : 'Test uygulamasını kur'}</span>
              </button>
            )}
          </div>
        </div>

        {isDemo && <p className="t-muted">Örnek cihaz modunda otomatik test çalıştırılamaz.</p>}

        {running && (
          <div className="t-live">
            <div className="t-live-text">
              <Hand size={16} />
              <span>
                <strong>Telefonda şu an:</strong> {tele?.autoStressStage || 'Test yürütülüyor...'}
              </span>
            </div>
            <div className="progress-track">
              <div
                className="progress-fill bar-blue"
                style={{ width: `${Math.min(100, Math.max(4, tele?.autoStressProgress || 4))}%` }}
              />
            </div>
          </div>
        )}

        {bannerMsg && !running && (
          <div className={`forced-feedback ${bannerMsg.ok ? 'fb-ok' : 'fb-warn'}`}>{bannerMsg.text}</div>
        )}

        {measurements.length > 0 && (
          <ul className="t-measure-list">
            {measurements.map((m) => (
              <li key={m.id} className={`t-measure ms-${m.status}`}>
                <span className="t-measure-icon">{STATUS_ICON[m.status]}</span>
                <span className="t-measure-label">{m.label}</span>
                <span className="t-measure-detail">{m.detail}</span>
              </li>
            ))}
          </ul>
        )}

        {autoItems.length > 0 && (
          <div className="t-auto-items">
            <Sparkles size={15} />
            <span>
              Kontrol listesinde otomatik onaylananlar:{' '}
              <strong>{autoItems.map((i) => ITEM_TEXT[i.id]?.title ?? i.label).join(', ')}</strong>
            </span>
          </div>
        )}

        {tele && <TechnicalDetails tele={tele} />}

        {/* Kernel-level key, switch & contactless ghost-touch scanner (root-free getevent) */}
        {!isDemo && (
          <div className="t-kernel-box" style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--border-subtle, rgba(148,163,184,0.2))' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <div>
                <strong style={{ fontSize: 13.5 }}>Çekirdek Tuş &amp; Hayalet Dokunma Taraması</strong>
                <p className="t-muted" style={{ margin: '2px 0 0', fontSize: 12.2 }}>
                  USB penceresi çıksa bile Ses+/Ses−/Güç tuşlarını, S Pen/kapak anahtarlarını ve 15 sn temassız dokunmatik parazitini doğrudan çekirdekten okur.
                </p>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={busy || Boolean(kernelState?.running)}
                  onClick={startKernelKeys}
                >
                  <Play size={13} />
                  <span>Çekirdek Tuş Testi</span>
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={busy || Boolean(kernelState?.running)}
                  onClick={startKernelGhostTouch}
                >
                  <Play size={13} />
                  <span>15 sn Hayalet Dokunma</span>
                </button>
                {kernelState?.running && (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={stopKernelTest}>
                    <Square size={13} />
                    <span>Durdur ({kernelState.remainingSec} sn)</span>
                  </button>
                )}
              </div>
            </div>

            {kernelState && kernelState.mode !== 'idle' && (
              <div
                className={`forced-feedback ${
                  kernelState.ghostTouchVerdict === 'needs_wireless_verify' ||
                  kernelState.ghostTouchVerdict === 'error' ||
                  kernelState.keys.volumeUp.stuckDown ||
                  kernelState.keys.volumeDown.stuckDown ||
                  kernelState.keys.power.stuckDown
                    ? 'fb-warn'
                    : 'fb-ok'
                }`}
                style={{ marginTop: 10 }}
              >
                <div>{kernelState.message}</div>
                {kernelState.mode === 'keys' && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 6, fontSize: 12.2 }}>
                    <span>
                      Ses +: <strong>{kernelState.keys.volumeUp.stuckDown ? 'TAKILI!' : kernelState.keys.volumeUp.pressedOk ? 'OK ✓' : 'Bekliyor'}</strong>
                    </span>
                    <span>
                      Ses −: <strong>{kernelState.keys.volumeDown.stuckDown ? 'TAKILI!' : kernelState.keys.volumeDown.pressedOk ? 'OK ✓' : 'Bekliyor'}</strong>
                    </span>
                    <span>
                      Güç: <strong>{kernelState.keys.power.stuckDown ? 'TAKILI!' : kernelState.keys.power.pressedOk ? 'OK ✓' : 'Bekliyor'}</strong>
                    </span>
                    {kernelState.switches.sPenSupported && (
                      <span>
                        S Pen: <strong>{kernelState.switches.sPenToggled ? 'Algılandı ✓' : 'Çıkarıp takın'}</strong>
                      </span>
                    )}
                    {kernelState.switches.lidSupported && (
                      <span>
                        Kapak / Hall: <strong>{kernelState.switches.lidToggled ? 'Algılandı ✓' : 'Mıknatıs/Kapak'}</strong>
                      </span>
                    )}
                    {kernelState.switches.headphoneSupported && (
                      <span>
                        Kulaklık Jakı: <strong>{kernelState.switches.headphoneToggled ? 'Algılandı ✓' : 'Jak takın'}</strong>
                      </span>
                    )}
                  </div>
                )}
                {kernelState.mode === 'ghost_touch' &&
                  kernelState.ghostTouchVerdict === 'needs_wireless_verify' && (
                    <div style={{ marginTop: 8 }}>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={busy}
                        onClick={() => runItemAction('multitouch-edge', 'apk_ghost_touch_test')}
                      >
                        <Play size={13} />
                        <span>Kablosuz (Pilde) 10 sn Doğrula</span>
                      </button>
                    </div>
                  )}
              </div>
            )}

            {tele && tele.wirelessGhostTouchVerified === true && (
              <div
                className={`forced-feedback ${(tele.wirelessGhostTouchEvents ?? 0) === 0 ? 'fb-ok' : 'fb-warn'}`}
                style={{ marginTop: 8 }}
              >
                {(tele.wirelessGhostTouchEvents ?? 0) === 0
                  ? 'Kablosuz (pilde) 10 sn doğrulama temiz — hayalet dokunma yok.'
                  : `Kablosuz (pilde) doğrulamada ${tele.wirelessGhostTouchEvents ?? 1} adet kendiliğinden dokunma doğrulandı!`}
              </div>
            )}
          </div>
        )}
      </section>

      {/* ---------------- 2. Manual checks ---------------- */}
      <section className="card t-card">
        <div className="t-head">
          <span className="t-step">2</span>
          <div className="t-head-text">
            <h2>Sizin bakmanız gerekenler</h2>
            <p>
              {manualItems.length === 0
                ? 'Elle kontrol edilecek madde kalmadı.'
                : manualLeft === 0
                ? 'Hepsi işaretlendi.'
                : `${manualLeft} madde bekliyor. Telefonda bakıp Sağlam veya Kusurlu seçin.`}
              {failCount > 0 && <strong className="text-red"> {failCount} kusurlu.</strong>}
            </p>
          </div>
        </div>

        <div className="t-manual-list">
          {manualItems.map((item, idx) => {
            const text = ITEM_TEXT[item.id] ?? { title: item.label, todo: item.hint };
            const fb = actionFeedback[item.id];
            const warn = autoHintFor(item.id, measurements);
            const actionLabel =
              item.forcedAction === 'apk_barometer_test' && !hasBarometer && !isDemo
                ? 'Kasa kartını aç'
                : 'Telefonda aç';
            return (
              <div
                key={item.id}
                className={`t-manual ${item.status === 'pass' ? 'is-pass' : item.status === 'fail' ? 'is-fail' : ''}`}
              >
                <div className="t-manual-main">
                  <span className="t-manual-num">{idx + 1}</span>
                  <div className="t-manual-text">
                    <strong>{text.title}</strong>
                    <span>{text.todo}</span>
                    {warn && (
                      <span className="t-manual-warn">
                        <TriangleAlert size={13} /> {warn}
                      </span>
                    )}
                  </div>
                  <div className="t-manual-actions">
                    {item.forcedAction && !isDemo && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        disabled={busy}
                        onClick={() => runItemAction(item.id, item.forcedAction!)}
                      >
                        <Play size={13} />
                        <span>{runningKey === `${item.id}:${item.forcedAction}` ? 'Açılıyor...' : actionLabel}</span>
                      </button>
                    )}
                    <div className="checklist-buttons" role="group" aria-label={text.title}>
                      <button
                        type="button"
                        className={`check-toggle toggle-pass ${item.status === 'pass' ? 'active' : ''}`}
                        onClick={() => onUpdateStatus(item.id, item.status === 'pass' ? 'unchecked' : 'pass')}
                      >
                        <Check size={15} />
                        <span>Sağlam</span>
                      </button>
                      <button
                        type="button"
                        className={`check-toggle toggle-fail ${item.status === 'fail' ? 'active' : ''}`}
                        onClick={() => onUpdateStatus(item.id, item.status === 'fail' ? 'unchecked' : 'fail')}
                      >
                        <X size={15} />
                        <span>Kusurlu</span>
                      </button>
                    </div>
                  </div>
                </div>
                <details className="t-howto">
                  <summary>
                    <ChevronDown size={13} /> Nasıl yapılır?
                  </summary>
                  <p>{item.hint}</p>
                  {item.secondaryAction && !isDemo && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={busy}
                      onClick={() => runItemAction(item.id, item.secondaryAction!)}
                    >
                      <Play size={13} />
                      <span>{item.secondaryActionLabel || 'Ek test'}</span>
                    </button>
                  )}
                </details>
                {fb && <div className={`forced-feedback ${fb.ok ? 'fb-ok' : 'fb-warn'}`}>{fb.text}</div>}
              </div>
            );
          })}
        </div>
      </section>

      {/* ---------------- 2b. CTIA V5.1 Cosmetic Grading & SIM Tray LDI ---------------- */}
      {(() => {
        const currentCosmetic = cosmeticAssessment ?? DEFAULT_COSMETIC_ASSESSMENT;
        const applyCosmetic = (
          patch: Partial<Pick<CosmeticAssessment, 'screenGlass' | 'bodyFrame' | 'cameraGlass' | 'simTrayLdi'>>
        ) => {
          if (!onUpdateCosmetic) return;
          const next = computeCtiaCosmeticGrade(
            {
              screenGlass: patch.screenGlass ?? currentCosmetic.screenGlass,
              bodyFrame: patch.bodyFrame ?? currentCosmetic.bodyFrame,
              cameraGlass: patch.cameraGlass ?? currentCosmetic.cameraGlass,
              simTrayLdi: patch.simTrayLdi ?? currentCosmetic.simTrayLdi,
            },
            { hasFrpOrMdmLock, hasCriticalHardwareFault: failCount > 0 }
          );
          onUpdateCosmetic(next);
        };
        return (
          <section className="card t-card">
            <div className="t-head">
              <span className="t-step">★</span>
              <div className="t-head-text">
                <h2>Kozmetik Durum (CTIA V5.1) &amp; SIM Tepsisi Sıvı Etiketi (LDI)</h2>
                <p>
                  Ekran, kasa, kamera camı ve SIM tepsisindeki fiziksel sıvı etiketini seçin — sınıf otomatik hesaplanıp rapora eklenir.
                </p>
              </div>
              <span
                className={`status-pill ${
                  currentCosmetic.grade === 'A+' || currentCosmetic.grade === 'A'
                    ? 'pill-green'
                    : currentCosmetic.grade === 'D'
                    ? 'pill-red'
                    : 'pill-amber'
                }`}
              >
                Sınıf: {currentCosmetic.grade}
              </span>
            </div>

            <div className="imei-inputs-grid" style={{ marginTop: 10 }}>
              <div className="imei-field">
                <label>Ekran Camı</label>
                <div className="btk-pills-row">
                  {([
                    ['mint', 'Çiziksiz'],
                    ['light_scratches', 'Hafif Kılcal'],
                    ['deep_scratches', 'Derin Çizik'],
                    ['cracked', 'Çatlak / Kırık'],
                  ] as const).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      className={`btk-pill ${currentCosmetic.screenGlass === val ? 'active btk-good' : 'btk-muted'}`}
                      onClick={() => applyCosmetic({ screenGlass: val })}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              <div className="imei-field">
                <label>Kasa &amp; Arka Kapak</label>
                <div className="btk-pills-row">
                  {([
                    ['mint', 'Kusursuz'],
                    ['minor_wear', 'Hafif İz'],
                    ['dents_scuffs', 'Darbe / Ezik'],
                    ['cracked_bent', 'Kırık / Eğik'],
                  ] as const).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      className={`btk-pill ${currentCosmetic.bodyFrame === val ? 'active btk-good' : 'btk-muted'}`}
                      onClick={() => applyCosmetic({ bodyFrame: val })}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              <div className="imei-field">
                <label>Kamera Camı</label>
                <div className="btk-pills-row">
                  {([
                    ['mint', 'Temiz'],
                    ['light_scratches', 'Çizikli'],
                    ['cracked', 'Çatlak / Kırık'],
                  ] as const).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      className={`btk-pill ${currentCosmetic.cameraGlass === val ? 'active btk-good' : 'btk-muted'}`}
                      onClick={() => applyCosmetic({ cameraGlass: val })}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              <div className="imei-field">
                <label>SIM Tepsisi Sıvı Etiketi (LDI)</label>
                <div className="btk-pills-row">
                  {([
                    ['unchecked', 'Bakılmadı'],
                    ['white_dry', 'Beyaz (Kuru)'],
                    ['pink_red_triggered', 'Pembe / Kırmızı (Sıvı!)'],
                  ] as const).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      className={`btk-pill ${
                        currentCosmetic.simTrayLdi === val
                          ? val === 'pink_red_triggered'
                            ? 'active btk-bad'
                            : 'active btk-good'
                          : 'btk-muted'
                      }`}
                      onClick={() => applyCosmetic({ simTrayLdi: val })}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div
              className={`forced-feedback ${currentCosmetic.grade === 'D' ? 'fb-warn' : 'fb-ok'}`}
              style={{ marginTop: 10 }}
            >
              <strong>{currentCosmetic.gradeSummary}</strong>
              {currentCosmetic.downgradeReasons.length > 0 && (
                <span> — {currentCosmetic.downgradeReasons.join(' • ')}</span>
              )}
            </div>
          </section>
        );
      })()}

      {/* ---------------- 3. Note & finish ---------------- */}
      <section className="card t-card">
        <div className="t-head">
          <span className="t-step">3</span>
          <div className="t-head-text">
            <h2>Not ve bitiriş</h2>
            <p>Not rapora eklenir. Muayene bitince telefondaki test uygulamasını kaldırın.</p>
          </div>
        </div>
        <textarea
          id="expert-note-input"
          className="t-note"
          rows={2}
          aria-label="Ekspertiz notu"
          placeholder="Örn: Kasada ufak çizik var, ekran temiz..."
          value={expertNote}
          onChange={(e) => onUpdateNote(e.target.value)}
        />
        <div className="t-finish-actions">
          {companionInstalled && !isDemo && (
            <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => runGlobal('uninstall_apk')}>
              <Trash2 size={14} />
              <span>{runningKey === 'uninstall_apk' ? 'Temizleniyor...' : 'Muayeneyi bitir — telefonu temizle'}</span>
            </button>
          )}
          <button type="button" className="btn btn-ghost btn-sm" onClick={resetAll}>
            <RotateCcw size={14} />
            <span>Testleri sıfırla</span>
          </button>
        </div>
      </section>
    </div>
  );
};

/** All the technical numbers, folded away by default. */
const TechnicalDetails: React.FC<{ tele: CompanionApkTelemetry }> = ({ tele }) => {
  const rows: Array<[string, string]> = [
    ['İşlemci', `${tele.socModel || '-'} • ${tele.cpuCores || '-'} çekirdek${tele.cpuMaxMhz ? ` • ${tele.cpuMaxMhz} MHz` : ''}`],
    ['Grafik', tele.gpuRenderer || '-'],
    ...(tele.widevineLevel
      ? [['Widevine DRM', `${tele.widevineLevel}${tele.widevineSystemId ? ` (ID: ${tele.widevineSystemId})` : ''}`] as [string, string]]
      : []),
    ...(typeof tele.userCaCertCount === 'number'
      ? [['Kullanıcı CA Sertifikası', tele.userCaCertCount > 0 ? `${tele.userCaCertCount} adet kurulu!` : 'Yok (Temiz)'] as [string, string]]
      : []),
    ...(tele.oledCurrentMeasured
      ? [
          [
            'OLED Akım Farkı (Pilde)',
            `Siyah ${tele.oledBlackCurrentMa ?? 0} mA → Beyaz ${tele.oledWhiteCurrentMa ?? 0} mA (Δ+${tele.oledDeltaCurrentMa ?? 0} mA)`,
          ] as [string, string],
        ]
      : []),
    ...((tele.physicalCameraTotalCount ?? 0) > 0
      ? [
          [
            'Fiziksel Kamera Lensleri',
            `${tele.physicalCameraOpenedCount ?? 0}/${tele.physicalCameraTotalCount} kare • AF: ${tele.physicalCameraAfPassedCount ?? 0}/${tele.physicalCameraAfSupportedCount ?? 0}${tele.physicalCameraReport ? ` • ${tele.physicalCameraReport}` : ''}`,
          ] as [string, string],
        ]
      : []),
    ...(typeof tele.speakerThdPercent === 'number' && tele.speakerThdPercent >= 0
      ? [
          [
            'Hoparlör THD / Stereo / Mikrofon',
            `THD %${tele.speakerThdPercent.toFixed(1)}${
              typeof tele.stereoBalanceDiffDb === 'number' && tele.stereoBalanceDiffDb >= 0
                ? ` • Stereo fark ${tele.stereoBalanceDiffDb.toFixed(1)} dB`
                : ''
            }${
              (tele.builtinMicTotalCount ?? 0) > 0
                ? ` • Mikrofonlar ${tele.builtinMicPassedCount ?? 0}/${tele.builtinMicTotalCount}`
                : ''
            }`,
          ] as [string, string],
        ]
      : []),
    ...(tele.gnssPermissionGranted || tele.nfcTagDetected || tele.hasMagnetometer || tele.hasHingeSensor || tele.wirelessChargingDetected || (tele.storageRand4kIops ?? 0) > 0
      ? [
          [
            'GPS / NFC / Pusula / Qi / 4KB',
            [
              tele.gnssPermissionGranted
                ? `GPS: ${tele.gnssVisibleSatellites ?? 0} uydu (${tele.gnssMaxCn0DbHz ?? 0} dB-Hz)`
                : null,
              tele.nfcTagDetected ? `NFC Kart: OK (${tele.nfcTagUidHex || 'UID'})` : null,
              tele.hasMagnetometer && typeof tele.magneticFieldUt === 'number'
                ? `Pusula: ${tele.magneticFieldUt} µT`
                : null,
              tele.hasHingeSensor && typeof tele.hingeAngleDeg === 'number'
                ? `Menteşe: ${tele.hingeAngleDeg}° (${tele.displayCount ?? 1} ekran)`
                : null,
              tele.wirelessChargingDetected ? 'Qi Kablosuz Şarj: Algılandı ✓' : null,
              (tele.storageRand4kIops ?? 0) > 0 ? `UFS 4KB: ${tele.storageRand4kIops} IOPS` : null,
            ]
              .filter(Boolean)
              .join(' • '),
          ] as [string, string],
        ]
      : []),
    ['RAM', tele.totalRamMb ? `${(tele.totalRamMb / 1024).toFixed(1)} GB • ${tele.ramBandwidthMbps ?? '-'} MB/s` : '-'],
    ['Depolama hızı', `${tele.storageWriteMbps ?? '-'} MB/s yazma • ${tele.storageReadMbps ?? '-'} MB/s okuma`],
    [
      'Ekran',
      `${tele.physicalInches > 0 ? `${tele.physicalInches}"` : '-'} • ${tele.liveHz || '-'} Hz (en fazla ${
        tele.maxSupportedModeHz || tele.liveHz || '-'
      } Hz) • ${tele.isHdrSupported ? 'HDR' : 'HDR yok'}`,
    ],
    ['Dokunmatik', `${tele.maxTouchPoints} parmak • ızgara %${tele.edgeCoveragePercent}`],
    ['İşlemci yük testi', `Skor ${tele.cpuStressScore ?? '-'} • ısınınca yavaşlama %${tele.cpuThrottlePercent ?? 0}`],
    [
      'Sıcaklık',
      `${tele.stressStartTempC?.toFixed(1) ?? '-'} °C → ${tele.stressPeakTempC?.toFixed(1) ?? '-'} °C`,
    ],
    [
      'Pil voltajı (yükte)',
      `${tele.stressStartVoltMv ?? '-'} → ${tele.stressMinVoltMv ?? '-'} mV (Δ${tele.stressVoltSagMv ?? 0} mV)`,
    ],
    [
      'Ses sinyali (gürültü üstü)',
      `Hoparlör ${tele.acousticToneSnrDb ?? '-'} dB • Ahize ${tele.earpieceToneSnrDb ?? '-'} dB • Üst mik. ${
        tele.topMicToneSnrDb ?? '-'
      } dB`,
    ],
    ['Kameralar', `${tele.cameraModuleCount} modül • OIS ${tele.hasHardwareOis ? 'var' : 'yok'}`],
    ['Parmak izi donanımı', tele.biometricHwStatus || '-'],
    [
      'Kablosuz',
      `NFC ${tele.hasNfc ? 'var' : 'yok'} • Wi-Fi ${tele.hasWifi6Ghz ? '6 GHz' : tele.hasWifi5Ghz ? '5 GHz' : '2.4 GHz'}`,
    ],
  ];
  return (
    <details className="t-tech">
      <summary>
        <ChevronDown size={13} /> Teknik ölçüm ayrıntıları
      </summary>
      <dl className="t-tech-grid">
        {rows.map(([k, v]) => (
          <React.Fragment key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </React.Fragment>
        ))}
      </dl>
    </details>
  );
};
