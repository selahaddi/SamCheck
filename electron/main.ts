import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron';
import path from 'node:path';
import fs from 'node:fs/promises';
import { pollConnectedSamsungDevice, runForcedHardwareTest } from './adbService';
import { ForcedTestActionType } from '../src/shared/types';

let mainWindow: BrowserWindow | null = null;

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 880,
    minWidth: 980,
    minHeight: 680,
    backgroundColor: '#0b0f17',
    title: 'SamCheck — Samsung Ekspertiz ve Cihaz Analiz',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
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

ipcMain.handle('samcheck:open-external', async (_event, url: string) => {
  if (typeof url === 'string' && (url.startsWith('https://') || url.startsWith('http://'))) {
    await shell.openExternal(url);
  }
});

ipcMain.handle('samcheck:export-pdf', async (event, suggestedFileName: string) => {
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
    return { saved: true, filePath: result.filePath };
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

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
