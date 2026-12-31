import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Printer, X } from 'lucide-react';
import type { ProjectMeta } from '@kladde/shared';
import { api } from '../../api/client';
import { useAppStore } from '../../store/useAppStore';
import { useProjectStore } from '../../store/useProjectStore';

export type PrintPreset = 'a4' | 'a5' | 'normseite';

const PRESET_LABELS: Record<PrintPreset, string> = {
  a4: 'DIN A4',
  a5: 'Taschenbuch A5',
  normseite: 'Normseite 30×60'
};

export function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}

interface PrintPreviewProps {
  project: ProjectMeta;
  sceneTexts: Record<string, string>;
  selectedChapterIds: string[];
  includeTitlePage: boolean;
  includeSceneTitles: boolean;
  onClose: () => void;
}

export function PrintPreview({
  project,
  sceneTexts,
  selectedChapterIds,
  includeTitlePage,
  includeSceneTitles,
  onClose
}: PrintPreviewProps) {
  const [preset, setPreset] = useState<PrintPreset>('a4');
  const [downloading, setDownloading] = useState(false);
  const pushToast = useAppStore((s) => s.pushToast);
  const flushAllSaves = useProjectStore((s) => s.flushAllSaves);

  const chapters = project.chapters.filter((ch) => selectedChapterIds.includes(ch.id));

  const handleDownloadPdf = async () => {
    if (chapters.length === 0) {
      pushToast('Bitte mindestens ein Kapitel auswählen.', 'error');
      return;
    }
    setDownloading(true);
    try {
      await flushAllSaves();
      const { blob, filename } = await api.downloadPdf(project.id, {
        preset,
        includeTitlePage,
        includeSceneTitles,
        chapterIds: selectedChapterIds
      });
      triggerBlobDownload(blob, filename);
      pushToast(`PDF (${PRESET_LABELS[preset]}) erstellt.`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'PDF-Export fehlgeschlagen.', 'error');
    } finally {
      setDownloading(false);
    }
  };

  return createPortal(
    <div className="print-preview-overlay" role="dialog" aria-modal="true" aria-label="Druck- und PDF-Satzvorschau">
      <div className="print-preview-toolbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <strong style={{ fontFamily: 'var(--font-serif)', fontSize: 15 }}>
            Druck- & PDF-Satzvorschau
          </strong>
          <select
            className="select"
            style={{ width: 220 }}
            value={preset}
            onChange={(e) => setPreset(e.target.value as PrintPreset)}
          >
            <option value="a4">DIN A4 Manuskript</option>
            <option value="a5">Taschenbuch (A5)</option>
            <option value="normseite">Normseite 30×60 (VG Wort)</option>
          </select>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            className="btn btn-primary"
            disabled={downloading}
            onClick={() => void handleDownloadPdf()}
          >
            <Download size={15} /> {downloading ? 'PDF wird erstellt…' : 'Als PDF herunterladen'}
          </button>
          <button className="btn" onClick={() => window.print()}>
            <Printer size={15} /> Drucken
          </button>
          <button className="btn" onClick={onClose}>
            <X size={15} /> Schließen
          </button>
        </div>
      </div>

      <div className="print-preview-scroll">
        <article className={`print-document preset-${preset}`}>
          {includeTitlePage && (
            <div className="print-title-page">
              <h1 style={{ fontSize: preset === 'normseite' ? '16pt' : '26pt', marginBottom: 12 }}>
                {project.title}
              </h1>
              {project.subtitle && (
                <p style={{ fontStyle: 'italic', marginBottom: 24 }}>{project.subtitle}</p>
              )}
              {project.author && <p style={{ fontSize: '13pt' }}>{project.author}</p>}
              {preset === 'normseite' && (
                <p style={{ marginTop: 48, fontSize: '11pt' }}>Normseite (30 Zeilen × 60 Zeichen)</p>
              )}
            </div>
          )}

          {chapters.length === 0 ? (
            <p style={{ color: '#666', textAlign: 'center', marginTop: 40 }}>
              Keine Kapitel für den Export ausgewählt.
            </p>
          ) : (
            chapters.map((ch) => (
              <section key={ch.id} className="print-chapter">
                <h1>{ch.title}</h1>
                {ch.scenes.map((sc, sIdx) => {
                  const raw = sceneTexts[sc.id] ?? '';
                  const paragraphs = raw.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
                  return (
                    <div key={sc.id}>
                      {sIdx > 0 && <div className="print-scene-sep">* * *</div>}
                      {includeSceneTitles && (
                        <h2 style={{ fontSize: preset === 'normseite' ? '12pt' : '13pt', marginBottom: 10 }}>
                          {sc.title}
                        </h2>
                      )}
                      {paragraphs.map((p, i) => (
                        <p key={i} className="print-paragraph">
                          {p}
                        </p>
                      ))}
                    </div>
                  );
                })}
              </section>
            ))
          )}
        </article>
      </div>
    </div>,
    document.body
  );
}
