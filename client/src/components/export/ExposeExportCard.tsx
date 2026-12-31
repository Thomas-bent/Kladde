import { useEffect, useState } from 'react';
import { BookOpen, Download, FileText } from 'lucide-react';
import { slugify, type ProjectMeta } from '@kladde/shared';
import { useAppStore } from '../../store/useAppStore';
import { useProjectStore } from '../../store/useProjectStore';
import { triggerBlobDownload } from './PrintPreview';

interface ExposeExportCardProps {
  project: ProjectMeta;
}

type ExposeFormat = 'docx' | 'markdown';

function extractFilename(disposition: string | null, fallback: string): string {
  if (!disposition) return fallback;
  const match = disposition.match(/filename="([^"]+)"/);
  return match?.[1] ?? fallback;
}

export function ExposeExportCard({ project }: ExposeExportCardProps) {
  const pushToast = useAppStore((s) => s.pushToast);
  const flushAllSaves = useProjectStore((s) => s.flushAllSaves);

  const [pitch, setPitch] = useState('');
  const [targetAudience, setTargetAudience] = useState('');
  const [includeCharacters, setIncludeCharacters] = useState(true);
  const [includePlotlines, setIncludePlotlines] = useState(true);
  const [includeSceneSummaries, setIncludeSceneSummaries] = useState(true);
  const [exporting, setExporting] = useState<ExposeFormat | null>(null);

  useEffect(() => {
    setPitch('');
    setTargetAudience('');
    setExporting(null);
  }, [project.id]);

  const handleDownload = async (format: ExposeFormat) => {
    setExporting(format);
    try {
      await flushAllSaves();
      const res = await fetch(`/api/projects/${encodeURIComponent(project.id)}/export/expose/${format}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pitch: pitch.trim() || undefined,
          targetAudience: targetAudience.trim() || undefined,
          includeCharacters,
          includePlotlines,
          includeSceneSummaries
        })
      });

      if (!res.ok) {
        let message = `Exposé-Export fehlgeschlagen (HTTP ${res.status})`;
        try {
          const data = await res.json();
          if (typeof data?.error === 'string' && data.error.trim()) {
            message = data.error;
          }
        } catch {
          // ignore non-JSON error body
        }
        throw new Error(message);
      }

      const blob = await res.blob();
      const ext = format === 'docx' ? 'docx' : 'md';
      const fallback = `${slugify(project.title)}-expose.${ext}`;
      const filename = extractFilename(res.headers.get('Content-Disposition'), fallback);
      triggerBlobDownload(blob, filename);
      pushToast(
        format === 'docx' ? 'Exposé (DOCX) erstellt.' : 'Exposé (Markdown) erstellt.',
        'success'
      );
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Exposé-Export fehlgeschlagen.',
        'error'
      );
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="card-box" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              fontWeight: 700,
              fontFamily: 'var(--font-serif)',
              fontSize: 16
            }}
          >
            <BookOpen size={18} color="var(--accent)" /> Exposé &amp; Pitch für Verlage / Agenturen
          </div>
          <p style={{ margin: '4px 0 0', fontSize: 12.5, color: 'var(--text-secondary)' }}>
            Erstellt ein strukturiertes Exposé aus Eckdaten, Normseitenumfang, Handlungssträngen, Figurenprofilen sowie Kapitel- und Szenenübersicht.
          </p>
        </div>
        <span className="badge">DOCX &amp; Markdown</span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12 }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span className="field-label">Kurz-Pitch / Klappentext (optional)</span>
          <textarea
            className="textarea"
            rows={3}
            style={{ minHeight: 80 }}
            value={pitch}
            onChange={(e) => setPitch(e.target.value)}
            placeholder="Ein prägnanter Teaser oder Klappentext für dein Projekt …"
          />
        </label>

        <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span className="field-label">Zielgruppe / Vergleichstitel (optional)</span>
          <textarea
            className="textarea"
            rows={3}
            style={{ minHeight: 80 }}
            value={targetAudience}
            onChange={(e) => setTargetAudience(e.target.value)}
            placeholder="z. B. Leserinnen und Leser von Atmosphären-Krimis, vergleichbar mit …"
          />
        </label>
      </div>

      <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', fontSize: 13 }}>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={includeCharacters}
            onChange={(e) => setIncludeCharacters(e.target.checked)}
          />
          Figurenübersicht
        </label>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={includePlotlines}
            onChange={(e) => setIncludePlotlines(e.target.checked)}
          />
          Handlungsstränge
        </label>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={includeSceneSummaries}
            onChange={(e) => setIncludeSceneSummaries(e.target.checked)}
          />
          Szenen-Details
        </label>
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button
          className="btn btn-primary"
          disabled={exporting !== null}
          onClick={() => void handleDownload('docx')}
        >
          <FileText size={14} /> {exporting === 'docx' ? 'Wird erstellt…' : 'Exposé (DOCX)'}
        </button>
        <button
          className="btn"
          disabled={exporting !== null}
          onClick={() => void handleDownload('markdown')}
        >
          <Download size={14} /> {exporting === 'markdown' ? 'Wird erstellt…' : 'Exposé (Markdown)'}
        </button>
      </div>
    </div>
  );
}
