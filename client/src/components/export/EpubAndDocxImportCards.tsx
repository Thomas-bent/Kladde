import { useRef, useState } from 'react';
import { BookOpen, Download, FileText, Upload } from 'lucide-react';
import { slugify, type ParsedImportBook, type ProjectMeta } from '@kladde/shared';
import { useAppStore } from '../../store/useAppStore';
import { useProjectStore } from '../../store/useProjectStore';
import { triggerBlobDownload } from './PrintPreview';

function extractFilename(disposition: string | null, fallback: string): string {
  if (!disposition) return fallback;
  const match = disposition.match(/filename="([^"]+)"/);
  return match?.[1] ?? fallback;
}

interface EpubExportCardProps {
  project: ProjectMeta;
  selectedChapterIds: string[];
  includeTitlePage: boolean;
  includeSceneTitles: boolean;
  disabled?: boolean;
}

export function EpubExportCard({
  project,
  selectedChapterIds,
  includeTitlePage,
  includeSceneTitles,
  disabled = false
}: EpubExportCardProps) {
  const pushToast = useAppStore((s) => s.pushToast);
  const flushAllSaves = useProjectStore((s) => s.flushAllSaves);
  const [busy, setBusy] = useState(false);

  const handleExport = async () => {
    if (selectedChapterIds.length === 0) {
      pushToast('Bitte mindestens ein Kapitel für den Export auswählen.', 'error');
      return;
    }

    setBusy(true);
    try {
      await flushAllSaves();
      const res = await fetch(`/api/projects/${encodeURIComponent(project.id)}/export/epub`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          includeTitlePage,
          includeSceneTitles,
          chapterIds: selectedChapterIds
        })
      });

      if (!res.ok) {
        let message = `EPUB-Export fehlgeschlagen (HTTP ${res.status})`;
        try {
          const data = await res.json();
          if (typeof data?.error === 'string' && data.error.trim()) {
            message = data.error;
          }
        } catch {
          // ignore non-JSON body
        }
        throw new Error(message);
      }

      const blob = await res.blob();
      const fallback = `${slugify(project.title)}.epub`;
      const filename = extractFilename(res.headers.get('Content-Disposition'), fallback);
      triggerBlobDownload(blob, filename);
      pushToast('E-Book (EPUB 3) erstellt.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'EPUB-Export fehlgeschlagen.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card-box" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontFamily: 'var(--font-serif)', fontSize: 16 }}>
        <BookOpen size={18} color="var(--accent)" /> E-Book (EPUB 3)
      </div>
      <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-secondary)', flex: 1 }}>
        Standardkonforme `.epub`-Datei mit Inhaltsverzeichnis, Buchtypografie, Szenentrennern und optionaler Titelseite für E-Reader &amp; Self-Publishing.
      </p>
      <button
        className="btn btn-primary"
        style={{ alignSelf: 'flex-start' }}
        disabled={disabled || busy}
        onClick={() => void handleExport()}
      >
        <Download size={14} /> {busy ? 'Wird erstellt…' : 'EPUB laden'}
      </button>
    </div>
  );
}

interface DocxImportCardProps {
  currentProjectId: string;
}

export function DocxImportCard({ currentProjectId }: DocxImportCardProps) {
  const pushToast = useAppStore((s) => s.pushToast);
  const loadProjects = useAppStore((s) => s.loadProjects);
  const openProject = useProjectStore((s) => s.openProject);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ParsedImportBook | null>(null);
  const [importTitle, setImportTitle] = useState('');
  const [busy, setBusy] = useState<'preview' | 'append' | 'new' | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      setSelectedFile(null);
      setPreview(null);
      return;
    }

    setSelectedFile(file);
    setPreview(null);
    setBusy('preview');
    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await fetch('/api/projects/import/docx/preview', {
        method: 'POST',
        body: formData
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const message =
          typeof data?.error === 'string' && data.error.trim()
            ? data.error
            : `DOCX konnte nicht analysiert werden (HTTP ${res.status})`;
        throw new Error(message);
      }

      const parsed = data as ParsedImportBook;
      setPreview(parsed);
      setImportTitle(parsed.suggestedTitle);
    } catch (err) {
      setSelectedFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      pushToast(
        err instanceof Error ? err.message : 'DOCX-Datei konnte nicht analysiert werden.',
        'error'
      );
    } finally {
      setBusy(null);
    }
  };

  const handleCommit = async (mode: 'new' | 'append') => {
    if (!selectedFile || !preview) return;
    setBusy(mode);
    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      formData.append('mode', mode);
      if (mode === 'append') {
        formData.append('targetProjectId', currentProjectId);
      } else if (importTitle.trim()) {
        formData.append('title', importTitle.trim());
      }

      const res = await fetch('/api/projects/import/docx/commit', {
        method: 'POST',
        body: formData
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const message =
          typeof data?.error === 'string' && data.error.trim()
            ? data.error
            : `DOCX-Import fehlgeschlagen (HTTP ${res.status})`;
        throw new Error(message);
      }

      const importedProject = data?.project as ProjectMeta | undefined;
      const importedChapters = Number(data?.importedChapters ?? 0);
      const importedScenes = Number(data?.importedScenes ?? 0);
      if (!importedProject?.id) {
        throw new Error('Ungültige Serverantwort beim DOCX-Import.');
      }

      setSelectedFile(null);
      setPreview(null);
      setImportTitle('');
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }

      await loadProjects();
      pushToast(
        `${importedChapters} Kapitel & ${importedScenes} Szenen aus DOCX importiert.`,
        'success'
      );
      await openProject(importedProject.id);
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'DOCX-Import fehlgeschlagen.',
        'error'
      );
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="card-box" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <h3 style={{ margin: 0, fontFamily: 'var(--font-serif)', display: 'flex', alignItems: 'center', gap: 8 }}>
          <FileText size={18} color="var(--accent)" /> Word-Manuskript (.docx) importieren
        </h3>
        <span className="badge">.docx</span>
      </div>
      <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)' }}>
        Liest `.docx`-Dateien direkt offline ein und erkennt Word-Überschriften (`Überschrift 1` / `Heading 1` als Kapitel, `Überschrift 2` / `Heading 2` als Szene) sowie Szenentrenner.
      </p>

      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <input
          ref={fileInputRef}
          type="file"
          accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          disabled={busy !== null}
          onChange={(e) => void handleFileChange(e)}
        />
        {busy === 'preview' && (
          <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
            DOCX wird analysiert…
          </span>
        )}
      </div>

      {preview && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, paddingTop: 8, borderTop: '1px solid var(--border)' }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <input
              className="input"
              style={{ maxWidth: 320 }}
              value={importTitle}
              disabled={busy !== null}
              onChange={(e) => setImportTitle(e.target.value)}
              placeholder="Titel für neues Buchprojekt"
            />
            <span className="badge">
              {preview.chapters.length} Kapitel · {preview.totalScenes} Szenen · {preview.totalWords} Wörter
            </span>
          </div>
          <div style={{ maxHeight: 240, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
            {preview.chapters.map((ch, i) => (
              <div key={i} className="style-hit-item" style={{ cursor: 'default' }}>
                <strong>{ch.title}</strong>
                <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                  {ch.scenes.map((s) => `${s.title} (${s.wordCount} W.)`).join(' · ')}
                </span>
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              className="btn btn-primary"
              disabled={busy !== null}
              onClick={() => void handleCommit('append')}
            >
              <Upload size={14} /> {busy === 'append' ? 'Wird angefügt…' : 'Ins aktuelle Buch anfügen'}
            </button>
            <button
              className="btn"
              disabled={busy !== null}
              onClick={() => void handleCommit('new')}
            >
              <Upload size={14} /> {busy === 'new' ? 'Wird angelegt…' : 'Als neues Buchprojekt anlegen'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
