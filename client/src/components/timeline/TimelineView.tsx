import { useMemo, useState } from 'react';
import { Calendar, Layers, Plus } from 'lucide-react';
import { createId, SCENE_STATUS_COLORS, type Plotline, type SceneMeta, type TimelineOffscreenEvent } from '@kladde/shared';
import { useProjectStore } from '../../store/useProjectStore';
import { TimelineDrawer } from './TimelineDrawer';

const LANE_COLORS = ['#8C5A3C', '#4A6FA5', '#3E6F64', '#7A5980', '#9B4D4D', '#B0893E'];

type TimelineItem =
  | { kind: 'scene'; id: string; order: number; date: string; plotlineId?: string; scene: SceneMeta; chapterTitle: string }
  | { kind: 'event'; id: string; order: number; date: string; plotlineId?: string; event: TimelineOffscreenEvent };

export function TimelineView() {
  const {
    project,
    timeline,
    database,
    updateTimeline,
    updateSceneMeta,
    updatePlotlines,
    openScene
  } = useProjectStore();

  const [zoom, setZoom] = useState(215);
  const [selected, setSelected] = useState<{ kind: 'scene' | 'event'; id: string } | null>(null);
  const [addingLane, setAddingLane] = useState(false);
  const [newLaneName, setNewLaneName] = useState('');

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

  if (!project) return null;

  const lanes: (Plotline & { unassigned?: boolean })[] = [...project.plotlines];
  if (allItems.some((it) => !it.plotlineId || !project.plotlines.some((p) => p.id === it.plotlineId))) {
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
              const laneItems = allItems.filter((it) => {
                if (lane.unassigned) {
                  return !it.plotlineId || !project.plotlines.some((p) => p.id === it.plotlineId);
                }
                return it.plotlineId === lane.id;
              });

              return (
                <div key={lane.id} className="timeline-lane">
                  <div className="timeline-lane-head" style={{ borderLeft: `5px solid ${lane.color}` }}>
                    <div style={{ fontWeight: 700, fontFamily: 'var(--font-serif)', fontSize: 13.5 }}>
                      {lane.name}
                    </div>
                    {lane.description && (
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{lane.description}</div>
                    )}
                    <span className="badge" style={{ alignSelf: 'flex-start', marginTop: 'auto' }}>
                      {laneItems.length} Einträge
                    </span>
                  </div>

                  <div className="timeline-lane-track">
                    {laneItems.map((it) => {
                      const isSel = selected?.id === it.id && selected.kind === it.kind;
                      if (it.kind === 'scene') {
                        return (
                          <div
                            key={`sc_${it.id}`}
                            className="timeline-card"
                            style={{
                              width: zoom,
                              borderTop: `3px solid ${lane.color}`,
                              boxShadow: isSel ? '0 0 0 2px var(--accent)' : undefined
                            }}
                            onClick={() => setSelected({ kind: 'scene', id: it.id })}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, color: 'var(--text-muted)' }}>
                              <span>#{it.order} · {it.date || 'Ohne Datum'}</span>
                              <span
                                className="status-dot"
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
                          className="timeline-card offscreen"
                          style={{
                            width: zoom,
                            borderTop: `3px dashed ${lane.color}`,
                            boxShadow: isSel ? '0 0 0 2px var(--accent)' : undefined
                          }}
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
                        Noch keine Szenen oder Ereignisse auf diesem Handlungsstrang.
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
