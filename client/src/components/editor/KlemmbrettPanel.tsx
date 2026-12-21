import { Check, MessageSquare, Plus, Trash2 } from 'lucide-react';
import { createId, type SceneComment, type StickyColor, type StickyNote } from '@kladde/shared';
import { useProjectStore } from '../../store/useProjectStore';

const STICKY_COLORS: { id: StickyColor; hex: string }[] = [
  { id: 'yellow', hex: '#f2d974' },
  { id: 'blue', hex: '#8fb9e3' },
  { id: 'green', hex: '#8ec79e' },
  { id: 'rose', hex: '#e2a3a6' },
  { id: 'lavender', hex: '#baa8d9' },
  { id: 'sand', hex: '#d4be9b' }
];

interface KlemmbrettPanelProps {
  mode: 'beside' | 'sidebar';
}

export function KlemmbrettPanel({ mode }: KlemmbrettPanelProps) {
  const { activeScene, updateSceneDraft } = useProjectStore();
  if (!activeScene) return null;

  const addNote = () => {
    const next: StickyNote = {
      id: createId('note'),
      title: '',
      text: '',
      color: 'yellow',
      createdAt: new Date().toISOString()
    };
    updateSceneDraft({ stickyNotes: [...activeScene.stickyNotes, next] });
  };

  const updateNote = (id: string, patch: Partial<StickyNote>) => {
    updateSceneDraft({
      stickyNotes: activeScene.stickyNotes.map((n) => (n.id === id ? { ...n, ...patch } : n))
    });
  };

  const deleteNote = (id: string) => {
    updateSceneDraft({
      stickyNotes: activeScene.stickyNotes.filter((n) => n.id !== id)
    });
  };

  const toggleComment = (id: string) => {
    updateSceneDraft({
      comments: activeScene.comments.map((c: SceneComment) =>
        c.id === id ? { ...c, resolved: !c.resolved } : c
      )
    });
  };

  const deleteComment = (id: string) => {
    updateSceneDraft({
      comments: activeScene.comments.filter((c: SceneComment) => c.id !== id)
    });
  };

  return (
    <aside className={mode === 'beside' ? 'klemmbrett-beside' : ''}>
      <div className="klemmbrett-header">
        <span>Klemmbrett ({activeScene.stickyNotes.length})</span>
        <button className="icon-btn" style={{ height: 24, minWidth: 24, padding: 0 }} title="Neuer Notizzettel" onClick={addNote}>
          <Plus size={14} />
        </button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
        {activeScene.stickyNotes.map((note) => (
          <div key={note.id} className={`sticky-card color-${note.color}`}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <input
                value={note.title}
                placeholder="Notiz-Titel …"
                onChange={(e) => updateNote(note.id, { title: e.target.value })}
              />
              <button
                className="icon-btn"
                style={{ height: 20, minWidth: 20, padding: 0, opacity: 0.65 }}
                title="Notiz löschen"
                onClick={() => deleteNote(note.id)}
              >
                <Trash2 size={12} />
              </button>
            </div>
            <textarea
              value={note.text}
              placeholder="Ideen, Hinweise, To-dos zur Szene …"
              onChange={(e) => updateNote(note.id, { text: e.target.value })}
            />
            <div className="color-swatches">
              {STICKY_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className="color-swatch"
                  style={{
                    background: c.hex,
                    outline: note.color === c.id ? '2px solid rgba(0,0,0,0.45)' : 'none'
                  }}
                  title={`Farbe: ${c.id}`}
                  onClick={() => updateNote(note.id, { color: c.id })}
                />
              ))}
            </div>
          </div>
        ))}
        {activeScene.stickyNotes.length === 0 && (
          <button
            className="btn btn-sm"
            style={{ borderStyle: 'dashed', justifyContent: 'center', color: 'var(--text-muted)' }}
            onClick={addNote}
          >
            <Plus size={13} /> Notizzettel anheften
          </button>
        )}
      </div>

      {(activeScene.comments.length > 0 || mode === 'sidebar') && (
        <div style={{ marginTop: mode === 'beside' ? 12 : 16 }}>
          <div className="klemmbrett-header" style={{ marginBottom: 6 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <MessageSquare size={12} /> Kommentare ({activeScene.comments.length})
            </span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {activeScene.comments.map((cmt) => (
              <div
                key={cmt.id}
                className="style-hit-item"
                style={{ opacity: cmt.resolved ? 0.55 : 1, gap: 4 }}
              >
                {cmt.quote && (
                  <div style={{ fontSize: 11, fontStyle: 'italic', color: 'var(--accent)', borderLeft: '2px solid var(--accent)', paddingLeft: 6 }}>
                    „{cmt.quote}“
                  </div>
                )}
                <div style={{ fontSize: 12, textDecoration: cmt.resolved ? 'line-through' : 'none' }}>
                  {cmt.text}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 }}>
                  <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{cmt.author}</span>
                  <div style={{ display: 'flex', gap: 2 }}>
                    <button
                      className="icon-btn"
                      style={{ height: 22, minWidth: 22, padding: 0 }}
                      title={cmt.resolved ? 'Wieder öffnen' : 'Erledigt'}
                      onClick={() => toggleComment(cmt.id)}
                    >
                      <Check size={12} />
                    </button>
                    <button
                      className="icon-btn"
                      style={{ height: 22, minWidth: 22, padding: 0, color: 'var(--danger)' }}
                      title="Löschen"
                      onClick={() => deleteComment(cmt.id)}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
            {activeScene.comments.length === 0 && (
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Markiere Text im Manuskript und klicke auf das Kommentar-Symbol in der Werkzeugleiste.
              </div>
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
