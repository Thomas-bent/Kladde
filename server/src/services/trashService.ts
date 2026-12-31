import fs from 'node:fs/promises';
import path from 'node:path';
import {
  countChars,
  countWords,
  createId,
  type ChapterMeta,
  type ProjectMeta,
  type SceneDocument,
  type SceneMeta
} from '@kladde/shared';
import { writeFileAtomic } from './settingsService.js';
import {
  assertInsideDir,
  assertSafeId,
  getProject,
  getProjectDir,
  saveProject
} from './storageService.js';

export interface TrashedSceneItem {
  trashId: string;
  deletedAt: string;
  originalChapterId: string;
  originalChapterTitle: string;
  sceneMeta: SceneMeta;
  sceneDoc: SceneDocument;
}

interface TrashFilePayload {
  items: TrashedSceneItem[];
}

const MAX_TRASH_ITEMS = 100;

async function pathExists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

function sortNewestFirst(items: TrashedSceneItem[]): TrashedSceneItem[] {
  return [...items].sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
}

async function getTrashFilePath(projectId: string): Promise<string> {
  const dir = await getProjectDir(projectId);
  return assertInsideDir(dir, path.join(dir, 'trash.json'));
}

async function readTrashFile(projectId: string): Promise<TrashedSceneItem[]> {
  const filePath = await getTrashFilePath(projectId);
  if (!(await pathExists(filePath))) {
    return [];
  }
  try {
    const raw = await fs.readFile(filePath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<TrashFilePayload>;
    if (!Array.isArray(parsed.items)) return [];
    return parsed.items;
  } catch {
    return [];
  }
}

async function writeTrashFile(projectId: string, items: TrashedSceneItem[]): Promise<void> {
  const filePath = await getTrashFilePath(projectId);
  const payload: TrashFilePayload = { items };
  await writeFileAtomic(filePath, JSON.stringify(payload, null, 2));
}

export async function listTrash(projectId: string): Promise<TrashedSceneItem[]> {
  // Ensure project exists (throws 404 if missing, 400 if invalid ID)
  await getProject(projectId);
  const items = await readTrashFile(projectId);
  return sortNewestFirst(items);
}

export async function archiveSceneToTrash(
  projectId: string,
  chapterId: string,
  chapterTitle: string,
  sceneMeta: SceneMeta,
  sceneDoc: SceneDocument
): Promise<TrashedSceneItem> {
  const existing = await readTrashFile(projectId);
  const item: TrashedSceneItem = {
    trashId: createId('trsh'),
    deletedAt: new Date().toISOString(),
    originalChapterId: chapterId,
    originalChapterTitle: chapterTitle,
    sceneMeta: structuredClone(sceneMeta),
    sceneDoc: structuredClone(sceneDoc)
  };

  const next = sortNewestFirst([item, ...existing]).slice(0, MAX_TRASH_ITEMS);
  await writeTrashFile(projectId, next);
  return item;
}

export async function restoreSceneFromTrash(
  projectId: string,
  trashId: string
): Promise<{ project: ProjectMeta; restoredScene: SceneMeta }> {
  assertSafeId(trashId, 'Papierkorb-ID');
  const dir = await getProjectDir(projectId);
  const meta = await getProject(projectId);
  const items = await readTrashFile(projectId);

  const itemIdx = items.findIndex((entry) => entry.trashId === trashId);
  if (itemIdx < 0) {
    throw Object.assign(new Error(`Papierkorb-Eintrag nicht gefunden: ${trashId}`), {
      status: 404
    });
  }

  const item = items[itemIdx];
  const existingIds = new Set(meta.chapters.flatMap((c) => c.scenes.map((s) => s.id)));

  let targetSceneId = item.sceneMeta.id;
  if (
    !targetSceneId ||
    existingIds.has(targetSceneId) ||
    (await pathExists(assertInsideDir(dir, path.join(dir, 'scenes', `${targetSceneId}.json`))))
  ) {
    do {
      targetSceneId = createId('scn');
    } while (
      existingIds.has(targetSceneId) ||
      (await pathExists(assertInsideDir(dir, path.join(dir, 'scenes', `${targetSceneId}.json`))))
    );
  }

  const plainText = item.sceneDoc.plainText ?? '';
  const restoredDoc: SceneDocument = {
    ...structuredClone(item.sceneDoc),
    id: targetSceneId,
    updatedAt: new Date().toISOString()
  };
  const restoredScene: SceneMeta = {
    ...structuredClone(item.sceneMeta),
    id: targetSceneId,
    wordCount: countWords(plainText),
    charCount: countChars(plainText)
  };

  const scenePath = assertInsideDir(dir, path.join(dir, 'scenes', `${targetSceneId}.json`));
  await writeFileAtomic(scenePath, JSON.stringify(restoredDoc, null, 2));

  let targetChapter: ChapterMeta | undefined = meta.chapters.find(
    (ch) => ch.id === item.originalChapterId
  );
  if (!targetChapter) {
    targetChapter = meta.chapters[0];
  }
  if (!targetChapter) {
    targetChapter = {
      id: createId('ch'),
      title: 'Wiederhergestellte Szenen',
      summary: '',
      scenes: []
    };
    meta.chapters.push(targetChapter);
  }

  targetChapter.scenes.push(restoredScene);

  const savedProject = await saveProject(meta);

  const remaining = items.filter((entry) => entry.trashId !== trashId);
  await writeTrashFile(projectId, sortNewestFirst(remaining));

  return { project: savedProject, restoredScene };
}

export async function purgeTrashItem(projectId: string, trashId: string): Promise<void> {
  assertSafeId(trashId, 'Papierkorb-ID');
  await getProject(projectId);
  const items = await readTrashFile(projectId);
  const exists = items.some((entry) => entry.trashId === trashId);
  if (!exists) {
    throw Object.assign(new Error(`Papierkorb-Eintrag nicht gefunden: ${trashId}`), {
      status: 404
    });
  }
  const remaining = items.filter((entry) => entry.trashId !== trashId);
  await writeTrashFile(projectId, sortNewestFirst(remaining));
}

export async function emptyTrash(projectId: string): Promise<void> {
  await getProject(projectId);
  await writeTrashFile(projectId, []);
}
