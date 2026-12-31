import fs from 'node:fs/promises';
import path from 'node:path';
import JSZip from 'jszip';
import { z } from 'zod';
import {
  pinboardSchema,
  projectDatabaseSchema,
  projectMetaSchema,
  sceneDocumentSchema,
  slugify,
  timelineDataSchema,
  type Pinboard,
  type ProjectDatabase,
  type ProjectMeta,
  type SceneDocument,
  type TimelineData
} from '@kladde/shared';
import { writeFileAtomic } from './settingsService.js';
import {
  assertInsideDir,
  ensureProjectSubdirs,
  generateUniqueProjectId,
  getProject,
  getProjectDir
} from './storageService.js';

export const ARCHIVE_FORMAT_VERSION = 1;
export const MAX_ARCHIVE_UNCOMPRESSED_BYTES = 50 * 1024 * 1024; // 50 MB
export const MAX_ARCHIVE_FILES = 2000;

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const SAFE_ASSET_NAME_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9._-]*\.(png|jpe?g|webp|gif)$/i;
const ALLOWED_TOP_LEVEL_FILES = new Set([
  'kladde-archive.json',
  'project.json',
  'database.json',
  'timeline.json'
]);
const ALLOWED_DIRS = new Set(['scenes/', 'boards/', 'assets/']);

const archiveManifestSchema = z.object({
  formatVersion: z.number().int().positive(),
  app: z.literal('kladde'),
  exportedAt: z.string().optional(),
  sourceId: z.string().optional(),
  title: z.string().optional()
});

interface ClassifiedEntry {
  kind: 'manifest' | 'project' | 'database' | 'timeline' | 'scene' | 'board' | 'asset';
  name: string;
  id?: string;
}

function httpError(status: number, message: string): Error & { status: number } {
  return Object.assign(new Error(message), { status });
}

async function pathExists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

function parseJsonSafe(buffer: Buffer, entryName: string): unknown {
  try {
    return JSON.parse(buffer.toString('utf-8'));
  } catch {
    throw httpError(400, `Ungültige JSON-Datei im Archiv: ${entryName}`);
  }
}

function validateAndClassifyEntry(rawName: string, isDir: boolean): ClassifiedEntry | null {
  if (!rawName || rawName.includes('\0')) {
    throw httpError(400, 'Ungültiger Dateiname im Archiv.');
  }
  if (rawName.includes('\\')) {
    throw httpError(400, `Backslashes im Archivpfad sind nicht erlaubt: ${rawName}`);
  }
  if (rawName.startsWith('/') || /^[a-zA-Z]:/.test(rawName)) {
    throw httpError(400, `Absolute Pfade im Archiv sind nicht erlaubt: ${rawName}`);
  }

  const segments = rawName.split('/');
  if (segments.some((seg) => seg === '..' || seg === '.')) {
    throw httpError(400, `Pfad-Traversal im Archiv ist nicht erlaubt: ${rawName}`);
  }

  if (isDir) {
    if (!ALLOWED_DIRS.has(rawName)) {
      throw httpError(400, `Unerlaubter Ordner im Archiv: ${rawName}`);
    }
    return null;
  }

  if (ALLOWED_TOP_LEVEL_FILES.has(rawName)) {
    if (rawName === 'kladde-archive.json') return { kind: 'manifest', name: rawName };
    if (rawName === 'project.json') return { kind: 'project', name: rawName };
    if (rawName === 'database.json') return { kind: 'database', name: rawName };
    return { kind: 'timeline', name: rawName };
  }

  if (segments.length !== 2) {
    throw httpError(400, `Unerlaubter Dateipfad im Archiv: ${rawName}`);
  }

  const [folder, filename] = segments;

  if (folder === 'scenes') {
    if (!filename.endsWith('.json')) {
      throw httpError(400, `Unerlaubte Szenendatei im Archiv: ${rawName}`);
    }
    const id = filename.slice(0, -5);
    if (!SAFE_ID_REGEX.test(id)) {
      throw httpError(400, `Ungültige Szenen-ID im Archiv: ${rawName}`);
    }
    return { kind: 'scene', name: rawName, id };
  }

  if (folder === 'boards') {
    if (!filename.endsWith('.json')) {
      throw httpError(400, `Unerlaubte Board-Datei im Archiv: ${rawName}`);
    }
    const id = filename.slice(0, -5);
    if (!SAFE_ID_REGEX.test(id)) {
      throw httpError(400, `Ungültige Board-ID im Archiv: ${rawName}`);
    }
    return { kind: 'board', name: rawName, id };
  }

  if (folder === 'assets') {
    if (!filename || filename.includes('..') || !SAFE_ASSET_NAME_REGEX.test(filename)) {
      throw httpError(400, `Unerlaubte Bilddatei im Archiv: ${rawName}`);
    }
    return { kind: 'asset', name: rawName, id: filename };
  }

  throw httpError(400, `Unerlaubter Dateieintrag im Archiv: ${rawName}`);
}

function readZipEntryWithLimit(
  entry: JSZip.JSZipObject,
  entryName: string,
  remainingBytes: number
): Promise<Buffer> {
  const reportedSize = (entry as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize;
  if (typeof reportedSize === 'number' && reportedSize > remainingBytes) {
    return Promise.reject(
      httpError(400, `Archiv überschreitet die maximale unkomprimierte Größe von 50 MB (${entryName}).`)
    );
  }

  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let readBytes = 0;
    let settled = false;

    const stream = entry.nodeStream('nodebuffer');
    stream.on('data', (chunk: Buffer) => {
      if (settled) return;
      readBytes += chunk.length;
      if (readBytes > remainingBytes) {
        settled = true;
        const destroyable = stream as NodeJS.ReadableStream & { destroy?: () => void };
        destroyable.destroy?.();
        reject(
          httpError(400, 'Archiv überschreitet die maximale unkomprimierte Größe von 50 MB.')
        );
        return;
      }
      chunks.push(chunk);
    });
    stream.on('error', () => {
      if (settled) return;
      settled = true;
      reject(httpError(400, `Archiv-Eintrag konnte nicht gelesen werden: ${entryName}`));
    });
    stream.on('end', () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks));
    });
  });
}

function formatZodError(label: string, err: z.ZodError): string {
  const first = err.issues[0];
  if (!first) return `Ungültige Daten in ${label}.`;
  return `Ungültige Daten in ${label} (${first.path.join('.') || 'root'}: ${first.message}).`;
}

export async function exportProjectZipBuffer(
  projectId: string
): Promise<{ filename: string; buffer: Buffer }> {
  const project = await getProject(projectId);
  const projectDir = await getProjectDir(projectId);

  const zip = new JSZip();
  const manifest = {
    formatVersion: ARCHIVE_FORMAT_VERSION,
    app: 'kladde' as const,
    exportedAt: new Date().toISOString(),
    sourceId: project.id,
    title: project.title
  };
  zip.file('kladde-archive.json', JSON.stringify(manifest, null, 2));

  const projectJsonPath = assertInsideDir(projectDir, path.join(projectDir, 'project.json'));
  zip.file('project.json', await fs.readFile(projectJsonPath));

  for (const optionalFile of ['database.json', 'timeline.json']) {
    const filePath = assertInsideDir(projectDir, path.join(projectDir, optionalFile));
    if (await pathExists(filePath)) {
      zip.file(optionalFile, await fs.readFile(filePath));
    }
  }

  // Pack scenes/*.json
  const scenesDir = path.join(projectDir, 'scenes');
  if (await pathExists(scenesDir)) {
    const sceneEntries = await fs.readdir(scenesDir, { withFileTypes: true });
    for (const entry of sceneEntries) {
      if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
      const id = entry.name.slice(0, -5);
      if (!SAFE_ID_REGEX.test(id)) continue;
      const fullPath = assertInsideDir(scenesDir, path.join(scenesDir, entry.name));
      zip.file(`scenes/${entry.name}`, await fs.readFile(fullPath));
    }
  }

  // Pack boards/*.json
  const boardsDir = path.join(projectDir, 'boards');
  if (await pathExists(boardsDir)) {
    const boardEntries = await fs.readdir(boardsDir, { withFileTypes: true });
    for (const entry of boardEntries) {
      if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
      const id = entry.name.slice(0, -5);
      if (!SAFE_ID_REGEX.test(id)) continue;
      const fullPath = assertInsideDir(boardsDir, path.join(boardsDir, entry.name));
      zip.file(`boards/${entry.name}`, await fs.readFile(fullPath));
    }
  }

  // Pack assets/* (excluding snapshots/ which is never read)
  const assetsDir = path.join(projectDir, 'assets');
  if (await pathExists(assetsDir)) {
    const assetEntries = await fs.readdir(assetsDir, { withFileTypes: true });
    for (const entry of assetEntries) {
      if (!entry.isFile()) continue;
      if (entry.name.includes('..') || !SAFE_ASSET_NAME_REGEX.test(entry.name)) continue;
      const fullPath = assertInsideDir(assetsDir, path.join(assetsDir, entry.name));
      zip.file(`assets/${entry.name}`, await fs.readFile(fullPath));
    }
  }

  const buffer = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 }
  });

  const filename = `${slugify(project.title)}.kladde.zip`;
  return { filename, buffer };
}

export async function importProjectZipBuffer(
  buffer: Buffer,
  titleOverride?: string
): Promise<ProjectMeta> {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw httpError(400, 'Die hochgeladene Datei ist leer.');
  }

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch {
    throw httpError(400, 'Die Datei ist kein gültiges ZIP-Archiv.');
  }

  const entries = Object.entries(zip.files);
  const classifiedFiles: Array<{ entry: JSZip.JSZipObject; meta: ClassifiedEntry }> = [];

  for (const [rawName, entry] of entries) {
    const meta = validateAndClassifyEntry(rawName, entry.dir);
    if (!meta) continue;
    classifiedFiles.push({ entry, meta });
    if (classifiedFiles.length > MAX_ARCHIVE_FILES) {
      throw httpError(400, `Archiv enthält zu viele Dateien (maximal ${MAX_ARCHIVE_FILES}).`);
    }
  }

  let totalBytes = 0;
  let manifestBuf: Buffer | null = null;
  let projectBuf: Buffer | null = null;
  let databaseBuf: Buffer | null = null;
  let timelineBuf: Buffer | null = null;
  const sceneBufs = new Map<string, Buffer>();
  const boardBufs = new Map<string, Buffer>();
  const assetBufs = new Map<string, Buffer>();

  for (const { entry, meta } of classifiedFiles) {
    const remaining = MAX_ARCHIVE_UNCOMPRESSED_BYTES - totalBytes;
    const data = await readZipEntryWithLimit(entry, meta.name, remaining);
    totalBytes += data.length;

    switch (meta.kind) {
      case 'manifest':
        manifestBuf = data;
        break;
      case 'project':
        projectBuf = data;
        break;
      case 'database':
        databaseBuf = data;
        break;
      case 'timeline':
        timelineBuf = data;
        break;
      case 'scene':
        sceneBufs.set(meta.id!, data);
        break;
      case 'board':
        boardBufs.set(meta.id!, data);
        break;
      case 'asset':
        assetBufs.set(meta.id!, data);
        break;
    }
  }

  if (!projectBuf) {
    throw httpError(400, 'Im Archiv fehlt die Datei project.json.');
  }

  if (manifestBuf) {
    const manifestResult = archiveManifestSchema.safeParse(
      parseJsonSafe(manifestBuf, 'kladde-archive.json')
    );
    if (!manifestResult.success) {
      throw httpError(400, formatZodError('kladde-archive.json', manifestResult.error));
    }
    if (manifestResult.data.formatVersion > ARCHIVE_FORMAT_VERSION) {
      throw httpError(
        400,
        `Nicht unterstützte Archiv-Version: ${manifestResult.data.formatVersion}.`
      );
    }
  }

  const projectResult = projectMetaSchema.safeParse(parseJsonSafe(projectBuf, 'project.json'));
  if (!projectResult.success) {
    throw httpError(400, formatZodError('project.json', projectResult.error));
  }
  const parsedProject = projectResult.data;

  let parsedDatabase: ProjectDatabase = { entities: [], relationships: [] };
  if (databaseBuf) {
    const dbResult = projectDatabaseSchema.safeParse(parseJsonSafe(databaseBuf, 'database.json'));
    if (!dbResult.success) {
      throw httpError(400, formatZodError('database.json', dbResult.error));
    }
    parsedDatabase = dbResult.data;
  }

  let parsedTimeline: TimelineData = { mode: 'order', offscreenEvents: [] };
  if (timelineBuf) {
    const tlResult = timelineDataSchema.safeParse(parseJsonSafe(timelineBuf, 'timeline.json'));
    if (!tlResult.success) {
      throw httpError(400, formatZodError('timeline.json', tlResult.error));
    }
    parsedTimeline = tlResult.data;
  }

  const parsedScenes = new Map<string, SceneDocument>();
  for (const [sceneId, buf] of sceneBufs.entries()) {
    const scResult = sceneDocumentSchema.safeParse(parseJsonSafe(buf, `scenes/${sceneId}.json`));
    if (!scResult.success) {
      throw httpError(400, formatZodError(`scenes/${sceneId}.json`, scResult.error));
    }
    if (scResult.data.id !== sceneId) {
      throw httpError(400, `Szenen-ID in scenes/${sceneId}.json stimmt nicht mit dem Dateinamen überein.`);
    }
    parsedScenes.set(sceneId, scResult.data);
  }

  const parsedBoards = new Map<string, Pinboard>();
  for (const [boardId, buf] of boardBufs.entries()) {
    const brdResult = pinboardSchema.safeParse(parseJsonSafe(buf, `boards/${boardId}.json`));
    if (!brdResult.success) {
      throw httpError(400, formatZodError(`boards/${boardId}.json`, brdResult.error));
    }
    if (brdResult.data.id !== boardId) {
      throw httpError(400, `Board-ID in boards/${boardId}.json stimmt nicht mit dem Dateinamen überein.`);
    }
    parsedBoards.set(boardId, brdResult.data);
  }

  const trimmedOverride = titleOverride?.trim();
  const finalTitle = trimmedOverride || parsedProject.title;
  const newId = await generateUniqueProjectId(finalTitle);
  const projectDir = await getProjectDir(newId);

  let dirCreated = false;
  try {
    await ensureProjectSubdirs(projectDir);
    dirCreated = true;

    const now = new Date().toISOString();
    const importedProject: ProjectMeta = {
      ...parsedProject,
      id: newId,
      title: finalTitle,
      updatedAt: now
    };

    await writeFileAtomic(
      assertInsideDir(projectDir, path.join(projectDir, 'project.json')),
      JSON.stringify(importedProject, null, 2)
    );
    await writeFileAtomic(
      assertInsideDir(projectDir, path.join(projectDir, 'database.json')),
      JSON.stringify(parsedDatabase, null, 2)
    );
    await writeFileAtomic(
      assertInsideDir(projectDir, path.join(projectDir, 'timeline.json')),
      JSON.stringify(parsedTimeline, null, 2)
    );

    for (const [sceneId, sceneDoc] of parsedScenes.entries()) {
      const target = assertInsideDir(projectDir, path.join(projectDir, 'scenes', `${sceneId}.json`));
      await writeFileAtomic(target, JSON.stringify(sceneDoc, null, 2));
    }

    for (const [boardId, board] of parsedBoards.entries()) {
      const target = assertInsideDir(projectDir, path.join(projectDir, 'boards', `${boardId}.json`));
      await writeFileAtomic(target, JSON.stringify(board, null, 2));
    }

    for (const [assetName, assetBuffer] of assetBufs.entries()) {
      const target = assertInsideDir(projectDir, path.join(projectDir, 'assets', assetName));
      await writeFileAtomic(target, assetBuffer);
    }

    return importedProject;
  } catch (err) {
    if (dirCreated) {
      await fs.rm(projectDir, { recursive: true, force: true }).catch(() => {});
    }
    throw err;
  }
}
