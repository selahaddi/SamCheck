import { contextBridge, ipcRenderer } from 'electron';
import {
  AdbPollState,
  DeviceScreenshotResult,
  ForcedActionResult,
  ForcedTestActionType,
  KernelInputSessionState,
  PackageScanResult,
  ToolboxActionType,
} from '../src/shared/types';

export interface SamCheckElectronApi {
  pollDevice: (forceRefresh?: boolean, preferredSerial?: string) => Promise<AdbPollState>;
  runForcedTest: (action: ForcedTestActionType) => Promise<ForcedActionResult>;
  runToolboxAction: (action: ToolboxActionType) => Promise<ForcedActionResult>;
  captureScreenshot: () => Promise<DeviceScreenshotResult>;
  saveScreenshot: (
    dataUrl: string,
    suggestedFileName: string
  ) => Promise<{ saved: boolean; filePath?: string; error?: string }>;
  scanPackages: () => Promise<PackageScanResult>;
  startKernelKeyTest: () => Promise<KernelInputSessionState>;
  startKernelGhostTouchTest: () => Promise<KernelInputSessionState>;
  pollKernelInputTest: () => Promise<KernelInputSessionState>;
  stopKernelInputTest: () => Promise<KernelInputSessionState>;
  openEdevletWindow: (imei?: string) => Promise<{ opened: boolean; copiedImei: string | null }>;
  openExternalUrl: (url: string) => Promise<void>;
  exportReportPdf: (
    suggestedFileName: string,
    reportJson?: string
  ) => Promise<{ saved: boolean; filePath?: string; error?: string; integrityCode?: string }>;
  printReport: () => Promise<void>;
  historyList: () => Promise<unknown[]>;
  historySave: (entry: unknown) => Promise<{ ok: boolean }>;
  historyDelete: (id: string) => Promise<{ ok: boolean }>;
  historyOpenFolder: () => Promise<void>;
  onEdevletResult: (cb: (r: EdevletResultEvent) => void) => () => void;
}

export interface EdevletResultEvent {
  status: string | null;
  imei: string | null;
  excerpt: string;
}

const api: SamCheckElectronApi = {
  pollDevice: (forceRefresh = false, preferredSerial?: string) =>
    ipcRenderer.invoke('samcheck:poll-device', forceRefresh, preferredSerial),
  runForcedTest: (action: ForcedTestActionType) =>
    ipcRenderer.invoke('samcheck:run-forced-test', action),
  runToolboxAction: (action: ToolboxActionType) =>
    ipcRenderer.invoke('samcheck:run-toolbox-action', action),
  captureScreenshot: () => ipcRenderer.invoke('samcheck:capture-screenshot'),
  saveScreenshot: (dataUrl: string, suggestedFileName: string) =>
    ipcRenderer.invoke('samcheck:save-screenshot', dataUrl, suggestedFileName),
  scanPackages: () => ipcRenderer.invoke('samcheck:scan-packages'),
  startKernelKeyTest: () => ipcRenderer.invoke('samcheck:start-kernel-keys'),
  startKernelGhostTouchTest: () => ipcRenderer.invoke('samcheck:start-ghost-touch'),
  pollKernelInputTest: () => ipcRenderer.invoke('samcheck:poll-kernel-input'),
  stopKernelInputTest: () => ipcRenderer.invoke('samcheck:stop-kernel-input'),
  openEdevletWindow: (imei?: string) => ipcRenderer.invoke('samcheck:open-edevlet-window', imei),
  openExternalUrl: (url: string) => ipcRenderer.invoke('samcheck:open-external', url),
  exportReportPdf: (suggestedFileName: string, reportJson?: string) =>
    ipcRenderer.invoke('samcheck:export-pdf', suggestedFileName, reportJson),
  printReport: () => ipcRenderer.invoke('samcheck:print-report'),
  historyList: () => ipcRenderer.invoke('samcheck:history-list'),
  historySave: (entry) => ipcRenderer.invoke('samcheck:history-save', entry),
  historyDelete: (id) => ipcRenderer.invoke('samcheck:history-delete', id),
  historyOpenFolder: () => ipcRenderer.invoke('samcheck:history-open-folder'),
  onEdevletResult: (cb) => {
    const listener = (_e: unknown, payload: EdevletResultEvent) => cb(payload);
    ipcRenderer.on('samcheck:edevlet-result', listener);
    return () => {
      ipcRenderer.removeListener('samcheck:edevlet-result', listener);
    };
  },
};

contextBridge.exposeInMainWorld('samcheck', api);
