import { useEffect, useRef, useState } from 'react';
import { Download, FileText, GitCompareArrows, History, Printer, RotateCcw, Save, Trash2, Upload } from 'lucide-react';
import type { ParsedImportBook, SnapshotMeta } from '@kladde/shared';
import { api } from '../../api/client';
import { useAppStore } from '../../store/useAppStore';
import { confirmDialog } from '../../store/useDialogStore';
import { useProjectStore } from '../../store/useProjectStore';
import { ExposeExportCard } from './ExposeExportCard';
import { DocxImportCard, EpubExportCard } from './EpubAndDocxImportCards';
import { PrintPreview, triggerBlobDownload, type PrintPreset } from './PrintPreview';
import { ProjectArchiveCard } from './ProjectArchiveCard';
import { SnapshotDiffModal } from './SnapshotDiffModal';

type SubTab = 'export' | 'import' | 'backups';
type ExportJobKey = 'pdf-a4' | 'pdf-a5' | 'pdf-normseite' | 'docx-book' | 'docx-normseite' | 'md' | null;

const triggerDownload = triggerBlobDownload;

export function ExportImportView() {
  const { pushToast, loadProjects } = useAppStore();
  const {
    project,
    sceneTextIndex,
    snapshots,
    flushAllSaves,
    createSnapshotNow,
    restoreSnapshotById,
    deleteSnapshotById,
    openProject
  } = useProjectStore();

  const [tab, setTab] = useState<SubTab>('export');
  const [selectedChapterIds, setSelectedChapterIds] = useState<string[]>(
    project?.chapters.map((c) => c.id) ?? []
  );
  const prevProjectIdRef = useRef<string | null>(project?.id ?? null);
  const prevChapterIdsRef = useRef<Set<string>>(new Set(project?.chapters.map((c) => c.id) ?? []));
  const [includeTitlePage, setIncludeTitlePage] = useState(true);
  const [includeSceneTitles, setIncludeSceneTitles] = useState(false);
  const [includeFrontmatter, setIncludeFrontmatter] = useState(true);
  const [showPrintPreview, setShowPrintPreview] = useState(false);
  const [exportingKey, setExportingKey] = useState<ExportJobKey>(null);

  useEffect(() => {
    if (!project) {
      prevProjectIdRef.current = null;
      prevChapterIdsRef.current = new Set();
      setSelectedChapterIds([]);
      return;
    }

    const currentIds = project.chapters.map((c) => c.id);
    const currentSet = new Set(currentIds);

    if (prevProjectIdRef.current !== project.id) {
      prevProjectIdRef.current = project.id;
      prevChapterIdsRef.current = currentSet;
      setSelectedChapterIds(currentIds);
      return;
    }

    const prevSet = prevChapterIdsRef.current;
    const addedIds = currentIds.filter((id) => !prevSet.has(id));
    prevChapterIdsRef.current = currentSet;

    setSelectedChapterIds((prev) => {
      const kept = prev.filter((id) => currentSet.has(id));
      return addedIds.length > 0 ? [...kept, ...addedIds] : kept;
    });
  }, [project?.id, project?.chapters]);

  // Import state
  const [importFilename, setImportFilename] = useState('');
  const [importText, setImportText] = useState('');
  const [importPreview, setImportPreview] = useState<ParsedImportBook | null>(null);
  const [importTitle, setImportTitle] = useState('');

  // Snapshot state
  const [snapLabel, setSnapLabel] = useState('');
  const [diffSnapshot, setDiffSnapshot] = useState<SnapshotMeta | null>(null);

  if (!project) return null;

  const toggleChapter = (id: string) => {
    setSelectedChapterIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const ensureChaptersSelected = (): boolean => {
    if (selectedChapterIds.length === 0) {
      pushToast('Bitte mindestens ein Kapitel für den Export auswählen.', 'error');
      return false;
    }
    return true;
  };

  const handleDocxExport = async (format: 'book' | 'normseite') => {
    if (!ensureChaptersSelected()) return;
    const jobKey: ExportJobKey = format === 'normseite' ? 'docx-normseite' : 'docx-book';
    setExportingKey(jobKey);
    try {
      await flushAllSaves();
      const { blob, filename } = await api.downloadDocx(project.id, {
        format,
        includeTitlePage,
        includeSceneTitles,
        chapterIds: selectedChapterIds
      });
      triggerDownload(blob, filename);
      pushToast(`DOCX (${format === 'normseite' ? 'Normseite' : 'Buchformat'}) erstellt.`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'DOCX-Export fehlgeschlagen.', 'error');
    } finally {
      setExportingKey(null);
    }
  };

  const handlePdfExport = async (preset: PrintPreset) => {
    if (!ensureChaptersSelected()) return;
    const jobKey: ExportJobKey = `pdf-${preset}`;
    setExportingKey(jobKey);
    try {
      await flushAllSaves();
      const { blob, filename } = await api.downloadPdf(project.id, {
        preset,
        includeTitlePage,
        includeSceneTitles,
        chapterIds: selectedChapterIds
      });
      triggerDownload(blob, filename);
      const label = preset === 'normseite' ? 'Normseite 30×60' : preset === 'a5' ? 'Taschenbuch A5' : 'DIN A4';
      pushToast(`PDF (${label}) erstellt.`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'PDF-Export fehlgeschlagen.', 'error');
    } finally {
      setExportingKey(null);
    }
  };

  const handleOpenPrintPreview = () => {
    if (!ensureChaptersSelected()) return;
    setShowPrintPreview(true);
  };

  const handleMarkdownExport = async () => {
    if (!ensureChaptersSelected()) return;
    setExportingKey('md');
    try {
      await flushAllSaves();
      const { blob, filename } = await api.downloadMarkdown(project.id, {
        includeFrontmatter,
        includeSceneTitles: true,
        chapterIds: selectedChapterIds
      });
      triggerDownload(blob, filename);
      pushToast('Markdown-Export abgeschlossen.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Markdown-Export fehlgeschlagen.', 'error');
    } finally {
      setExportingKey(null);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setImportFilename(file.name);
    setImportText(text);
    try {
      const parsed = await api.previewImport(text, file.name);
      setImportPreview(parsed);
      setImportTitle(parsed.suggestedTitle);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Datei konnte nicht analysiert werden.', 'error');
    }
  };

  const commitImport = async (mode: 'new' | 'append') => {
    if (!importText.trim()) return;
    try {
      const res = await api.commitImport({
        mode,
        text: importText,
        filename: importFilename || 'import.md',
        targetProjectId: mode === 'append' ? project.id : undefined,
        title: mode === 'new' ? importTitle : undefined
      });
      await loadProjects();
      pushToast(
        `${res.importedChapters} Kapitel & ${res.importedScenes} Szenen importiert.`,
        'success'
      );
      setImportPreview(null);
      setImportText('');
      await openProject(res.project.id);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Import fehlgeschlagen.', 'error');
    }
  };

  return (
    <div className="module-view">
      <div className="module-toolbar">
        <div className="module-toolbar-group">
          <button className={`btn btn-sm ${tab === 'export' ? 'btn-primary' : ''}`} onClick={() => setTab('export')}>
            <Download size={13} /> Exportieren
          </button>
          <button className={`btn btn-sm ${tab === 'import' ? 'btn-primary' : ''}`} onClick={() => setTab('import')}>
            <Upload size={13} /> Importieren (MD / TXT)
          </button>
          <button className={`btn btn-sm ${tab === 'backups' ? 'btn-primary' : ''}`} onClick={() => setTab('backups')}>
            <History size={13} /> Backups & Snapshots ({snapshots.length})
          </button>
        </div>
      </div>

      <div className="export-layout">
        <div className="export-inner">
          {tab === 'export' && (
            <>
              <div className="card-box">
                <h3 style={{ margin: '0 0 12px', fontFamily: 'var(--font-serif)' }}>Export-Optionen & Kapitelauswahl</h3>
                <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', marginBottom: 14, fontSize: 13 }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                    <input type="checkbox" checked={includeTitlePage} onChange={(e) => setIncludeTitlePage(e.target.checked)} />
                    Titelseite einfügen
                  </label>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                    <input type="checkbox" checked={includeSceneTitles} onChange={(e) => setIncludeSceneTitles(e.target.checked)} />
                    Szenentitel ausgeben
                  </label>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                    <input type="checkbox" checked={includeFrontmatter} onChange={(e) => setIncludeFrontmatter(e.target.checked)} />
                    Markdown-Frontmatter
                  </label>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {project.chapters.map((ch) => (
                    <label key={ch.id} className="badge" style={{ cursor: 'pointer', padding: '5px 10px' }}>
                      <input
                        type="checkbox"
                        checked={selectedChapterIds.includes(ch.id)}
                        onChange={() => toggleChapter(ch.id)}
                      />
                      {ch.title}
                    </label>
                  ))}
                </div>
              </div>

              <div className="export-grid">
                <div className="card-box" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontFamily: 'var(--font-serif)', fontSize: 16 }}>
                    <FileText size={18} color="var(--accent)" /> Word (DOCX)
                  </div>
                  <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-secondary)', flex: 1 }}>
                    Native `.docx`-Datei für Lektorat, Verlage oder eigene Weiterverarbeitung — als Buchmanuskript oder Normseite 30×60 nach VG Wort.
                  </p>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button className="btn btn-primary" disabled={exportingKey !== null} onClick={() => void handleDocxExport('book')}>
                      <Download size={14} /> {exportingKey === 'docx-book' ? 'Wird erstellt…' : 'Buchformat'}
                    </button>
                    <button className="btn" disabled={exportingKey !== null} onClick={() => void handleDocxExport('normseite')}>
                      <Download size={14} /> {exportingKey === 'docx-normseite' ? 'Wird erstellt…' : 'Normseite 30×60'}
                    </button>
                  </div>
                </div>

                <div className="card-box" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontFamily: 'var(--font-serif)', fontSize: 16 }}>
                    <Printer size={18} color="var(--accent)" /> PDF / Druckansicht
                  </div>
                  <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-secondary)', flex: 1 }}>
                    Direkter Download als druckfertige PDF-Datei (DIN A4, Taschenbuch A5 oder Normseite 30×60) oder über die interaktive Satzvorschau drucken.
                  </p>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button className="btn btn-primary" disabled={exportingKey !== null} onClick={() => void handlePdfExport('a4')}>
                      <Download size={14} /> {exportingKey === 'pdf-a4' ? 'Wird erstellt…' : 'DIN A4'}
                    </button>
                    <button className="btn" disabled={exportingKey !== null} onClick={() => void handlePdfExport('a5')}>
                      <Download size={14} /> {exportingKey === 'pdf-a5' ? 'Wird erstellt…' : 'Taschenbuch A5'}
                    </button>
                    <button className="btn" disabled={exportingKey !== null} onClick={() => void handlePdfExport('normseite')}>
                      <Download size={14} /> {exportingKey === 'pdf-normseite' ? 'Wird erstellt…' : 'Normseite 30×60'}
                    </button>
                    <button className="btn" disabled={exportingKey !== null} onClick={handleOpenPrintPreview}>
                      <Printer size={14} /> Druckvorschau öffnen
                    </button>
                  </div>
                </div>

                <div className="card-box" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontFamily: 'var(--font-serif)', fontSize: 16 }}>
                    <Download size={18} color="var(--accent)" /> Markdown (.md)
                  </div>
                  <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-secondary)', flex: 1 }}>
                    Saubere UTF-8-Markdown-Datei mit optionalem Metadaten-Header und Szenentrennern (`* * *`) für Archivierung & Pandoc.
                  </p>
                  <button className="btn btn-primary" style={{ alignSelf: 'flex-start' }} disabled={exportingKey !== null} onClick={() => void handleMarkdownExport()}>
                    <Download size={14} /> {exportingKey === 'md' ? 'Wird erstellt…' : 'Markdown laden'}
                  </button>
                </div>

                <EpubExportCard
                  project={project}
                  selectedChapterIds={selectedChapterIds}
                  includeTitlePage={includeTitlePage}
                  includeSceneTitles={includeSceneTitles}
                  disabled={exportingKey !== null}
                />
              </div>

              <ExposeExportCard project={project} />
            </>
          )}

          {tab === 'import' && (
            <>
              <DocxImportCard currentProjectId={project.id} />
              <div className="card-box" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <h3 style={{ margin: 0, fontFamily: 'var(--font-serif)' }}>Markdown / TXT importieren</h3>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)' }}>
                Erkennt automatisch Kapitelüberschriften (`# Kapitel`, `Kapitel 1`) sowie Szenen (`## Szene`, `***`, `---`).
              </p>
              <input type="file" accept=".md,.markdown,.txt" onChange={(e) => void handleImportFile(e)} />

              {importPreview && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12, paddingTop: 8, borderTop: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                    <input
                      className="input"
                      style={{ maxWidth: 320 }}
                      value={importTitle}
                      onChange={(e) => setImportTitle(e.target.value)}
                      placeholder="Titel für neues Buchprojekt"
                    />
                    <span className="badge">
                      {importPreview.chapters.length} Kapitel · {importPreview.totalScenes} Szenen · {importPreview.totalWords} Wörter
                    </span>
                  </div>
                  <div style={{ maxHeight: 240, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {importPreview.chapters.map((ch, i) => (
                      <div key={i} className="style-hit-item" style={{ cursor: 'default' }}>
                        <strong>{ch.title}</strong>
                        <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                          {ch.scenes.map((s) => `${s.title} (${s.wordCount} W.)`).join(' · ')}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button className="btn btn-primary" onClick={() => void commitImport('append')}>
                      Ins aktuelle Buch anfügen
                    </button>
                    <button className="btn" onClick={() => void commitImport('new')}>
                      Als neues Buchprojekt anlegen
                    </button>
                  </div>
                </div>
              )}
            </div>
            </>
          )}

          {tab === 'backups' && (
            <>
              <ProjectArchiveCard project={project} />
              <div className="card-box" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <h3 style={{ margin: 0, fontFamily: 'var(--font-serif)' }}>Lokale Snapshots & Backups</h3>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  className="input"
                  style={{ maxWidth: 340 }}
                  placeholder="Bezeichnung (z. B. Vor Überarbeitung Kapitel 2) …"
                  value={snapLabel}
                  onChange={(e) => setSnapLabel(e.target.value)}
                />
                <button
                  className="btn btn-primary"
                  onClick={async () => {
                    await createSnapshotNow(snapLabel.trim() || 'Manueller Snapshot');
                    setSnapLabel('');
                  }}
                >
                  <Save size={14} /> Snapshot jetzt erstellen
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                {snapshots.map((snap) => (
                  <div key={snap.id} className="style-cat-row" style={{ cursor: 'default', padding: '10px 12px' }}>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 13 }}>
                        {snap.label}{' '}
                        <span className="badge" style={{ marginLeft: 6 }}>
                          {snap.type === 'auto' ? 'Auto' : snap.type === 'pre-restore' ? 'Vor Restore' : 'Manuell'}
                        </span>
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                        {new Date(snap.createdAt).toLocaleString('de-DE')} · {snap.totalWords.toLocaleString('de-DE')} Wörter · {snap.sceneCount} Szenen
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        className="btn btn-sm"
                        onClick={() => setDiffSnapshot(snap)}
                      >
                        <GitCompareArrows size={12} /> Vergleichen
                      </button>
                      <button
                        className="btn btn-sm"
                        onClick={() => {
                          void (async () => {
                            const confirmed = await confirmDialog(
                              `Stand „${snap.label}“ wiederherstellen? Der aktuelle Stand wird vorher automatisch gesichert.`,
                              { title: 'Snapshot wiederherstellen', confirmLabel: 'Wiederherstellen' }
                            );
                            if (confirmed) {
                              void restoreSnapshotById(snap.id);
                            }
                          })();
                        }}
                      >
                        <RotateCcw size={12} /> Wiederherstellen
                      </button>
                      <button
                        className="icon-btn"
                        style={{ height: 28, minWidth: 28, color: 'var(--danger)' }}
                        title="Snapshot löschen"
                        onClick={() => {
                          void (async () => {
                            const confirmed = await confirmDialog('Snapshot wirklich löschen?', {
                              title: 'Snapshot löschen',
                              confirmLabel: 'Löschen',
                              danger: true
                            });
                            if (confirmed) void deleteSnapshotById(snap.id);
                          })();
                        }}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
                {snapshots.length === 0 && (
                  <div style={{ color: 'var(--text-muted)', fontSize: 12.5 }}>
                    Noch keine Snapshots vorhanden.
                  </div>
                )}
              </div>
            </div>
            </>
          )}
        </div>
      </div>

      {showPrintPreview && (
        <PrintPreview
          project={project}
          sceneTexts={sceneTextIndex}
          selectedChapterIds={selectedChapterIds}
          includeTitlePage={includeTitlePage}
          includeSceneTitles={includeSceneTitles}
          onClose={() => setShowPrintPreview(false)}
        />
      )}

      {diffSnapshot && (
        <SnapshotDiffModal
          projectId={project.id}
          snapshot={diffSnapshot}
          onClose={() => setDiffSnapshot(null)}
          onRestore={async (snap) => {
            await restoreSnapshotById(snap.id);
            setDiffSnapshot(null);
          }}
        />
      )}
    </div>
  );
}
