import type { SceneComment, SceneDocument, StickyNote, TipTapNode } from './types.js';

const BLOCK_CONTAINER_TYPES = new Set([
  'doc',
  'blockquote',
  'bulletList',
  'orderedList',
  'listItem'
]);

function cloneValue<T>(value: T): T {
  return structuredClone(value);
}

function isEmptyParagraph(node: TipTapNode): boolean {
  if (node.type !== 'paragraph') return false;
  if (!Array.isArray(node.content) || node.content.length === 0) return true;
  return node.content.every(
    (child) => child.type === 'text' && (child.text ?? '').trim() === ''
  );
}

function extractNodeText(node: TipTapNode): string {
  if (node.type === 'text') {
    return node.text ?? '';
  }
  if (node.type === 'hardBreak') {
    return '\n';
  }
  if (node.type === 'horizontalRule') {
    return '';
  }
  if (!Array.isArray(node.content) || node.content.length === 0) {
    return '';
  }
  if (BLOCK_CONTAINER_TYPES.has(node.type)) {
    return node.content
      .map((child) => extractNodeText(child))
      .filter((part) => part.length > 0)
      .join('\n\n');
  }
  return node.content.map((child) => extractNodeText(child)).join('');
}

/**
 * Extracts block-separated plain text from a TipTap document node.
 * Top-level blocks (and nested block containers) are separated by `\n\n`,
 * while `hardBreak` nodes produce `\n`.
 */
export function extractPlainTextFromTipTap(doc: TipTapNode): string {
  if (!doc) return '';
  return extractNodeText(doc);
}

export interface SplitTipTapDocResult {
  first: TipTapNode;
  second: TipTapNode;
  firstPlainText: string;
  secondPlainText: string;
}

/**
 * Splits a TipTap `doc` node into two valid `doc` nodes immediately after
 * `splitAfterBlockIndex`. Returns `null` if either side would have no blocks
 * or if the index is out of bounds.
 */
export function splitTipTapDocAtBlock(
  doc: TipTapNode,
  splitAfterBlockIndex: number
): SplitTipTapDocResult | null {
  const blocks = Array.isArray(doc?.content) ? doc.content : [];
  if (
    blocks.length < 2 ||
    !Number.isInteger(splitAfterBlockIndex) ||
    splitAfterBlockIndex < 0 ||
    splitAfterBlockIndex >= blocks.length - 1
  ) {
    return null;
  }

  const first: TipTapNode = {
    type: 'doc',
    content: blocks.slice(0, splitAfterBlockIndex + 1).map((node) => cloneValue(node))
  };
  const second: TipTapNode = {
    type: 'doc',
    content: blocks.slice(splitAfterBlockIndex + 1).map((node) => cloneValue(node))
  };

  return {
    first,
    second,
    firstPlainText: extractPlainTextFromTipTap(first),
    secondPlainText: extractPlainTextFromTipTap(second)
  };
}

export interface MergedSceneDocumentResult {
  content: TipTapNode;
  plainText: string;
  stickyNotes: StickyNote[];
  comments: SceneComment[];
}

function mergeById<T extends { id: string }>(
  first: readonly T[] | undefined,
  second: readonly T[] | undefined
): T[] {
  const seen = new Set<string>();
  const merged: T[] = [];
  for (const item of [...(first ?? []), ...(second ?? [])]) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    merged.push(cloneValue(item));
  }
  return merged;
}

/**
 * Merges two scene documents into a single TipTap document payload.
 * Drops trailing empty paragraphs from `first` and leading empty paragraphs
 * from `second` only when both documents contain non-empty content, and
 * never returns an empty `content` array. Deduplicates sticky notes and
 * comments by ID while preserving order.
 */
export function mergeSceneDocuments(
  first: SceneDocument,
  second: SceneDocument
): MergedSceneDocumentResult {
  const firstBlocks = Array.isArray(first?.content?.content)
    ? first.content.content.map((node) => cloneValue(node))
    : [];
  const secondBlocks = Array.isArray(second?.content?.content)
    ? second.content.content.map((node) => cloneValue(node))
    : [];

  const firstHasContent = firstBlocks.some((block) => !isEmptyParagraph(block));
  const secondHasContent = secondBlocks.some((block) => !isEmptyParagraph(block));

  if (firstHasContent && secondHasContent) {
    while (firstBlocks.length > 0 && isEmptyParagraph(firstBlocks[firstBlocks.length - 1])) {
      firstBlocks.pop();
    }
    while (secondBlocks.length > 0 && isEmptyParagraph(secondBlocks[0])) {
      secondBlocks.shift();
    }
  }

  const mergedBlocks = [...firstBlocks, ...secondBlocks];
  if (mergedBlocks.length === 0) {
    mergedBlocks.push({ type: 'paragraph' });
  }

  const content: TipTapNode = {
    type: 'doc',
    content: mergedBlocks
  };

  return {
    content,
    plainText: extractPlainTextFromTipTap(content),
    stickyNotes: mergeById(first?.stickyNotes, second?.stickyNotes),
    comments: mergeById(first?.comments, second?.comments)
  };
}
