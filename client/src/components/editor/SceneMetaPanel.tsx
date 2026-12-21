import { useMemo } from 'react';
import {
  ENTITY_TYPE_COLORS,
  ENTITY_TYPE_LABELS,
  findEntityMatches,
  SCENE_STATUS_LABELS,
  type SceneStatus
} from '@kladde/shared';
import { useProjectStore } from '../../store/useProjectStore';

export function SceneMetaPanel() {
  const { project, activeSceneId, activeScene, database, updateSceneMeta, openEntity } = useProjectStore();
  const sceneMeta = project?.chapters.flatMap((c) => c.scenes).find((s) => s.id === activeSceneId);

  const detectedEntities = useMemo(() => {
    if (!activeScene?.plainText) return [];
    const hits = findEntityMatches(activeScene.plainText, database.entities);
    const counts = new Map<string, number>();
    for (const h of hits) {
      counts.set(h.entityId, (counts.get(h.entityId) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([entityId, count]) => ({
        entity: database.entities.find((e) => e.id === entityId)!,
        count
      }))
      .filter((x) => Boolean(x.entity))
      .sort((a, b) => b.count - a.count);
  }, [activeScene?.plainText, database.entities]);

  if (!project || !sceneMeta) return null;

  const characters = database.entities.filter((e) => e.type === 'character');
  const locations = database.entities.filter((e) => e.type === 'location');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div>
        <label className="field-label">Status</label>
        <select
          className="select"
          value={sceneMeta.status}
          onChange={(e) => updateSceneMeta(sceneMeta.id, { status: e.target.value as SceneStatus })}
        >
          {(Object.keys(SCENE_STATUS_LABELS) as SceneStatus[]).map((s) => (
            <option key={s} value={s}>
              {SCENE_STATUS_LABELS[s]}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="field-label">Perspektive (POV-Figur)</label>
        <select
          className="select"
          value={sceneMeta.povEntityId ?? ''}
          onChange={(e) => updateSceneMeta(sceneMeta.id, { povEntityId: e.target.value || undefined })}
        >
          <option value="">— Keine Zuordnung —</option>
          {characters.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="field-label">Handlungsort</label>
        <select
          className="select"
          value={sceneMeta.locationEntityId ?? ''}
          onChange={(e) => updateSceneMeta(sceneMeta.id, { locationEntityId: e.target.value || undefined })}
        >
          <option value="">— Kein Ort —</option>
          {locations.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="field-label">Handlungsstrang (Zeitstrahl)</label>
        <select
          className="select"
          value={sceneMeta.plotlineId ?? ''}
          onChange={(e) => updateSceneMeta(sceneMeta.id, { plotlineId: e.target.value || undefined })}
        >
          <option value="">— Ohne Zuordnung —</option>
          {project.plotlines.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 8 }}>
        <div>
          <label className="field-label">Datum / Zeitpunkt</label>
          <input
            className="input"
            placeholder="z. B. 2026-10-14 18:30"
            value={sceneMeta.timelineDate ?? ''}
            onChange={(e) => updateSceneMeta(sceneMeta.id, { timelineDate: e.target.value || undefined })}
          />
        </div>
        <div>
          <label className="field-label">Reihenfolge</label>
          <input
            type="number"
            className="input"
            value={sceneMeta.timelineOrder}
            onChange={(e) => updateSceneMeta(sceneMeta.id, { timelineOrder: Number(e.target.value) || 0 })}
          />
        </div>
      </div>

      <div>
        <label className="field-label">Kurz-Zusammenfassung (Organizer)</label>
        <textarea
          className="textarea"
          value={sceneMeta.summary}
          onChange={(e) => updateSceneMeta(sceneMeta.id, { summary: e.target.value })}
          placeholder="Worum geht es in dieser Szene?"
        />
      </div>

      <div>
        <label className="field-label">Erkannte Datenbank-Einträge ({detectedEntities.length})</label>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          {detectedEntities.map(({ entity, count }) => (
            <button
              key={entity.id}
              type="button"
              className="style-cat-row"
              onClick={() => openEntity(entity.id)}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                <span
                  className="status-dot"
                  style={{ background: entity.color || ENTITY_TYPE_COLORS[entity.type] }}
                />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {entity.name}
                </span>
              </div>
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                {ENTITY_TYPE_LABELS[entity.type]} · {count}×
              </span>
            </button>
          ))}
          {detectedEntities.length === 0 && (
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Noch keine Figuren, Orte oder Begriffe aus der Datenbank erkannt.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
