import { ExternalLink, Trash2, X } from 'lucide-react';
import type { Plotline, SceneMeta, TimelineOffscreenEvent, WorldEntity } from '@kladde/shared';

interface TimelineDrawerProps {
  selectedScene: SceneMeta | null;
  selectedEvent: TimelineOffscreenEvent | null;
  plotlines: Plotline[];
  entities: WorldEntity[];
  onClose: () => void;
  onUpdateScene: (patch: Partial<SceneMeta>) => void;
  onOpenSceneInEditor: () => void;
  onUpdateEvent: (patch: Partial<TimelineOffscreenEvent>) => void;
  onDeleteEvent: () => void;
}

export function TimelineDrawer({
  selectedScene,
  selectedEvent,
  plotlines,
  entities,
  onClose,
  onUpdateScene,
  onOpenSceneInEditor,
  onUpdateEvent,
  onDeleteEvent
}: TimelineDrawerProps) {
  if (!selectedScene && !selectedEvent) return null;

  return (
    <aside className="timeline-drawer">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <strong style={{ fontFamily: 'var(--font-serif)', fontSize: 15 }}>
          {selectedScene ? 'Szene bearbeiten' : 'Hintergrund-Ereignis'}
        </strong>
        <button className="icon-btn" style={{ height: 26, minWidth: 26, padding: 0 }} onClick={onClose}>
          <X size={14} />
        </button>
      </div>

      {selectedScene && (
        <>
          <div>
            <label className="field-label">Szenentitel</label>
            <input
              className="input"
              value={selectedScene.title}
              onChange={(e) => onUpdateScene({ title: e.target.value })}
            />
          </div>
          <div>
            <label className="field-label">Handlungsstrang</label>
            <select
              className="select"
              value={selectedScene.plotlineId ?? ''}
              onChange={(e) => onUpdateScene({ plotlineId: e.target.value || undefined })}
            >
              <option value="">— Ohne Zuordnung —</option>
              {plotlines.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1.6fr 1fr', gap: 8 }}>
            <div>
              <label className="field-label">Datum / Zeitstempel</label>
              <input
                className="input"
                placeholder="z. B. 2026-10-14 18:30"
                value={selectedScene.timelineDate ?? ''}
                onChange={(e) => onUpdateScene({ timelineDate: e.target.value || undefined })}
              />
            </div>
            <div>
              <label className="field-label">Reihenfolge</label>
              <input
                type="number"
                className="input"
                value={selectedScene.timelineOrder}
                onChange={(e) => onUpdateScene({ timelineOrder: Number(e.target.value) || 0 })}
              />
            </div>
          </div>
          <div>
            <label className="field-label">Zusammenfassung</label>
            <textarea
              className="textarea"
              value={selectedScene.summary}
              onChange={(e) => onUpdateScene({ summary: e.target.value })}
            />
          </div>
          <button className="btn btn-primary" onClick={onOpenSceneInEditor}>
            <ExternalLink size={14} /> Im Manuskript öffnen
          </button>
        </>
      )}

      {selectedEvent && (
        <>
          <div>
            <label className="field-label">Ereignis-Titel</label>
            <input
              className="input"
              value={selectedEvent.title}
              onChange={(e) => onUpdateEvent({ title: e.target.value })}
            />
          </div>
          <div>
            <label className="field-label">Handlungsstrang</label>
            <select
              className="select"
              value={selectedEvent.plotlineId ?? ''}
              onChange={(e) => onUpdateEvent({ plotlineId: e.target.value || undefined })}
            >
              <option value="">— Ohne Zuordnung —</option>
              {plotlines.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1.6fr 1fr', gap: 8 }}>
            <div>
              <label className="field-label">Datum / Zeitstempel</label>
              <input
                className="input"
                value={selectedEvent.timelineDate ?? ''}
                onChange={(e) => onUpdateEvent({ timelineDate: e.target.value || undefined })}
              />
            </div>
            <div>
              <label className="field-label">Reihenfolge</label>
              <input
                type="number"
                className="input"
                value={selectedEvent.timelineOrder}
                onChange={(e) => onUpdateEvent({ timelineOrder: Number(e.target.value) || 0 })}
              />
            </div>
          </div>
          <div>
            <label className="field-label">Beschreibung</label>
            <textarea
              className="textarea"
              value={selectedEvent.description}
              onChange={(e) => onUpdateEvent({ description: e.target.value })}
            />
          </div>
          <div>
            <label className="field-label">Beteiligte Figuren / Einträge</label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 160, overflowY: 'auto' }}>
              {entities.map((ent) => {
                const checked = selectedEvent.entityIds.includes(ent.id);
                return (
                  <label key={ent.id} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => {
                        const next = checked
                          ? selectedEvent.entityIds.filter((id) => id !== ent.id)
                          : [...selectedEvent.entityIds, ent.id];
                        onUpdateEvent({ entityIds: next });
                      }}
                    />
                    {ent.name}
                  </label>
                );
              })}
            </div>
          </div>
          <button className="btn btn-danger" onClick={onDeleteEvent}>
            <Trash2 size={14} /> Ereignis löschen
          </button>
        </>
      )}
    </aside>
  );
}
