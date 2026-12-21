import { ENTITY_TYPE_COLORS, ENTITY_TYPE_LABELS, type WorldEntity } from '@kladde/shared';
import { ExternalLink } from 'lucide-react';

interface EntityHoverCardProps {
  entity: WorldEntity;
  projectId: string;
  x: number;
  y: number;
  onOpen: () => void;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
}

export function EntityHoverCard({
  entity,
  projectId,
  x,
  y,
  onOpen,
  onMouseEnter,
  onMouseLeave
}: EntityHoverCardProps) {
  const left = Math.min(window.innerWidth - 300, Math.max(12, x));
  const top = Math.min(window.innerHeight - 240, Math.max(12, y + 12));
  const initials = entity.name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');

  const topFields = Object.entries(entity.fields)
    .filter(([, v]) => v && v.trim().length > 0)
    .slice(0, 3);

  return (
    <div
      className="entity-popover"
      style={{ left, top }}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      <div className="entity-popover-head">
        {entity.imageAsset ? (
          <img
            className="entity-avatar"
            src={`/api/projects/${projectId}/assets/${entity.imageAsset}`}
            alt={entity.name}
          />
        ) : (
          <div
            className="entity-avatar"
            style={{ background: entity.color || ENTITY_TYPE_COLORS[entity.type] }}
          >
            {initials}
          </div>
        )}
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontWeight: 700, fontSize: 14, fontFamily: 'var(--font-serif)' }}>
            {entity.name}
          </div>
          <span
            className="badge"
            style={{
              fontSize: 10,
              color: ENTITY_TYPE_COLORS[entity.type],
              borderColor: ENTITY_TYPE_COLORS[entity.type]
            }}
          >
            {ENTITY_TYPE_LABELS[entity.type]}
          </span>
        </div>
      </div>

      {entity.aliases.length > 0 && (
        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
          Aliase: {entity.aliases.join(', ')}
        </div>
      )}

      {entity.shortDescription && (
        <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
          {entity.shortDescription}
        </div>
      )}

      {topFields.length > 0 && (
        <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 6, display: 'flex', flexDirection: 'column', gap: 3 }}>
          {topFields.map(([k, v]) => (
            <div key={k} style={{ fontSize: 11.5 }}>
              <strong style={{ color: 'var(--text-secondary)' }}>{k}:</strong>{' '}
              <span>{v.length > 85 ? `${v.slice(0, 85)}…` : v}</span>
            </div>
          ))}
        </div>
      )}

      <button className="btn btn-sm btn-primary" onClick={onOpen} style={{ alignSelf: 'flex-start' }}>
        <ExternalLink size={12} /> Steckbrief öffnen
      </button>
    </div>
  );
}
