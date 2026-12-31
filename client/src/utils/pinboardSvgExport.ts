import type { Pinboard, PinboardCard, StickyColor } from '@kladde/shared';

const STICKY_PALETTE: Record<StickyColor, { fill: string; stroke: string }> = {
  yellow: { fill: '#fdf2c6', stroke: '#e5cf7e' },
  blue: { fill: '#dceaf7', stroke: '#9dc0e0' },
  green: { fill: '#dcefe2', stroke: '#9cc9a8' },
  rose: { fill: '#f8dfe1', stroke: '#deabad' },
  lavender: { fill: '#eae3f5', stroke: '#bfb0da' },
  sand: { fill: '#f2e8d8', stroke: '#d6c3a4' }
};

const DEFAULT_EDGE_COLOR = '#8C5A3C';
const PAPER_BG = '#f6f1e6';
const PAPER_DOT = '#d4cbb8';
const INK_PRIMARY = '#2a241e';
const INK_MUTED = '#74685b';
const FONT_UI = "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";

const PAD_X = 48;
const PAD_TOP = 64;
const PAD_BOTTOM = 48;

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function wrapText(text: string, maxCharsPerLine: number): string[] {
  const limit = Math.max(8, Math.floor(maxCharsPerLine));
  const lines: string[] = [];

  for (const rawLine of text.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      lines.push('');
      continue;
    }

    const words = trimmed.split(/\s+/);
    let current = '';

    for (const word of words) {
      if (word.length > limit) {
        if (current) {
          lines.push(current);
          current = '';
        }
        for (let i = 0; i < word.length; i += limit) {
          lines.push(word.slice(i, i + limit));
        }
        continue;
      }

      if (!current) {
        current = word;
      } else if (current.length + 1 + word.length <= limit) {
        current = `${current} ${word}`;
      } else {
        lines.push(current);
        current = word;
      }
    }

    if (current) {
      lines.push(current);
    }
  }

  return lines;
}

function intersectRectBorder(
  card: PinboardCard,
  targetX: number,
  targetY: number
): { x: number; y: number } {
  const cx = card.x + card.width / 2;
  const cy = card.y + card.height / 2;
  const dx = targetX - cx;
  const dy = targetY - cy;

  if (dx === 0 && dy === 0) {
    return { x: cx, y: cy };
  }

  const halfW = card.width / 2;
  const halfH = card.height / 2;
  const scaleX = dx !== 0 ? halfW / Math.abs(dx) : Number.POSITIVE_INFINITY;
  const scaleY = dy !== 0 ? halfH / Math.abs(dy) : Number.POSITIVE_INFINITY;
  const scale = Math.min(scaleX, scaleY);

  return {
    x: cx + dx * scale,
    y: cy + dy * scale
  };
}

function r(value: number): string {
  return String(Math.round(value * 100) / 100);
}

export function generatePinboardSvg(board: Pinboard): string {
  const titleText = escapeXml(board.name || 'Denkbrett');

  if (board.groups.length === 0 && board.cards.length === 0) {
    const emptyW = 640;
    const emptyH = 320;
    return [
      '<?xml version="1.0" encoding="UTF-8"?>',
      `<svg xmlns="http://www.w3.org/2000/svg" width="${emptyW}" height="${emptyH}" viewBox="0 0 ${emptyW} ${emptyH}" role="img" aria-label="${titleText}" font-family="${FONT_UI}">`,
      `  <title>${titleText}</title>`,
      '  <defs>',
      `    <pattern id="pb-dots" width="24" height="24" patternUnits="userSpaceOnUse">`,
      `      <circle cx="2" cy="2" r="1.1" fill="${PAPER_DOT}" />`,
      '    </pattern>',
      '  </defs>',
      `  <rect x="0" y="0" width="${emptyW}" height="${emptyH}" fill="${PAPER_BG}" />`,
      `  <rect x="0" y="0" width="${emptyW}" height="${emptyH}" fill="url(#pb-dots)" />`,
      `  <text x="32" y="40" font-size="18" font-weight="700" fill="${INK_PRIMARY}">${titleText}</text>`,
      `  <rect x="48" y="88" width="${emptyW - 96}" height="${emptyH - 136}" rx="12" fill="none" stroke="${PAPER_DOT}" stroke-width="2" stroke-dasharray="8 6" />`,
      `  <text x="${emptyW / 2}" y="${emptyH / 2 + 8}" text-anchor="middle" font-size="14" fill="${INK_MUTED}">Dieses Denkbrett enthält noch keine Karten oder Gruppen.</text>`,
      '</svg>'
    ].join('\n');
  }

  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  for (const g of board.groups) {
    minX = Math.min(minX, g.x);
    minY = Math.min(minY, g.y);
    maxX = Math.max(maxX, g.x + g.width);
    maxY = Math.max(maxY, g.y + g.height);
  }
  for (const c of board.cards) {
    minX = Math.min(minX, c.x);
    minY = Math.min(minY, c.y);
    maxX = Math.max(maxX, c.x + c.width);
    maxY = Math.max(maxY, c.y + c.height);
  }

  const viewX = minX - PAD_X;
  const viewY = minY - PAD_TOP;
  const viewW = Math.max(320, maxX - minX + PAD_X * 2);
  const viewH = Math.max(200, maxY - minY + PAD_TOP + PAD_BOTTOM);

  const cardMap = new Map(board.cards.map((c) => [c.id, c]));

  // Build arrowhead markers per distinct directed edge color
  const markerIds = new Map<string, string>();
  const markerDefs: string[] = [];
  for (const edge of board.edges) {
    if (!edge.directed) continue;
    const color = edge.color || DEFAULT_EDGE_COLOR;
    if (!markerIds.has(color)) {
      const id = `pb-arrow-${markerIds.size}`;
      markerIds.set(color, id);
      const escColor = escapeXml(color);
      markerDefs.push(
        `    <marker id="${id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">`,
        `      <path d="M 0 0 L 10 5 L 0 10 z" fill="${escColor}" />`,
        '    </marker>'
      );
    }
  }

  const clipDefs: string[] = board.cards.map((card) => {
    const cx = card.x + 8;
    const cy = card.y + 6;
    const cw = Math.max(20, card.width - 16);
    const ch = Math.max(20, card.height - 12);
    return `    <clipPath id="clip-${escapeXml(card.id)}"><rect x="${r(cx)}" y="${r(cy)}" width="${r(cw)}" height="${r(ch)}" rx="4" /></clipPath>`;
  });

  const groupMarkup: string[] = [];
  for (const grp of board.groups) {
    const color = escapeXml(grp.color || DEFAULT_EDGE_COLOR);
    const label = escapeXml((grp.title || '').toUpperCase());
    groupMarkup.push(
      `  <g class="pb-group">`,
      `    <rect x="${r(grp.x)}" y="${r(grp.y)}" width="${r(grp.width)}" height="${r(grp.height)}" rx="12" fill="${color}" fill-opacity="0.08" stroke="${color}" stroke-width="2" stroke-dasharray="8 5" />`,
      label
        ? `    <text x="${r(grp.x + 14)}" y="${r(grp.y + 24)}" font-size="11.5" font-weight="700" letter-spacing="0.6" fill="${color}">${label}</text>`
        : '',
      '  </g>'
    );
  }

  const edgeMarkup: string[] = [];
  for (const edge of board.edges) {
    const from = cardMap.get(edge.fromCardId);
    const to = cardMap.get(edge.toCardId);
    if (!from || !to || from.id === to.id) continue;

    const toCenterX = to.x + to.width / 2;
    const toCenterY = to.y + to.height / 2;
    const fromCenterX = from.x + from.width / 2;
    const fromCenterY = from.y + from.height / 2;

    const start = intersectRectBorder(from, toCenterX, toCenterY);
    const end = intersectRectBorder(to, fromCenterX, fromCenterY);

    const color = edge.color || DEFAULT_EDGE_COLOR;
    const escColor = escapeXml(color);
    const markerId = edge.directed ? markerIds.get(color) : undefined;
    const markerAttr = markerId ? ` marker-end="url(#${markerId})"` : '';

    const mx = (start.x + end.x) / 2;
    const my = (start.y + end.y) / 2;

    edgeMarkup.push('  <g class="pb-edge">');
    edgeMarkup.push(
      `    <line x1="${r(start.x)}" y1="${r(start.y)}" x2="${r(end.x)}" y2="${r(end.y)}" stroke="${escColor}" stroke-width="2.2"${markerAttr} />`
    );

    if (edge.label && edge.label.trim()) {
      const label = escapeXml(edge.label.trim());
      const pillW = Math.max(64, edge.label.trim().length * 7.4 + 20);
      const pillH = 22;
      edgeMarkup.push(
        `    <rect x="${r(mx - pillW / 2)}" y="${r(my - pillH / 2)}" width="${r(pillW)}" height="${pillH}" rx="11" fill="#fffdf9" stroke="${escColor}" stroke-width="1.2" />`,
        `    <text x="${r(mx)}" y="${r(my + 4)}" text-anchor="middle" font-size="11" font-weight="600" fill="${INK_PRIMARY}">${label}</text>`
      );
    }

    edgeMarkup.push('  </g>');
  }

  const cardMarkup: string[] = [];
  for (const card of board.cards) {
    const palette = STICKY_PALETTE[card.color] ?? STICKY_PALETTE.yellow;
    const textX = card.x + 12;
    const contentW = Math.max(40, card.width - 24);
    const titleChars = Math.max(10, Math.floor(contentW / 7.5));
    const bodyChars = Math.max(12, Math.floor(contentW / 6.7));

    const titleLines = wrapText(card.title || 'Ohne Titel', titleChars).slice(0, 2);
    const titleLineHeight = 16;
    const titleStartY = card.y + 23;
    const dividerY = titleStartY + (titleLines.length - 1) * titleLineHeight + 9;

    const bodyStartY = dividerY + 17;
    const bodyLineHeight = 16;
    const maxBodyLines = Math.max(0, Math.floor((card.y + card.height - 10 - bodyStartY) / bodyLineHeight) + 1);
    const bodyLines = card.text ? wrapText(card.text, bodyChars).slice(0, maxBodyLines) : [];

    cardMarkup.push(
      `  <g class="pb-card">`,
      `    <rect x="${r(card.x + 1)}" y="${r(card.y + 2)}" width="${r(card.width)}" height="${r(card.height)}" rx="9" fill="#2a241e" fill-opacity="0.08" />`,
      `    <rect x="${r(card.x)}" y="${r(card.y)}" width="${r(card.width)}" height="${r(card.height)}" rx="9" fill="${palette.fill}" stroke="${palette.stroke}" stroke-width="1.5" />`,
      `    <g clip-path="url(#clip-${escapeXml(card.id)})">`,
      `      <text x="${r(textX)}" y="${r(titleStartY)}" font-size="13" font-weight="700" fill="${INK_PRIMARY}">`,
      ...titleLines.map((line, idx) =>
        idx === 0
          ? `        <tspan x="${r(textX)}">${escapeXml(line)}</tspan>`
          : `        <tspan x="${r(textX)}" dy="${titleLineHeight}">${escapeXml(line)}</tspan>`
      ),
      '      </text>',
      `      <line x1="${r(card.x + 8)}" y1="${r(dividerY)}" x2="${r(card.x + card.width - 8)}" y2="${r(dividerY)}" stroke="#2a241e" stroke-opacity="0.1" stroke-width="1" />`
    );

    if (bodyLines.length > 0) {
      cardMarkup.push(
        `      <text x="${r(textX)}" y="${r(bodyStartY)}" font-size="12" fill="${INK_PRIMARY}">`,
        ...bodyLines.map((line, idx) => {
          const safeLine = line ? escapeXml(line) : '&#160;';
          return idx === 0
            ? `        <tspan x="${r(textX)}">${safeLine}</tspan>`
            : `        <tspan x="${r(textX)}" dy="${bodyLineHeight}">${safeLine}</tspan>`;
        }),
        '      </text>'
      );
    }

    cardMarkup.push('    </g>', '  </g>');
  }

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<svg xmlns="http://www.w3.org/2000/svg" width="${r(viewW)}" height="${r(viewH)}" viewBox="${r(viewX)} ${r(viewY)} ${r(viewW)} ${r(viewH)}" role="img" aria-label="${titleText}" font-family="${FONT_UI}">`,
    `  <title>${titleText}</title>`,
    '  <defs>',
    '    <pattern id="pb-dots" width="24" height="24" patternUnits="userSpaceOnUse">',
    `      <circle cx="2" cy="2" r="1.1" fill="${PAPER_DOT}" />`,
    '    </pattern>',
    ...markerDefs,
    ...clipDefs,
    '  </defs>',
    `  <rect x="${r(viewX)}" y="${r(viewY)}" width="${r(viewW)}" height="${r(viewH)}" fill="${PAPER_BG}" />`,
    `  <rect x="${r(viewX)}" y="${r(viewY)}" width="${r(viewW)}" height="${r(viewH)}" fill="url(#pb-dots)" />`,
    `  <text x="${r(viewX + 24)}" y="${r(viewY + 34)}" font-size="17" font-weight="700" fill="${INK_PRIMARY}">${titleText}</text>`,
    ...groupMarkup.filter(Boolean),
    ...edgeMarkup,
    ...cardMarkup,
    '</svg>'
  ].join('\n');
}
