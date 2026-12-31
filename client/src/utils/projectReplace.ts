import { extractPlainTextFromTipTap, type TipTapNode } from '@kladde/shared';

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildSearchRegex(query: string, caseSensitive: boolean): RegExp | null {
  if (!query) return null;
  return new RegExp(escapeRegExp(query), caseSensitive ? 'g' : 'gi');
}

/**
 * Counts non-overlapping literal occurrences of `query` in `text`.
 */
export function countTextMatches(text: string, query: string, caseSensitive: boolean): number {
  if (!text || !query) return 0;
  const regex = buildSearchRegex(query, caseSensitive);
  if (!regex) return 0;

  let count = 0;
  while (regex.exec(text) !== null) {
    count += 1;
  }
  return count;
}

export interface ReplaceInTipTapResult {
  content: TipTapNode;
  plainText: string;
  replacements: number;
}

function replaceInNode(
  node: TipTapNode,
  regex: RegExp,
  replacement: string
): { node: TipTapNode; replacements: number } {
  if (node.type === 'text') {
    if (typeof node.text !== 'string' || !node.text) {
      return { node, replacements: 0 };
    }
    let count = 0;
    regex.lastIndex = 0;
    const nextText = node.text.replace(regex, () => {
      count += 1;
      return replacement;
    });
    if (count === 0) {
      return { node, replacements: 0 };
    }
    return {
      node: {
        ...node,
        ...(node.attrs ? { attrs: structuredClone(node.attrs) } : {}),
        ...(node.marks ? { marks: structuredClone(node.marks) } : {}),
        text: nextText
      },
      replacements: count
    };
  }

  if (!Array.isArray(node.content) || node.content.length === 0) {
    return { node, replacements: 0 };
  }

  let total = 0;
  const nextChildren = node.content.map((child) => {
    const res = replaceInNode(child, regex, replacement);
    total += res.replacements;
    return res.node;
  });

  if (total === 0) {
    return { node, replacements: 0 };
  }

  return {
    node: {
      ...node,
      ...(node.attrs ? { attrs: structuredClone(node.attrs) } : {}),
      ...(node.marks ? { marks: structuredClone(node.marks) } : {}),
      content: nextChildren
    },
    replacements: total
  };
}

/**
 * Deep-walks a TipTap JSON document and replaces literal occurrences of `query`
 * strictly inside `node.type === 'text'` nodes while preserving all marks and
 * block structure. Recomputes `plainText` via `extractPlainTextFromTipTap`.
 *
 * Returns the original `doc` reference untouched when `query` is empty or has
 * zero matches.
 */
export function replaceTextInTipTapDoc(
  doc: TipTapNode,
  query: string,
  replacement: string,
  caseSensitive: boolean
): ReplaceInTipTapResult {
  const regex = buildSearchRegex(query, caseSensitive);
  if (!regex || !doc) {
    return {
      content: doc,
      plainText: extractPlainTextFromTipTap(doc),
      replacements: 0
    };
  }

  const res = replaceInNode(doc, regex, replacement);
  if (res.replacements === 0) {
    return {
      content: doc,
      plainText: extractPlainTextFromTipTap(doc),
      replacements: 0
    };
  }

  return {
    content: res.node,
    plainText: extractPlainTextFromTipTap(res.node),
    replacements: res.replacements
  };
}
