import {
  AdbPollState,
  BtkVerificationStatus,
  DeviceScreenshotResult,
  ForcedActionResult,
  ForcedTestActionType,
  KernelInputSessionState,
  PackageScanResult,
  SavedInspectionHistoryEntry,
  ToolboxActionType,
} from '../shared/types';
import { EDEVLET_IMEI_URL } from '../shared/riskEngine';

export interface WindowSamCheckApi {
  pollDevice: (forceRefresh?: boolean, preferredSerial?: string) => Promise<AdbPollState>;
  runForcedTest: (action: ForcedTestActionType) => Promise<ForcedActionResult>;
  runToolboxAction: (action: ToolboxActionType) => Promise<ForcedActionResult>;
  captureScreenshot: () => Promise<DeviceScreenshotResult>;
  saveScreenshot: (
    dataUrl: string,
    suggestedFileName: string
  ) => Promise<{ saved: boolean; filePath?: string; error?: string }>;
  scanPackages: () => Promise<PackageScanResult>;
  startKernelKeyTest?: () => Promise<KernelInputSessionState>;
  startKernelGhostTouchTest?: () => Promise<KernelInputSessionState>;
  pollKernelInputTest?: () => Promise<KernelInputSessionState>;
  stopKernelInputTest?: () => Promise<KernelInputSessionState>;
  openEdevletWindow: (imei?: string) => Promise<{ opened: boolean; copiedImei: string | null }>;
  openExternalUrl: (url: string) => Promise<void>;
  exportReportPdf: (
    suggestedFileName: string,
    reportJson?: string
  ) => Promise<{ saved: boolean; filePath?: string; error?: string; integrityCode?: string }>;
  printReport: () => Promise<void>;
  historyList?: () => Promise<unknown[]>;
  historySave?: (entry: unknown) => Promise<{ ok: boolean }>;
  historyDelete?: (id: string) => Promise<{ ok: boolean }>;
  historyOpenFolder?: () => Promise<void>;
  onEdevletResult?: (cb: (r: EdevletResultEvent) => void) => () => void;
}

export interface EdevletResultEvent {
  status: BtkVerificationStatus | null;
  imei: string | null;
  excerpt: string;
}

/** Subscribes to results read from the e-Devlet window; returns an unsubscribe function. */
export function subscribeEdevletResults(cb: (r: EdevletResultEvent) => void): () => void {
  if (window.samcheck?.onEdevletResult) return window.samcheck.onEdevletResult(cb);
  return () => {};
}

declare global {
  interface Window {
    samcheck?: WindowSamCheckApi;
  }
}

export async function pollSamsungDevice(
  forceRefresh = false,
  preferredSerial?: string
): Promise<AdbPollState> {
  if (window.samcheck) {
    return window.samcheck.pollDevice(forceRefresh, preferredSerial);
  }
  return { status: 'disconnected' };
}

export async function triggerForcedHardwareTest(
  action: ForcedTestActionType
): Promise<ForcedActionResult> {
  if (window.samcheck) {
    return window.samcheck.runForcedTest(action);
  }
  return {
    ok: false,
    message: 'Masaüstü ADB köprüsü aktif değil.',
  };
}

export async function triggerToolboxAction(action: ToolboxActionType): Promise<ForcedActionResult> {
  if (window.samcheck) {
    return window.samcheck.runToolboxAction(action);
  }
  return {
    ok: false,
    message: 'Masaüstü ADB köprüsü aktif değil.',
  };
}

export async function capturePhoneScreenshot(): Promise<DeviceScreenshotResult> {
  if (window.samcheck) {
    return window.samcheck.captureScreenshot();
  }
  return { ok: false, error: 'Masaüstü ADB köprüsü aktif değil.' };
}

export async function savePhoneScreenshot(
  dataUrl: string,
  suggestedFileName: string
): Promise<{ saved: boolean; filePath?: string; error?: string }> {
  if (window.samcheck) {
    return window.samcheck.saveScreenshot(dataUrl, suggestedFileName);
  }
  return { saved: false, error: 'Masaüstü kaydetme köprüsü aktif değil.' };
}

export async function scanPhonePackages(): Promise<PackageScanResult> {
  if (window.samcheck) {
    return window.samcheck.scanPackages();
  }
  return {
    ok: false,
    totalCount: 0,
    suspiciousApps: [],
    apps: [],
    error: 'Masaüstü ADB köprüsü aktif değil.',
  };
}

export async function startKernelKeySessionBridge(): Promise<KernelInputSessionState | null> {
  if (window.samcheck?.startKernelKeyTest) return window.samcheck.startKernelKeyTest();
  return null;
}

export async function startKernelGhostTouchBridge(): Promise<KernelInputSessionState | null> {
  if (window.samcheck?.startKernelGhostTouchTest) return window.samcheck.startKernelGhostTouchTest();
  return null;
}

export async function pollKernelInputBridge(): Promise<KernelInputSessionState | null> {
  if (window.samcheck?.pollKernelInputTest) return window.samcheck.pollKernelInputTest();
  return null;
}

export async function stopKernelInputBridge(): Promise<KernelInputSessionState | null> {
  if (window.samcheck?.stopKernelInputTest) return window.samcheck.stopKernelInputTest();
  return null;
}

export async function openIntegratedEdevletWindow(
  imei?: string
): Promise<{ opened: boolean; copiedImei: string | null }> {
  const cleaned = (imei || '').replace(/\D/g, '').slice(0, 15);
  if (window.samcheck) {
    return window.samcheck.openEdevletWindow(cleaned);
  }
  if (cleaned && navigator.clipboard) {
    navigator.clipboard.writeText(cleaned).catch(() => {});
  }
  window.open(EDEVLET_IMEI_URL, '_blank', 'noopener,noreferrer');
  return { opened: true, copiedImei: cleaned || null };
}

export async function openExternalLink(url: string): Promise<void> {
  if (window.samcheck) {
    await window.samcheck.openExternalUrl(url);
  } else {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

export async function savePdfReport(
  suggestedFileName: string,
  reportJson?: string
): Promise<{
  saved: boolean;
  filePath?: string;
  error?: string;
  fallbackPrint?: boolean;
  integrityCode?: string;
}> {
  if (window.samcheck) {
    return window.samcheck.exportReportPdf(suggestedFileName, reportJson);
  }
  window.print();
  return { saved: true, fallbackPrint: true };
}

// ---------------------------------------------------------------- history files (desktop only)

export function hasFileHistory(): boolean {
  return !!window.samcheck?.historyList;
}

export async function loadFileHistory(): Promise<SavedInspectionHistoryEntry[]> {
  if (!window.samcheck?.historyList) return [];
  const list: unknown[] = await window.samcheck.historyList().catch(() => []);
  return list.filter(
    (e): e is SavedInspectionHistoryEntry =>
      !!e && typeof e === 'object' && typeof (e as SavedInspectionHistoryEntry).id === 'string'
  );
}

export async function saveFileHistoryEntry(entry: SavedInspectionHistoryEntry): Promise<boolean> {
  if (!window.samcheck?.historySave) return false;
  return (await window.samcheck.historySave(entry).catch(() => ({ ok: false }))).ok;
}

export async function deleteFileHistoryEntry(id: string): Promise<void> {
  await window.samcheck?.historyDelete?.(id).catch(() => undefined);
}

export async function openHistoryFolder(): Promise<void> {
  await window.samcheck?.historyOpenFolder?.();
}

export async function triggerPrintReport(): Promise<void> {
  if (window.samcheck) {
    await window.samcheck.printReport();
  } else {
    window.print();
  }
}
