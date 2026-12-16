import React, { useEffect, useId, useRef, useState } from 'react';
import { Check, Download, FileText, Printer, X } from 'lucide-react';
import {
  BtkVerificationStatus,
  CompanionApkTelemetry,
  CosmeticAssessment,
  DeviceInspectionReport,
  PhysicalCheckItem,
  ReportTemplateMode,
  YubisComplianceData,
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
  cosmeticAssessment?: CosmeticAssessment | null;
  templateMode?: ReportTemplateMode;
  onChangeTemplateMode?: (mode: ReportTemplateMode) => void;
  yubisData?: YubisComplianceData;
  onChangeYubisData?: (next: YubisComplianceData) => void;
  thirdPartyAppCount?: number | null;
}

const DEFAULT_YUBIS_DATA: YubisComplianceData = {
  edevletWhitelistChecked: false,
  oneYearNetworkTrafficChecked: false,
  activeSimCallTested: false,
  replacedPartsDeclaration: '',
  kvkk6698Accepted: true,
};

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
  cosmeticAssessment = null,
  templateMode = 'standard',
  onChangeTemplateMode,
  yubisData = DEFAULT_YUBIS_DATA,
  onChangeYubisData,
  thirdPartyAppCount = null,
}) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [localTemplate, setLocalTemplate] = useState<ReportTemplateMode>(templateMode);
  const [localYubis, setLocalYubis] = useState<YubisComplianceData>(yubisData);

  useEffect(() => {
    setLocalTemplate(templateMode);
  }, [templateMode]);

  useEffect(() => {
    setLocalYubis(yubisData);
  }, [yubisData]);

  const activeTemplate = onChangeTemplateMode ? templateMode : localTemplate;
  const setTemplate = (next: ReportTemplateMode) => {
    setLocalTemplate(next);
    onChangeTemplateMode?.(next);
  };
  const activeYubis = onChangeYubisData ? yubisData : localYubis;
  const updateYubis = (patch: Partial<YubisComplianceData>) => {
    const next = { ...activeYubis, ...patch };
    setLocalYubis(next);
    onChangeYubisData?.(next);
  };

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
    const prefix =
      activeTemplate === 'wipe_cert'
        ? 'SamCheck-Veri-Silme-Sertifikasi'
        : activeTemplate === 'yubis'
        ? 'SamCheck-YUBIS-TS13906'
        : 'SamCheck-Rapor';
    const suggested = `${prefix}-${modelSlug}-${dateSlug}.pdf`;
    const reportJson = JSON.stringify(
      {
        format: 'samcheck-report/2',
        templateMode: activeTemplate,
        exportedAtIso: new Date().toISOString(),
        report,
        physicalChecks,
        expertNote,
        cosmeticAssessment: cosmeticAssessment ?? null,
        yubisData: activeTemplate === 'yubis' ? activeYubis : null,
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

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 8,
          padding: '8px 18px',
          borderBottom: '1px solid rgba(148,163,184,0.2)',
          background: 'rgba(15,23,42,0.55)',
        }}
      >
        <span style={{ fontSize: 12.5, opacity: 0.8 }}>Rapor Şablonu:</span>
        {([
          ['standard', 'Standart Alıcı-Satıcı'],
          ['yubis', 'Kurumsal / YÜBİS (TS 13906)'],
          ['wipe_cert', 'Veri Silme Sertifikası (NIST)'],
        ] as const).map(([val, lbl]) => (
          <button
            key={val}
            type="button"
            className={`btn btn-sm ${activeTemplate === val ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => setTemplate(val)}
          >
            {lbl}
          </button>
        ))}
      </div>

      {activeTemplate === 'yubis' && (
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 12,
            padding: '10px 18px',
            borderBottom: '1px solid rgba(148,163,184,0.2)',
            background: 'rgba(30,41,59,0.55)',
            fontSize: 12.5,
          }}
        >
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <input
              type="checkbox"
              checked={activeYubis.edevletWhitelistChecked}
              onChange={(e) => updateYubis({ edevletWhitelistChecked: e.target.checked })}
            />
            e-Devlet Beyaz Liste Teyidi
          </label>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <input
              type="checkbox"
              checked={activeYubis.oneYearNetworkTrafficChecked}
              onChange={(e) => updateYubis({ oneYearNetworkTrafficChecked: e.target.checked })}
            />
            Son 1 Yıl Kullanım Trafiği
          </label>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <input
              type="checkbox"
              checked={activeYubis.activeSimCallTested}
              onChange={(e) => updateYubis({ activeSimCallTested: e.target.checked })}
            />
            Aktif SIM Test Çağrısı
          </label>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <input
              type="checkbox"
              checked={activeYubis.kvkk6698Accepted}
              onChange={(e) => updateYubis({ kvkk6698Accepted: e.target.checked })}
            />
            KVKK 6698 Gizlilik Beyanı
          </label>
          <input
            type="text"
            placeholder="Değişen parça beyanı (örn. Orijinal pil)"
            value={activeYubis.replacedPartsDeclaration}
            onChange={(e) => updateYubis({ replacedPartsDeclaration: e.target.value })}
            style={{ minWidth: 220, padding: '4px 8px', borderRadius: 6, border: '1px solid #475569', background: '#0f172a', color: '#f8fafc', fontSize: 12.5 }}
          />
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
            cosmeticAssessment={cosmeticAssessment}
            templateMode={activeTemplate}
            yubisData={activeYubis}
            thirdPartyAppCount={thirdPartyAppCount}
          />
        </div>
      </div>
    </dialog>
  );
};
