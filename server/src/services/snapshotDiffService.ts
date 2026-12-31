import fs from 'node:fs/promises';
import path from 'node:path';
import {
  countWords,
  type ProjectDatabase,
  type ProjectMeta,
  type SceneDocument,
  type SnapshotMeta
} from '@kladde/shared';
import { assertInsideDir, assertSafeId, getProjectDir } from './storageService.js';

export type DiffLineType = 'context' | 'added' | 'removed';

export interface DiffLine {
  type: DiffLineType;
  text: string;
}

export type SceneDiffStatus = 'added' | 'removed' | 'modified' | 'unchanged';

export interface SceneDiffEntry {
  sceneId: string;
  title: string;
  chapterTitle: string;
  status: SceneDiffStatus;
  snapshotWords: number;
  currentWords: number;
  wordDelta: number;
  lines: DiffLine[];
}

export interface SnapshotDiffResult {
  snapshot: SnapshotMeta;
  currentTotalWords: number;
  snapshotTotalWords: number;
  wordDelta: number;
  entityDelta: number;
  summary: {
    added: number;
    removed: number;
    modified: number;
    unchanged: number;
  };
  scenes: SceneDiffEntry[];
}

const CONTEXT_LINES = 2;
const MAX_LCS_LINES = 2000;
const MAX_LCS_CELLS = 4_000_000;

function normalizeNewlines(text: string): string {
  return text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
}

function splitLines(text: string): string[] {
  const normalized = normalizeNewlines(text);
  if (normalized.length === 0) return [];
  return normalized.split('\n');
}

function compactWithContext(ops: DiffLine[], contextRadius = CONTEXT_LINES): DiffLine[] {
  const hasChange = ops.some((op) => op.type !== 'context');
  if (!hasChange) return [];

  const keep = new Uint8Array(ops.length);
  for (let i = 0; i < ops.length; i++) {
    if (ops[i].type !== 'context') {
      const start = Math.max(0, i - contextRadius);
      const end = Math.min(ops.length - 1, i + contextRadius);
      for (let j = start; j <= end; j++) {
        keep[j] = 1;
      }
    }
  }

  const result: DiffLine[] = [];
  let skipping = false;
  for (let i = 0; i < ops.length; i++) {
    if (keep[i]) {
      skipping = false;
      result.push(ops[i]);
    } else if (!skipping) {
      skipping = true;
      result.push({ type: 'context', text: '…' });
    }
  }
  return result;
}

/**
 * Computes a compact line diff between oldText and newText using a bounded LCS
 * algorithm. Includes up to 2 context lines around each change and collapses
 * longer unchanged stretches with `{ type: 'context', text: '…' }`.
 * Falls back cleanly to a linear prefix/suffix diff when line count > 2000.
 */
export function computeLineDiff(oldText: string, newText: string): DiffLine[] {
  const oldNorm = normalizeNewlines(oldText);
  const newNorm = normalizeNewlines(newText);
  if (oldNorm === newNorm) return [];

  const oldLines = splitLines(oldNorm);
  const newLines = splitLines(newNorm);

  let prefix = 0;
  const minLen = Math.min(oldLines.length, newLines.length);
  while (prefix < minLen && oldLines[prefix] === newLines[prefix]) {
    prefix++;
  }

  let oldEnd = oldLines.length;
  let newEnd = newLines.length;
  while (oldEnd > prefix && newEnd > prefix && oldLines[oldEnd - 1] === newLines[newEnd - 1]) {
    oldEnd--;
    newEnd--;
  }

  const ops: DiffLine[] = [];
  for (let i = 0; i < prefix; i++) {
    ops.push({ type: 'context', text: oldLines[i] });
  }

  const m = oldEnd - prefix;
  const n = newEnd - prefix;

  if (m === 0) {
    for (let j = prefix; j < newEnd; j++) {
      ops.push({ type: 'added', text: newLines[j] });
    }
  } else if (n === 0) {
    for (let i = prefix; i < oldEnd; i++) {
      ops.push({ type: 'removed', text: oldLines[i] });
    }
  } else if (
    oldLines.length > MAX_LCS_LINES ||
    newLines.length > MAX_LCS_LINES ||
    m * n > MAX_LCS_CELLS
  ) {
    // Clean bounded fallback for very large chapters
    for (let i = prefix; i < oldEnd; i++) {
      ops.push({ type: 'removed', text: oldLines[i] });
    }
    for (let j = prefix; j < newEnd; j++) {
      ops.push({ type: 'added', text: newLines[j] });
    }
  } else {
    const stride = n + 1;
    const dp = new Int32Array((m + 1) * stride);

    for (let i = m - 1; i >= 0; i--) {
      const oldLine = oldLines[prefix + i];
      const rowOffset = i * stride;
      const nextRowOffset = (i + 1) * stride;
      for (let j = n - 1; j >= 0; j--) {
        if (oldLine === newLines[prefix + j]) {
          dp[rowOffset + j] = dp[nextRowOffset + j + 1] + 1;
        } else {
          const down = dp[nextRowOffset + j];
          const right = dp[rowOffset + j + 1];
          dp[rowOffset + j] = down >= right ? down : right;
        }
      }
    }

    let i = 0;
    let j = 0;
    while (i < m && j < n) {
      if (oldLines[prefix + i] === newLines[prefix + j]) {
        ops.push({ type: 'context', text: oldLines[prefix + i] });
        i++;
        j++;
      } else if (dp[(i + 1) * stride + j] >= dp[i * stride + (j + 1)]) {
        ops.push({ type: 'removed', text: oldLines[prefix + i] });
        i++;
      } else {
        ops.push({ type: 'added', text: newLines[prefix + j] });
        j++;
      }
    }
    while (i < m) {
      ops.push({ type: 'removed', text: oldLines[prefix + i] });
      i++;
    }
    while (j < n) {
      ops.push({ type: 'added', text: newLines[prefix + j] });
      j++;
    }
  }

  for (let i = oldEnd; i < oldLines.length; i++) {
    ops.push({ type: 'context', text: oldLines[i] });
  }

  return compactWithContext(ops, CONTEXT_LINES);
}

async function pathExists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

async function readJsonOrNull<T>(filePath: string): Promise<T | null> {
  if (!(await pathExists(filePath))) return null;
  try {
    const raw = await fs.readFile(filePath, 'utf-8');
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

interface IndexedScene {
  sceneId: string;
  title: string;
  chapterTitle: string;
  wordCount: number;
}

function indexProjectScenes(meta: ProjectMeta | null): Map<string, IndexedScene> {
  const map = new Map<string, IndexedScene>();
  if (!meta) return map;
  for (const chapter of meta.chapters ?? []) {
    for (const scene of chapter.scenes ?? []) {
      map.set(scene.id, {
        sceneId: scene.id,
        title: scene.title,
        chapterTitle: chapter.title,
        wordCount: scene.wordCount ?? 0
      });
    }
  }
  return map;
}

async function readSceneText(baseDir: string, sceneId: string): Promise<string | null> {
  assertSafeId(sceneId, 'Szenen-ID');
  const scenePath = assertInsideDir(baseDir, path.join(baseDir, 'scenes', `${sceneId}.json`));
  const doc = await readJsonOrNull<SceneDocument>(scenePath);
  if (!doc) return null;
  return typeof doc.plainText === 'string' ? doc.plainText : '';
}

function countEntities(db: ProjectDatabase | null): number {
  return Array.isArray(db?.entities) ? db.entities.length : 0;
}

export async function diffSnapshotAgainstCurrent(
  projectId: string,
  snapshotId: string
): Promise<SnapshotDiffResult> {
  assertSafeId(snapshotId, 'Snapshot-ID');
  const dir = await getProjectDir(projectId);
  const snapDir = assertInsideDir(dir, path.join(dir, 'snapshots', snapshotId));

  if (!(await pathExists(snapDir))) {
    throw Object.assign(new Error(`Snapshot nicht gefunden: ${snapshotId}`), { status: 404 });
  }

  const [snapMetaRaw, snapProject, currentProject, snapDb, currentDb] = await Promise.all([
    readJsonOrNull<SnapshotMeta>(path.join(snapDir, 'meta.json')),
    readJsonOrNull<ProjectMeta>(path.join(snapDir, 'project.json')),
    readJsonOrNull<ProjectMeta>(path.join(dir, 'project.json')),
    readJsonOrNull<ProjectDatabase>(path.join(snapDir, 'database.json')),
    readJsonOrNull<ProjectDatabase>(path.join(dir, 'database.json'))
  ]);

  if (!currentProject) {
    throw Object.assign(new Error(`Projekt nicht gefunden: ${projectId}`), { status: 404 });
  }

  const snapIndex = indexProjectScenes(snapProject);
  const currentIndex = indexProjectScenes(currentProject);

  // Preserve current project order, then append scenes removed since the snapshot
  const orderedIds: string[] = [];
  const seen = new Set<string>();
  for (const id of currentIndex.keys()) {
    orderedIds.push(id);
    seen.add(id);
  }
  for (const id of snapIndex.keys()) {
    if (!seen.has(id)) {
      orderedIds.push(id);
      seen.add(id);
    }
  }

  const scenes: SceneDiffEntry[] = [];
  let snapshotTotalWords = 0;
  let currentTotalWords = 0;
  const summary = { added: 0, removed: 0, modified: 0, unchanged: 0 };

  for (const sceneId of orderedIds) {
    const snapEntry = snapIndex.get(sceneId);
    const curEntry = currentIndex.get(sceneId);

    const [snapTextRaw, curTextRaw] = await Promise.all([
      snapEntry ? readSceneText(snapDir, sceneId) : Promise.resolve(null),
      curEntry ? readSceneText(dir, sceneId) : Promise.resolve(null)
    ]);

    const snapText = snapTextRaw ?? '';
    const curText = curTextRaw ?? '';

    const snapshotWords = snapEntry
      ? (snapTextRaw !== null ? countWords(snapText) : snapEntry.wordCount)
      : 0;
    const currentWords = curEntry
      ? (curTextRaw !== null ? countWords(curText) : curEntry.wordCount)
      : 0;

    snapshotTotalWords += snapshotWords;
    currentTotalWords += currentWords;

    let status: SceneDiffStatus;
    let lines: DiffLine[];

    if (!snapEntry && curEntry) {
      status = 'added';
      lines = computeLineDiff('', curText);
      summary.added++;
    } else if (snapEntry && !curEntry) {
      status = 'removed';
      lines = computeLineDiff(snapText, '');
      summary.removed++;
    } else {
      const textChanged = normalizeNewlines(snapText) !== normalizeNewlines(curText);
      const titleChanged = snapEntry?.title !== curEntry?.title;
      if (textChanged || titleChanged) {
        status = 'modified';
        lines = textChanged ? computeLineDiff(snapText, curText) : [];
        summary.modified++;
      } else {
        status = 'unchanged';
        lines = [];
        summary.unchanged++;
      }
    }

    scenes.push({
      sceneId,
      title: curEntry?.title ?? snapEntry?.title ?? sceneId,
      chapterTitle: curEntry?.chapterTitle ?? snapEntry?.chapterTitle ?? '',
      status,
      snapshotWords,
      currentWords,
      wordDelta: currentWords - snapshotWords,
      lines
    });
  }

  const snapshot: SnapshotMeta = snapMetaRaw ?? {
    id: snapshotId,
    label: snapshotId,
    type: 'manual',
    createdAt: new Date(0).toISOString(),
    totalWords: snapshotTotalWords,
    sceneCount: snapIndex.size
  };

  return {
    snapshot,
    currentTotalWords,
    snapshotTotalWords,
    wordDelta: currentTotalWords - snapshotTotalWords,
    entityDelta: countEntities(currentDb) - countEntities(snapDb),
    summary,
    scenes
  };
}
