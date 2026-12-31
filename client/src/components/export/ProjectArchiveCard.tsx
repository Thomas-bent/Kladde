import { useRef, useState } from 'react';
import { Archive, Download, Upload } from 'lucide-react';
import { slugify, type ProjectMeta } from '@kladde/shared';
import { useAppStore } from '../../store/useAppStore';
import { useProjectStore } from '../../store/useProjectStore';
import { triggerBlobDownload } from './PrintPreview';

interface ProjectArchiveCardProps {
  project: ProjectMeta;
}

function extractFilename(disposition: string | null, fallback: string): string {
  if (!disposition) return fallback;
  const match = disposition.match(/filename="([^"]+)"/);
  return match?.[1] ?? fallback;
}

export function ProjectArchiveCard({ project }: ProjectArchiveCardProps) {
  const pushToast = useAppStore((s) => s.pushToast);
  const loadProjects = useAppStore((s) => s.loadProjects);
  const flushAllSaves = useProjectStore((s) => s.flushAllSaves);
  const openProject = useProjectStore((s) => s.openProject);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [importTitle, setImportTitle] = useState('');
  const [busy, setBusy] = useState<'export' | 'import' | null>(null);

  const handleExport = async () => {
    setBusy('export');
    try {
      await flushAllSaves();
      const res = await fetch(`/api/projects/${encodeURIComponent(project.id)}/archive/zip`);
      if (!res.ok) {
        let message = `Archiv-Export fehlgeschlagen (HTTP ${res.status})`;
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
      const fallback = `${slugify(project.title)}.kladde.zip`;
      const filename = extractFilename(res.headers.get('Content-Disposition'), fallback);
      triggerBlobDownload(blob, filename);
      pushToast('Projekt-Archiv (.kladde.zip) heruntergeladen.', 'success');
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Projekt-Archiv konnte nicht erstellt werden.',
        'error'
      );
    } finally {
      setBusy(null);
    }
  };

  const handleImport = async () => {
    if (!selectedFile) {
      pushToast('Bitte zuerst eine .kladde.zip- oder .zip-Datei auswählen.', 'error');
      return;
    }

    setBusy('import');
    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      if (importTitle.trim()) {
        formData.append('title', importTitle.trim());
      }

      const res = await fetch('/api/projects/import/zip', {
        method: 'POST',
        body: formData
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const message =
          typeof data?.error === 'string' && data.error.trim()
            ? data.error
            : `Archiv-Import fehlgeschlagen (HTTP ${res.status})`;
        throw new Error(message);
      }

      const importedProject = data?.project as ProjectMeta | undefined;
      if (!importedProject?.id) {
        throw new Error('Ungültige Serverantwort beim Archiv-Import.');
      }

      setSelectedFile(null);
      setImportTitle('');
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }

      await loadProjects();
      pushToast(`Projekt „${importedProject.title}“ erfolgreich importiert.`, 'success');
      await openProject(importedProject.id);
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Projekt-Archiv konnte nicht importiert werden.',
        'error'
      );
    } finally {
      setBusy(null);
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
            <Archive size={18} color="var(--accent)" /> Komplettes Projekt-Archiv (.kladde.zip)
          </div>
          <p style={{ margin: '4px 0 0', fontSize: 12.5, color: 'var(--text-secondary)' }}>
            Sichert das gesamte Projekt inklusive Kapitel, Szenen, Notizzettel, Datenbank, Zeitstrahl, Pinnwänden und Bildern (ohne lokale Snapshots) als portable ZIP-Datei.
          </p>
        </div>
        <span className="badge">.kladde.zip</span>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <button
          className="btn btn-primary"
          disabled={busy !== null}
          onClick={() => void handleExport()}
        >
          <Download size={14} />{' '}
          {busy === 'export'
            ? 'Archiv wird erstellt…'
            : 'Projekt-Archiv (.kladde.zip) herunterladen'}
        </button>
      </div>

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          paddingTop: 12,
          borderTop: '1px solid var(--border)'
        }}
      >
        <div style={{ fontWeight: 600, fontSize: 13 }}>Bestehendes Archiv wieder importieren</div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <input
            ref={fileInputRef}
            type="file"
            accept=".zip,.kladde.zip,application/zip"
            disabled={busy !== null}
            onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
          />
          <input
            className="input"
            style={{ maxWidth: 280 }}
            placeholder="Neuer Titel (optional)"
            value={importTitle}
            disabled={busy !== null}
            onChange={(e) => setImportTitle(e.target.value)}
          />
          <button
            className="btn"
            disabled={busy !== null || !selectedFile}
            onClick={() => void handleImport()}
          >
            <Upload size={14} />{' '}
            {busy === 'import' ? 'Wird importiert…' : 'Projekt-Archiv (.zip) importieren'}
          </button>
        </div>
      </div>
    </div>
  );
}
