import { useMemo, useRef, useState } from 'react';
import { BookOpen, Copy, FolderOpen, Plus, Search, Settings, Sparkles, Trash2, X } from 'lucide-react';
import { BOOK_TEMPLATES, type BookTemplate } from '@kladde/shared';
import { api } from '../../api/client';
import { useAppStore } from '../../store/useAppStore';
import { confirmDialog } from '../../store/useDialogStore';
import { useProjectStore } from '../../store/useProjectStore';

const COVER_COLORS = ['#3E5C63', '#7A4E3A', '#4F6348', '#5E4B6B', '#8C4343', '#3D4E6B'];
const DEMO_PROJECT_ID = 'schatten-ueber-dem-nebelhafen';

type ProjectSort = 'updated' | 'title' | 'words';

export function ProjectHub() {
  const { projects, loadProjects, setSettingsOpen, pushToast } = useAppStore();
  const { openProject } = useProjectStore();
  const [creating, setCreating] = useState(false);
  const [templateId, setTemplateId] = useState<string>('blank');
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [author, setAuthor] = useState('');
  const [genre, setGenre] = useState('Roman');
  const [wordGoal, setWordGoal] = useState(50000);
  const [coverColor, setCoverColor] = useState(COVER_COLORS[0]);

  const handleSelectTemplate = (tpl: BookTemplate) => {
    setTemplateId(tpl.id);
    setGenre(tpl.genre);
    setWordGoal(tpl.wordGoal);
    setCoverColor(tpl.coverColor);
  };

  const [seedingDemo, setSeedingDemo] = useState(false);
  const [submittingCreate, setSubmittingCreate] = useState(false);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<ProjectSort>('updated');

  const seedingDemoRef = useRef(false);
  const submittingCreateRef = useRef(false);
  const duplicatingIdRef = useRef<string | null>(null);

  const existingDemoProject = useMemo(
    () => projects.find((p) => p.id === DEMO_PROJECT_ID) ?? null,
    [projects]
  );

  const visibleProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? projects.filter((p) => {
          return (
            p.title.toLowerCase().includes(q) ||
            (p.subtitle ?? '').toLowerCase().includes(q) ||
            (p.author ?? '').toLowerCase().includes(q) ||
            (p.genre ?? '').toLowerCase().includes(q)
          );
        })
      : projects;

    const sorted = [...filtered];
    if (sortBy === 'title') {
      sorted.sort((a, b) => a.title.localeCompare(b.title, 'de'));
    } else if (sortBy === 'words') {
      sorted.sort((a, b) => b.totalWords - a.totalWords);
    } else {
      sorted.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    }
    return sorted;
  }, [projects, searchQuery, sortBy]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingCreateRef.current || !title.trim()) return;
    submittingCreateRef.current = true;
    setSubmittingCreate(true);
    try {
      const created = await api.createProject({
        title: title.trim(),
        subtitle: subtitle.trim(),
        author: author.trim(),
        genre: genre.trim(),
        wordGoal: Number(wordGoal) || 50000,
        coverColor,
        templateId
      });
      await loadProjects();
      setCreating(false);
      setTitle('');
      setSubtitle('');
      handleSelectTemplate(BOOK_TEMPLATES[0]);
      pushToast(`Buchprojekt „${created.title}“ angelegt.`, 'success');
      await openProject(created.id);
    } catch (err) {
      pushToast(`Fehler: ${err instanceof Error ? err.message : ''}`, 'error');
    } finally {
      submittingCreateRef.current = false;
      setSubmittingCreate(false);
    }
  };

  const handleDemoAction = async () => {
    if (seedingDemoRef.current) return;
    seedingDemoRef.current = true;
    setSeedingDemo(true);
    try {
      if (existingDemoProject) {
        await openProject(existingDemoProject.id);
        return;
      }
      const demo = await api.seedDemoProject();
      await loadProjects();
      pushToast(`Beispielprojekt „${demo.title}“ angelegt.`, 'success');
      await openProject(demo.id);
    } catch (err) {
      pushToast(`Fehler: ${err instanceof Error ? err.message : ''}`, 'error');
    } finally {
      seedingDemoRef.current = false;
      setSeedingDemo(false);
    }
  };

  const handleDuplicate = async (id: string) => {
    if (duplicatingIdRef.current) return;
    duplicatingIdRef.current = id;
    setDuplicatingId(id);
    try {
      await api.duplicateProject(id);
      await loadProjects();
      pushToast('Projekt dupliziert.', 'success');
    } catch (err) {
      pushToast(`Duplizieren fehlgeschlagen: ${err instanceof Error ? err.message : ''}`, 'error');
    } finally {
      duplicatingIdRef.current = null;
      setDuplicatingId(null);
    }
  };

  const handleDelete = async (id: string, name: string) => {
    const confirmed = await confirmDialog(`Projekt „${name}“ wirklich unwiderruflich löschen?`, {
      title: 'Projekt löschen',
      confirmLabel: 'Endgültig löschen',
      danger: true
    });
    if (!confirmed) return;
    try {
      await api.deleteProject(id);
      await loadProjects();
      pushToast('Projekt gelöscht.', 'info');
    } catch (err) {
      pushToast(`Löschen fehlgeschlagen: ${err instanceof Error ? err.message : ''}`, 'error');
    }
  };

  const demoButtonLabel = seedingDemo
    ? existingDemoProject
      ? 'Wird geöffnet…'
      : 'Wird angelegt…'
    : existingDemoProject
      ? 'Beispielprojekt öffnen'
      : 'Beispielprojekt anlegen';

  return (
    <div className="hub-container">
      <div className="hub-inner">
        <div className="hub-hero">
          <div>
            <h1>Kladde</h1>
            <p>Deine Buchprojekte lokal auf der Festplatte — offline, ohne KI, mit Stilanalyse, Datenbank, Zeitstrahl und Denkbrett.</p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn btn-primary" onClick={() => setCreating(true)}>
              <Plus size={16} /> Neues Buch anlegen
            </button>
            <button className="btn" disabled={seedingDemo} onClick={() => void handleDemoAction()}>
              {existingDemoProject ? <FolderOpen size={15} /> : <Sparkles size={15} />} {demoButtonLabel}
            </button>
            <button className="btn" onClick={() => setSettingsOpen(true)}>
              <Settings size={15} /> Einstellungen
            </button>
          </div>
        </div>

        {projects.length === 0 ? (
          <div className="card-box" style={{ textAlign: 'center', padding: 48 }}>
            <BookOpen size={40} style={{ color: 'var(--accent)', marginBottom: 12 }} />
            <h3 style={{ margin: '0 0 8px', fontFamily: 'var(--font-serif)' }}>Noch kein Buchprojekt vorhanden</h3>
            <p style={{ color: 'var(--text-secondary)', marginBottom: 20 }}>
              Lege ein neues Manuskript an oder erkunde das vollständige Beispielprojekt „Schatten über dem Nebelhafen“.
            </p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
              <button className="btn btn-primary" onClick={() => setCreating(true)}>
                <Plus size={15} /> Neues Buch
              </button>
              <button className="btn" disabled={seedingDemo} onClick={() => void handleDemoAction()}>
                <Sparkles size={15} /> {seedingDemo ? 'Wird angelegt…' : 'Beispielprojekt anlegen'}
              </button>
            </div>
          </div>
        ) : (
          <>
            {projects.length > 1 && (
              <div
                style={{
                  display: 'flex',
                  gap: 10,
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 18,
                  flexWrap: 'wrap'
                }}
              >
                <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: 380 }}>
                  <Search
                    size={15}
                    style={{
                      position: 'absolute',
                      left: 10,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      color: 'var(--text-muted)',
                      pointerEvents: 'none'
                    }}
                  />
                  <input
                    className="input"
                    style={{ paddingLeft: 32, paddingRight: searchQuery ? 30 : undefined }}
                    placeholder="Projekte durchsuchen…"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    aria-label="Projekte durchsuchen"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      className="icon-btn"
                      title="Suche leeren"
                      onClick={() => setSearchQuery('')}
                      style={{
                        position: 'absolute',
                        right: 4,
                        top: '50%',
                        transform: 'translateY(-50%)'
                      }}
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <label htmlFor="hub-sort" style={{ fontSize: 12.5, color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                    Sortierung:
                  </label>
                  <select
                    id="hub-sort"
                    className="input"
                    style={{ width: 'auto' }}
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as ProjectSort)}
                  >
                    <option value="updated">Zuletzt bearbeitet</option>
                    <option value="title">Titel A–Z</option>
                    <option value="words">Wortzahl</option>
                  </select>
                </div>
              </div>
            )}

            {visibleProjects.length === 0 ? (
              <div className="card-box" style={{ textAlign: 'center', padding: 32 }}>
                <p style={{ color: 'var(--text-secondary)', margin: '0 0 12px' }}>
                  Keine Projekte gefunden für „{searchQuery.trim()}“.
                </p>
                <button className="btn btn-sm" onClick={() => setSearchQuery('')}>
                  Suche zurücksetzen
                </button>
              </div>
            ) : (
              <div className="hub-grid">
                {visibleProjects.map((p) => {
                  const pct = p.wordGoal > 0 ? Math.min(100, Math.round((p.totalWords / p.wordGoal) * 100)) : 0;
                  const isDuplicating = duplicatingId === p.id;
                  return (
                    <div key={p.id} className="book-card">
                      <div
                        className="book-card-spine"
                        style={{ background: p.coverColor || '#7A4E3A' }}
                        onClick={() => void openProject(p.id)}
                      >
                        <div className="book-card-title">{p.title}</div>
                        {p.author && <div className="book-card-author">{p.author}</div>}
                      </div>
                      <div className="book-card-body">
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-secondary)' }}>
                          <span>{p.genre || 'Roman'}</span>
                          <span>
                            {p.chapterCount} Kap. · {p.sceneCount} Szenen
                          </span>
                        </div>
                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                            <strong>{p.totalWords.toLocaleString('de-DE')} Wörter</strong>
                            <span style={{ color: 'var(--text-muted)' }}>
                              Ziel: {p.wordGoal.toLocaleString('de-DE')} ({pct}%)
                            </span>
                          </div>
                          <div className="progress-track">
                            <div className="progress-fill" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                          Zuletzt bearbeitet: {new Date(p.updatedAt).toLocaleString('de-DE')}
                        </div>
                      </div>
                      <div className="book-card-actions">
                        <button className="btn btn-sm btn-primary" onClick={() => void openProject(p.id)}>
                          <FolderOpen size={13} /> Öffnen
                        </button>
                        <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                          <button
                            className="icon-btn"
                            title={isDuplicating ? 'Wird dupliziert…' : 'Duplizieren'}
                            disabled={duplicatingId !== null}
                            onClick={() => void handleDuplicate(p.id)}
                            style={isDuplicating ? { width: 'auto', padding: '0 6px', fontSize: 11.5, gap: 4 } : undefined}
                          >
                            <Copy size={14} />
                            {isDuplicating && <span>Kopiert…</span>}
                          </button>
                          <button
                            className="icon-btn"
                            style={{ color: 'var(--danger)' }}
                            title="Löschen"
                            disabled={isDuplicating}
                            onClick={() => void handleDelete(p.id, p.title)}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>

      {creating && (
        <div
          className="modal-backdrop"
          onClick={() => {
            if (!submittingCreate) setCreating(false);
          }}
        >
          <form className="modal-panel" style={{ maxWidth: 560 }} onClick={(e) => e.stopPropagation()} onSubmit={handleCreate}>
            <div className="modal-header">
              <h2>Neues Buchprojekt</h2>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12, maxHeight: '72vh', overflowY: 'auto' }}>
              <div>
                <label className="field-label">Buch-Vorlage</label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
                  {BOOK_TEMPLATES.map((tpl) => {
                    const isActive = templateId === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => handleSelectTemplate(tpl)}
                        aria-pressed={isActive}
                        style={{
                          textAlign: 'left',
                          padding: '9px 11px',
                          borderRadius: 8,
                          border: isActive ? '2px solid var(--accent)' : '1px solid var(--border)',
                          background: isActive ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                          cursor: 'pointer',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 3,
                          transition: 'border-color 0.12s, background 0.12s'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                          <span
                            style={{
                              width: 9,
                              height: 9,
                              borderRadius: '50%',
                              background: tpl.coverColor,
                              flexShrink: 0
                            }}
                          />
                          <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-primary)', lineHeight: 1.25 }}>
                            {tpl.name}
                          </span>
                        </div>
                        <span style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.3 }}>
                          {tpl.subtitle}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <label className="field-label">Titel *</label>
                <input
                  required
                  autoFocus
                  className="input"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="z. B. Die Glasbläserin von Murano"
                />
              </div>
              <div>
                <label className="field-label">Untertitel</label>
                <input className="input" value={subtitle} onChange={(e) => setSubtitle(e.target.value)} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label className="field-label">Autor / Autorenname</label>
                  <input className="input" value={author} onChange={(e) => setAuthor(e.target.value)} />
                </div>
                <div>
                  <label className="field-label">Genre</label>
                  <input className="input" value={genre} onChange={(e) => setGenre(e.target.value)} />
                </div>
              </div>
              <div>
                <label className="field-label">Wortziel</label>
                <input
                  type="number"
                  min={500}
                  step={500}
                  className="input"
                  value={wordGoal}
                  onChange={(e) => setWordGoal(Number(e.target.value))}
                />
              </div>
              <div>
                <label className="field-label">Buchrücken-Farbe</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  {COVER_COLORS.map((c) => (
                    <button
                      type="button"
                      key={c}
                      onClick={() => setCoverColor(c)}
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: '50%',
                        background: c,
                        border: coverColor === c ? '3px solid var(--text-primary)' : '2px solid transparent'
                      }}
                    />
                  ))}
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn" disabled={submittingCreate} onClick={() => setCreating(false)}>
                Abbrechen
              </button>
              <button type="submit" className="btn btn-primary" disabled={submittingCreate}>
                {submittingCreate ? 'Wird erstellt…' : 'Buch erstellen & öffnen'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
