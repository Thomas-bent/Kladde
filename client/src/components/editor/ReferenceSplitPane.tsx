import { useEffect, useMemo, useState } from 'react';
import { BookOpen, Columns2, ExternalLink, Search, StickyNote, X } from 'lucide-react';
import {
  ENTITY_TYPE_COLORS,
  ENTITY_TYPE_LABELS,
  SCENE_STATUS_COLORS,
  SCENE_STATUS_LABELS,
  type EntityType,
  type SceneDocument,
  type WorldEntity
} from '@kladde/shared';
import { api } from '../../api/client';
import { useProjectStore } from '../../store/useProjectStore';
import {
  buildReferenceSceneOptions,
  filterReferenceEntities,
  pickDefaultReferenceSceneId,
  type ReferenceSceneOption
} from '../../utils/referenceHelpers';

type ReferenceMode = 'scene' | 'database';

const ENTITY_TYPE_ORDER: EntityType[] = ['character', 'location', 'item', 'research'];

interface ReferenceSplitPaneProps {
  onClose: () => void;
}

function getEntityInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

function splitParagraphs(text: string): string[] {
  return text
    .split(/\r?\n\s*\r?\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

export function ReferenceSplitPane({ onClose }: ReferenceSplitPaneProps) {
  const { project, activeSceneId, activeScene, sceneTextIndex, database, openScene, openEntity } =
    useProjectStore();

  const [mode, setMode] = useState<ReferenceMode>('scene');
  const [selectedSceneId, setSelectedSceneId] = useState<string | null>(() =>
    project ? pickDefaultReferenceSceneId(project, activeSceneId) : null
  );
  const [loadedSceneDoc, setLoadedSceneDoc] = useState<SceneDocument | null>(null);
  const [loadingScene, setLoadingScene] = useState(false);

  const [entityQuery, setEntityQuery] = useState('');
  const [selectedEntityId, setSelectedEntityId] = useState<string | null>(
    () => database.entities[0]?.id ?? null
  );

  const sceneOptions = useMemo(
    () => (project ? buildReferenceSceneOptions(project, activeSceneId) : []),
    [project, activeSceneId]
  );

  const groupedSceneOptions = useMemo(() => {
    const groups: { chapterId: string; chapterTitle: string; options: ReferenceSceneOption[] }[] = [];
    for (const option of sceneOptions) {
      const existing = groups.find((g) => g.chapterId === option.chapterId);
      if (existing) {
        existing.options.push(option);
      } else {
        groups.push({
          chapterId: option.chapterId,
          chapterTitle: option.chapterTitle,
          options: [option]
        });
      }
    }
    return groups;
  }, [sceneOptions]);

  // Keep selected scene valid when project changes or scenes are removed
  useEffect(() => {
    if (!project) {
      setSelectedSceneId(null);
      return;
    }
    const stillExists = selectedSceneId
      ? sceneOptions.some((opt) => opt.sceneId === selectedSceneId)
      : false;
    if (!stillExists) {
      setSelectedSceneId(pickDefaultReferenceSceneId(project, activeSceneId));
    }
  }, [project?.id, activeSceneId, sceneOptions, selectedSceneId]);

  // Fetch full scene document (for sticky notes and plainText fallback) on selection
  useEffect(() => {
    if (!project || !selectedSceneId || mode !== 'scene') {
      return;
    }
    if (activeScene?.id === selectedSceneId) {
      setLoadedSceneDoc(activeScene);
      setLoadingScene(false);
      return;
    }

    let cancelled = false;
    setLoadingScene(true);
    api
      .getScene(project.id, selectedSceneId)
      .then((doc) => {
        if (!cancelled) {
          setLoadedSceneDoc(doc);
          setLoadingScene(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoadedSceneDoc(null);
          setLoadingScene(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [project?.id, selectedSceneId, mode, activeScene?.id]);

  const filteredEntities = useMemo(
    () => filterReferenceEntities(database.entities, entityQuery),
    [database.entities, entityQuery]
  );

  const groupedEntities = useMemo(() => {
    return ENTITY_TYPE_ORDER.map((type) => ({
      type,
      label: ENTITY_TYPE_LABELS[type],
      entities: filteredEntities.filter((entity) => entity.type === type)
    })).filter((group) => group.entities.length > 0);
  }, [filteredEntities]);

  // Keep selected entity valid when search filter or database changes
  useEffect(() => {
    if (filteredEntities.length === 0) {
      setSelectedEntityId(null);
      return;
    }
    const stillVisible = selectedEntityId
      ? filteredEntities.some((entity) => entity.id === selectedEntityId)
      : false;
    if (!stillVisible) {
      setSelectedEntityId(filteredEntities[0].id);
    }
  }, [filteredEntities, selectedEntityId]);

  const selectedSceneMeta = useMemo(() => {
    if (!project || !selectedSceneId) return null;
    for (const chapter of project.chapters) {
      const scene = chapter.scenes.find((s) => s.id === selectedSceneId);
      if (scene) return { chapter, scene };
    }
    return null;
  }, [project, selectedSceneId]);

  const referenceDoc = useMemo(() => {
    if (!selectedSceneId) return null;
    if (activeScene?.id === selectedSceneId) return activeScene;
    if (loadedSceneDoc?.id === selectedSceneId) return loadedSceneDoc;
    return null;
  }, [selectedSceneId, activeScene, loadedSceneDoc]);

  const referenceText = useMemo(() => {
    if (!selectedSceneId) return '';
    const indexed = sceneTextIndex[selectedSceneId];
    if (typeof indexed === 'string' && indexed.length > 0) return indexed;
    return referenceDoc?.plainText ?? '';
  }, [selectedSceneId, sceneTextIndex, referenceDoc]);

  const paragraphs = useMemo(() => splitParagraphs(referenceText), [referenceText]);

  const selectedEntity: WorldEntity | null = useMemo(
    () => filteredEntities.find((entity) => entity.id === selectedEntityId) ?? null,
    [filteredEntities, selectedEntityId]
  );

  const filledEntityFields = useMemo(() => {
    if (!selectedEntity) return [];
    return Object.entries(selectedEntity.fields).filter(
      ([, value]) => typeof value === 'string' && value.trim().length > 0
    );
  }, [selectedEntity]);

  return (
    <aside
      aria-label="Referenz-Ansicht"
      style={{
        width: 340,
        minWidth: 280,
        maxWidth: 420,
        flexShrink: 0,
        borderLeft: '1px solid var(--border)',
        background: 'var(--bg-surface)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden'
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '8px 12px',
          borderBottom: '1px solid var(--border-subtle)',
          background: 'var(--bg-surface)'
        }}
      >
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 12,
            fontWeight: 700,
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
            color: 'var(--text-secondary)'
          }}
        >
          <Columns2 size={14} style={{ color: 'var(--accent)' }} />
          <span>Referenz-Ansicht</span>
        </div>
        <button
          type="button"
          className="icon-btn"
          style={{ height: 24, minWidth: 24, padding: 0 }}
          title="Referenz-Ansicht schließen"
          aria-label="Referenz-Ansicht schließen"
          onClick={onClose}
        >
          <X size={14} />
        </button>
      </div>

      <div className="inspector-tabs">
        <button
          type="button"
          className={`inspector-tab ${mode === 'scene' ? 'active' : ''}`}
          onClick={() => setMode('scene')}
        >
          Szene
        </button>
        <button
          type="button"
          className={`inspector-tab ${mode === 'database' ? 'active' : ''}`}
          onClick={() => setMode('database')}
        >
          Datenbank
        </button>
      </div>

      {mode === 'scene' ? (
        <div
          style={{
            flex: 1,
            minHeight: 0,
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden'
          }}
        >
          <div
            style={{
              padding: '10px 12px',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              background: 'var(--bg-surface)'
            }}
          >
            <select
              className="select"
              aria-label="Referenz-Szene auswählen"
              value={selectedSceneId ?? ''}
              onChange={(e) => setSelectedSceneId(e.target.value || null)}
              disabled={sceneOptions.length === 0}
            >
              {sceneOptions.length === 0 && <option value="">Keine Szenen vorhanden</option>}
              {groupedSceneOptions.map((group) => (
                <optgroup key={group.chapterId} label={group.chapterTitle}>
                  {group.options.map((opt) => (
                    <option key={opt.sceneId} value={opt.sceneId}>
                      {opt.sceneTitle} ({opt.wordCount} W.){opt.isActive ? ' · aktiv' : ''}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>

            {selectedSceneId && (
              <button
                type="button"
                className="btn btn-sm"
                style={{ alignSelf: 'flex-start' }}
                onClick={() => void openScene(selectedSceneId, false)}
              >
                <ExternalLink size={12} /> Im Haupteditor öffnen
              </button>
            )}
          </div>

          <div
            style={{
              flex: 1,
              overflowY: 'auto',
              padding: '14px 14px 20px',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
              userSelect: 'text'
            }}
          >
            {!selectedSceneMeta ? (
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                Wähle eine Szene aus, um sie hier als Referenz mitzulesen.
              </div>
            ) : (
              <>
                <div
                  style={{
                    borderBottom: '1px solid var(--border-subtle)',
                    paddingBottom: 10,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4
                  }}
                >
                  <div className="scene-chapter-kicker" style={{ marginBottom: 0 }}>
                    {selectedSceneMeta.chapter.title}
                  </div>
                  <div
                    style={{
                      fontFamily: 'var(--font-serif)',
                      fontSize: 18,
                      fontWeight: 600,
                      lineHeight: 1.25,
                      color: 'var(--text-primary)'
                    }}
                  >
                    {selectedSceneMeta.scene.title}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                    <span className="badge">{selectedSceneMeta.scene.wordCount} Wörter</span>
                    <span
                      className="badge"
                      style={{
                        color: SCENE_STATUS_COLORS[selectedSceneMeta.scene.status],
                        borderColor: SCENE_STATUS_COLORS[selectedSceneMeta.scene.status]
                      }}
                    >
                      {SCENE_STATUS_LABELS[selectedSceneMeta.scene.status]}
                    </span>
                    {selectedSceneId === activeSceneId && (
                      <span
                        className="badge"
                        style={{ color: 'var(--accent)', borderColor: 'var(--accent)' }}
                      >
                        Aktive Szene
                      </span>
                    )}
                  </div>
                </div>

                {selectedSceneMeta.scene.summary.trim() && (
                  <div
                    style={{
                      padding: '8px 10px',
                      borderRadius: 7,
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border-subtle)',
                      borderLeft: '3px solid var(--accent)',
                      fontSize: 12.5,
                      color: 'var(--text-secondary)',
                      lineHeight: 1.5,
                      whiteSpace: 'pre-wrap'
                    }}
                  >
                    <div
                      style={{
                        fontSize: 10.5,
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.04em',
                        color: 'var(--text-muted)',
                        marginBottom: 3
                      }}
                    >
                      Zusammenfassung
                    </div>
                    {selectedSceneMeta.scene.summary}
                  </div>
                )}

                <div
                  style={{
                    fontFamily: 'var(--font-serif)',
                    fontSize: 14,
                    lineHeight: 1.65,
                    color: 'var(--text-primary)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10
                  }}
                >
                  {paragraphs.length > 0 ? (
                    paragraphs.map((paragraph, index) => (
                      <p
                        key={index}
                        style={{
                          margin: 0,
                          whiteSpace: 'pre-wrap'
                        }}
                      >
                        {paragraph}
                      </p>
                    ))
                  ) : loadingScene ? (
                    <div style={{ fontFamily: 'var(--font-ui)', fontSize: 12.5, color: 'var(--text-muted)' }}>
                      Lade Szenentext …
                    </div>
                  ) : (
                    <div
                      style={{
                        fontFamily: 'var(--font-ui)',
                        fontSize: 12.5,
                        fontStyle: 'italic',
                        color: 'var(--text-muted)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6
                      }}
                    >
                      <BookOpen size={13} /> Diese Szene enthält noch keinen Text.
                    </div>
                  )}
                </div>

                {referenceDoc && referenceDoc.stickyNotes.length > 0 && (
                  <div
                    style={{
                      marginTop: 4,
                      paddingTop: 10,
                      borderTop: '1px solid var(--border-subtle)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8
                    }}
                  >
                    <div
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        fontSize: 11,
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.05em',
                        color: 'var(--text-muted)'
                      }}
                    >
                      <StickyNote size={12} /> Klemmbrett ({referenceDoc.stickyNotes.length})
                    </div>
                    {referenceDoc.stickyNotes.map((note) => (
                      <div key={note.id} className={`sticky-card color-${note.color}`}>
                        {note.title && (
                          <div style={{ fontWeight: 700, fontSize: 12 }}>{note.title}</div>
                        )}
                        {note.text && (
                          <div
                            style={{
                              fontSize: 12,
                              lineHeight: 1.4,
                              whiteSpace: 'pre-wrap'
                            }}
                          >
                            {note.text}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      ) : (
        <div
          style={{
            flex: 1,
            minHeight: 0,
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden'
          }}
        >
          <div
            style={{
              padding: '10px 12px',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              background: 'var(--bg-surface)'
            }}
          >
            <div style={{ position: 'relative' }}>
              <Search
                size={13}
                style={{
                  position: 'absolute',
                  left: 9,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--text-muted)',
                  pointerEvents: 'none'
                }}
              />
              <input
                className="input"
                aria-label="Datenbank-Einträge filtern"
                placeholder="Suchen (Name, Alias, Feld) …"
                value={entityQuery}
                onChange={(e) => setEntityQuery(e.target.value)}
                style={{ paddingLeft: 28, paddingRight: entityQuery ? 26 : 10 }}
              />
              {entityQuery && (
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="Suche leeren"
                  title="Suche leeren"
                  onClick={() => setEntityQuery('')}
                  style={{
                    position: 'absolute',
                    right: 3,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    height: 22,
                    minWidth: 22,
                    padding: 0
                  }}
                >
                  <X size={12} />
                </button>
              )}
            </div>

            <select
              className="select"
              aria-label="Datenbank-Eintrag auswählen"
              value={selectedEntityId ?? ''}
              onChange={(e) => setSelectedEntityId(e.target.value || null)}
              disabled={filteredEntities.length === 0}
            >
              {filteredEntities.length === 0 && (
                <option value="">
                  {database.entities.length === 0
                    ? 'Keine Einträge in der Datenbank'
                    : 'Keine Treffer'}
                </option>
              )}
              {groupedEntities.map((group) => (
                <optgroup key={group.type} label={group.label}>
                  {group.entities.map((entity) => (
                    <option key={entity.id} value={entity.id}>
                      {entity.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>

            {selectedEntity && (
              <button
                type="button"
                className="btn btn-sm"
                style={{ alignSelf: 'flex-start' }}
                onClick={() => openEntity(selectedEntity.id)}
              >
                <ExternalLink size={12} /> In Datenbank öffnen
              </button>
            )}
          </div>

          <div
            style={{
              flex: 1,
              overflowY: 'auto',
              padding: '14px 14px 20px',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
              userSelect: 'text'
            }}
          >
            {database.entities.length === 0 ? (
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                Deine Welten-Datenbank enthält noch keine Figuren, Orte, Gegenstände oder
                Recherchen.
              </div>
            ) : !selectedEntity ? (
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                Keine Treffer für „{entityQuery.trim()}“.
              </div>
            ) : (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  {selectedEntity.imageAsset && project ? (
                    <img
                      className="entity-avatar"
                      style={{ width: 48, height: 48 }}
                      src={`/api/projects/${project.id}/assets/${selectedEntity.imageAsset}`}
                      alt={selectedEntity.name}
                    />
                  ) : (
                    <div
                      className="entity-avatar"
                      style={{
                        width: 48,
                        height: 48,
                        fontSize: 16,
                        background: selectedEntity.color || ENTITY_TYPE_COLORS[selectedEntity.type]
                      }}
                    >
                      {getEntityInitials(selectedEntity.name)}
                    </div>
                  )}
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div
                      style={{
                        fontFamily: 'var(--font-serif)',
                        fontSize: 18,
                        fontWeight: 600,
                        lineHeight: 1.25,
                        color: 'var(--text-primary)'
                      }}
                    >
                      {selectedEntity.name}
                    </div>
                    <span
                      className="badge"
                      style={{
                        marginTop: 4,
                        fontSize: 10.5,
                        color: ENTITY_TYPE_COLORS[selectedEntity.type],
                        borderColor: ENTITY_TYPE_COLORS[selectedEntity.type]
                      }}
                    >
                      {ENTITY_TYPE_LABELS[selectedEntity.type]}
                    </span>
                  </div>
                </div>

                {selectedEntity.aliases.length > 0 && (
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    <strong style={{ color: 'var(--text-secondary)' }}>Aliase:</strong>{' '}
                    {selectedEntity.aliases.join(', ')}
                  </div>
                )}

                {selectedEntity.shortDescription.trim() && (
                  <div
                    style={{
                      fontSize: 13,
                      lineHeight: 1.55,
                      color: 'var(--text-secondary)',
                      whiteSpace: 'pre-wrap'
                    }}
                  >
                    {selectedEntity.shortDescription}
                  </div>
                )}

                {filledEntityFields.length > 0 && (
                  <div
                    style={{
                      borderTop: '1px solid var(--border-subtle)',
                      paddingTop: 10,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8
                    }}
                  >
                    {filledEntityFields.map(([key, value]) => (
                      <div
                        key={key}
                        style={{
                          padding: '8px 10px',
                          borderRadius: 7,
                          background: 'var(--bg-elevated)',
                          border: '1px solid var(--border-subtle)'
                        }}
                      >
                        <div
                          style={{
                            fontSize: 10.5,
                            fontWeight: 700,
                            textTransform: 'uppercase',
                            letterSpacing: '0.04em',
                            color: 'var(--text-muted)',
                            marginBottom: 2
                          }}
                        >
                          {key}
                        </div>
                        <div
                          style={{
                            fontSize: 12.5,
                            lineHeight: 1.45,
                            color: 'var(--text-primary)',
                            whiteSpace: 'pre-wrap'
                          }}
                        >
                          {value}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {selectedEntity.notes.trim() && (
                  <div
                    style={{
                      borderTop: '1px solid var(--border-subtle)',
                      paddingTop: 10
                    }}
                  >
                    <div
                      style={{
                        fontSize: 10.5,
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.04em',
                        color: 'var(--text-muted)',
                        marginBottom: 4
                      }}
                    >
                      Notizen
                    </div>
                    <div
                      style={{
                        padding: '8px 10px',
                        borderRadius: 7,
                        background: 'var(--bg-elevated)',
                        border: '1px solid var(--border-subtle)',
                        fontSize: 12.5,
                        lineHeight: 1.5,
                        color: 'var(--text-primary)',
                        whiteSpace: 'pre-wrap'
                      }}
                    >
                      {selectedEntity.notes}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
