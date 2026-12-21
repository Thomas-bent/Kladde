import { useEffect, useRef, useState } from 'react';
import { createId, ENTITY_TYPE_COLORS, ENTITY_TYPE_LABELS } from '@kladde/shared';
import { useProjectStore } from '../../store/useProjectStore';

export function RelationshipGraph({ onSelectEntity }: { onSelectEntity: (id: string) => void }) {
  const { project, database, updateDatabase } = useProjectStore();
  const [positions, setPositions] = useState<Record<string, { x: number; y: number }>>({});
  const [sourceId, setSourceId] = useState('');
  const [targetId, setTargetId] = useState('');
  const [label, setLabel] = useState('');
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    setPositions((prev) => {
      const next = { ...prev };
      const count = database.entities.length || 1;
      database.entities.forEach((ent, idx) => {
        if (!next[ent.id]) {
          const angle = (idx / count) * Math.PI * 2;
          const r = 210;
          next[ent.id] = {
            x: 460 + Math.cos(angle) * r,
            y: 280 + Math.sin(angle) * r
          };
        }
      });
      return next;
    });
  }, [database.entities]);

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingId || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const x = Math.max(40, Math.min(880, e.clientX - rect.left));
    const y = Math.max(40, Math.min(520, e.clientY - rect.top));
    setPositions((prev) => ({ ...prev, [draggingId]: { x, y } }));
  };

  const addRel = () => {
    if (!sourceId || !targetId || sourceId === targetId) return;
    updateDatabase({
      ...database,
      relationships: [
        ...database.relationships,
        {
          id: createId('rel'),
          sourceId,
          targetId,
          label: label.trim() || 'verbunden',
          directed: true
        }
      ]
    });
    setLabel('');
  };

  return (
    <div className="graph-wrap">
      <div
        style={{
          padding: '8px 14px',
          background: 'var(--bg-surface)',
          borderBottom: '1px solid var(--border)',
          display: 'flex',
          gap: 8,
          alignItems: 'center',
          flexWrap: 'wrap',
          fontSize: 12.5
        }}
      >
        <strong style={{ marginRight: 6 }}>Beziehung hinzufügen:</strong>
        <select className="select" style={{ width: 170 }} value={sourceId} onChange={(e) => setSourceId(e.target.value)}>
          <option value="">Von …</option>
          {database.entities.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
            </option>
          ))}
        </select>
        <span>→</span>
        <select className="select" style={{ width: 170 }} value={targetId} onChange={(e) => setTargetId(e.target.value)}>
          <option value="">Nach …</option>
          {database.entities.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
            </option>
          ))}
        </select>
        <input
          className="input"
          style={{ width: 180 }}
          placeholder="Beschriftung …"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        />
        <button className="btn btn-sm btn-primary" onClick={addRel}>
          Verbinden
        </button>
        <span style={{ color: 'var(--text-muted)', marginLeft: 'auto', fontSize: 11.5 }}>
          Knoten ziehen zum Ordnen · Doppelklick öffnet Steckbrief
        </span>
      </div>

      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'auto', padding: 16 }}>
        <svg
          ref={svgRef}
          viewBox="0 0 920 560"
          style={{
            width: '100%',
            maxWidth: 960,
            height: 540,
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border)',
            borderRadius: 12,
            boxShadow: 'var(--shadow-sm)',
            userSelect: 'none'
          }}
          onPointerMove={handlePointerMove}
          onPointerUp={() => setDraggingId(null)}
          onPointerLeave={() => setDraggingId(null)}
        >
          <defs>
            <marker
              id="rel-arrow"
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 10 5 L 0 10 z" fill="#8C5A3C" />
            </marker>
            {database.entities.map((ent) =>
              ent.imageAsset ? (
                <clipPath key={`clip_${ent.id}`} id={`clip_${ent.id}`}>
                  <circle cx={0} cy={0} r={22} />
                </clipPath>
              ) : null
            )}
          </defs>

          {database.relationships.map((rel) => {
            const p1 = positions[rel.sourceId];
            const p2 = positions[rel.targetId];
            if (!p1 || !p2) return null;
            const dx = p2.x - p1.x;
            const dy = p2.y - p1.y;
            const dist = Math.hypot(dx, dy) || 1;
            const x1 = p1.x + (dx / dist) * 28;
            const y1 = p1.y + (dy / dist) * 28;
            const x2 = p2.x - (dx / dist) * 30;
            const y2 = p2.y - (dy / dist) * 30;
            const mx = (x1 + x2) / 2;
            const my = (y1 + y2) / 2;

            return (
              <g key={rel.id}>
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={rel.color || '#8C5A3C'}
                  strokeWidth={2}
                  opacity={0.85}
                  markerEnd={rel.directed ? 'url(#rel-arrow)' : undefined}
                />
                {rel.label && (
                  <g>
                    <rect
                      x={mx - Math.max(32, rel.label.length * 3.6)}
                      y={my - 10}
                      width={Math.max(64, rel.label.length * 7.2)}
                      height={19}
                      rx={9.5}
                      fill="var(--bg-elevated)"
                      stroke="var(--border-strong)"
                      strokeWidth={1}
                    />
                    <text x={mx} y={my + 4} textAnchor="middle" fontSize={10.5} fill="var(--text-primary)">
                      {rel.label}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {database.entities.map((ent) => {
            const pos = positions[ent.id] ?? { x: 460, y: 280 };
            const initials = ent.name
              .split(/\s+/)
              .slice(0, 2)
              .map((w) => w[0]?.toUpperCase() ?? '')
              .join('');

            return (
              <g
                key={ent.id}
                transform={`translate(${pos.x}, ${pos.y})`}
                style={{ cursor: 'grab' }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setDraggingId(ent.id);
                }}
                onDoubleClick={() => onSelectEntity(ent.id)}
              >
                <circle
                  r={26}
                  fill={ent.color || ENTITY_TYPE_COLORS[ent.type]}
                  stroke="var(--bg-elevated)"
                  strokeWidth={3}
                />
                {ent.imageAsset && project ? (
                  <image
                    href={`/api/projects/${project.id}/assets/${ent.imageAsset}`}
                    x={-22}
                    y={-22}
                    width={44}
                    height={44}
                    clipPath={`url(#clip_${ent.id})`}
                    preserveAspectRatio="xMidYMid slice"
                  />
                ) : (
                  <text textAnchor="middle" y={5} fontSize={13} fontWeight={700} fill="#fff">
                    {initials}
                  </text>
                )}
                <text
                  textAnchor="middle"
                  y={42}
                  fontSize={12}
                  fontWeight={600}
                  fill="var(--text-primary)"
                >
                  {ent.name}
                </text>
                <text textAnchor="middle" y={55} fontSize={9.5} fill="var(--text-muted)">
                  {ENTITY_TYPE_LABELS[ent.type]}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
