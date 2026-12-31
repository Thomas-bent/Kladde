import { useMemo, useState, type DragEvent } from 'react';
import { Calendar, Check, Layers, Pencil, Plus, Search, X } from 'lucide-react';
import {
  createId,
  findEntityMatches,
  SCENE_STATUS_COLORS,
  SCENE_STATUS_LABELS,
  type Plotline,
  type SceneMeta,
  type SceneStatus,
  type TimelineOffscreenEvent
} from '@kladde/shared';
import { useAppStore } from '../../store/useAppStore';
import { useProjectStore } from '../../store/useProjectStore';
import { TimelineDrawer } from './TimelineDrawer';

const LANE_COLORS = ['#8C5A3C', '#4A6FA5', '#3E6F64', '#7A5980', '#9B4D4D', '#B0893E'];
const DND_MIME = 'application/x-kladde-timeline-item';

type TimelineItem =
  | { kind: 'scene'; id: string; order: number; date: string; plotlineId?: string; scene: SceneMeta; chapterTitle: string }
  | { kind: 'event'; id: string; order: number; date: string; plotlineId?: string; event: TimelineOffscreenEvent };

interface DragPayload {
  kind: 'scene' | 'event';
  id: string;
  fromPlotlineId?: string;
}

export function TimelineView() {
  const { pushToast } = useAppStore();
  const {
    project,
    timeline,
    database,
    sceneTextIndex,
    updateTimeline,
    updateSceneMeta,
    updatePlotlines,
    openScene
  } = useProjectStore();

  const [zoom, setZoom] = useState(215);
  const [selected, setSelected] = useState<{ kind: 'scene' | 'event'; id: string } | null>(null);
  const [addingLane, setAddingLane] = useState(false);
  const [newLaneName, setNewLaneName] = useState('');

  // Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [entityFilterId, setEntityFilterId] = useState('');
  const [statusFilter, setStatusFilter] = useState<'' | SceneStatus>('');

  // Inline plotline editing state
  const [editingLaneId, setEditingLaneId] = useState<string | null>(null);
  const [editLaneName, setEditLaneName] = useState('');
  const [editLaneColor, setEditLaneColor] = useState(LANE_COLORS[0]);

  // Drag-and-drop state
  const [draggingItem, setDraggingItem] = useState<DragPayload | null>(null);
  const [dragOverLaneId, setDragOverLaneId] = useState<string | null>(null);

  const characterEntities = useMemo(
    () => database.entities.filter((e) => e.type === 'character'),
    [database.entities]
  );

  // Precompute which character entities appear in each scene's plain text via findEntityMatches
  const sceneMentionMap = useMemo(() => {
    const map = new Map<string, Set<string>>();
    if (!project || characterEntities.length === 0) return map;
    for (const ch of project.chapters) {
      for (const sc of ch.scenes) {
        const text = sceneTextIndex[sc.id] ?? '';
        if (!text) continue;
        const matches = findEntityMatches(text, characterEntities);
        if (matches.length > 0) {
          map.set(
            sc.id,
            new Set(matches.map((m) => m.entityId))
          );
        }
      }
    }
    return map;
  }, [project, sceneTextIndex, characterEntities]);

  const allItems = useMemo<TimelineItem[]>(() => {
    if (!project) return [];
    const items: TimelineItem[] = [];
    for (const ch of project.chapters) {
      for (const sc of ch.scenes) {
        items.push({
          kind: 'scene',
          id: sc.id,
          order: sc.timelineOrder,
          date: sc.timelineDate ?? '',
          plotlineId: sc.plotlineId,
          scene: sc,
          chapterTitle: ch.title
        });
      }
    }
    for (const evt of timeline.offscreenEvents) {
      items.push({
        kind: 'event',
        id: evt.id,
        order: evt.timelineOrder,
        date: evt.timelineDate ?? '',
        plotlineId: evt.plotlineId,
        event: evt
      });
    }

    items.sort((a, b) => {
      if (timeline.mode === 'date') {
        if (a.date && b.date) return a.date.localeCompare(b.date);
        if (a.date && !b.date) return -1;
        if (!a.date && b.date) return 1;
      }
      return a.order - b.order;
    });
    return items;
  }, [project, timeline]);

  const filteredItems = useMemo<TimelineItem[]>(() => {
    const q = searchQuery.trim().toLocaleLowerCase('de-DE');
    return allItems.filter((it) => {
      if (it.kind === 'scene') {
        if (statusFilter && it.scene.status !== statusFilter) return false;
        if (entityFilterId) {
          const isPov = it.scene.povEntityId === entityFilterId;
          const mentionedInText = sceneMentionMap.get(it.id)?.has(entityFilterId) ?? false;
          if (!isPov && !mentionedInText) return false;
        }
        if (q) {
          const haystack = [
            it.scene.title,
            it.scene.summary,
            it.chapterTitle,
            it.date,
            sceneTextIndex[it.id] ?? ''
          ]
            .join('\n')
            .toLocaleLowerCase('de-DE');
          if (!haystack.includes(q)) return false;
        }
        return true;
      }

      // Offscreen event
      if (statusFilter) return false;
      if (entityFilterId && !it.event.entityIds.includes(entityFilterId)) return false;
      if (q) {
        const haystack = [it.event.title, it.event.description, it.date]
          .join('\n')
          .toLocaleLowerCase('de-DE');
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [allItems, searchQuery, entityFilterId, statusFilter, sceneMentionMap, sceneTextIndex]);

  if (!project) return null;

  const hasActiveFilters = Boolean(searchQuery.trim() || entityFilterId || statusFilter);

  const hasUnassignedItems = allItems.some(
    (it) => !it.plotlineId || !project.plotlines.some((p) => p.id === it.plotlineId)
  );
  const draggingAssignedItem = Boolean(
    draggingItem?.fromPlotlineId && project.plotlines.some((p) => p.id === draggingItem.fromPlotlineId)
  );

  const lanes: (Plotline & { unassigned?: boolean })[] = [...project.plotlines];
  if (hasUnassignedItems || draggingAssignedItem) {
    lanes.push({
      id: '__unassigned__',
      name: 'Ohne Zuordnung',
      color: '#84786a',
      description: 'Szenen & Ereignisse ohne zugewiesenen Handlungsstrang',
      unassigned: true
    });
  }

  const addPlotline = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLaneName.trim()) return;
    const next: Plotline = {
      id: createId('pl'),
      name: newLaneName.trim(),
      color: LANE_COLORS[project.plotlines.length % LANE_COLORS.length],
      description: ''
    };
    updatePlotlines([...project.plotlines, next]);
    setNewLaneName('');
    setAddingLane(false);
  };

  const startEditLane = (lane: Plotline) => {
    setEditingLaneId(lane.id);
    setEditLaneName(lane.name);
    setEditLaneColor(lane.color);
  };

  const cancelEditLane = () => {
    setEditingLaneId(null);
    setEditLaneName('');
  };

  const saveEditLane = (laneId: string) => {
    const trimmed = editLaneName.trim();
    if (!trimmed) return;
    updatePlotlines(
      project.plotlines.map((pl) =>
        pl.id === laneId ? { ...pl, name: trimmed, color: editLaneColor } : pl
      )
    );
    setEditingLaneId(null);
    pushToast(`Handlungsstrang „${trimmed}“ aktualisiert.`, 'success');
  };

  const addOffscreenEvent = () => {
    const evt: TimelineOffscreenEvent = {
      id: createId('evt'),
      title: 'Neues Hintergrund-Ereignis',
      description: '',
      plotlineId: project.plotlines[0]?.id,
      timelineDate: '',
      timelineOrder: 0,
      entityIds: []
    };
    updateTimeline({ ...timeline, offscreenEvents: [...timeline.offscreenEvents, evt] });
    setSelected({ kind: 'event', id: evt.id });
  };

  const handleDragStart = (e: DragEvent<HTMLDivElement>, payload: DragPayload) => {
    setDraggingItem(payload);
    e.dataTransfer.effectAllowed = 'move';
    try {
      e.dataTransfer.setData(DND_MIME, JSON.stringify(payload));
      e.dataTransfer.setData('text/plain', `${payload.kind}:${payload.id}`);
    } catch {
      // ignore if restricted
    }
  };

  const handleDragEnd = () => {
    setDraggingItem(null);
    setDragOverLaneId(null);
  };

  const handleLaneDragOver = (e: DragEvent<HTMLDivElement>, laneId: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverLaneId !== laneId) {
      setDragOverLaneId(laneId);
    }
  };

  const handleLaneDragLeave = (e: DragEvent<HTMLDivElement>, laneId: string) => {
    const related = e.relatedTarget as Node | null;
    if (related && e.currentTarget.contains(related)) return;
    if (dragOverLaneId === laneId) {
      setDragOverLaneId(null);
    }
  };

  const handleLaneDrop = (e: DragEvent<HTMLDivElement>, lane: Plotline & { unassigned?: boolean }) => {
    e.preventDefault();
    let payload: DragPayload | null = draggingItem;
    if (!payload) {
      try {
        const raw = e.dataTransfer.getData(DND_MIME);
        if (raw) payload = JSON.parse(raw) as DragPayload;
      } catch {
        payload = null;
      }
    }

    setDraggingItem(null);
    setDragOverLaneId(null);

    if (!payload) return;
    const targetPlotlineId = lane.unassigned ? undefined : lane.id;
    const currentPlotlineId =
      payload.fromPlotlineId && project.plotlines.some((p) => p.id === payload!.fromPlotlineId)
        ? payload.fromPlotlineId
        : undefined;

    if (currentPlotlineId === targetPlotlineId) return;

    if (payload.kind === 'scene') {
      updateSceneMeta(payload.id, { plotlineId: targetPlotlineId });
      pushToast(`Szene nach „${lane.name}“ verschoben.`, 'success');
    } else {
      updateTimeline({
        ...timeline,
        offscreenEvents: timeline.offscreenEvents.map((ev) =>
          ev.id === payload!.id ? { ...ev, plotlineId: targetPlotlineId } : ev
        )
      });
      pushToast(`Ereignis nach „${lane.name}“ verschoben.`, 'success');
    }
  };

  const selectedScene =
    selected?.kind === 'scene'
      ? project.chapters.flatMap((c) => c.scenes).find((s) => s.id === selected.id) ?? null
      : null;

  const selectedEvent =
    selected?.kind === 'event'
      ? timeline.offscreenEvents.find((e) => e.id === selected.id) ?? null
      : null;

  return (
    <div className="module-view">
      <div className="module-toolbar">
        <div className="module-toolbar-group">
          <button
            className={`btn btn-sm ${timeline.mode === 'order' ? 'btn-primary' : ''}`}
            onClick={() => updateTimeline({ ...timeline, mode: 'order' })}
          >
            <Layers size={13} /> Nach Reihenfolge
          </button>
          <button
            className={`btn btn-sm ${timeline.mode === 'date' ? 'btn-primary' : ''}`}
            onClick={() => updateTimeline({ ...timeline, mode: 'date' })}
          >
            <Calendar size={13} /> Nach Datum
          </button>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginLeft: 8, fontSize: 12 }}>
            <span style={{ color: 'var(--text-muted)' }}>Kartenbreite</span>
            <input type="range" min={155} max={320} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} />
          </div>
        </div>

        <div className="module-toolbar-group">
          <button className="btn btn-sm" onClick={() => setAddingLane(true)}>
            <Plus size={13} /> Handlungsstrang
          </button>
          <button className="btn btn-sm btn-primary" onClick={addOffscreenEvent}>
            <Plus size={13} /> Hintergrund-Ereignis
          </button>
        </div>
      </div>

      <div
        style={{
          padding: '8px 16px',
          background: 'var(--bg-elevated)',
          borderBottom: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          flexWrap: 'wrap'
        }}
      >
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', minWidth: 210, flex: '1 1 220px', maxWidth: 320 }}>
          <Search
            size={13}
            style={{ position: 'absolute', left: 9, color: 'var(--text-muted)', pointerEvents: 'none' }}
          />
          <input
            className="input"
            style={{ height: 30, paddingLeft: 28, fontSize: 12.5 }}
            placeholder="Zeitstrahl filtern …"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <select
          className="select"
          style={{ height: 30, width: 200, fontSize: 12.5, padding: '4px 8px' }}
          value={entityFilterId}
          onChange={(e) => setEntityFilterId(e.target.value)}
          aria-label="Figur-Filter"
        >
          <option value="">Alle Figuren</option>
          {characterEntities.map((ent) => (
            <option key={ent.id} value={ent.id}>
              {ent.name}
            </option>
          ))}
        </select>

        <select
          className="select"
          style={{ height: 30, width: 170, fontSize: 12.5, padding: '4px 8px' }}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as '' | SceneStatus)}
          aria-label="Status-Filter"
        >
          <option value="">Alle Status</option>
          {(Object.keys(SCENE_STATUS_LABELS) as SceneStatus[]).map((st) => (
            <option key={st} value={st}>
              {SCENE_STATUS_LABELS[st]}
            </option>
          ))}
        </select>

        {hasActiveFilters && (
          <>
            <span className="badge">
              {filteredItems.length} / {allItems.length} sichtbar
            </span>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setSearchQuery('');
                setEntityFilterId('');
                setStatusFilter('');
              }}
            >
              <X size={12} /> Zurücksetzen
            </button>
          </>
        )}
      </div>

      {addingLane && (
        <form
          onSubmit={addPlotline}
          style={{
            padding: '8px 16px',
            background: 'var(--bg-elevated)',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            gap: 8,
            alignItems: 'center'
          }}
        >
          <input
            autoFocus
            className="input"
            style={{ width: 260 }}
            placeholder="Name des neuen Handlungsstrangs …"
            value={newLaneName}
            onChange={(e) => setNewLaneName(e.target.value)}
          />
          <button type="submit" className="btn btn-sm btn-primary">
            Anlegen
          </button>
          <button type="button" className="btn btn-sm" onClick={() => setAddingLane(false)}>
            Abbrechen
          </button>
        </form>
      )}

      <div className="timeline-body">
        <div className="timeline-scroll">
          <div className="timeline-grid">
            {lanes.map((lane) => {
              const laneItems = filteredItems.filter((it) => {
                if (lane.unassigned) {
                  return !it.plotlineId || !project.plotlines.some((p) => p.id === it.plotlineId);
                }
                return it.plotlineId === lane.id;
              });
              const isDropTarget = dragOverLaneId === lane.id;
              const isEditing = editingLaneId === lane.id && !lane.unassigned;

              return (
                <div
                  key={lane.id}
                  className="timeline-lane"
                  style={{
                    borderColor: isDropTarget ? 'var(--accent)' : undefined,
                    boxShadow: isDropTarget ? '0 0 0 2px var(--accent-soft)' : undefined,
                    transition: 'border-color 0.12s, box-shadow 0.12s'
                  }}
                  onDragOver={(e) => handleLaneDragOver(e, lane.id)}
                  onDragLeave={(e) => handleLaneDragLeave(e, lane.id)}
                  onDrop={(e) => handleLaneDrop(e, lane)}
                >
                  <div className="timeline-lane-head" style={{ borderLeft: `5px solid ${isEditing ? editLaneColor : lane.color}` }}>
                    {isEditing ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          saveEditLane(lane.id);
                        }}
                        style={{ display: 'flex', flexDirection: 'column', gap: 7 }}
                      >
                        <input
                          autoFocus
                          className="input"
                          style={{ height: 28, fontSize: 12.5, padding: '4px 7px' }}
                          value={editLaneName}
                          onChange={(e) => setEditLaneName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Escape') cancelEditLane();
                          }}
                          aria-label="Name des Handlungsstrangs"
                        />
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                          {LANE_COLORS.map((color) => (
                            <button
                              key={color}
                              type="button"
                              aria-label={`Farbe ${color}`}
                              onClick={() => setEditLaneColor(color)}
                              style={{
                                width: 18,
                                height: 18,
                                borderRadius: '50%',
                                background: color,
                                border: editLaneColor === color ? '2px solid var(--text-primary)' : '1px solid var(--border)',
                                cursor: 'pointer',
                                padding: 0
                              }}
                            />
                          ))}
                          <input
                            type="color"
                            value={editLaneColor}
                            onChange={(e) => setEditLaneColor(e.target.value)}
                            title="Eigene Farbe"
                            style={{ width: 22, height: 20, padding: 0, border: 'none', background: 'transparent', cursor: 'pointer' }}
                          />
                        </div>
                        <div style={{ display: 'flex', gap: 5 }}>
                          <button type="submit" className="btn btn-sm btn-primary" style={{ height: 24, padding: '0 7px' }}>
                            <Check size={12} /> Speichern
                          </button>
                          <button type="button" className="btn btn-sm" style={{ height: 24, padding: '0 6px' }} onClick={cancelEditLane}>
                            <X size={12} />
                          </button>
                        </div>
                      </form>
                    ) : (
                      <>
                        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 4 }}>
                          <div style={{ fontWeight: 700, fontFamily: 'var(--font-serif)', fontSize: 13.5 }}>
                            {lane.name}
                          </div>
                          {!lane.unassigned && (
                            <button
                              type="button"
                              className="icon-btn"
                              style={{ height: 22, minWidth: 22, padding: 0, flexShrink: 0 }}
                              title="Handlungsstrang bearbeiten"
                              aria-label={`Handlungsstrang ${lane.name} bearbeiten`}
                              onClick={() => startEditLane(lane)}
                            >
                              <Pencil size={12} />
                            </button>
                          )}
                        </div>
                        {lane.description && (
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{lane.description}</div>
                        )}
                      </>
                    )}
                    <span className="badge" style={{ alignSelf: 'flex-start', marginTop: 'auto' }}>
                      {laneItems.length} Einträge
                    </span>
                  </div>

                  <div className="timeline-lane-track">
                    {laneItems.map((it) => {
                      const isSel = selected?.id === it.id && selected.kind === it.kind;
                      const isDragging = draggingItem?.kind === it.kind && draggingItem.id === it.id;

                      if (it.kind === 'scene') {
                        return (
                          <div
                            key={`sc_${it.id}`}
                            draggable
                            className="timeline-card"
                            style={{
                              width: zoom,
                              borderTop: `3px solid ${lane.color}`,
                              boxShadow: isSel ? '0 0 0 2px var(--accent)' : undefined,
                              opacity: isDragging ? 0.5 : 1,
                              cursor: 'grab'
                            }}
                            onDragStart={(e) =>
                              handleDragStart(e, {
                                kind: 'scene',
                                id: it.id,
                                fromPlotlineId: it.plotlineId
                              })
                            }
                            onDragEnd={handleDragEnd}
                            onClick={() => setSelected({ kind: 'scene', id: it.id })}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, color: 'var(--text-muted)' }}>
                              <span>#{it.order} · {it.date || 'Ohne Datum'}</span>
                              <span
                                className="status-dot"
                                title={SCENE_STATUS_LABELS[it.scene.status]}
                                style={{ background: SCENE_STATUS_COLORS[it.scene.status] }}
                              />
                            </div>
                            <strong style={{ fontSize: 13 }}>{it.scene.title}</strong>
                            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', flex: 1 }}>
                              {it.scene.summary || 'Keine Zusammenfassung'}
                            </div>
                            <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                              Szene · {it.scene.wordCount} W.
                            </div>
                          </div>
                        );
                      }

                      return (
                        <div
                          key={`ev_${it.id}`}
                          draggable
                          className="timeline-card offscreen"
                          style={{
                            width: zoom,
                            borderTop: `3px dashed ${lane.color}`,
                            boxShadow: isSel ? '0 0 0 2px var(--accent)' : undefined,
                            opacity: isDragging ? 0.5 : 1,
                            cursor: 'grab'
                          }}
                          onDragStart={(e) =>
                            handleDragStart(e, {
                              kind: 'event',
                              id: it.id,
                              fromPlotlineId: it.plotlineId
                            })
                          }
                          onDragEnd={handleDragEnd}
                          onClick={() => setSelected({ kind: 'event', id: it.id })}
                        >
                          <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                            #{it.order} · {it.date || 'Ohne Datum'} · Vorgeschichte
                          </div>
                          <strong style={{ fontSize: 13 }}>{it.event.title}</strong>
                          <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', flex: 1 }}>
                            {it.event.description || 'Hintergrund-Ereignis'}
                          </div>
                        </div>
                      );
                    })}
                    {laneItems.length === 0 && (
                      <div style={{ color: 'var(--text-muted)', fontSize: 12, alignSelf: 'center' }}>
                        {isDropTarget
                          ? 'Hier ablegen, um dem Handlungsstrang zuzuordnen.'
                          : hasActiveFilters
                            ? 'Keine Einträge für die aktiven Filter in diesem Handlungsstrang.'
                            : 'Noch keine Szenen oder Ereignisse auf diesem Handlungsstrang.'}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <TimelineDrawer
          selectedScene={selectedScene}
          selectedEvent={selectedEvent}
          plotlines={project.plotlines}
          entities={database.entities}
          onClose={() => setSelected(null)}
          onUpdateScene={(patch) => selectedScene && updateSceneMeta(selectedScene.id, patch)}
          onOpenSceneInEditor={() => selectedScene && void openScene(selectedScene.id, true)}
          onUpdateEvent={(patch) => {
            if (!selectedEvent) return;
            updateTimeline({
              ...timeline,
              offscreenEvents: timeline.offscreenEvents.map((e) =>
                e.id === selectedEvent.id ? { ...e, ...patch } : e
              )
            });
          }}
          onDeleteEvent={() => {
            if (!selectedEvent) return;
            updateTimeline({
              ...timeline,
              offscreenEvents: timeline.offscreenEvents.filter((e) => e.id !== selectedEvent.id)
            });
            setSelected(null);
          }}
        />
      </div>
    </div>
  );
}
