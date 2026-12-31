import fs from 'node:fs/promises';
import path from 'node:path';
import {
  countChars,
  countWords,
  createId,
  getBookTemplate,
  slugify,
  todayIsoDate,
  type ChapterMeta,
  type Pinboard,
  type Plotline,
  type ProjectDatabase,
  type ProjectMeta,
  type ProjectSummary,
  type SceneDocument,
  type SceneMeta,
  type SearchHit,
  type TimelineData
} from '@kladde/shared';
import { loadSettings, writeFileAtomic } from './settingsService.js';
import { archiveSceneToTrash } from './trashService.js';

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]+$/;

export function assertSafeId(id: string, label = 'ID'): string {
  if (!SAFE_ID_REGEX.test(id)) {
    throw Object.assign(new Error(`Ungültige ${label}: ${id}`), { status: 400 });
  }
  return id;
}

export function assertInsideDir(rootDir: string, targetPath: string): string {
  const resolvedRoot = path.resolve(rootDir);
  const resolvedTarget = path.resolve(targetPath);
  if (resolvedTarget !== resolvedRoot && !resolvedTarget.startsWith(resolvedRoot + path.sep)) {
    throw Object.assign(new Error('Ungültiger Dateipfad außerhalb des Projektordners.'), { status: 400 });
  }
  return resolvedTarget;
}

export async function getProjectsRoot(): Promise<string> {
  const settings = await loadSettings();
  await fs.mkdir(settings.projectsRootDir, { recursive: true });
  return settings.projectsRootDir;
}

export async function getProjectDir(projectId: string): Promise<string> {
  assertSafeId(projectId, 'Projekt-ID');
  const root = await getProjectsRoot();
  return assertInsideDir(root, path.join(root, projectId));
}

async function readJson<T>(filePath: string): Promise<T> {
  const raw = await fs.readFile(filePath, 'utf-8');
  return JSON.parse(raw) as T;
}

async function writeJson(filePath: string, data: unknown): Promise<void> {
  await writeFileAtomic(filePath, JSON.stringify(data, null, 2));
}

async function pathExists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

export async function ensureProjectSubdirs(projectDir: string): Promise<void> {
  await Promise.all([
    fs.mkdir(path.join(projectDir, 'scenes'), { recursive: true }),
    fs.mkdir(path.join(projectDir, 'boards'), { recursive: true }),
    fs.mkdir(path.join(projectDir, 'assets'), { recursive: true }),
    fs.mkdir(path.join(projectDir, 'snapshots'), { recursive: true })
  ]);
}

export function summarizeProject(meta: ProjectMeta): ProjectSummary {
  let totalWords = 0;
  let sceneCount = 0;
  for (const ch of meta.chapters) {
    for (const sc of ch.scenes) {
      totalWords += sc.wordCount;
      sceneCount += 1;
    }
  }
  return {
    id: meta.id,
    title: meta.title,
    subtitle: meta.subtitle,
    author: meta.author,
    language: meta.language,
    genre: meta.genre,
    coverColor: meta.coverColor,
    wordGoal: meta.wordGoal,
    totalWords,
    chapterCount: meta.chapters.length,
    sceneCount,
    updatedAt: meta.updatedAt,
    createdAt: meta.createdAt
  };
}

export async function listProjects(): Promise<ProjectSummary[]> {
  const root = await getProjectsRoot();
  const entries = await fs.readdir(root, { withFileTypes: true });
  const summaries: ProjectSummary[] = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const metaPath = path.join(root, entry.name, 'project.json');
    if (!(await pathExists(metaPath))) continue;
    try {
      const meta = await readJson<ProjectMeta>(metaPath);
      summaries.push(summarizeProject(meta));
    } catch {
      // skip unreadable folders
    }
  }

  summaries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return summaries;
}

export async function getProject(projectId: string): Promise<ProjectMeta> {
  const dir = await getProjectDir(projectId);
  const metaPath = path.join(dir, 'project.json');
  if (!(await pathExists(metaPath))) {
    throw Object.assign(new Error(`Projekt nicht gefunden: ${projectId}`), { status: 404 });
  }
  return readJson<ProjectMeta>(metaPath);
}

export async function saveProject(meta: ProjectMeta): Promise<ProjectMeta> {
  const dir = await getProjectDir(meta.id);
  const updated: ProjectMeta = { ...meta, updatedAt: new Date().toISOString() };
  await writeJson(path.join(dir, 'project.json'), updated);
  return updated;
}

export async function generateUniqueProjectId(title: string): Promise<string> {
  const base = slugify(title);
  const root = await getProjectsRoot();
  if (!(await pathExists(path.join(root, base)))) {
    return base;
  }
  for (let i = 2; i < 999; i++) {
    const candidate = `${base}-${i}`;
    if (!(await pathExists(path.join(root, candidate)))) {
      return candidate;
    }
  }
  return `${base}-${Date.now()}`;
}

export async function createEmptyProject(input: {
  title: string;
  subtitle?: string;
  author?: string;
  language?: 'de' | 'en';
  genre?: string;
  coverColor?: string;
  wordGoal?: number;
  dailyWordGoal?: number;
  templateId?: string;
}): Promise<ProjectMeta> {
  const id = await generateUniqueProjectId(input.title);
  const dir = await getProjectDir(id);
  await ensureProjectSubdirs(dir);

  const now = new Date().toISOString();
  const template = input.templateId ? getBookTemplate(input.templateId) : undefined;

  let plotlines: Plotline[];
  let chapters: ChapterMeta[];
  const sceneDocs: SceneDocument[] = [];

  if (template) {
    plotlines = template.plotlines.map((pl, idx) => ({
      id: idx === 0 ? 'pl_main' : createId('pl'),
      name: pl.name,
      color: pl.color,
      description: pl.description
    }));

    let timelineOrder = 1;
    chapters = template.chapters.map((ch) => ({
      id: createId('ch'),
      title: ch.title,
      summary: ch.summary,
      scenes: ch.scenes.map((sc) => {
        const sceneId = createId('scn');
        const resolvedPlotline =
          sc.plotlineIndex !== undefined ? plotlines[sc.plotlineIndex] : plotlines[0];

        sceneDocs.push({
          id: sceneId,
          content: { type: 'doc', content: [{ type: 'paragraph' }] },
          plainText: '',
          stickyNotes: [],
          comments: [],
          updatedAt: now
        });

        return {
          id: sceneId,
          title: sc.title,
          summary: sc.summary,
          status: 'entwurf' as const,
          plotlineId: resolvedPlotline?.id ?? plotlines[0]?.id,
          timelineOrder: timelineOrder++,
          wordCount: 0,
          charCount: 0
        };
      })
    }));
  } else {
    const sceneId = createId('scn');
    const chapterId = createId('ch');

    plotlines = [
      { id: 'pl_main', name: 'Haupthandlung', color: '#8C5A3C', description: 'Zentraler Handlungsbogen' }
    ];
    chapters = [
      {
        id: chapterId,
        title: 'Kapitel 1',
        summary: '',
        scenes: [
          {
            id: sceneId,
            title: 'Szene 1',
            summary: '',
            status: 'entwurf',
            plotlineId: 'pl_main',
            timelineOrder: 1,
            wordCount: 0,
            charCount: 0
          }
        ]
      }
    ];
    sceneDocs.push({
      id: sceneId,
      content: { type: 'doc', content: [{ type: 'paragraph' }] },
      plainText: '',
      stickyNotes: [],
      comments: [],
      updatedAt: now
    });
  }

  const meta: ProjectMeta = {
    id,
    title: input.title.trim(),
    subtitle: input.subtitle?.trim() ?? '',
    author: input.author?.trim() ?? '',
    language: input.language ?? 'de',
    genre: input.genre?.trim() || (template ? template.genre : 'Roman'),
    coverColor: input.coverColor || (template ? template.coverColor : '#7A4E3A'),
    wordGoal: input.wordGoal ?? (template ? template.wordGoal : 50000),
    dailyWordGoal: input.dailyWordGoal ?? (template ? template.dailyWordGoal : 1000),
    writingLog: {},
    plotlines,
    chapters,
    createdAt: now,
    updatedAt: now
  };

  const database: ProjectDatabase = { entities: [], relationships: [] };
  const timeline: TimelineData = { mode: 'order', offscreenEvents: [] };
  const board: Pinboard = {
    id: 'brd_main',
    name: 'Haupthandlung',
    cards: [],
    groups: [],
    edges: [],
    viewport: { x: 0, y: 0, zoom: 1 },
    updatedAt: now
  };

  await writeJson(path.join(dir, 'project.json'), meta);
  await Promise.all(
    sceneDocs.map((doc) => writeJson(path.join(dir, 'scenes', `${doc.id}.json`), doc))
  );
  await writeJson(path.join(dir, 'database.json'), database);
  await writeJson(path.join(dir, 'timeline.json'), timeline);
  await writeJson(path.join(dir, 'boards', `${board.id}.json`), board);

  return meta;
}

export async function deleteProject(projectId: string): Promise<void> {
  const dir = await getProjectDir(projectId);
  if (!(await pathExists(dir))) {
    throw Object.assign(new Error(`Projekt nicht gefunden: ${projectId}`), { status: 404 });
  }
  await fs.rm(dir, { recursive: true, force: true });
}

export async function duplicateProject(projectId: string): Promise<ProjectMeta> {
  const srcMeta = await getProject(projectId);
  const srcDir = await getProjectDir(projectId);
  const newTitle = `${srcMeta.title} (Kopie)`;
  const newId = await generateUniqueProjectId(newTitle);
  const dstDir = await getProjectDir(newId);

  await fs.cp(srcDir, dstDir, {
    recursive: true,
    filter: (source) => !source.includes(`${path.sep}snapshots`)
  });
  await ensureProjectSubdirs(dstDir);

  const now = new Date().toISOString();
  const nextMeta: ProjectMeta = {
    ...srcMeta,
    id: newId,
    title: newTitle,
    createdAt: now,
    updatedAt: now
  };
  await writeJson(path.join(dstDir, 'project.json'), nextMeta);
  return nextMeta;
}

export async function getScene(projectId: string, sceneId: string): Promise<SceneDocument> {
  assertSafeId(sceneId, 'Szenen-ID');
  const dir = await getProjectDir(projectId);
  const filePath = assertInsideDir(dir, path.join(dir, 'scenes', `${sceneId}.json`));
  if (!(await pathExists(filePath))) {
    throw Object.assign(new Error(`Szene nicht gefunden: ${sceneId}`), { status: 404 });
  }
  return readJson<SceneDocument>(filePath);
}

export async function saveScene(
  projectId: string,
  sceneDoc: SceneDocument
): Promise<{ scene: SceneDocument; project: ProjectMeta }> {
  assertSafeId(sceneDoc.id, 'Szenen-ID');
  const dir = await getProjectDir(projectId);
  const meta = await getProject(projectId);
  const filePath = assertInsideDir(dir, path.join(dir, 'scenes', `${sceneDoc.id}.json`));

  const wordCount = countWords(sceneDoc.plainText);
  const charCount = countChars(sceneDoc.plainText);
  const now = new Date().toISOString();

  const updatedDoc: SceneDocument = {
    ...sceneDoc,
    updatedAt: now
  };
  await writeJson(filePath, updatedDoc);

  let oldWordCount = 0;
  let found = false;
  for (const ch of meta.chapters) {
    for (const sc of ch.scenes) {
      if (sc.id === sceneDoc.id) {
        oldWordCount = sc.wordCount;
        sc.wordCount = wordCount;
        sc.charCount = charCount;
        found = true;
      }
    }
  }

  if (found) {
    const delta = wordCount - oldWordCount;
    if (delta > 0) {
      const today = todayIsoDate();
      meta.writingLog[today] = (meta.writingLog[today] ?? 0) + delta;
    }
  }

  const savedMeta = await saveProject(meta);
  return { scene: updatedDoc, project: savedMeta };
}

export async function addChapter(projectId: string, title: string, summary = ''): Promise<{ project: ProjectMeta; chapter: ChapterMeta }> {
  const meta = await getProject(projectId);
  const chapter: ChapterMeta = {
    id: createId('ch'),
    title: title.trim() || `Kapitel ${meta.chapters.length + 1}`,
    summary,
    scenes: []
  };
  meta.chapters.push(chapter);
  const saved = await saveProject(meta);
  return { project: saved, chapter };
}

export async function addScene(
  projectId: string,
  chapterId: string,
  input: Partial<SceneMeta> & { title?: string },
  initialDoc?: Partial<SceneDocument>
): Promise<{ project: ProjectMeta; sceneMeta: SceneMeta; sceneDoc: SceneDocument }> {
  const dir = await getProjectDir(projectId);
  const meta = await getProject(projectId);
  const chapter = meta.chapters.find((c) => c.id === chapterId);
  if (!chapter) {
    throw Object.assign(new Error(`Kapitel nicht gefunden: ${chapterId}`), { status: 404 });
  }

  const maxOrder = meta.chapters
    .flatMap((c) => c.scenes)
    .reduce((acc, s) => Math.max(acc, s.timelineOrder), 0);

  const sceneId = createId('scn');
  const plainText = initialDoc?.plainText ?? '';
  const sceneMeta: SceneMeta = {
    id: sceneId,
    title: input.title?.trim() || `Szene ${chapter.scenes.length + 1}`,
    summary: input.summary ?? '',
    status: input.status ?? 'entwurf',
    povEntityId: input.povEntityId,
    locationEntityId: input.locationEntityId,
    plotlineId: input.plotlineId ?? meta.plotlines[0]?.id,
    timelineDate: input.timelineDate,
    timelineOrder: input.timelineOrder ?? maxOrder + 1,
    color: input.color,
    wordCount: countWords(plainText),
    charCount: countChars(plainText)
  };

  const sceneDoc: SceneDocument = {
    id: sceneId,
    content: initialDoc?.content ?? { type: 'doc', content: [{ type: 'paragraph' }] },
    plainText,
    stickyNotes: initialDoc?.stickyNotes ?? [],
    comments: initialDoc?.comments ?? [],
    updatedAt: new Date().toISOString()
  };

  await writeJson(path.join(dir, 'scenes', `${sceneId}.json`), sceneDoc);
  chapter.scenes.push(sceneMeta);
  const saved = await saveProject(meta);
  return { project: saved, sceneMeta, sceneDoc };
}

export async function deleteScene(projectId: string, sceneId: string): Promise<ProjectMeta> {
  assertSafeId(sceneId, 'Szenen-ID');
  const dir = await getProjectDir(projectId);
  const meta = await getProject(projectId);

  let foundChapter: ChapterMeta | undefined;
  let foundScene: SceneMeta | undefined;
  for (const ch of meta.chapters) {
    const sc = ch.scenes.find((s) => s.id === sceneId);
    if (sc) {
      foundChapter = ch;
      foundScene = sc;
      break;
    }
  }

  const scenePath = assertInsideDir(dir, path.join(dir, 'scenes', `${sceneId}.json`));
  const hasSceneFile = await pathExists(scenePath);

  if (foundChapter && foundScene) {
    let sceneDoc: SceneDocument;
    if (hasSceneFile) {
      try {
        sceneDoc = await readJson<SceneDocument>(scenePath);
      } catch {
        sceneDoc = {
          id: foundScene.id,
          content: { type: 'doc', content: [{ type: 'paragraph' }] },
          plainText: '',
          stickyNotes: [],
          comments: [],
          updatedAt: new Date().toISOString()
        };
      }
    } else {
      sceneDoc = {
        id: foundScene.id,
        content: { type: 'doc', content: [{ type: 'paragraph' }] },
        plainText: '',
        stickyNotes: [],
        comments: [],
        updatedAt: new Date().toISOString()
      };
    }
    await archiveSceneToTrash(
      projectId,
      foundChapter.id,
      foundChapter.title,
      foundScene,
      sceneDoc
    );
  }

  for (const ch of meta.chapters) {
    ch.scenes = ch.scenes.filter((s) => s.id !== sceneId);
  }

  if (hasSceneFile) {
    await fs.rm(scenePath, { force: true });
  }
  return saveProject(meta);
}

export async function getScenePlainTextIndex(projectId: string): Promise<Record<string, string>> {
  const dir = await getProjectDir(projectId);
  const scenesDir = path.join(dir, 'scenes');
  const index: Record<string, string> = {};
  if (!(await pathExists(scenesDir))) return index;

  const files = await fs.readdir(scenesDir);
  for (const file of files) {
    if (!file.endsWith('.json')) continue;
    try {
      const doc = await readJson<SceneDocument>(path.join(scenesDir, file));
      index[doc.id] = doc.plainText ?? '';
    } catch {
      // skip corrupt
    }
  }
  return index;
}

export async function getDatabase(projectId: string): Promise<ProjectDatabase> {
  const dir = await getProjectDir(projectId);
  const filePath = path.join(dir, 'database.json');
  if (!(await pathExists(filePath))) {
    return { entities: [], relationships: [] };
  }
  return readJson<ProjectDatabase>(filePath);
}

export async function saveDatabase(projectId: string, db: ProjectDatabase): Promise<ProjectDatabase> {
  const dir = await getProjectDir(projectId);
  await writeJson(path.join(dir, 'database.json'), db);
  return db;
}

export async function getTimeline(projectId: string): Promise<TimelineData> {
  const dir = await getProjectDir(projectId);
  const filePath = path.join(dir, 'timeline.json');
  if (!(await pathExists(filePath))) {
    return { mode: 'order', offscreenEvents: [] };
  }
  return readJson<TimelineData>(filePath);
}

export async function saveTimeline(projectId: string, timeline: TimelineData): Promise<TimelineData> {
  const dir = await getProjectDir(projectId);
  await writeJson(path.join(dir, 'timeline.json'), timeline);
  return timeline;
}

export async function listBoards(projectId: string): Promise<Pinboard[]> {
  const dir = await getProjectDir(projectId);
  const boardsDir = path.join(dir, 'boards');
  if (!(await pathExists(boardsDir))) return [];

  const files = await fs.readdir(boardsDir);
  const boards: Pinboard[] = [];
  for (const file of files) {
    if (!file.endsWith('.json')) continue;
    try {
      boards.push(await readJson<Pinboard>(path.join(boardsDir, file)));
    } catch {
      // skip
    }
  }
  boards.sort((a, b) => a.name.localeCompare(b.name, 'de'));
  return boards;
}

export async function saveBoard(projectId: string, board: Pinboard): Promise<Pinboard> {
  assertSafeId(board.id, 'Board-ID');
  const dir = await getProjectDir(projectId);
  const updated: Pinboard = { ...board, updatedAt: new Date().toISOString() };
  await writeJson(assertInsideDir(dir, path.join(dir, 'boards', `${board.id}.json`)), updated);
  return updated;
}

export async function deleteBoard(projectId: string, boardId: string): Promise<void> {
  assertSafeId(boardId, 'Board-ID');
  const dir = await getProjectDir(projectId);
  const filePath = assertInsideDir(dir, path.join(dir, 'boards', `${boardId}.json`));
  if (await pathExists(filePath)) {
    await fs.rm(filePath, { force: true });
  }
}

export async function searchProject(projectId: string, query: string): Promise<SearchHit[]> {
  const q = query.trim().toLocaleLowerCase('de-DE');
  if (!q) return [];

  const meta = await getProject(projectId);
  const db = await getDatabase(projectId);
  const hits: SearchHit[] = [];

  for (const ch of meta.chapters) {
    for (const sc of ch.scenes) {
      let doc: SceneDocument | null = null;
      try {
        doc = await getScene(projectId, sc.id);
      } catch {
        doc = null;
      }

      const titleMatch = sc.title.toLocaleLowerCase('de-DE').includes(q) || sc.summary.toLocaleLowerCase('de-DE').includes(q);
      const text = doc?.plainText ?? '';
      const textIdx = text.toLocaleLowerCase('de-DE').indexOf(q);

      if (titleMatch || textIdx >= 0) {
        const snippet =
          textIdx >= 0
            ? (textIdx > 40 ? '…' : '') +
              text.slice(Math.max(0, textIdx - 40), Math.min(text.length, textIdx + q.length + 60)).replace(/\s+/g, ' ').trim() +
              (textIdx + q.length + 60 < text.length ? '…' : '')
            : sc.summary || 'Szene';
        hits.push({
          kind: 'scene',
          id: sc.id,
          sceneId: sc.id,
          chapterTitle: ch.title,
          title: sc.title,
          snippet
        });
      }

      if (doc) {
        for (const note of doc.stickyNotes) {
          const combined = `${note.title} ${note.text}`;
          const nIdx = combined.toLocaleLowerCase('de-DE').indexOf(q);
          if (nIdx >= 0) {
            hits.push({
              kind: 'note',
              id: note.id,
              sceneId: sc.id,
              chapterTitle: ch.title,
              title: note.title || 'Notizzettel',
              subtitle: `Klemmbrett · ${sc.title}`,
              snippet: combined.slice(Math.max(0, nIdx - 30), Math.min(combined.length, nIdx + q.length + 60)).replace(/\s+/g, ' ').trim()
            });
          }
        }
      }
    }
  }

  for (const ent of db.entities) {
    const haystack = [
      ent.name,
      ...ent.aliases,
      ent.shortDescription,
      ent.notes,
      ...Object.values(ent.fields)
    ].join(' ');
    const idx = haystack.toLocaleLowerCase('de-DE').indexOf(q);
    if (idx >= 0) {
      hits.push({
        kind: 'entity',
        id: ent.id,
        title: ent.name,
        subtitle: ent.aliases.length > 0 ? ent.aliases.join(', ') : ent.shortDescription,
        snippet: haystack.slice(Math.max(0, idx - 30), Math.min(haystack.length, idx + q.length + 60)).replace(/\s+/g, ' ').trim(),
        entityType: ent.type
      });
    }
  }

  return hits.slice(0, 60);
}
