import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FileText,
  MessageSquare,
  RotateCcw,
  StickyNote,
  Trash2,
  X
} from 'lucide-react';
import type { ProjectMeta, SceneDocument, SceneMeta } from '@kladde/shared';
import { useProjectStore } from '../../store/useProjectStore';
import { useAppStore } from '../../store/useAppStore';
import { confirmDialog } from '../../store/useDialogStore';

export interface TrashedSceneItem {
  trashId: string;
  deletedAt: string;
  originalChapterId: string;
  originalChapterTitle: string;
  sceneMeta: SceneMeta;
  sceneDoc: SceneDocument;
}

interface TrashModalProps {
  projectId: string;
  onClose: () => void;
  onChanged?: (count: number) => void;
}

function formatDeletedAt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('de-DE', {
    dateStyle: 'medium',
    timeStyle: 'short'
  });
}

function buildExcerpt(text: string, maxLen = 190): string {
  const cleaned = (text ?? '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen).trimEnd()}…`;
}

export function TrashModal({ projectId, onClose, onChanged }: TrashModalProps) {
  const [items, setItems] = useState<TrashedSceneItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [emptying, setEmptying] = useState(false);

  const openProject = useProjectStore((s) => s.openProject);
  const openScene = useProjectStore((s) => s.openScene);
  const flushAllSaves = useProjectStore((s) => s.flushAllSaves);
  const pushToast = useAppStore((s) => s.pushToast);

  const onChangedRef = useRef(onChanged);
  useEffect(() => {
    onChangedRef.current = onChanged;
  }, [onChanged]);

  const loadItems = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/trash`);
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error ?? `HTTP ${res.status}`);
      }
      const data = (await res.json()) as { items?: TrashedSceneItem[] };
      const list = Array.isArray(data.items) ? data.items : [];
      setItems(list);
      onChangedRef.current?.(list.length);
    } catch (err) {
      setError(
        `Papierkorb konnte nicht geladen werden: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    void loadItems();
  }, [loadItems]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleRestore = async (item: TrashedSceneItem) => {
    setBusyId(item.trashId);
    try {
      await flushAllSaves();
      const res = await fetch(
        `/api/projects/${encodeURIComponent(projectId)}/trash/${encodeURIComponent(item.trashId)}/restore`,
        { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }
      );
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error ?? `HTTP ${res.status}`);
      }
      const data = (await res.json()) as { project: ProjectMeta; restoredScene: SceneMeta };
      setItems((prev) => {
        const next = prev.filter((x) => x.trashId !== item.trashId);
        onChangedRef.current?.(next.length);
        return next;
      });
      await openProject(projectId);
      await openScene(data.restoredScene.id, false);
      pushToast(`Szene „${data.restoredScene.title}“ wiederhergestellt.`, 'success');
      onClose();
    } catch (err) {
      pushToast(
        `Wiederherstellen fehlgeschlagen: ${err instanceof Error ? err.message : String(err)}`,
        'error'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handlePurge = async (item: TrashedSceneItem) => {
    const confirmed = await confirmDialog(
      `Szene „${item.sceneMeta.title}“ endgültig löschen? Dieser Vorgang kann nicht rückgängig gemacht werden.`,
      { title: 'Endgültig löschen', confirmLabel: 'Endgültig löschen', danger: true }
    );
    if (!confirmed) {
      return;
    }
    setBusyId(item.trashId);
    try {
      const res = await fetch(
        `/api/projects/${encodeURIComponent(projectId)}/trash/${encodeURIComponent(item.trashId)}`,
        { method: 'DELETE' }
      );
      if (!res.ok && res.status !== 204) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error ?? `HTTP ${res.status}`);
      }
      setItems((prev) => {
        const next = prev.filter((x) => x.trashId !== item.trashId);
        onChangedRef.current?.(next.length);
        return next;
      });
      pushToast(`Szene „${item.sceneMeta.title}“ endgültig gelöscht.`, 'info');
    } catch (err) {
      pushToast(
        `Endgültiges Löschen fehlgeschlagen: ${err instanceof Error ? err.message : String(err)}`,
        'error'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleEmptyTrash = async () => {
    if (items.length === 0) return;
    const confirmMessage =
      items.length === 1
        ? 'Den Eintrag im Papierkorb endgültig löschen? Dieser Vorgang kann nicht rückgängig gemacht werden.'
        : `Alle ${items.length} Einträge im Papierkorb endgültig löschen? Dieser Vorgang kann nicht rückgängig gemacht werden.`;
    const confirmed = await confirmDialog(confirmMessage, {
      title: 'Papierkorb leeren',
      confirmLabel: 'Endgültig löschen',
      danger: true
    });
    if (!confirmed) {
      return;
    }
    setEmptying(true);
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/trash`, {
        method: 'DELETE'
      });
      if (!res.ok && res.status !== 204) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error ?? `HTTP ${res.status}`);
      }
      setItems([]);
      onChangedRef.current?.(0);
      pushToast('Papierkorb geleert.', 'info');
    } catch (err) {
      pushToast(
        `Papierkorb konnte nicht geleert werden: ${err instanceof Error ? err.message : String(err)}`,
        'error'
      );
    } finally {
      setEmptying(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="trash-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel" style={{ maxWidth: 680 }}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <Trash2 size={18} style={{ color: 'var(--accent)' }} />
            <h2 id="trash-modal-title">Papierkorb</h2>
            <span className="badge">
              {items.length} {items.length === 1 ? 'Szene' : 'Szenen'}
            </span>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Schließen"
            title="Schließen (Esc)"
            onClick={onClose}
          >
            <X size={16} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {loading ? (
            <div style={{ textAlign: 'center', padding: '32px 12px', color: 'var(--text-muted)' }}>
              Papierkorb wird geladen …
            </div>
          ) : error ? (
            <div
              style={{
                padding: '12px 14px',
                borderRadius: 8,
                background: 'var(--danger-soft)',
                color: 'var(--danger)',
                fontSize: 13
              }}
            >
              {error}
            </div>
          ) : items.length === 0 ? (
            <div
              style={{
                textAlign: 'center',
                padding: '40px 18px',
                color: 'var(--text-muted)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 8
              }}
            >
              <Trash2 size={28} style={{ opacity: 0.35 }} />
              <div style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>
                Der Papierkorb ist leer
              </div>
              <div style={{ fontSize: 12.5 }}>
                Gelöschte Szenen werden hier sicher aufbewahrt und können jederzeit wiederhergestellt
                werden.
              </div>
            </div>
          ) : (
            items.map((item) => {
              const excerpt = buildExcerpt(item.sceneDoc.plainText);
              const noteCount = item.sceneDoc.stickyNotes?.length ?? 0;
              const commentCount = item.sceneDoc.comments?.length ?? 0;
              const isBusy = busyId === item.trashId || emptying;

              return (
                <div
                  key={item.trashId}
                  style={{
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border)',
                    borderRadius: 10,
                    padding: '12px 14px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      justifyContent: 'space-between',
                      gap: 12,
                      flexWrap: 'wrap'
                    }}
                  >
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div
                        style={{
                          fontFamily: 'var(--font-serif)',
                          fontSize: 15,
                          fontWeight: 600,
                          color: 'var(--text-primary)'
                        }}
                      >
                        {item.sceneMeta.title}
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: 8,
                          marginTop: 3,
                          fontSize: 11.5,
                          color: 'var(--text-muted)'
                        }}
                      >
                        <span>Kapitel: {item.originalChapterTitle}</span>
                        <span>·</span>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                          <FileText size={11} />
                          {item.sceneMeta.wordCount.toLocaleString('de-DE')} Wörter
                        </span>
                        <span>·</span>
                        <span>Gelöscht: {formatDeletedAt(item.deletedAt)}</span>
                        {noteCount > 0 && (
                          <>
                            <span>·</span>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                              <StickyNote size={11} />
                              {noteCount}
                            </span>
                          </>
                        )}
                        {commentCount > 0 && (
                          <>
                            <span>·</span>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                              <MessageSquare size={11} />
                              {commentCount}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        disabled={isBusy}
                        onClick={() => void handleRestore(item)}
                      >
                        <RotateCcw size={12} />
                        Wiederherstellen
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-danger"
                        disabled={isBusy}
                        title="Endgültig löschen"
                        aria-label={`Szene „${item.sceneMeta.title}“ endgültig löschen`}
                        onClick={() => void handlePurge(item)}
                      >
                        <Trash2 size={12} />
                        Endgültig löschen
                      </button>
                    </div>
                  </div>

                  <div
                    style={{
                      fontSize: 12.5,
                      lineHeight: 1.45,
                      color: excerpt ? 'var(--text-secondary)' : 'var(--text-muted)',
                      fontStyle: excerpt ? 'normal' : 'italic',
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 7,
                      padding: '7px 10px'
                    }}
                  >
                    {excerpt || 'Leere Szene'}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="modal-footer" style={{ justifyContent: 'space-between' }}>
          <button
            type="button"
            className="btn btn-sm btn-danger"
            disabled={loading || emptying || busyId !== null || items.length === 0}
            onClick={() => void handleEmptyTrash()}
          >
            <Trash2 size={13} />
            Papierkorb leeren
          </button>
          <button type="button" className="btn btn-sm" onClick={onClose}>
            Schließen
          </button>
        </div>
      </div>
    </div>
  );
}
