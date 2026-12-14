import { contextBridge, ipcRenderer } from 'electron';
import {
  AdbPollState,
  DeviceScreenshotResult,
  ForcedActionResult,
  ForcedTestActionType,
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
  openEdevletWindow: (imei?: string) => Promise<{ opened: boolean; copiedImei: string | null }>;
  openExternalUrl: (url: string) => Promise<void>;
  exportReportPdf: (
    suggestedFileName: string
  ) => Promise<{ saved: boolean; filePath?: string; error?: string }>;
  printReport: () => Promise<void>;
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
  openEdevletWindow: (imei?: string) => ipcRenderer.invoke('samcheck:open-edevlet-window', imei),
  openExternalUrl: (url: string) => ipcRenderer.invoke('samcheck:open-external', url),
  exportReportPdf: (suggestedFileName: string) =>
    ipcRenderer.invoke('samcheck:export-pdf', suggestedFileName),
  printReport: () => ipcRenderer.invoke('samcheck:print-report'),
  onEdevletResult: (cb) => {
    const listener = (_e: unknown, payload: EdevletResultEvent) => cb(payload);
    ipcRenderer.on('samcheck:edevlet-result', listener);
    return () => {
      ipcRenderer.removeListener('samcheck:edevlet-result', listener);
    };
  },
};

contextBridge.exposeInMainWorld('samcheck', api);
