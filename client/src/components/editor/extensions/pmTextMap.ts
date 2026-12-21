import type { Node as PMNode } from '@tiptap/pm/model';

export interface TextSpanMap {
  plainStart: number;
  plainEnd: number;
  pmStart: number;
}

export interface DocumentTextMap {
  text: string;
  spans: TextSpanMap[];
}

export function extractDocumentTextWithMap(doc: PMNode): DocumentTextMap {
  const parts: string[] = [];
  const spans: TextSpanMap[] = [];
  let cursor = 0;
  let lastBlockEnd = false;

  doc.descendants((node, pos) => {
    if (node.isText && node.text) {
      if (lastBlockEnd && cursor > 0) {
        parts.push('\n\n');
        cursor += 2;
        lastBlockEnd = false;
      }
      const len = node.text.length;
      spans.push({ plainStart: cursor, plainEnd: cursor + len, pmStart: pos });
      parts.push(node.text);
      cursor += len;
      return false;
    }

    if (node.type.name === 'hardBreak') {
      parts.push('\n');
      cursor += 1;
      return false;
    }

    if (node.isBlock && node.type.name !== 'doc' && cursor > 0 && !lastBlockEnd) {
      // Mark block boundary; actual separator inserted only when next text arrives
      if (node.type.name === 'paragraph' || node.type.name === 'heading' || node.type.name === 'listItem') {
        lastBlockEnd = true;
      }
    }

    return true;
  });

  return { text: parts.join(''), spans };
}

export function mapPlainRangeToPm(
  spans: TextSpanMap[],
  plainFrom: number,
  plainTo: number,
  docSize: number
): { from: number; to: number } | null {
  if (spans.length === 0 || plainTo <= plainFrom) return null;

  let pmFrom: number | null = null;
  let pmTo: number | null = null;

  for (const span of spans) {
    if (pmFrom === null && span.plainEnd > plainFrom) {
      const offset = Math.max(0, plainFrom - span.plainStart);
      pmFrom = span.pmStart + offset;
    }
    if (span.plainStart < plainTo && span.plainEnd >= plainTo) {
      const offset = Math.max(0, plainTo - span.plainStart);
      pmTo = span.pmStart + offset;
      break;
    }
    if (span.plainStart < plainTo) {
      pmTo = span.pmStart + (span.plainEnd - span.plainStart);
    }
  }

  if (pmFrom === null || pmTo === null) return null;
  const clampedFrom = Math.max(1, Math.min(docSize, pmFrom));
  const clampedTo = Math.max(1, Math.min(docSize, pmTo));
  if (clampedTo <= clampedFrom) return null;
  return { from: clampedFrom, to: clampedTo };
}
