import React, { useMemo, useState } from 'react';
import { FileText, FolderOpen, History, Search, Trash2 } from 'lucide-react';
import { SavedInspectionHistoryEntry } from '../shared/types';
import { BTK_STATUS_LABELS } from '../shared/riskEngine';
import { formatTurkishDateTime } from './ReportSheet';

interface HistoryViewProps {
  entries: SavedInspectionHistoryEntry[];
  onOpenEntry: (entry: SavedInspectionHistoryEntry) => void;
  onDeleteEntry: (id: string) => void;
  /** Desktop only: opens the folder where every inspection is kept as a file */
  onOpenFolder?: () => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  entries,
  onOpenEntry,
  onDeleteEntry,
  onOpenFolder,
}) => {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      (e) =>
        e.marketingName.toLowerCase().includes(q) ||
        e.modelCode.toLowerCase().includes(q) ||
        e.serialNumber.toLowerCase().includes(q) ||
        (e.imei1 && e.imei1.includes(q)) ||
        (e.expertNote && e.expertNote.toLowerCase().includes(q))
    );
  }, [entries, query]);

  return (
    <div className="pro-section-stack">
      <section className="card">
        <div className="card-header">
          <div className="card-title-group">
            <div className="card-icon icon-blue">
              <History size={20} />
            </div>
            <div>
              <h2>Ekspertiz Geçmişi &amp; Rapor Arşivi ({entries.length})</h2>
              <p className="card-subtitle">
                Önceden kaydettiğiniz cihaz raporlarını arayabilir, tekrar açıp A4 PDF çıktısı
                alabilirsiniz. Tüm testleri biten muayeneler otomatik kaydedilir.
              </p>
              {onOpenFolder && (
                <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenFolder}>
                  <FolderOpen size={14} /> Kayıt Klasörünü Aç
                </button>
              )}
            </div>
          </div>

          <div className="history-search-wrap">
            <Search size={15} className="search-icon" />
            <input
              type="search"
              placeholder="Model, Seri No veya IMEI ara..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="history-search-input"
              aria-label="Ekspertiz geçmişinde ara"
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <p className="history-empty">
            {entries.length === 0
              ? 'Henüz kaydedilmiş ekspertiz raporu yok. Bir cihazı incelerken üstteki "Geçmişe Kaydet" düğmesine basarak buraya arşivleyebilirsiniz.'
              : 'Aramanızla eşleşen kayıt bulunamadı.'}
          </p>
        ) : (
          <div className="history-list-full">
            {filtered.map((entry) => (
              <div key={entry.id} className="history-item">
                <div className="history-item-main">
                  <div className="history-item-top">
                    <strong>{entry.marketingName}</strong>
                    <span
                      className={`status-pill ${
                        entry.verdict === 'clean'
                          ? 'pill-green'
                          : entry.verdict === 'risky'
                          ? 'pill-red'
                          : 'pill-amber'
                      }`}
                    >
                      {entry.verdictTitle} ({entry.score}/100)
                    </span>
                    {entry.btkStatus && entry.btkStatus !== 'unchecked' && (
                      <span className="meta-chip">
                        BTK: {BTK_STATUS_LABELS[entry.btkStatus]}
                      </span>
                    )}
                  </div>
                  <div className="history-item-meta">
                    <span>{entry.modelCode}</span> •{' '}
                    <span className="mono">{entry.serialNumber}</span>
                    {entry.imei1 ? ` • IMEI: ${entry.imei1}` : ''} •{' '}
                    <span>{formatTurkishDateTime(entry.savedAtIso)}</span>
                  </div>
                </div>
                <div className="history-item-actions">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => onOpenEntry(entry)}
                  >
                    <FileText size={14} />
                    <span>Aç / PDF Al</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => onDeleteEntry(entry.id)}
                    title="Bu kaydı sil"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
