import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, FileText, Replace, Search, StickyNote, Users, X } from 'lucide-react';
import type { ProjectMeta, SearchHit } from '@kladde/shared';
import { api } from '../../api/client';
import { useAppStore } from '../../store/useAppStore';
import { confirmDialog } from '../../store/useDialogStore';
import { useProjectStore } from '../../store/useProjectStore';
import { countTextMatches, replaceTextInTipTapDoc } from '../../utils/projectReplace';

type ModalMode = 'search' | 'replace';

interface AffectedScenePreview {
  sceneId: string;
  sceneTitle: string;
  chapterTitle: string;
  matchCount: number;
}

export function CommandSearch() {
  const { searchOpen, setSearchOpen, pushToast } = useAppStore();
  const {
    project,
    activeSceneId,
    sceneTextIndex,
    openScene,
    openEntity,
    flushAllSaves,
    createSnapshotNow
  } = useProjectStore();

  const [mode, setMode] = useState<ModalMode>('search');
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [loading, setLoading] = useState(false);

  const [replaceQuery, setReplaceQuery] = useState('');
  const [replacementText, setReplacementText] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [replacing, setReplacing] = useState(false);

  useEffect(() => {
    if (!searchOpen || !project || mode !== 'search') return;
    const trimmed = query.trim();
    if (!trimmed) {
      setHits([]);
      return;
    }
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await api.searchProject(project.id, trimmed);
        setHits(res.hits);
      } catch {
        setHits([]);
      } finally {
        setLoading(false);
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [query, searchOpen, project, mode]);

  const affectedScenes = useMemo<AffectedScenePreview[]>(() => {
    if (!project || !replaceQuery) return [];
    const list: AffectedScenePreview[] = [];
    for (const ch of project.chapters) {
      for (const sc of ch.scenes) {
        const text = sceneTextIndex[sc.id] ?? '';
        const matchCount = countTextMatches(text, replaceQuery, caseSensitive);
        if (matchCount > 0) {
          list.push({
            sceneId: sc.id,
            sceneTitle: sc.title,
            chapterTitle: ch.title,
            matchCount
          });
        }
      }
    }
    return list;
  }, [project, sceneTextIndex, replaceQuery, caseSensitive]);

  const totalMatches = useMemo(
    () => affectedScenes.reduce((sum, item) => sum + item.matchCount, 0),
    [affectedScenes]
  );

  if (!searchOpen || !project) return null;

  const handleClose = () => {
    if (replacing) return;
    setSearchOpen(false);
  };

  const handleSelect = (hit: SearchHit) => {
    setSearchOpen(false);
    setQuery('');
    if (hit.kind === 'entity') {
      openEntity(hit.id);
    } else if (hit.sceneId) {
      void openScene(hit.sceneId, true);
    }
  };

  const handleOpenPreviewScene = (sceneId: string) => {
    if (replacing) return;
    setSearchOpen(false);
    void openScene(sceneId, true);
  };

  const handleProjectReplace = async () => {
    if (!project || !replaceQuery || affectedScenes.length === 0 || replacing) return;

    const sceneWord = affectedScenes.length === 1 ? 'Szene' : 'Szenen';
    const confirmed = await confirmDialog(
      `Möchtest du alle ${totalMatches} Treffer von „${replaceQuery}“ durch „${replacementText}“ in ${affectedScenes.length} ${sceneWord} ersetzen?\n\nVorher wird automatisch ein Sicherungs-Snapshot („Vor projektweitem Ersetzen“) angelegt.`,
      { title: 'Projektweit ersetzen', confirmLabel: 'Alle ersetzen' }
    );
    if (!confirmed) return;

    setReplacing(true);
    try {
      await flushAllSaves();
      await createSnapshotNow('Vor projektweitem Ersetzen');

      let totalReplaced = 0;
      let updatedSceneCount = 0;
      let latestProject: ProjectMeta | null = null;
      const updatedPlainTexts: Record<string, string> = {};
      let activeSceneAffected = false;

      for (const item of affectedScenes) {
        const doc = await api.getScene(project.id, item.sceneId);
        const result = replaceTextInTipTapDoc(
          doc.content,
          replaceQuery,
          replacementText,
          caseSensitive
        );
        if (result.replacements === 0) continue;

        const saved = await api.saveScene(project.id, {
          ...doc,
          content: result.content,
          plainText: result.plainText,
          updatedAt: new Date().toISOString()
        });

        totalReplaced += result.replacements;
        updatedSceneCount += 1;
        latestProject = saved.project;
        updatedPlainTexts[item.sceneId] = result.plainText;
        if (item.sceneId === activeSceneId) {
          activeSceneAffected = true;
        }
      }

      if (activeSceneAffected && activeSceneId) {
        await openScene(activeSceneId, false);
      }

      useProjectStore.setState((state) => ({
        ...(latestProject ? { project: latestProject } : {}),
        sceneTextIndex: {
          ...state.sceneTextIndex,
          ...updatedPlainTexts
        },
        ...(activeSceneAffected
          ? { sceneContentVersion: state.sceneContentVersion + 1 }
          : {})
      }));

      if (updatedSceneCount === 0) {
        pushToast(
          'Keine ersetzbaren Treffer innerhalb einzelner Formatierungsblöcke gefunden.',
          'info'
        );
      } else {
        const replacedWord = totalReplaced === 1 ? 'Ersetzung' : 'Ersetzungen';
        const changedSceneWord = updatedSceneCount === 1 ? 'Szene' : 'Szenen';
        pushToast(
          `${totalReplaced} ${replacedWord} in ${updatedSceneCount} ${changedSceneWord} durchgeführt (Auto-Backup angelegt).`,
          'success'
        );
        setSearchOpen(false);
      }
    } catch (err) {
      pushToast(
        `Projektweites Ersetzen fehlgeschlagen: ${err instanceof Error ? err.message : String(err)}`,
        'error'
      );
    } finally {
      setReplacing(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={handleClose}>
      <div className="modal-panel" style={{ maxWidth: 640 }} onClick={(e) => e.stopPropagation()}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '10px 14px',
            borderBottom: '1px solid var(--border)',
            background: 'var(--bg-surface)',
            gap: 10
          }}
        >
          <div className="module-tabs">
            <button
              type="button"
              className={`module-tab ${mode === 'search' ? 'active' : ''}`}
              disabled={replacing}
              onClick={() => {
                setMode('search');
                if (!query && replaceQuery) setQuery(replaceQuery);
              }}
            >
              <Search size={13} /> Suchen
            </button>
            <button
              type="button"
              className={`module-tab ${mode === 'replace' ? 'active' : ''}`}
              disabled={replacing}
              onClick={() => {
                setMode('replace');
                if (!replaceQuery && query) setReplaceQuery(query);
              }}
            >
              <Replace size={13} /> Im Buch ersetzen
            </button>
          </div>
          <button className="icon-btn" onClick={handleClose} disabled={replacing} aria-label="Schließen">
            <X size={16} />
          </button>
        </div>

        {mode === 'search' ? (
          <>
            <div className="modal-header" style={{ gap: 10, background: 'var(--bg-elevated)' }}>
              <Search size={17} style={{ color: 'var(--text-muted)' }} />
              <input
                autoFocus
                className="input"
                style={{ border: 'none', background: 'transparent', boxShadow: 'none', padding: 0, fontSize: 15 }}
                placeholder="Im gesamten Buch suchen (Szenen, Klemmbrett, Figuren, Orte) …"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') handleClose();
                  if (e.key === 'Enter' && hits.length > 0) handleSelect(hits[0]);
                }}
              />
            </div>
            <div className="modal-body" style={{ padding: 10, maxHeight: 420 }}>
              {!query.trim() && (
                <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)' }}>
                  Tippe einen Suchbegriff ein (z. B. Figurenname, Ort oder Textstelle).
                </div>
              )}
              {loading && (
                <div style={{ padding: 16, textAlign: 'center', color: 'var(--text-muted)' }}>Suche …</div>
              )}
              {!loading && query.trim() && hits.length === 0 && (
                <div style={{ padding: 20, textAlign: 'center', color: 'var(--text-muted)' }}>
                  Keine Treffer für „{query}“.
                </div>
              )}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {hits.map((hit) => (
                  <button
                    key={`${hit.kind}_${hit.id}_${hit.sceneId ?? ''}`}
                    className="style-hit-item"
                    style={{ textAlign: 'left', padding: '10px 12px' }}
                    onClick={() => handleSelect(hit)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 600 }}>
                      {hit.kind === 'scene' && <FileText size={14} color="var(--accent)" />}
                      {hit.kind === 'note' && <StickyNote size={14} color="#c78b18" />}
                      {hit.kind === 'entity' && <Users size={14} color="var(--accent-teal)" />}
                      <span>{hit.title}</span>
                      {(hit.chapterTitle || hit.subtitle) && (
                        <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 400 }}>
                          {hit.subtitle || hit.chapterTitle}
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{hit.snippet}</div>
                  </button>
                ))}
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12, maxHeight: 460 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label className="field-label" htmlFor="project-replace-query">
                    Suchen
                  </label>
                  <input
                    id="project-replace-query"
                    autoFocus
                    className="input"
                    placeholder="Zu ersetzender Text …"
                    value={replaceQuery}
                    disabled={replacing}
                    onChange={(e) => setReplaceQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') handleClose();
                    }}
                  />
                </div>
                <div>
                  <label className="field-label" htmlFor="project-replace-with">
                    Ersetzen durch
                  </label>
                  <input
                    id="project-replace-with"
                    className="input"
                    placeholder="Neuer Text (leer = löschen)"
                    value={replacementText}
                    disabled={replacing}
                    onChange={(e) => setReplacementText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') handleClose();
                    }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12.5, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={caseSensitive}
                    disabled={replacing}
                    onChange={(e) => setCaseSensitive(e.target.checked)}
                  />
                  Groß-/Kleinschreibung beachten
                </label>

                {replaceQuery && (
                  <span className="badge">
                    {totalMatches} {totalMatches === 1 ? 'Treffer' : 'Treffer'} in {affectedScenes.length}{' '}
                    {affectedScenes.length === 1 ? 'Szene' : 'Szenen'}
                  </span>
                )}
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 8,
                  padding: '8px 10px',
                  borderRadius: 7,
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border-subtle)',
                  fontSize: 12,
                  color: 'var(--text-secondary)'
                }}
              >
                <AlertTriangle size={14} style={{ color: 'var(--accent)', flexShrink: 0, marginTop: 1 }} />
                <span>
                  Ersetzt nur innerhalb von Fließtext-Knoten – Formatierungen (Fett, Kursiv, Kommentare) bleiben vollständig erhalten. Vor der Änderung wird automatisch ein Snapshot gespeichert.
                </span>
              </div>

              <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 10 }}>
                {!replaceQuery && (
                  <div style={{ padding: 18, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
                    Gib einen Suchbegriff ein, um die betroffenen Szenen in der Vorschau zu sehen.
                  </div>
                )}
                {replaceQuery && affectedScenes.length === 0 && (
                  <div style={{ padding: 18, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
                    Keine Treffer für „{replaceQuery}“ im Manuskripttext.
                  </div>
                )}
                {affectedScenes.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 240, overflowY: 'auto' }}>
                    {affectedScenes.map((item) => (
                      <button
                        key={item.sceneId}
                        type="button"
                        className="style-hit-item"
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          textAlign: 'left',
                          padding: '9px 12px',
                          gap: 10
                        }}
                        disabled={replacing}
                        onClick={() => handleOpenPreviewScene(item.sceneId)}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                          <FileText size={14} color="var(--accent)" style={{ flexShrink: 0 }} />
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontWeight: 600, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {item.sceneTitle}
                            </div>
                            <div style={{ fontSize: 11.5, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {item.chapterTitle}
                            </div>
                          </div>
                        </div>
                        <span className="badge" style={{ flexShrink: 0 }}>
                          {item.matchCount}×
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="modal-footer" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {replacing ? 'Snapshot & Ersetzung laufen …' : 'Klick auf eine Szene öffnet sie im Editor.'}
              </span>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="btn" onClick={handleClose} disabled={replacing}>
                  Abbrechen
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!replaceQuery || affectedScenes.length === 0 || replacing}
                  onClick={() => void handleProjectReplace()}
                >
                  <Replace size={14} />{' '}
                  {replacing
                    ? 'Ersetze …'
                    : `In ${affectedScenes.length} Szene(n) ersetzen (mit Auto-Backup)`}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
