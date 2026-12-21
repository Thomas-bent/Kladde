import { useState } from 'react';
import { Printer, X } from 'lucide-react';
import type { ProjectMeta } from '@kladde/shared';

type PrintPreset = 'a4' | 'a5' | 'normseite';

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

  const chapters = project.chapters.filter((ch) => selectedChapterIds.includes(ch.id));

  return (
    <div className="print-preview-overlay">
      <div className="print-preview-toolbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <strong style={{ fontFamily: 'var(--font-serif)', fontSize: 15 }}>
            Druck- & PDF-Satzvorschau
          </strong>
          <select className="select" style={{ width: 220 }} value={preset} onChange={(e) => setPreset(e.target.value as PrintPreset)}>
            <option value="a4">DIN A4 Manuskript</option>
            <option value="a5">Taschenbuch (A5)</option>
            <option value="normseite">Normseite 30×60 (VG Wort)</option>
          </select>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-primary" onClick={() => window.print()}>
            <Printer size={15} /> Drucken / Als PDF speichern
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

          {chapters.map((ch) => (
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
          ))}
        </article>
      </div>
    </div>
  );
}
