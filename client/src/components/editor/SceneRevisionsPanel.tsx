import { useCallback, useEffect, useState } from 'react';
import {
  GitCompareArrows,
  History,
  Loader2,
  MessageSquare,
  RotateCcw,
  Save,
  StickyNote,
  Trash2,
  X
} from 'lucide-react';
import type { ProjectMeta, SceneDocument } from '@kladde/shared';
import { useAppStore } from '../../store/useAppStore';
import { confirmDialog } from '../../store/useDialogStore';
import { useProjectStore } from '../../store/useProjectStore';

type DiffLineType = 'context' | 'added' | 'removed';

interface DiffLine {
  type: DiffLineType;
  text: string;
}

interface SceneRevisionSummary {
  id: string;
  sceneId: string;
  label: string;
  createdAt: string;
  wordCount: number;
  charCount: number;
  noteCount: number;
  commentCount: number;
}

interface SceneRevisionDiffResult {
  revision: SceneRevisionSummary;
  currentWordCount: number;
  wordDelta: number;
  lines: DiffLine[];
}

interface RestoreResponse {
  scene: SceneDocument;
  project: ProjectMeta;
  safetyRevision: SceneRevisionSummary;
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('de-DE', {
    dateStyle: 'short',
    timeStyle: 'short'
  });
}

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

async function readErrorMessage(res: Response): Promise<string> {
  try {
    const body = await res.json();
    if (typeof body?.error === 'string' && body.error.trim()) return body.error;
  } catch {
    // ignore JSON parse errors
  }
  return `HTTP ${res.status}`;
}

export function SceneRevisionsPanel() {
  const pushToast = useAppStore((s) => s.pushToast);
  const project = useProjectStore((s) => s.project);
  const activeSceneId = useProjectStore((s) => s.activeSceneId);
  const flushAllSaves = useProjectStore((s) => s.flushAllSaves);
  const openScene = useProjectStore((s) => s.openScene);

  const projectId = project?.id ?? null;

  const [revisions, setRevisions] = useState<SceneRevisionSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [label, setLabel] = useState('');
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [activeDiffId, setActiveDiffId] = useState<string | null>(null);
  const [diffResult, setDiffResult] = useState<SceneRevisionDiffResult | null>(null);
  const [diffLoading, setDiffLoading] = useState(false);
  const [diffError, setDiffError] = useState<string | null>(null);

  const baseUrl =
    projectId && activeSceneId
      ? `/api/projects/${encodeURIComponent(projectId)}/scenes/${encodeURIComponent(activeSceneId)}/revisions`
      : null;

  const loadRevisions = useCallback(
    async (signal?: AbortSignal) => {
      if (!baseUrl) {
        setRevisions([]);
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(baseUrl, { signal });
        if (!res.ok) throw new Error(await readErrorMessage(res));
        const data = (await res.json()) as { revisions?: SceneRevisionSummary[] };
        setRevisions(Array.isArray(data.revisions) ? data.revisions : []);
      } catch (err) {
        if (signal?.aborted) return;
        setError(
          `Versionen konnten nicht geladen werden: ${err instanceof Error ? err.message : String(err)}`
        );
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [baseUrl]
  );

  useEffect(() => {
    const controller = new AbortController();
    setActiveDiffId(null);
    setDiffResult(null);
    setDiffError(null);
    setLabel('');
    void loadRevisions(controller.signal);
    return () => controller.abort();
  }, [loadRevisions]);

  const handleSaveRevision = async () => {
    if (!baseUrl || !activeSceneId) return;
    setSaving(true);
    try {
      await flushAllSaves();
      const res = await fetch(baseUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label: label.trim() || 'Manuelle Version' })
      });
      if (!res.ok) throw new Error(await readErrorMessage(res));
      setLabel('');
      await loadRevisions();
      pushToast('Szenenversion gespeichert.', 'success');
    } catch (err) {
      pushToast(
        `Speichern fehlgeschlagen: ${err instanceof Error ? err.message : String(err)}`,
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleDiff = async (revId: string) => {
    if (!baseUrl) return;
    if (activeDiffId === revId) {
      setActiveDiffId(null);
      setDiffResult(null);
      setDiffError(null);
      return;
    }

    setActiveDiffId(revId);
    setDiffLoading(true);
    setDiffResult(null);
    setDiffError(null);
    try {
      await flushAllSaves();
      const res = await fetch(`${baseUrl}/${encodeURIComponent(revId)}/diff`);
      if (!res.ok) throw new Error(await readErrorMessage(res));
      const data = (await res.json()) as SceneRevisionDiffResult;
      setDiffResult(data);
    } catch (err) {
      setDiffError(err instanceof Error ? err.message : 'Vergleich fehlgeschlagen.');
    } finally {
      setDiffLoading(false);
    }
  };

  const handleRestore = async (rev: SceneRevisionSummary) => {
    if (!baseUrl || !activeSceneId) return;
    const confirmed = await confirmDialog(
      `Version „${rev.label}“ wiederherstellen? Der aktuelle Szenentext wird vorher automatisch als Sicherungsversion gespeichert.`,
      { title: 'Version wiederherstellen', confirmLabel: 'Wiederherstellen' }
    );
    if (!confirmed) return;

    const targetSceneId = activeSceneId;
    setBusyId(rev.id);
    try {
      await flushAllSaves();
      const res = await fetch(`${baseUrl}/${encodeURIComponent(rev.id)}/restore`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}'
      });
      if (!res.ok) throw new Error(await readErrorMessage(res));
      const data = (await res.json()) as RestoreResponse;

      if (useProjectStore.getState().activeSceneId === targetSceneId) {
        await openScene(targetSceneId, false);
        useProjectStore.setState((s) => ({
          project: data.project,
          sceneTextIndex: {
            ...s.sceneTextIndex,
            [data.scene.id]: data.scene.plainText
          },
          sceneContentVersion: s.sceneContentVersion + 1
        }));
      }

      setActiveDiffId(null);
      setDiffResult(null);
      setDiffError(null);
      await loadRevisions();
      pushToast(`Version „${rev.label}“ wiederhergestellt (Sicherung angelegt).`, 'success');
    } catch (err) {
      pushToast(
        `Wiederherstellung fehlgeschlagen: ${err instanceof Error ? err.message : String(err)}`,
        'error'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (rev: SceneRevisionSummary) => {
    if (!baseUrl) return;
    const confirmed = await confirmDialog(`Version „${rev.label}“ wirklich löschen?`, {
      title: 'Version löschen',
      confirmLabel: 'Löschen',
      danger: true
    });
    if (!confirmed) return;

    setBusyId(rev.id);
    try {
      const res = await fetch(`${baseUrl}/${encodeURIComponent(rev.id)}`, {
        method: 'DELETE'
      });
      if (!res.ok && res.status !== 204) throw new Error(await readErrorMessage(res));
      setRevisions((prev) => prev.filter((item) => item.id !== rev.id));
      if (activeDiffId === rev.id) {
        setActiveDiffId(null);
        setDiffResult(null);
        setDiffError(null);
      }
      pushToast('Version gelöscht.', 'info');
    } catch (err) {
      pushToast(
        `Löschen fehlgeschlagen: ${err instanceof Error ? err.message : String(err)}`,
        'error'
      );
    } finally {
      setBusyId(null);
    }
  };

  if (!projectId || !activeSceneId) {
    return (
      <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: '6px 0' }}>
        Wähle zuerst eine Szene aus, um Versionen zu verwalten.
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="readability-card" style={{ gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
          <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <History size={13} color="var(--accent)" />
            Szenenversionen
          </span>
          <span className="badge" title="Maximal 25 neueste Versionen pro Szene">
            {revisions.length} / 25
          </span>
        </div>

        <input
          className="input"
          style={{ width: '100%', padding: '5px 8px', fontSize: 12 }}
          placeholder="Versionsname (optional) …"
          value={label}
          maxLength={120}
          onChange={(e) => setLabel(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !saving) {
              e.preventDefault();
              void handleSaveRevision();
            }
          }}
        />

        <button
          type="button"
          className="btn btn-sm btn-primary"
          style={{ justifyContent: 'center' }}
          disabled={saving}
          onClick={() => void handleSaveRevision()}
        >
          {saving ? <Loader2 size={13} /> : <Save size={13} />}
          {saving ? 'Speichere …' : 'Version speichern'}
        </button>
      </div>

      {loading && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text-muted)', padding: '8px 0' }}>
          <Loader2 size={14} /> Versionen werden geladen …
        </div>
      )}

      {!loading && error && (
        <div
          style={{
            fontSize: 12,
            color: 'var(--danger)',
            background: 'var(--danger-soft)',
            border: '1px solid rgba(168, 66, 63, 0.3)',
            borderRadius: 7,
            padding: '8px 10px'
          }}
        >
          {error}
        </div>
      )}

      {!loading && !error && revisions.length === 0 && (
        <div
          style={{
            fontSize: 12,
            color: 'var(--text-muted)',
            background: 'var(--bg-elevated)',
            border: '1px dashed var(--border)',
            borderRadius: 8,
            padding: '14px 10px',
            textAlign: 'center',
            lineHeight: 1.45
          }}
        >
          Noch keine Versionen für diese Szene gespeichert. Lege oben einen Stand an, bevor du größere Änderungen vornimmst.
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {revisions.map((rev) => {
          const isDiffOpen = activeDiffId === rev.id;
          const isBusy = busyId === rev.id;

          return (
            <div
              key={rev.id}
              style={{
                background: 'var(--bg-elevated)',
                border: `1px solid ${isDiffOpen ? 'var(--accent)' : 'var(--border)'}`,
                borderRadius: 8,
                padding: '9px 10px',
                display: 'flex',
                flexDirection: 'column',
                gap: 6
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                <div
                  style={{
                    fontSize: 12.5,
                    fontWeight: 600,
                    color: 'var(--text-primary)',
                    wordBreak: 'break-word'
                  }}
                >
                  {rev.label}
                </div>
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 10.5,
                    color: 'var(--text-muted)'
                  }}
                >
                  <span>{formatDateTime(rev.createdAt)}</span>
                  <span>·</span>
                  <span style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {rev.wordCount.toLocaleString('de-DE')} W.
                  </span>
                  {rev.noteCount > 0 && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }} title="Notizzettel">
                      <StickyNote size={10} /> {rev.noteCount}
                    </span>
                  )}
                  {rev.commentCount > 0 && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }} title="Kommentare">
                      <MessageSquare size={10} /> {rev.commentCount}
                    </span>
                  )}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{
                    height: 24,
                    fontSize: 10.5,
                    padding: '0 7px',
                    borderColor: isDiffOpen ? 'var(--accent)' : undefined,
                    color: isDiffOpen ? 'var(--accent)' : undefined
                  }}
                  disabled={isBusy}
                  onClick={() => void handleToggleDiff(rev.id)}
                >
                  <GitCompareArrows size={11} />
                  {isDiffOpen ? 'Diff schließen' : 'Vergleichen'}
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ height: 24, fontSize: 10.5, padding: '0 7px' }}
                  disabled={isBusy}
                  title="Diese Version wiederherstellen"
                  onClick={() => void handleRestore(rev)}
                >
                  <RotateCcw size={11} />
                  Wiederherstellen
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  style={{ height: 24, minWidth: 24, padding: 0, color: 'var(--danger)', marginLeft: 'auto' }}
                  disabled={isBusy}
                  title="Version löschen"
                  aria-label={`Version „${rev.label}“ löschen`}
                  onClick={() => void handleDelete(rev)}
                >
                  <Trash2 size={12} />
                </button>
              </div>

              {isDiffOpen && (
                <div
                  style={{
                    marginTop: 4,
                    border: '1px solid var(--border)',
                    borderRadius: 6,
                    overflow: 'hidden',
                    background: 'var(--bg-paper)'
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 6,
                      padding: '5px 8px',
                      background: 'var(--bg-sidebar)',
                      borderBottom: '1px solid var(--border)',
                      fontSize: 10.5
                    }}
                  >
                    {diffResult ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span style={{ color: 'var(--text-secondary)' }}>
                          {diffResult.revision.wordCount.toLocaleString('de-DE')} →{' '}
                          {diffResult.currentWordCount.toLocaleString('de-DE')} W.
                        </span>
                        <strong style={{ color: deltaColor(diffResult.wordDelta) }}>
                          {formatSigned(diffResult.wordDelta)}
                        </strong>
                      </div>
                    ) : (
                      <span style={{ color: 'var(--text-muted)' }}>Vergleich zur aktuellen Szene</span>
                    )}
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ height: 18, minWidth: 18, padding: 0 }}
                      title="Vergleich schließen"
                      onClick={() => {
                        setActiveDiffId(null);
                        setDiffResult(null);
                        setDiffError(null);
                      }}
                    >
                      <X size={11} />
                    </button>
                  </div>

                  {diffLoading && (
                    <div style={{ padding: '10px 8px', fontSize: 11, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Loader2 size={12} /> Unterschiede werden berechnet …
                    </div>
                  )}

                  {!diffLoading && diffError && (
                    <div style={{ padding: '8px', fontSize: 11, color: 'var(--danger)', background: 'var(--danger-soft)' }}>
                      {diffError}
                    </div>
                  )}

                  {!diffLoading && !diffError && diffResult && diffResult.lines.length === 0 && (
                    <div style={{ padding: '10px 8px', fontSize: 11, color: 'var(--text-muted)', fontStyle: 'italic' }}>
                      Keine Textunterschiede zur aktuellen Szene.
                    </div>
                  )}

                  {!diffLoading && !diffError && diffResult && diffResult.lines.length > 0 && (
                    <div
                      style={{
                        maxHeight: 280,
                        overflowY: 'auto',
                        overflowX: 'auto',
                        fontFamily: 'var(--font-mono)',
                        fontSize: 11,
                        lineHeight: 1.5
                      }}
                    >
                      {diffResult.lines.map((line, idx) => {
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
                              gridTemplateColumns: '18px 1fr',
                              background: bg,
                              borderBottom: '1px solid var(--border-subtle)',
                              padding: isEllipsis ? '1px 0' : '2px 6px 2px 0'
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
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
