import { AdbPollState, ForcedActionResult, ForcedTestActionType } from '../shared/types';

export interface WindowSamCheckApi {
  pollDevice: (forceRefresh?: boolean, preferredSerial?: string) => Promise<AdbPollState>;
  runForcedTest: (action: ForcedTestActionType) => Promise<ForcedActionResult>;
  openExternalUrl: (url: string) => Promise<void>;
  exportReportPdf: (
    suggestedFileName: string
  ) => Promise<{ saved: boolean; filePath?: string; error?: string }>;
  printReport: () => Promise<void>;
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

export async function openExternalLink(url: string): Promise<void> {
  if (window.samcheck) {
    await window.samcheck.openExternalUrl(url);
  } else {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

export async function savePdfReport(
  suggestedFileName: string
): Promise<{ saved: boolean; filePath?: string; error?: string; fallbackPrint?: boolean }> {
  if (window.samcheck) {
    return window.samcheck.exportReportPdf(suggestedFileName);
  }
  window.print();
  return { saved: true, fallbackPrint: true };
}

export async function triggerPrintReport(): Promise<void> {
  if (window.samcheck) {
    await window.samcheck.printReport();
  } else {
    window.print();
  }
}
