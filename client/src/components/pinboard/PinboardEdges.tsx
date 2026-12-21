import type { PinboardCard, PinboardEdge } from '@kladde/shared';

interface PinboardEdgesProps {
  cards: PinboardCard[];
  edges: PinboardEdge[];
  onEditEdge: (edge: PinboardEdge) => void;
}

export function PinboardEdges({ cards, edges, onEditEdge }: PinboardEdgesProps) {
  const cardMap = new Map(cards.map((c) => [c.id, c]));

  return (
    <svg
      width={4000}
      height={3000}
      style={{ position: 'absolute', top: 0, left: 0, pointerEvents: 'none', overflow: 'visible' }}
    >
      <defs>
        <marker
          id="pb-arrow"
          viewBox="0 0 10 10"
          refX="9"
          refY="5"
          markerWidth="7"
          markerHeight="7"
          orient="auto-start-reverse"
        >
          <path d="M 0 0 L 10 5 L 0 10 z" fill="#8C5A3C" />
        </marker>
      </defs>

      {edges.map((edge) => {
        const from = cardMap.get(edge.fromCardId);
        const to = cardMap.get(edge.toCardId);
        if (!from || !to) return null;

        const x1 = from.x + from.width / 2;
        const y1 = from.y + from.height / 2;
        const x2 = to.x + to.width / 2;
        const y2 = to.y + to.height / 2;

        // Shorten endpoint slightly so arrow touches card area cleanly
        const dx = x2 - x1;
        const dy = y2 - y1;
        const dist = Math.hypot(dx, dy) || 1;
        const pad = Math.min(90, dist * 0.35);
        const sx = x1 + (dx / dist) * (pad * 0.4);
        const sy = y1 + (dy / dist) * (pad * 0.4);
        const ex = x2 - (dx / dist) * pad;
        const ey = y2 - (dy / dist) * pad;

        const mx = (sx + ex) / 2;
        const my = (sy + ey) / 2;

        return (
          <g key={edge.id} style={{ pointerEvents: 'auto', cursor: 'pointer' }} onClick={() => onEditEdge(edge)}>
            <line
              x1={sx}
              y1={sy}
              x2={ex}
              y2={ey}
              stroke={edge.color || '#8C5A3C'}
              strokeWidth={2.2}
              markerEnd={edge.directed ? 'url(#pb-arrow)' : undefined}
            />
            {edge.label && (
              <g>
                <rect
                  x={mx - Math.max(36, edge.label.length * 3.8)}
                  y={my - 11}
                  width={Math.max(72, edge.label.length * 7.6)}
                  height={22}
                  rx={11}
                  fill="var(--bg-elevated)"
                  stroke={edge.color || '#8C5A3C'}
                  strokeWidth={1.2}
                />
                <text
                  x={mx}
                  y={my + 4}
                  textAnchor="middle"
                  fontSize={11}
                  fontWeight={600}
                  fill="var(--text-primary)"
                >
                  {edge.label}
                </text>
              </g>
            )}
          </g>
        );
      })}
    </svg>
  );
}
