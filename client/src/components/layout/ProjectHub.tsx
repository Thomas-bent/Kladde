import { useState } from 'react';
import { BookOpen, Copy, FolderOpen, Plus, Settings, Sparkles, Trash2 } from 'lucide-react';
import { api } from '../../api/client';
import { useAppStore } from '../../store/useAppStore';
import { useProjectStore } from '../../store/useProjectStore';

const COVER_COLORS = ['#3E5C63', '#7A4E3A', '#4F6348', '#5E4B6B', '#8C4343', '#3D4E6B'];

export function ProjectHub() {
  const { projects, loadProjects, setSettingsOpen, pushToast } = useAppStore();
  const { openProject } = useProjectStore();
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [author, setAuthor] = useState('');
  const [genre, setGenre] = useState('Roman');
  const [wordGoal, setWordGoal] = useState(50000);
  const [coverColor, setCoverColor] = useState(COVER_COLORS[0]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    try {
      const created = await api.createProject({
        title: title.trim(),
        subtitle: subtitle.trim(),
        author: author.trim(),
        genre: genre.trim(),
        wordGoal: Number(wordGoal) || 50000,
        coverColor
      });
      await loadProjects();
      setCreating(false);
      setTitle('');
      setSubtitle('');
      pushToast(`Buchprojekt „${created.title}“ angelegt.`, 'success');
      await openProject(created.id);
    } catch (err) {
      pushToast(`Fehler: ${err instanceof Error ? err.message : ''}`, 'error');
    }
  };

  const handleSeedDemo = async () => {
    try {
      const demo = await api.seedDemoProject();
      await loadProjects();
      pushToast(`Beispielprojekt „${demo.title}“ angelegt.`, 'success');
      await openProject(demo.id);
    } catch (err) {
      pushToast(`Fehler: ${err instanceof Error ? err.message : ''}`, 'error');
    }
  };

  const handleDuplicate = async (id: string) => {
    try {
      await api.duplicateProject(id);
      await loadProjects();
      pushToast('Projekt dupliziert.', 'success');
    } catch (err) {
      pushToast(`Duplizieren fehlgeschlagen: ${err instanceof Error ? err.message : ''}`, 'error');
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!window.confirm(`Projekt „${name}“ wirklich unwiderruflich löschen?`)) return;
    try {
      await api.deleteProject(id);
      await loadProjects();
      pushToast('Projekt gelöscht.', 'info');
    } catch (err) {
      pushToast(`Löschen fehlgeschlagen: ${err instanceof Error ? err.message : ''}`, 'error');
    }
  };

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
            <button className="btn" onClick={() => void handleSeedDemo()}>
              <Sparkles size={15} /> Beispielprojekt laden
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
              <button className="btn" onClick={() => void handleSeedDemo()}>
                <Sparkles size={15} /> Beispielprojekt erstellen
              </button>
            </div>
          </div>
        ) : (
          <div className="hub-grid">
            {projects.map((p) => {
              const pct = p.wordGoal > 0 ? Math.min(100, Math.round((p.totalWords / p.wordGoal) * 100)) : 0;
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
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button className="icon-btn" title="Duplizieren" onClick={() => void handleDuplicate(p.id)}>
                        <Copy size={14} />
                      </button>
                      <button
                        className="icon-btn"
                        style={{ color: 'var(--danger)' }}
                        title="Löschen"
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
      </div>

      {creating && (
        <div className="modal-backdrop" onClick={() => setCreating(false)}>
          <form className="modal-panel" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()} onSubmit={handleCreate}>
            <div className="modal-header">
              <h2>Neues Buchprojekt</h2>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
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
              <button type="button" className="btn" onClick={() => setCreating(false)}>
                Abbrechen
              </button>
              <button type="submit" className="btn btn-primary">
                Buch erstellen & öffnen
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
