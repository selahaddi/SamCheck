import React, { useEffect, useId, useRef, useState } from 'react';
import { Check, Download, FileText, Printer, X } from 'lucide-react';
import {
  BtkVerificationStatus,
  CompanionApkTelemetry,
  DeviceInspectionReport,
  PhysicalCheckItem,
} from '../shared/types';
import { ReportSheet } from './ReportSheet';
import { savePdfReport, triggerPrintReport } from '../lib/bridge';

interface ReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  report: DeviceInspectionReport;
  physicalChecks: PhysicalCheckItem[];
  expertNote: string;
  apkTelemetry?: CompanionApkTelemetry | null;
  imei1?: string;
  imei2?: string;
  btkStatus?: BtkVerificationStatus;
}

export const ReportModal: React.FC<ReportModalProps> = ({
  isOpen,
  onClose,
  report,
  physicalChecks,
  expertNote,
  apkTelemetry,
  imei1 = '',
  imei2 = '',
  btkStatus = 'unchecked',
}) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = '';
      onClose();
    };
    dialog.addEventListener('close', handleClose);

    let cleanupFallback: (() => void) | undefined;
    if (typeof HTMLDialogElement !== 'undefined' && !('closedBy' in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const isOutside = (e: PointerEvent) => {
        const r = dialog.getBoundingClientRect();
        return (
          e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom
        );
      };
      const onPointerDown = (e: PointerEvent) => {
        pressedOutside = isOutside(e);
      };
      const onPointerUp = (e: PointerEvent) => {
        if (pressedOutside && isOutside(e)) {
          dialog.close();
        }
      };
      dialog.addEventListener('pointerdown', onPointerDown);
      dialog.addEventListener('pointerup', onPointerUp);
      cleanupFallback = () => {
        dialog.removeEventListener('pointerdown', onPointerDown);
        dialog.removeEventListener('pointerup', onPointerUp);
      };
    }

    return () => {
      dialog.removeEventListener('close', handleClose);
      cleanupFallback?.();
    };
  }, [onClose]);

  const handleSavePdf = async () => {
    setIsSaving(true);
    setFeedback(null);
    const dateSlug = report.inspectedAtIso.slice(0, 10);
    const modelSlug = report.identity.modelCode.replace(/[^a-zA-Z0-9-]/g, '');
    const suggested = `SamCheck-Rapor-${modelSlug}-${dateSlug}.pdf`;
    const reportJson = JSON.stringify(
      {
        format: 'samcheck-report/1',
        exportedAtIso: new Date().toISOString(),
        report,
        physicalChecks,
        expertNote,
        apkTelemetry: apkTelemetry ?? null,
        imei1,
        imei2,
        btkStatus,
      },
      null,
      2
    );
    const res = await savePdfReport(suggested, reportJson);
    setIsSaving(false);
    if (res.saved && res.filePath) {
      setFeedback(
        res.integrityCode
          ? `PDF raporu kaydedildi: ${res.filePath} — Yanına veri kopyası (.json) ve değiştirilmediğini kanıtlayan bütünlük dosyası (.sha256.txt) da kaydedildi. Bütünlük kodu: ${res.integrityCode}`
          : `PDF raporu kaydedildi: ${res.filePath}`
      );
    } else if (res.error) {
      setFeedback(`Hata: ${res.error}`);
    }
  };

  const handlePrint = async () => {
    await triggerPrintReport();
  };

  return (
    <dialog
      ref={dialogRef}
      className="report-dialog"
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="report-dialog-toolbar">
        <div className="report-dialog-title">
          <FileText size={20} className="text-accent" />
          <h1 id={titleId}>Resmi Ekspertiz Raporu Önizleme</h1>
        </div>

        <div className="report-dialog-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleSavePdf}
            disabled={isSaving}
            autoFocus
          >
            <Download size={16} />
            <span>{isSaving ? 'PDF Hazırlanıyor...' : 'PDF Olarak Kaydet'}</span>
          </button>

          <button type="button" className="btn btn-secondary" onClick={handlePrint}>
            <Printer size={16} />
            <span>Yazdır</span>
          </button>

          <form method="dialog">
            <button type="submit" className="btn btn-ghost" aria-label="Rapor Önizlemeyi Kapat">
              <X size={18} />
              <span>Kapat</span>
            </button>
          </form>
        </div>
      </div>

      {feedback && (
        <div className="report-save-banner">
          <Check size={16} />
          <span>{feedback}</span>
        </div>
      )}

      <div className="report-dialog-scroll">
        <div className="report-light-surface">
          <ReportSheet
            report={report}
            physicalChecks={physicalChecks}
            expertNote={expertNote}
            apkTelemetry={apkTelemetry}
            imei1={imei1}
            imei2={imei2}
            btkStatus={btkStatus}
          />
        </div>
      </div>
    </dialog>
  );
};
