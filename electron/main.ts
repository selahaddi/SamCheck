import { app, BrowserWindow, clipboard, dialog, ipcMain, shell } from 'electron';
import path from 'node:path';
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import {
  captureDeviceScreenshot,
  pollConnectedSamsungDevice,
  pollKernelInputTest,
  runForcedHardwareTest,
  runToolboxAction,
  scanInstalledPackages,
  startKernelGhostTouchTest,
  startKernelKeyTest,
  stopKernelInputTest,
} from './adbService';
import { ForcedTestActionType, ToolboxActionType } from '../src/shared/types';
import { classifyBtkResultText, EDEVLET_IMEI_URL } from '../src/shared/riskEngine';

let mainWindow: BrowserWindow | null = null;
let edevletWindow: BrowserWindow | null = null;

/** Only one SamCheck at a time: two copies would fight over ADB and the telemetry port. */
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

/** e-Devlet login (giris.turkiye.gov.tr) and IMEI query pages are the only sites that window may show. */
export function isAllowedEdevletUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    return u.protocol === 'https:' && (u.hostname === 'turkiye.gov.tr' || u.hostname.endsWith('.turkiye.gov.tr'));
  } catch {
    return false;
  }
}

function isHttpsUrl(rawUrl: string): boolean {
  try {
    return new URL(rawUrl).protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Navigation lock-down for every window:
 * - the app window may never navigate away from the bundled UI,
 * - the e-Devlet window stays on *.turkiye.gov.tr,
 * - pop-ups are never opened inside the app; https links go to the user's normal browser.
 */
app.on('web-contents-created', (_event, contents) => {
  contents.setWindowOpenHandler(({ url }) => {
    if (isHttpsUrl(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  contents.on('will-navigate', (event, url) => {
    const isEdevlet = edevletWindow && !edevletWindow.isDestroyed() && contents === edevletWindow.webContents;
    if (isEdevlet) {
      if (!isAllowedEdevletUrl(url)) event.preventDefault();
      return;
    }
    const devUrl = process.env.ELECTRON_DEV_URL;
    const current = contents.getURL();
    const sameApp = devUrl ? url.startsWith(devUrl) : url.startsWith('file://') && current.startsWith('file://');
    if (!sameApp) {
      event.preventDefault();
      if (isHttpsUrl(url)) shell.openExternal(url);
    }
  });
  contents.on('will-attach-webview', (event) => event.preventDefault());
});

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 880,
    minWidth: 980,
    minHeight: 680,
    backgroundColor: '#0b0f17',
    title: 'SamCheck Pro — Samsung Ekspertiz & Doğrulama Konsolu',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });

  const devUrl = process.env.ELECTRON_DEV_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    const indexPath = path.join(__dirname, '..', '..', 'dist', 'index.html');
    mainWindow.loadFile(indexPath);
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

ipcMain.handle(
  'samcheck:poll-device',
  async (_event, forceRefresh = false, preferredSerial?: string) => {
    return pollConnectedSamsungDevice(
      Boolean(forceRefresh),
      typeof preferredSerial === 'string' && preferredSerial.trim() ? preferredSerial.trim() : undefined
    );
  }
);

ipcMain.handle('samcheck:run-forced-test', async (_event, action: ForcedTestActionType) => {
  return runForcedHardwareTest(action);
});

ipcMain.handle('samcheck:run-toolbox-action', async (_event, action: ToolboxActionType) => {
  return runToolboxAction(action);
});

ipcMain.handle('samcheck:capture-screenshot', async () => {
  return captureDeviceScreenshot();
});

ipcMain.handle('samcheck:scan-packages', async () => {
  return scanInstalledPackages();
});

ipcMain.handle('samcheck:start-kernel-keys', async () => {
  return startKernelKeyTest();
});

ipcMain.handle('samcheck:start-ghost-touch', async () => {
  return startKernelGhostTouchTest();
});

ipcMain.handle('samcheck:poll-kernel-input', async () => {
  return pollKernelInputTest();
});

ipcMain.handle('samcheck:stop-kernel-input', async () => {
  return stopKernelInputTest();
});

ipcMain.handle(
  'samcheck:save-screenshot',
  async (event, dataUrl: string, suggestedFileName: string) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win) return { saved: false, error: 'Pencere bulunamadı.' };
    const safeName = (suggestedFileName || 'SamCheck-Ekran-Goruntusu.png').replace(
      /[^a-zA-Z0-9._-]/g,
      '-'
    );
    const result = await dialog.showSaveDialog(win, {
      title: 'Telefon Ekran Görüntüsünü Kaydet',
      defaultPath: path.join(app.getPath('pictures'), safeName),
      filters: [{ name: 'PNG Görseli', extensions: ['png'] }],
    });
    if (result.canceled || !result.filePath) return { saved: false };
    try {
      const base64 = dataUrl.replace(/^data:image\/png;base64,/, '');
      await fs.writeFile(result.filePath, Buffer.from(base64, 'base64'));
      return { saved: true, filePath: result.filePath };
    } catch (err: unknown) {
      return {
        saved: false,
        error: err instanceof Error ? err.message : 'Görsel kaydedilemedi.',
      };
    }
  }
);

let edevletImei = '';

/** Writes the IMEI into the official form field (#txtImei). The user still solves the captcha. */
async function fillEdevletImei(win: BrowserWindow): Promise<void> {
  if (!/^\d{15}$/.test(edevletImei) || win.isDestroyed()) return;
  const imeiLiteral = JSON.stringify(edevletImei);
  await win.webContents
    .executeJavaScript(
      `(() => { const el = document.getElementById('txtImei'); if (!el || el.value) return false;
        el.value = ${imeiLiteral}; el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`,
      true
    )
    .catch(() => false);
}

/**
 * After each page load: fill the IMEI on the form page; on the result page read the visible
 * text and hand it to the app, which suggests the BTK status (the user can still change it).
 */
function wireEdevletAutomation(win: BrowserWindow): void {
  win.webContents.on('did-finish-load', async () => {
    if (win.isDestroyed()) return;
    const url = win.webContents.getURL();
    if (!isAllowedEdevletUrl(url) || !url.includes('imei-sorgulama')) return;
    await fillEdevletImei(win);
    if (!url.includes('submit')) return;
    const text: string = await win.webContents
      .executeJavaScript(
        `(() => { const box = document.querySelector('.resultContainer, .serviceResult, #contentStart, main, .content') || document.body;
          return (box.innerText || '').slice(0, 4000); })()`,
        true
      )
      .catch(() => '');
    if (!text || !mainWindow || mainWindow.isDestroyed()) return;
    const digits = text.replace(/\D/g, '');
    const status = classifyBtkResultText(text);
    mainWindow.webContents.send('samcheck:edevlet-result', {
      status,
      imei: edevletImei && digits.includes(edevletImei.slice(0, 14)) ? edevletImei : null,
      excerpt: text.replace(/\s+/g, ' ').trim().slice(0, 400),
    });
  });
}

ipcMain.handle('samcheck:open-edevlet-window', async (_event, imei?: string) => {
  const cleanedImei = (imei || '').replace(/\D/g, '').slice(0, 15);
  if (cleanedImei) {
    clipboard.writeText(cleanedImei);
  }

  if (edevletWindow && !edevletWindow.isDestroyed()) {
    edevletImei = cleanedImei;
    if (cleanedImei) void fillEdevletImei(edevletWindow);
    edevletWindow.focus();
    edevletWindow.setTitle(
      cleanedImei
        ? `e-Devlet Resmi IMEI Sorgulama — ${cleanedImei} Panoya Kopyalandı (Ctrl+V ile yapıştırın)`
        : 'e-Devlet Resmi IMEI Sorgulama'
    );
    return { opened: true, copiedImei: cleanedImei || null };
  }

  edevletWindow = new BrowserWindow({
    width: 1020,
    height: 780,
    parent: mainWindow ?? undefined,
    title: cleanedImei
      ? `e-Devlet Resmi IMEI Sorgulama — ${cleanedImei} Panoya Kopyalandı (Ctrl+V ile yapıştırın)`
      : 'e-Devlet Resmi IMEI Sorgulama',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  edevletWindow.loadURL(EDEVLET_IMEI_URL);
  edevletImei = cleanedImei;
  wireEdevletAutomation(edevletWindow);
  edevletWindow.on('closed', () => {
    edevletWindow = null;
  });

  return { opened: true, copiedImei: cleanedImei || null };
});

ipcMain.handle('samcheck:open-external', async (_event, url: string) => {
  if (typeof url === 'string' && isHttpsUrl(url)) {
    await shell.openExternal(url);
  }
});

// ---------------------------------------------------------------- inspection history (files)
// One JSON file per inspection under the user's app-data folder: survives cache clears, can be
// backed up / copied, and is not limited by browser storage quotas.

const HISTORY_ID_RE = /^[A-Za-z0-9._-]{1,160}$/;
const MAX_HISTORY_FILES = 500;

function historyDir(): string {
  return path.join(app.getPath('userData'), 'history');
}

ipcMain.handle('samcheck:history-list', async () => {
  try {
    const dir = historyDir();
    const names = (await fs.readdir(dir)).filter((n) => n.endsWith('.json'));
    const entries: unknown[] = [];
    for (const name of names) {
      try {
        entries.push(JSON.parse(await fs.readFile(path.join(dir, name), 'utf8')));
      } catch {
        // skip unreadable file
      }
    }
    return entries
      .filter((e): e is { savedAtIso: string } => !!e && typeof (e as { savedAtIso?: unknown }).savedAtIso === 'string')
      .sort((a, b) => b.savedAtIso.localeCompare(a.savedAtIso))
      .slice(0, MAX_HISTORY_FILES);
  } catch {
    return [];
  }
});

ipcMain.handle('samcheck:history-save', async (_event, entry: { id?: unknown }) => {
  if (!entry || typeof entry.id !== 'string' || !HISTORY_ID_RE.test(entry.id)) return { ok: false };
  try {
    const dir = historyDir();
    await fs.mkdir(dir, { recursive: true });
    const target = path.join(dir, `${entry.id}.json`);
    const tmp = `${target}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(entry), 'utf8');
    await fs.rename(tmp, target);
    return { ok: true };
  } catch {
    return { ok: false };
  }
});

ipcMain.handle('samcheck:history-delete', async (_event, id: unknown) => {
  if (typeof id !== 'string' || !HISTORY_ID_RE.test(id)) return { ok: false };
  await fs.rm(path.join(historyDir(), `${id}.json`), { force: true }).catch(() => {});
  return { ok: true };
});

ipcMain.handle('samcheck:history-open-folder', async () => {
  await fs.mkdir(historyDir(), { recursive: true }).catch(() => {});
  await shell.openPath(historyDir());
});

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

ipcMain.handle('samcheck:export-pdf', async (event, suggestedFileName: string, reportJson?: string) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win) {
    return { saved: false, error: 'Pencere bulunamadı.' };
  }

  const safeName = (suggestedFileName || 'SamCheck-Ekspertiz-Raporu.pdf').replace(
    /[^a-zA-Z0-9._-]/g,
    '-'
  );

  const result = await dialog.showSaveDialog(win, {
    title: 'SamCheck Ekspertiz Raporunu PDF Olarak Kaydet',
    defaultPath: path.join(app.getPath('documents'), safeName),
    filters: [{ name: 'PDF Belgesi', extensions: ['pdf'] }],
  });

  if (result.canceled || !result.filePath) {
    return { saved: false };
  }

  try {
    const pdfBuffer = await win.webContents.printToPDF({
      printBackground: true,
      pageSize: 'A4',
      margins: {
        marginType: 'custom',
        top: 0.35,
        bottom: 0.35,
        left: 0.35,
        right: 0.35,
      },
    });
    await fs.writeFile(result.filePath, pdfBuffer);

    // Machine-readable copy + integrity fingerprints next to the PDF: anyone can later check
    // that the report was not edited (sha256sum -c <file>.sha256.txt).
    const base = result.filePath.replace(/\.pdf$/i, '');
    const pdfName = path.basename(result.filePath);
    const lines = [`${sha256Hex(pdfBuffer)}  ${pdfName}`];
    let integrityCode = sha256Hex(pdfBuffer).slice(0, 16).toUpperCase();
    if (typeof reportJson === 'string' && reportJson.length > 0 && reportJson.length < 20 * 1024 * 1024) {
      const jsonPath = `${base}.json`;
      await fs.writeFile(jsonPath, reportJson, 'utf8');
      const jsonHash = sha256Hex(Buffer.from(reportJson, 'utf8'));
      lines.push(`${jsonHash}  ${path.basename(jsonPath)}`);
      integrityCode = jsonHash.slice(0, 16).toUpperCase();
    }
    await fs.writeFile(`${base}.sha256.txt`, lines.join('\n') + '\n', 'utf8');
    return { saved: true, filePath: result.filePath, integrityCode };
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'EBUSY' || code === 'EPERM' || code === 'EACCES') {
      return {
        saved: false,
        error:
          'PDF dosyası başka bir programda açık veya yazmaya kilitli. Lütfen açık PDF dosyasını kapatıp veya farklı bir dosya adı seçip tekrar deneyin.',
      };
    }
    return {
      saved: false,
      error: err instanceof Error ? err.message : 'PDF kaydedilemedi.',
    };
  }
});

ipcMain.handle('samcheck:print-report', async (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win) return;
  win.webContents.print({ silent: false, printBackground: true });
});

app.whenReady().then(() => {
  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('before-quit', () => {
  stopKernelInputTest();
});

app.on('window-all-closed', () => {
  stopKernelInputTest();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
