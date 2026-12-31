import fs from 'node:fs/promises';
import path from 'node:path';
import {
  countChars,
  countWords,
  createId,
  type ProjectMeta,
  type SceneComment,
  type SceneDocument,
  type StickyNote,
  type TipTapNode
} from '@kladde/shared';
import { writeFileAtomic } from './settingsService.js';
import {
  assertInsideDir,
  assertSafeId,
  getProjectDir,
  getScene,
  saveScene
} from './storageService.js';
import { computeLineDiff, type DiffLine } from './snapshotDiffService.js';

export const MAX_SCENE_REVISIONS = 25;

export interface SceneRevision {
  id: string;
  sceneId: string;
  label: string;
  createdAt: string;
  wordCount: number;
  charCount: number;
  plainText: string;
  content: TipTapNode;
  stickyNotes: StickyNote[];
  comments: SceneComment[];
}

export interface SceneRevisionSummary {
  id: string;
  sceneId: string;
  label: string;
  createdAt: string;
  wordCount: number;
  charCount: number;
  noteCount: number;
  commentCount: number;
}

export interface SceneRevisionDiffResult {
  revision: SceneRevisionSummary;
  currentWordCount: number;
  wordDelta: number;
  lines: DiffLine[];
}

interface SceneRevisionStore {
  revisions: SceneRevision[];
}

function toSummary(rev: SceneRevision): SceneRevisionSummary {
  return {
    id: rev.id,
    sceneId: rev.sceneId,
    label: rev.label,
    createdAt: rev.createdAt,
    wordCount: rev.wordCount,
    charCount: rev.charCount,
    noteCount: Array.isArray(rev.stickyNotes) ? rev.stickyNotes.length : 0,
    commentCount: Array.isArray(rev.comments) ? rev.comments.length : 0
  };
}

function normalizeLabel(raw: string | undefined, fallback = 'Manuelle Version'): string {
  const cleaned = (raw ?? '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return fallback;
  return cleaned.slice(0, 120);
}

async function getRevisionFilePath(projectId: string, sceneId: string): Promise<string> {
  assertSafeId(sceneId, 'Szenen-ID');
  const dir = await getProjectDir(projectId);
  return assertInsideDir(dir, path.join(dir, 'revisions', `${sceneId}.json`));
}

async function readRevisionsFile(filePath: string): Promise<SceneRevision[]> {
  try {
    const raw = await fs.readFile(filePath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<SceneRevisionStore>;
    return Array.isArray(parsed.revisions) ? parsed.revisions : [];
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') {
      return [];
    }
    throw err;
  }
}

async function writeRevisionsFile(filePath: string, revisions: SceneRevision[]): Promise<void> {
  const payload: SceneRevisionStore = {
    revisions: revisions.slice(0, MAX_SCENE_REVISIONS)
  };
  await writeFileAtomic(filePath, JSON.stringify(payload, null, 2));
}

export async function listSceneRevisions(
  projectId: string,
  sceneId: string
): Promise<SceneRevisionSummary[]> {
  const filePath = await getRevisionFilePath(projectId, sceneId);
  const revisions = await readRevisionsFile(filePath);
  const sorted = [...revisions].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return sorted.map(toSummary);
}

export async function createSceneRevision(
  projectId: string,
  sceneId: string,
  label?: string
): Promise<SceneRevision> {
  const filePath = await getRevisionFilePath(projectId, sceneId);
  const current = await getScene(projectId, sceneId);
  const existing = await readRevisionsFile(filePath);

  const plainText = typeof current.plainText === 'string' ? current.plainText : '';
  const revision: SceneRevision = {
    id: createId('rev'),
    sceneId: current.id,
    label: normalizeLabel(label),
    createdAt: new Date().toISOString(),
    wordCount: countWords(plainText),
    charCount: countChars(plainText),
    plainText,
    content: structuredClone(current.content ?? { type: 'doc', content: [{ type: 'paragraph' }] }),
    stickyNotes: structuredClone(Array.isArray(current.stickyNotes) ? current.stickyNotes : []),
    comments: structuredClone(Array.isArray(current.comments) ? current.comments : [])
  };

  const next = [revision, ...existing].slice(0, MAX_SCENE_REVISIONS);
  await writeRevisionsFile(filePath, next);
  return revision;
}

export async function diffSceneRevision(
  projectId: string,
  sceneId: string,
  revId: string
): Promise<SceneRevisionDiffResult> {
  assertSafeId(revId, 'Versions-ID');
  const filePath = await getRevisionFilePath(projectId, sceneId);
  const revisions = await readRevisionsFile(filePath);
  const rev = revisions.find((r) => r.id === revId);
  if (!rev) {
    throw Object.assign(new Error(`Version nicht gefunden: ${revId}`), { status: 404 });
  }

  const current = await getScene(projectId, sceneId);
  const currentPlain = typeof current.plainText === 'string' ? current.plainText : '';
  const currentWordCount = countWords(currentPlain);
  const lines = computeLineDiff(rev.plainText ?? '', currentPlain);

  return {
    revision: toSummary(rev),
    currentWordCount,
    wordDelta: currentWordCount - rev.wordCount,
    lines
  };
}

export async function restoreSceneRevision(
  projectId: string,
  sceneId: string,
  revId: string
): Promise<{ scene: SceneDocument; project: ProjectMeta; safetyRevision: SceneRevision }> {
  assertSafeId(revId, 'Versions-ID');
  const filePath = await getRevisionFilePath(projectId, sceneId);
  const revisions = await readRevisionsFile(filePath);
  const target = revisions.find((r) => r.id === revId);
  if (!target) {
    throw Object.assign(new Error(`Version nicht gefunden: ${revId}`), { status: 404 });
  }

  // Ensure current scene exists before creating safety snapshot and restoring
  await getScene(projectId, sceneId);

  const safetyRevision = await createSceneRevision(
    projectId,
    sceneId,
    normalizeLabel(`Vor Wiederherstellung (${target.label})`, 'Vor Wiederherstellung')
  );

  const restoredDoc: SceneDocument = {
    id: sceneId,
    content: structuredClone(target.content ?? { type: 'doc', content: [{ type: 'paragraph' }] }),
    plainText: typeof target.plainText === 'string' ? target.plainText : '',
    stickyNotes: structuredClone(Array.isArray(target.stickyNotes) ? target.stickyNotes : []),
    comments: structuredClone(Array.isArray(target.comments) ? target.comments : []),
    updatedAt: new Date().toISOString()
  };

  const { scene, project } = await saveScene(projectId, restoredDoc);
  return { scene, project, safetyRevision };
}

export async function deleteSceneRevision(
  projectId: string,
  sceneId: string,
  revId: string
): Promise<void> {
  assertSafeId(revId, 'Versions-ID');
  const filePath = await getRevisionFilePath(projectId, sceneId);
  const revisions = await readRevisionsFile(filePath);
  const next = revisions.filter((r) => r.id !== revId);
  if (next.length === revisions.length) {
    throw Object.assign(new Error(`Version nicht gefunden: ${revId}`), { status: 404 });
  }
  await writeRevisionsFile(filePath, next);
}
