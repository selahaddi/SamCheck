import { ChildProcess, execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { KernelInputSessionState, KernelKeyProgress } from '../src/shared/types';

const execFileAsync = promisify(execFile);

export interface ParsedInputDevice {
  path: string;
  name: string;
  keys: Set<string>;
  switches: Map<string, boolean>; // switch name -> initially active (*)
  hasMultitouchTracking: boolean;
  maxTouchSlots: number | null;
}

export interface InputDeviceInventory {
  devices: ParsedInputDevice[];
  keyDevicePaths: string[];
  touchDevicePath: string | null;
  touchControllerName: string | null;
  maxTouchSlots: number | null;
  hasSPenSwitch: boolean;
  sPenInsertedInitial: boolean | null;
  hasLidSwitch: boolean;
  lidClosedInitial: boolean | null;
  hasHeadphoneSwitch: boolean;
  headphoneInsertedInitial: boolean | null;
}

export interface ParsedGeteventLine {
  devicePath: string | null;
  type: string;
  code: string;
  value: string;
}

/**
 * Parses `adb shell getevent -lp` output to discover physical key devices, touchscreen node
 * (`ABS_MT_TRACKING_ID` & `ABS_MT_SLOT` max + 1), and hardware switches (`SW_PEN_INSERTED`,
 * `SW_LID`, `SW_MACHINE_COVER`, `SW_HEADPHONE_INSERT`) dynamically per model.
 */
export function parseGeteventDevices(rawLp: string): InputDeviceInventory {
  const devices: ParsedInputDevice[] = [];
  let current: ParsedInputDevice | null = null;
  let section: 'none' | 'KEY' | 'SW' | 'ABS' | 'OTHER' = 'none';

  const lines = (rawLp || '').replace(/\r/g, '').split('\n');
  for (const rawLine of lines) {
    const devMatch = rawLine.match(/^add device\s+\d+:\s+(\/dev\/input\/event\d+)/i);
    if (devMatch) {
      current = {
        path: devMatch[1].trim(),
        name: '',
        keys: new Set<string>(),
        switches: new Map<string, boolean>(),
        hasMultitouchTracking: false,
        maxTouchSlots: null,
      };
      devices.push(current);
      section = 'none';
      continue;
    }
    if (!current) continue;

    const nameMatch = rawLine.match(/^\s*name:\s*"([^"]*)"/i);
    if (nameMatch) {
      current.name = nameMatch[1].trim();
      continue;
    }

    const secMatch = rawLine.match(/^\s*(KEY|SW|ABS|REL|MSC|LED|SND|FF)\s*\([0-9a-f]+\):(.*)$/i);
    if (secMatch) {
      const tag = secMatch[1].toUpperCase();
      section = tag === 'KEY' || tag === 'SW' || tag === 'ABS' ? tag : 'OTHER';
      const rest = secMatch[2] || '';
      if (section === 'KEY' || section === 'SW' || section === 'ABS') {
        parseSectionTokens(current, section, rest);
      }
      continue;
    }

    if (/^\s{4,}/.test(rawLine) && section !== 'none' && section !== 'OTHER') {
      parseSectionTokens(current, section, rawLine);
    }
  }

  const keyDevicePaths: string[] = [];
  let touchDevice: ParsedInputDevice | null = null;
  let hasSPenSwitch = false;
  let sPenInsertedInitial: boolean | null = null;
  let hasLidSwitch = false;
  let lidClosedInitial: boolean | null = null;
  let hasHeadphoneSwitch = false;
  let headphoneInsertedInitial: boolean | null = null;

  for (const d of devices) {
    if (
      d.keys.has('KEY_VOLUMEUP') ||
      d.keys.has('KEY_VOLUMEDOWN') ||
      d.keys.has('KEY_POWER') ||
      d.keys.has('KEY_WINK')
    ) {
      keyDevicePaths.push(d.path);
    }

    if (d.hasMultitouchTracking) {
      // Prefer real touchscreen over S Pen digitizer when both expose ABS_MT_TRACKING_ID
      const isPen = /sec_e-pen|wacom|stylus/i.test(d.name);
      if (!touchDevice || (!isPen && /sec_e-pen|wacom|stylus/i.test(touchDevice.name))) {
        touchDevice = d;
      }
    }

    if (d.switches.has('SW_PEN_INSERTED')) {
      hasSPenSwitch = true;
      sPenInsertedInitial = d.switches.get('SW_PEN_INSERTED') ?? null;
    }
    if (d.switches.has('SW_LID') || d.switches.has('SW_MACHINE_COVER')) {
      hasLidSwitch = true;
      lidClosedInitial =
        (d.switches.get('SW_LID') ?? d.switches.get('SW_MACHINE_COVER')) ?? null;
    }
    if (d.switches.has('SW_HEADPHONE_INSERT')) {
      hasHeadphoneSwitch = true;
      headphoneInsertedInitial = d.switches.get('SW_HEADPHONE_INSERT') ?? null;
    }
  }

  return {
    devices,
    keyDevicePaths,
    touchDevicePath: touchDevice?.path ?? null,
    touchControllerName: touchDevice?.name || null,
    maxTouchSlots: touchDevice?.maxTouchSlots ?? null,
    hasSPenSwitch,
    sPenInsertedInitial,
    hasLidSwitch,
    lidClosedInitial,
    hasHeadphoneSwitch,
    headphoneInsertedInitial,
  };
}

function parseSectionTokens(
  dev: ParsedInputDevice,
  section: 'KEY' | 'SW' | 'ABS',
  text: string
): void {
  if (section === 'KEY') {
    const matches = text.matchAll(/\b(KEY_[A-Z0-9_]+|BTN_[A-Z0-9_]+)\*?/g);
    for (const m of matches) {
      dev.keys.add(m[1]);
    }
    return;
  }
  if (section === 'SW') {
    const matches = text.matchAll(/\b(SW_[A-Z0-9_]+)(\*?)/g);
    for (const m of matches) {
      dev.switches.set(m[1], m[2] === '*');
    }
    return;
  }
  if (section === 'ABS') {
    if (/\bABS_MT_TRACKING_ID\b/.test(text)) {
      dev.hasMultitouchTracking = true;
    }
    if (/\bABS_MT_SLOT\b/.test(text)) {
      const maxMatch = text.match(/\bmax\s+(\d+)/i);
      if (maxMatch) {
        const maxIdx = parseInt(maxMatch[1], 10);
        if (!Number.isNaN(maxIdx) && maxIdx >= 0 && maxIdx <= 31) {
          dev.maxTouchSlots = maxIdx + 1;
        }
      }
    }
  }
}

/**
 * Parses a single line from `adb shell getevent -lt` (both single-device and multi-device formats).
 */
export function parseGeteventLine(line: string): ParsedGeteventLine | null {
  const trimmed = (line || '').trim();
  if (!trimmed || trimmed.startsWith('add device') || trimmed.startsWith('name:')) return null;

  // Format A (multi-device): [  142.345678] /dev/input/event2: EV_KEY KEY_VOLUMEUP DOWN
  const multiA = trimmed.match(
    /^\[\s*[0-9.]+\s*\]\s+(\/dev\/input\/event\d+):\s+(EV_[A-Z]+)\s+([A-Z0-9_]+)\s+(\S+)/
  );
  if (multiA) {
    return { devicePath: multiA[1], type: multiA[2], code: multiA[3], value: multiA[4] };
  }

  // Format B (older multi-device): /dev/input/event2: [  142.345678] EV_KEY KEY_VOLUMEUP DOWN
  const multiB = trimmed.match(
    /^(\/dev\/input\/event\d+):\s+\[\s*[0-9.]+\s*\]\s+(EV_[A-Z]+)\s+([A-Z0-9_]+)\s+(\S+)/
  );
  if (multiB) {
    return { devicePath: multiB[1], type: multiB[2], code: multiB[3], value: multiB[4] };
  }

  // Format C (single-device): [  142.345678] EV_KEY KEY_VOLUMEUP DOWN
  const single = trimmed.match(/^\[\s*[0-9.]+\s*\]\s+(EV_[A-Z]+)\s+([A-Z0-9_]+)\s+(\S+)/);
  if (single) {
    return { devicePath: null, type: single[1], code: single[2], value: single[3] };
  }

  return null;
}

function emptyKeyProgress(): KernelKeyProgress {
  return { downCount: 0, upCount: 0, pressedOk: false, stuckDown: false };
}

/**
 * Pure stateful tracker for physical keys (DOWN+UP pair + stuck-key detection),
 * hardware switches (S Pen, Hall/Lid, 3.5mm jack), and contactless ghost-touch events.
 */
export class KernelInputTracker {
  private readonly mode: 'keys' | 'ghost_touch';
  private readonly inventory: InputDeviceInventory;
  private readonly keyState: Record<'volumeUp' | 'volumeDown' | 'power', KernelKeyProgress> = {
    volumeUp: emptyKeyProgress(),
    volumeDown: emptyKeyProgress(),
    power: emptyKeyProgress(),
  };
  private sPenToggled = false;
  private lidToggled = false;
  private headphoneToggled = false;
  private ghostTouchEvents = 0;

  constructor(mode: 'keys' | 'ghost_touch', inventory: InputDeviceInventory) {
    this.mode = mode;
    this.inventory = inventory;
  }

  feedLine(line: string): void {
    const ev = parseGeteventLine(line);
    if (!ev) return;

    if (this.mode === 'keys') {
      if (ev.type === 'EV_KEY') {
        const target =
          ev.code === 'KEY_VOLUMEUP'
            ? this.keyState.volumeUp
            : ev.code === 'KEY_VOLUMEDOWN'
            ? this.keyState.volumeDown
            : ev.code === 'KEY_POWER'
            ? this.keyState.power
            : null;
        if (target) {
          const val = ev.value.toUpperCase();
          if (val === 'DOWN' || val === '00000001' || val === '1') {
            target.downCount++;
          } else if (val === 'UP' || val === '00000000' || val === '0') {
            target.upCount++;
          }
          target.pressedOk = target.downCount >= 1 && target.upCount >= 1;
          target.stuckDown = target.downCount > target.upCount;
        }
      } else if (ev.type === 'EV_SW') {
        if (ev.code === 'SW_PEN_INSERTED') this.sPenToggled = true;
        else if (ev.code === 'SW_LID' || ev.code === 'SW_MACHINE_COVER') this.lidToggled = true;
        else if (ev.code === 'SW_HEADPHONE_INSERT') this.headphoneToggled = true;
      }
      return;
    }

    if (this.mode === 'ghost_touch') {
      if (
        this.inventory.touchDevicePath &&
        ev.devicePath &&
        ev.devicePath !== this.inventory.touchDevicePath
      ) {
        return;
      }
      if (
        ev.type === 'EV_KEY' &&
        ev.code === 'BTN_TOUCH' &&
        (ev.value.toUpperCase() === 'DOWN' || ev.value === '00000001')
      ) {
        this.ghostTouchEvents++;
      } else if (
        ev.type === 'EV_ABS' &&
        ev.code === 'ABS_MT_TRACKING_ID' &&
        ev.value.toLowerCase() !== 'ffffffff' &&
        ev.value !== '-1'
      ) {
        this.ghostTouchEvents++;
      }
    }
  }

  snapshot(params: {
    serial: string | null;
    running: boolean;
    completed: boolean;
    startedAtMs: number;
    durationMs: number;
    nowMs?: number;
  }): KernelInputSessionState {
    const now = params.nowMs ?? Date.now();
    const elapsed = Math.max(0, now - params.startedAtMs);
    const remainingSec = params.running
      ? Math.max(0, Math.ceil((params.durationMs - elapsed) / 1000))
      : 0;

    let ghostTouchVerdict: KernelInputSessionState['ghostTouchVerdict'] = 'pending';
    let message = '';

    if (this.mode === 'ghost_touch') {
      if (this.ghostTouchEvents > 0) {
        ghostTouchVerdict = 'needs_wireless_verify';
        message = `USB bağlıyken ${this.ghostTouchEvents} kendiliğinden dokunma sinyali algılandı. Kablo parazitini elemek için pil üzerinde (kablo çekili) 10 sn doğrulama yapın.`;
      } else if (params.completed) {
        ghostTouchVerdict = 'pass';
        message = '15 saniyelik temassız tarama temiz — hayalet dokunma sinyali algılanmadı.';
      } else {
        message = `Ekrana hiç dokunmayın — çekirdek dokunmatik dinleniyor (${remainingSec} sn kaldı)...`;
      }
    } else {
      const stuckList: string[] = [];
      if (this.keyState.volumeUp.stuckDown) stuckList.push('Ses +');
      if (this.keyState.volumeDown.stuckDown) stuckList.push('Ses −');
      if (this.keyState.power.stuckDown) stuckList.push('Güç');

      if (stuckList.length > 0 && params.completed) {
        message = `Uyarı: ${stuckList.join(', ')} tuşu basılı/takılı kalıyor (bırakma sinyali gelmedi)!`;
      } else if (
        this.keyState.volumeUp.pressedOk &&
        this.keyState.volumeDown.pressedOk &&
        this.keyState.power.pressedOk
      ) {
        message = 'Ses +, Ses − ve Güç tuşları çekirdekten doğrulandı ✓';
      } else if (params.running) {
        message = `Telefonun Ses +, Ses − ve Güç tuşlarına birer kez basın (${remainingSec} sn kaldı — başka pencere açık olsa da algılanır).`;
      } else {
        const missing: string[] = [];
        if (!this.keyState.volumeUp.pressedOk) missing.push('Ses +');
        if (!this.keyState.volumeDown.pressedOk) missing.push('Ses −');
        if (!this.keyState.power.pressedOk) missing.push('Güç');
        message =
          missing.length > 0
            ? `Algılanmayan tuşlar: ${missing.join(', ')} (basılmadı veya arızalı olabilir).`
            : 'Fiziksel tuş kontrolü tamamlandı.';
      }
    }

    return {
      mode: this.mode,
      running: params.running,
      completed: params.completed,
      serial: params.serial,
      startedAtMs: params.startedAtMs,
      durationMs: params.durationMs,
      remainingSec,
      touchDevicePath: this.inventory.touchDevicePath,
      touchControllerName: this.inventory.touchControllerName,
      maxTouchSlots: this.inventory.maxTouchSlots,
      keys: {
        volumeUp: { ...this.keyState.volumeUp },
        volumeDown: { ...this.keyState.volumeDown },
        power: { ...this.keyState.power },
      },
      switches: {
        sPenSupported: this.inventory.hasSPenSwitch,
        sPenToggled: this.sPenToggled,
        lidSupported: this.inventory.hasLidSwitch,
        lidToggled: this.lidToggled,
        headphoneSupported: this.inventory.hasHeadphoneSwitch,
        headphoneToggled: this.headphoneToggled,
      },
      ghostTouchEvents: this.ghostTouchEvents,
      ghostTouchVerdict,
      message,
    };
  }
}

// ---------------------------------------------------------------- Active live session manager

interface ActiveSession {
  proc: ChildProcess | null;
  timer: NodeJS.Timeout | null;
  tracker: KernelInputTracker;
  serial: string;
  startedAtMs: number;
  durationMs: number;
  running: boolean;
  completed: boolean;
}

let activeSession: ActiveSession | null = null;
let lastCompletedState: KernelInputSessionState | null = null;

export function idleKernelInputState(): KernelInputSessionState {
  return {
    mode: 'idle',
    running: false,
    completed: false,
    serial: null,
    startedAtMs: 0,
    durationMs: 0,
    remainingSec: 0,
    touchDevicePath: null,
    touchControllerName: null,
    maxTouchSlots: null,
    keys: {
      volumeUp: emptyKeyProgress(),
      volumeDown: emptyKeyProgress(),
      power: emptyKeyProgress(),
    },
    switches: {
      sPenSupported: false,
      sPenToggled: false,
      lidSupported: false,
      lidToggled: false,
      headphoneSupported: false,
      headphoneToggled: false,
    },
    ghostTouchEvents: 0,
    ghostTouchVerdict: 'pending',
    message: '',
  };
}

/** Kills any running `adb shell getevent` subprocess cleanly without leaving zombie processes. */
export function stopKernelInputSession(clearLastState = false): KernelInputSessionState {
  if (activeSession) {
    const sess = activeSession;
    activeSession = null;
    if (sess.timer) {
      clearTimeout(sess.timer);
      sess.timer = null;
    }
    sess.running = false;
    sess.completed = true;
    if (sess.proc && !sess.proc.killed) {
      try {
        sess.proc.kill('SIGTERM');
      } catch {
        // ignore
      }
      setTimeout(() => {
        if (sess.proc && !sess.proc.killed) {
          try {
            sess.proc.kill('SIGKILL');
          } catch {
            // ignore
          }
        }
      }, 400);
    }
    lastCompletedState = sess.tracker.snapshot({
      serial: sess.serial,
      running: false,
      completed: true,
      startedAtMs: sess.startedAtMs,
      durationMs: sess.durationMs,
    });
  }
  if (clearLastState) {
    lastCompletedState = null;
  }
  return lastCompletedState ?? idleKernelInputState();
}

export function getKernelInputSessionState(serial?: string | null): KernelInputSessionState {
  if (activeSession) {
    if (serial && activeSession.serial !== serial) {
      return stopKernelInputSession(true);
    }
    return activeSession.tracker.snapshot({
      serial: activeSession.serial,
      running: activeSession.running,
      completed: activeSession.completed,
      startedAtMs: activeSession.startedAtMs,
      durationMs: activeSession.durationMs,
    });
  }
  if (lastCompletedState && (!serial || lastCompletedState.serial === serial)) {
    return lastCompletedState;
  }
  return idleKernelInputState();
}

export async function startKernelInputSession(params: {
  adbBin: string;
  serial: string;
  mode: 'keys' | 'ghost_touch';
  durationMs?: number;
}): Promise<KernelInputSessionState> {
  stopKernelInputSession(true);

  const durationMs = params.durationMs ?? (params.mode === 'ghost_touch' ? 15_000 : 20_000);
  let rawLp = '';
  try {
    const res = await execFileAsync(params.adbBin, ['-s', params.serial, 'shell', 'getevent', '-lp'], {
      timeout: 5000,
      maxBuffer: 4 * 1024 * 1024,
      windowsHide: true,
    });
    rawLp = (res.stdout || '').replace(/\r\n/g, '\n');
  } catch (err: unknown) {
    return {
      ...idleKernelInputState(),
      mode: params.mode,
      completed: true,
      serial: params.serial,
      ghostTouchVerdict: params.mode === 'ghost_touch' ? 'error' : 'pending',
      message: `Çekirdek girdi listesi (getevent -lp) okunamadı: ${
        err instanceof Error ? err.message : 'Bağlantı hatası'
      }`,
    };
  }

  const inventory = parseGeteventDevices(rawLp);
  if (params.mode === 'ghost_touch' && !inventory.touchDevicePath) {
    return {
      ...idleKernelInputState(),
      mode: 'ghost_touch',
      completed: true,
      serial: params.serial,
      ghostTouchVerdict: 'error',
      message: 'Dokunmatik girdi düğümü (ABS_MT_TRACKING_ID) bu cihazda bulunamadı.',
    };
  }

  const tracker = new KernelInputTracker(params.mode, inventory);
  const adbArgs =
    params.mode === 'ghost_touch' && inventory.touchDevicePath
      ? ['-s', params.serial, 'shell', 'getevent', '-lt', inventory.touchDevicePath]
      : ['-s', params.serial, 'shell', 'getevent', '-lt'];

  const proc = spawn(params.adbBin, adbArgs, {
    stdio: ['ignore', 'pipe', 'ignore'],
    windowsHide: true,
  });

  const startedAtMs = Date.now();
  const sess: ActiveSession = {
    proc,
    timer: null,
    tracker,
    serial: params.serial,
    startedAtMs,
    durationMs,
    running: true,
    completed: false,
  };
  activeSession = sess;

  let lineBuf = '';
  proc.stdout?.on('data', (chunk: Buffer) => {
    if (activeSession !== sess) return;
    lineBuf += chunk.toString('utf8').replace(/\r/g, '');
    const parts = lineBuf.split('\n');
    lineBuf = parts.pop() || '';
    for (const line of parts) {
      sess.tracker.feedLine(line);
    }
  });

  proc.on('exit', () => {
    if (activeSession === sess) {
      stopKernelInputSession(false);
    }
  });
  proc.on('error', () => {
    if (activeSession === sess) {
      stopKernelInputSession(false);
    }
  });

  sess.timer = setTimeout(() => {
    if (activeSession === sess) {
      stopKernelInputSession(false);
    }
  }, durationMs);

  return sess.tracker.snapshot({
    serial: params.serial,
    running: true,
    completed: false,
    startedAtMs,
    durationMs,
  });
}
