import { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Database,
  GitCompareArrows,
  Loader2,
  RotateCcw,
  X
} from 'lucide-react';
import type { SnapshotMeta } from '@kladde/shared';
import { confirmDialog } from '../../store/useDialogStore';

type DiffLineType = 'context' | 'added' | 'removed';

interface DiffLine {
  type: DiffLineType;
  text: string;
}

type SceneDiffStatus = 'added' | 'removed' | 'modified' | 'unchanged';

interface SceneDiffEntry {
  sceneId: string;
  title: string;
  chapterTitle: string;
  status: SceneDiffStatus;
  snapshotWords: number;
  currentWords: number;
  wordDelta: number;
  lines: DiffLine[];
}

interface SnapshotDiffResult {
  snapshot: SnapshotMeta;
  currentTotalWords: number;
  snapshotTotalWords: number;
  wordDelta: number;
  entityDelta: number;
  summary: {
    added: number;
    removed: number;
    modified: number;
    unchanged: number;
  };
  scenes: SceneDiffEntry[];
}

interface SnapshotDiffModalProps {
  projectId: string;
  snapshot: SnapshotMeta;
  onClose: () => void;
  onRestore: (snapshot: SnapshotMeta) => Promise<void> | void;
}

const STATUS_META: Record<SceneDiffStatus, { label: string; bg: string; color: string; border: string }> = {
  added: {
    label: 'Neu',
    bg: 'var(--success-soft)',
    color: 'var(--success)',
    border: 'rgba(62, 122, 90, 0.35)'
  },
  removed: {
    label: 'Entfernt',
    bg: 'var(--danger-soft)',
    color: 'var(--danger)',
    border: 'rgba(168, 66, 63, 0.35)'
  },
  modified: {
    label: 'Geändert',
    bg: 'var(--accent-soft)',
    color: 'var(--accent)',
    border: 'rgba(140, 90, 60, 0.35)'
  },
  unchanged: {
    label: 'Unverändert',
    bg: 'var(--bg-sidebar)',
    color: 'var(--text-muted)',
    border: 'var(--border-subtle)'
  }
};

function formatSigned(value: number): string {
  if (value > 0) return `+${value.toLocaleString('de-DE')}`;
  if (value < 0) return value.toLocaleString('de-DE');
  return '±0';
}

function deltaColor(value: number): string {
  if (value > 0) return 'var(--success)';
  if (value < 0) return 'var(--danger)';
  return 'var(--text-muted)';
}

export function SnapshotDiffModal({
  projectId,
  snapshot,
  onClose,
  onRestore
}: SnapshotDiffModalProps) {
  const [diff, setDiff] = useState<SnapshotDiffResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showUnchanged, setShowUnchanged] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [restoring, setRestoring] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    fetch(`/api/projects/${encodeURIComponent(projectId)}/snapshots/${encodeURIComponent(snapshot.id)}/diff`, {
      signal: controller.signal
    })
      .then(async (res) => {
        if (!res.ok) {
          let msg = `HTTP ${res.status}`;
          try {
            const body = await res.json();
            if (body?.error) msg = body.error;
          } catch {
            // ignore JSON parse error
          }
          throw new Error(msg);
        }
        return (await res.json()) as SnapshotDiffResult;
      })
      .then((data) => {
        setDiff(data);
        const initialExpanded: Record<string, boolean> = {};
        let autoExpanded = 0;
        for (const sc of data.scenes) {
          if (sc.status !== 'unchanged' && autoExpanded < 8) {
            initialExpanded[sc.sceneId] = true;
            autoExpanded++;
          }
        }
        setExpandedIds(initialExpanded);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : 'Vergleich konnte nicht geladen werden.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [projectId, snapshot.id]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const toggleScene = (sceneId: string) => {
    setExpandedIds((prev) => ({ ...prev, [sceneId]: !prev[sceneId] }));
  };

  const visibleScenes = diff
    ? diff.scenes.filter((s) => showUnchanged || s.status !== 'unchanged')
    : [];

  const hasChanges = diff
    ? diff.summary.added > 0 || diff.summary.removed > 0 || diff.summary.modified > 0
    : false;

  const handleRestoreClick = async () => {
    const confirmed = await confirmDialog(
      `Stand „${snapshot.label}“ wiederherstellen? Der aktuelle Stand wird vorher automatisch gesichert.`,
      { title: 'Snapshot wiederherstellen', confirmLabel: 'Wiederherstellen' }
    );
    if (!confirmed) {
      return;
    }
    setRestoring(true);
    try {
      await onRestore(snapshot);
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal-panel"
        style={{ maxWidth: 920, maxHeight: '90vh' }}
        role="dialog"
        aria-modal="true"
        aria-label={`Snapshot-Vergleich: ${snapshot.label}`}
      >
        <div className="modal-header">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
            <h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <GitCompareArrows size={17} color="var(--accent)" />
              Snapshot-Vergleich: {snapshot.label}
            </h2>
            <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
              {new Date(snapshot.createdAt).toLocaleString('de-DE')} → Aktueller Stand
            </span>
          </div>
          <button className="icon-btn" onClick={onClose} title="Schließen" aria-label="Schließen">
            <X size={16} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {loading && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                padding: '48px 16px',
                color: 'var(--text-secondary)'
              }}
            >
              <Loader2 size={18} />
              Unterschiede werden berechnet …
            </div>
          )}

          {!loading && error && (
            <div
              style={{
                padding: '14px 16px',
                borderRadius: 8,
                background: 'var(--danger-soft)',
                border: '1px solid rgba(168, 66, 63, 0.35)',
                color: 'var(--danger)',
                fontSize: 13
              }}
            >
              {error}
            </div>
          )}

          {!loading && !error && diff && (
            <>
              {/* Summary Header */}
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '12px 14px',
                  borderRadius: 9,
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border)'
                }}
              >
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'baseline',
                      gap: 6,
                      paddingRight: 10,
                      borderRight: '1px solid var(--border)'
                    }}
                  >
                    <span style={{ fontSize: 11.5, color: 'var(--text-secondary)', fontWeight: 600 }}>
                      Wörter:
                    </span>
                    <strong style={{ fontSize: 14, color: deltaColor(diff.wordDelta) }}>
                      {formatSigned(diff.wordDelta)}
                    </strong>
                    <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                      ({diff.snapshotTotalWords.toLocaleString('de-DE')} →{' '}
                      {diff.currentTotalWords.toLocaleString('de-DE')})
                    </span>
                  </div>

                  <span
                    className="badge"
                    style={{
                      background: STATUS_META.modified.bg,
                      color: STATUS_META.modified.color,
                      borderColor: STATUS_META.modified.border
                    }}
                  >
                    {diff.summary.modified} geändert
                  </span>
                  <span
                    className="badge"
                    style={{
                      background: STATUS_META.added.bg,
                      color: STATUS_META.added.color,
                      borderColor: STATUS_META.added.border
                    }}
                  >
                    {diff.summary.added} neu
                  </span>
                  <span
                    className="badge"
                    style={{
                      background: STATUS_META.removed.bg,
                      color: STATUS_META.removed.color,
                      borderColor: STATUS_META.removed.border
                    }}
                  >
                    {diff.summary.removed} entfernt
                  </span>

                  <span
                    className="badge"
                    style={{ color: deltaColor(diff.entityDelta) }}
                    title="Veränderung der Datenbank-Einträge seit diesem Snapshot"
                  >
                    <Database size={11} />
                    Datenbank: {formatSigned(diff.entityDelta)}
                  </span>
                </div>

                <label
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 12,
                    color: 'var(--text-secondary)',
                    cursor: 'pointer',
                    userSelect: 'none'
                  }}
                >
                  <input
                    type="checkbox"
                    checked={showUnchanged}
                    onChange={(e) => setShowUnchanged(e.target.checked)}
                  />
                  Unveränderte ({diff.summary.unchanged})
                </label>
              </div>

              {/* Empty state when no differences */}
              {!hasChanges && !showUnchanged && (
                <div
                  style={{
                    padding: '32px 16px',
                    textAlign: 'center',
                    color: 'var(--text-muted)',
                    background: 'var(--bg-surface)',
                    border: '1px dashed var(--border)',
                    borderRadius: 9,
                    fontSize: 13
                  }}
                >
                  Keine Text- oder Szenenunterschiede zum aktuellen Stand gefunden.
                </div>
              )}

              {/* Scene Diff List */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {visibleScenes.map((scene) => {
                  const expanded = !!expandedIds[scene.sceneId];
                  const meta = STATUS_META[scene.status];
                  const canExpand = scene.lines.length > 0;

                  return (
                    <div
                      key={scene.sceneId}
                      style={{
                        border: '1px solid var(--border)',
                        borderRadius: 9,
                        overflow: 'hidden',
                        background: 'var(--bg-paper)'
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => canExpand && toggleScene(scene.sceneId)}
                        style={{
                          width: '100%',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          padding: '9px 12px',
                          background: 'var(--bg-surface)',
                          border: 'none',
                          borderBottom: expanded && canExpand ? '1px solid var(--border)' : 'none',
                          textAlign: 'left',
                          cursor: canExpand ? 'pointer' : 'default'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                          {canExpand ? (
                            expanded ? (
                              <ChevronDown size={15} color="var(--text-secondary)" />
                            ) : (
                              <ChevronRight size={15} color="var(--text-secondary)" />
                            )
                          ) : (
                            <span style={{ width: 15, flexShrink: 0 }} />
                          )}
                          <span
                            className="badge"
                            style={{
                              background: meta.bg,
                              color: meta.color,
                              borderColor: meta.border,
                              flexShrink: 0
                            }}
                          >
                            {meta.label}
                          </span>
                          <div style={{ minWidth: 0 }}>
                            <span
                              style={{
                                fontWeight: 600,
                                fontSize: 13,
                                color: 'var(--text-primary)'
                              }}
                            >
                              {scene.title}
                            </span>
                            {scene.chapterTitle && (
                              <span
                                style={{
                                  marginLeft: 8,
                                  fontSize: 11.5,
                                  color: 'var(--text-muted)'
                                }}
                              >
                                {scene.chapterTitle}
                              </span>
                            )}
                          </div>
                        </div>

                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            fontSize: 12,
                            flexShrink: 0
                          }}
                        >
                          <span style={{ color: 'var(--text-muted)' }}>
                            {scene.snapshotWords.toLocaleString('de-DE')} →{' '}
                            {scene.currentWords.toLocaleString('de-DE')} W.
                          </span>
                          <strong style={{ color: deltaColor(scene.wordDelta), minWidth: 44, textAlign: 'right' }}>
                            {formatSigned(scene.wordDelta)}
                          </strong>
                        </div>
                      </button>

                      {expanded && canExpand && (
                        <div
                          style={{
                            fontFamily: 'var(--font-mono)',
                            fontSize: 12.5,
                            lineHeight: 1.55,
                            overflowX: 'auto'
                          }}
                        >
                          {scene.lines.map((line, idx) => {
                            const isEllipsis = line.type === 'context' && line.text === '…';
                            const bg =
                              line.type === 'added'
                                ? 'var(--success-soft)'
                                : line.type === 'removed'
                                  ? 'var(--danger-soft)'
                                  : isEllipsis
                                    ? 'var(--bg-sidebar)'
                                    : 'transparent';
                            const markerColor =
                              line.type === 'added'
                                ? 'var(--success)'
                                : line.type === 'removed'
                                  ? 'var(--danger)'
                                  : 'var(--text-muted)';
                            const textColor =
                              line.type === 'context'
                                ? isEllipsis
                                  ? 'var(--text-muted)'
                                  : 'var(--text-secondary)'
                                : 'var(--text-primary)';
                            const marker =
                              line.type === 'added' ? '+' : line.type === 'removed' ? '−' : ' ';

                            return (
                              <div
                                key={idx}
                                style={{
                                  display: 'grid',
                                  gridTemplateColumns: '26px 1fr',
                                  background: bg,
                                  borderBottom: '1px solid var(--border-subtle)',
                                  padding: isEllipsis ? '2px 0' : '2px 8px 2px 0'
                                }}
                              >
                                <span
                                  style={{
                                    textAlign: 'center',
                                    color: markerColor,
                                    fontWeight: line.type === 'context' ? 400 : 700,
                                    userSelect: 'none'
                                  }}
                                >
                                  {isEllipsis ? '' : marker}
                                </span>
                                <span
                                  style={{
                                    whiteSpace: 'pre-wrap',
                                    wordBreak: 'break-word',
                                    color: textColor,
                                    fontStyle: isEllipsis ? 'italic' : 'normal',
                                    textAlign: isEllipsis ? 'center' : 'left'
                                  }}
                                >
                                  {line.text.length > 0 ? line.text : '\u00A0'}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>

        <div className="modal-footer" style={{ justifyContent: 'space-between' }}>
          <button
            className="btn btn-danger"
            disabled={loading || restoring}
            onClick={() => void handleRestoreClick()}
          >
            <RotateCcw size={14} /> Diesen Stand wiederherstellen
          </button>
          <button className="btn" onClick={onClose}>
            Schließen
          </button>
        </div>
      </div>
    </div>
  );
}
