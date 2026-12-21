import { ExternalLink, Link2, Trash2 } from 'lucide-react';
import type { PinboardCard, SceneMeta, StickyColor, WorldEntity } from '@kladde/shared';

const COLORS: { id: StickyColor; hex: string }[] = [
  { id: 'yellow', hex: '#f2d974' },
  { id: 'blue', hex: '#8fb9e3' },
  { id: 'green', hex: '#8ec79e' },
  { id: 'rose', hex: '#e2a3a6' },
  { id: 'lavender', hex: '#baa8d9' },
  { id: 'sand', hex: '#d4be9b' }
];

interface PinboardCardProps {
  card: PinboardCard;
  selected: boolean;
  scenes: SceneMeta[];
  entities: WorldEntity[];
  onPointerDownMove: (e: React.PointerEvent) => void;
  onPointerDownResize: (e: React.PointerEvent) => void;
  onClickCard: (e: React.MouseEvent) => void;
  onChange: (patch: Partial<PinboardCard>) => void;
  onDelete: () => void;
  onOpenScene: (sceneId: string) => void;
  onOpenEntity: (entityId: string) => void;
}

export function PinboardCardView({
  card,
  selected,
  scenes,
  entities,
  onPointerDownMove,
  onPointerDownResize,
  onClickCard,
  onChange,
  onDelete,
  onOpenScene,
  onOpenEntity
}: PinboardCardProps) {
  const linkedScene = card.linkedSceneId ? scenes.find((s) => s.id === card.linkedSceneId) : undefined;
  const linkedEntity = card.linkedEntityId ? entities.find((e) => e.id === card.linkedEntityId) : undefined;

  const linkValue = card.linkedSceneId
    ? `scene:${card.linkedSceneId}`
    : card.linkedEntityId
      ? `entity:${card.linkedEntityId}`
      : '';

  const handleLinkChange = (val: string) => {
    if (!val) {
      onChange({ linkedSceneId: undefined, linkedEntityId: undefined });
    } else if (val.startsWith('scene:')) {
      onChange({ linkedSceneId: val.slice(6), linkedEntityId: undefined });
    } else if (val.startsWith('entity:')) {
      onChange({ linkedEntityId: val.slice(7), linkedSceneId: undefined });
    }
  };

  return (
    <div
      className={`pinboard-card color-${card.color} ${selected ? 'selected' : ''}`}
      style={{ left: card.x, top: card.y, width: card.width, height: card.height }}
      onPointerDown={onPointerDownMove}
      onClick={onClickCard}
    >
      <div className="pinboard-card-head">
        <input
          value={card.title}
          placeholder="Kartentitel …"
          onPointerDown={(e) => e.stopPropagation()}
          onChange={(e) => onChange({ title: e.target.value })}
          style={{
            border: 'none',
            background: 'transparent',
            fontWeight: 700,
            fontSize: 13,
            flex: 1,
            minWidth: 0,
            outline: 'none'
          }}
        />
        <button
          className="icon-btn"
          style={{ height: 20, minWidth: 20, padding: 0, opacity: 0.65 }}
          title="Karte löschen"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
        >
          <Trash2 size={12} />
        </button>
      </div>

      <div className="pinboard-card-body">
        <textarea
          value={card.text}
          placeholder="Notiz, Idee, Wendung …"
          onPointerDown={(e) => e.stopPropagation()}
          onChange={(e) => onChange({ text: e.target.value })}
          style={{
            border: 'none',
            background: 'transparent',
            resize: 'none',
            flex: 1,
            fontSize: 12,
            lineHeight: 1.4,
            outline: 'none',
            width: '100%'
          }}
        />

        <div
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4, flexWrap: 'wrap' }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="color-swatches">
            {COLORS.map((c) => (
              <button
                key={c.id}
                type="button"
                className="color-swatch"
                style={{
                  background: c.hex,
                  outline: card.color === c.id ? '2px solid rgba(0,0,0,0.45)' : 'none'
                }}
                onClick={() => onChange({ color: c.id })}
              />
            ))}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
            <Link2 size={11} style={{ opacity: 0.6 }} />
            <select
              value={linkValue}
              onChange={(e) => handleLinkChange(e.target.value)}
              style={{
                maxWidth: 110,
                fontSize: 10.5,
                background: 'rgba(255,255,255,0.45)',
                border: '1px solid rgba(0,0,0,0.18)',
                borderRadius: 4,
                padding: '1px 3px',
                color: '#2a241e'
              }}
            >
              <option value="">Verknüpfen…</option>
              <optgroup label="Szenen">
                {scenes.map((s) => (
                  <option key={s.id} value={`scene:${s.id}`}>
                    {s.title}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Datenbank">
                {entities.map((ent) => (
                  <option key={ent.id} value={`entity:${ent.id}`}>
                    {ent.name}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>
        </div>

        {(linkedScene || linkedEntity) && (
          <button
            type="button"
            className="btn btn-sm"
            style={{
              height: 22,
              fontSize: 10.5,
              padding: '0 7px',
              alignSelf: 'flex-start',
              background: 'rgba(255,255,255,0.72)',
              color: '#2a241e'
            }}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              if (linkedScene) onOpenScene(linkedScene.id);
              else if (linkedEntity) onOpenEntity(linkedEntity.id);
            }}
          >
            <ExternalLink size={10} />
            {linkedScene ? linkedScene.title : linkedEntity?.name}
          </button>
        )}
      </div>

      <div className="pinboard-resize-handle" onPointerDown={onPointerDownResize} />
    </div>
  );
}
