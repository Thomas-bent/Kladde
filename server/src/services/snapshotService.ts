import fs from 'node:fs/promises';
import path from 'node:path';
import type { SnapshotMeta } from '@kladde/shared';
import { loadSettings, writeFileAtomic } from './settingsService.js';
import { assertInsideDir, assertSafeId, ensureProjectSubdirs, getProject, getProjectDir } from './storageService.js';

const SNAPSHOT_FILES = ['project.json', 'database.json', 'timeline.json'];
const SNAPSHOT_DIRS = ['scenes', 'boards'];

async function pathExists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

export async function listSnapshots(projectId: string): Promise<SnapshotMeta[]> {
  const dir = await getProjectDir(projectId);
  const snapsDir = path.join(dir, 'snapshots');
  if (!(await pathExists(snapsDir))) return [];

  const entries = await fs.readdir(snapsDir, { withFileTypes: true });
  const metas: SnapshotMeta[] = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const metaPath = path.join(snapsDir, entry.name, 'meta.json');
    if (!(await pathExists(metaPath))) continue;
    try {
      const raw = await fs.readFile(metaPath, 'utf-8');
      metas.push(JSON.parse(raw) as SnapshotMeta);
    } catch {
      // skip invalid
    }
  }

  metas.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return metas;
}

export async function createSnapshot(
  projectId: string,
  label: string,
  type: 'auto' | 'manual' | 'pre-restore' = 'manual'
): Promise<SnapshotMeta> {
  const dir = await getProjectDir(projectId);
  const meta = await getProject(projectId);

  const now = new Date();
  const stamp = now.toISOString().replace(/[:.]/g, '-');
  const id = `${stamp}_${type}`;
  const snapDir = assertInsideDir(dir, path.join(dir, 'snapshots', id));
  await fs.mkdir(snapDir, { recursive: true });

  for (const file of SNAPSHOT_FILES) {
    const src = path.join(dir, file);
    if (await pathExists(src)) {
      await fs.copyFile(src, path.join(snapDir, file));
    }
  }

  for (const sub of SNAPSHOT_DIRS) {
    const src = path.join(dir, sub);
    if (await pathExists(src)) {
      await fs.cp(src, path.join(snapDir, sub), { recursive: true });
    }
  }

  let totalWords = 0;
  let sceneCount = 0;
  for (const ch of meta.chapters) {
    for (const sc of ch.scenes) {
      totalWords += sc.wordCount;
      sceneCount += 1;
    }
  }

  const snapMeta: SnapshotMeta = {
    id,
    label: label.trim() || (type === 'auto' ? 'Automatisches Backup' : type === 'pre-restore' ? 'Sicherung vor Wiederherstellung' : 'Manueller Snapshot'),
    type,
    createdAt: now.toISOString(),
    totalWords,
    sceneCount
  };

  await writeFileAtomic(path.join(snapDir, 'meta.json'), JSON.stringify(snapMeta, null, 2));

  if (type === 'auto') {
    await pruneAutoSnapshots(projectId);
  }

  return snapMeta;
}

async function pruneAutoSnapshots(projectId: string): Promise<void> {
  const settings = await loadSettings();
  const all = await listSnapshots(projectId);
  const autos = all.filter((s) => s.type === 'auto');
  if (autos.length <= settings.maxSnapshots) return;

  const toDelete = autos.slice(settings.maxSnapshots);
  for (const snap of toDelete) {
    await deleteSnapshot(projectId, snap.id);
  }
}

export async function maybeCreateAutoSnapshot(projectId: string): Promise<void> {
  const settings = await loadSettings();
  if (settings.autoBackupIntervalMinutes <= 0) return;

  const snaps = await listSnapshots(projectId);
  const latest = snaps[0];
  if (latest) {
    const elapsedMs = Date.now() - new Date(latest.createdAt).getTime();
    if (elapsedMs < settings.autoBackupIntervalMinutes * 60_000) {
      return;
    }
  }

  await createSnapshot(projectId, 'Automatisches Backup', 'auto');
}

/** Auto-snapshot promises currently running in the background (all projects). */
const pendingAutoSnapshots = new Set<Promise<void>>();
/** Per-project in-flight lock so at most one auto-snapshot runs per project at a time. */
const inFlightAutoSnapshots = new Map<string, Promise<void>>();

/**
 * Fire-and-forget auto-snapshot. Never rejects, never runs twice concurrently for the same
 * project, and is tracked so callers (e.g. tests, shutdown) can await completion via
 * `waitForPendingAutoSnapshots()`.
 */
export function scheduleAutoSnapshot(projectId: string): void {
  if (inFlightAutoSnapshots.has(projectId)) return;

  const task: Promise<void> = maybeCreateAutoSnapshot(projectId)
    .catch(() => {
      // Background auto-backup failures must never affect the request that triggered them.
    })
    .finally(() => {
      pendingAutoSnapshots.delete(task);
      if (inFlightAutoSnapshots.get(projectId) === task) {
        inFlightAutoSnapshots.delete(projectId);
      }
    });

  inFlightAutoSnapshots.set(projectId, task);
  pendingAutoSnapshots.add(task);
}

/** Resolves once every currently scheduled background auto-snapshot has settled. */
export async function waitForPendingAutoSnapshots(): Promise<void> {
  await Promise.allSettled(Array.from(pendingAutoSnapshots));
}

export async function restoreSnapshot(projectId: string, snapshotId: string): Promise<SnapshotMeta> {
  assertSafeId(snapshotId, 'Snapshot-ID');
  const dir = await getProjectDir(projectId);
  const snapDir = assertInsideDir(dir, path.join(dir, 'snapshots', snapshotId));
  if (!(await pathExists(snapDir))) {
    throw Object.assign(new Error(`Snapshot nicht gefunden: ${snapshotId}`), { status: 404 });
  }

  // Always create a safety backup before overwriting current project data
  const safety = await createSnapshot(projectId, `Vor Wiederherstellung von ${snapshotId}`, 'pre-restore');

  for (const file of SNAPSHOT_FILES) {
    const src = path.join(snapDir, file);
    if (await pathExists(src)) {
      await fs.copyFile(src, path.join(dir, file));
    }
  }

  for (const sub of SNAPSHOT_DIRS) {
    const src = path.join(snapDir, sub);
    const dst = path.join(dir, sub);
    if (await pathExists(src)) {
      await fs.rm(dst, { recursive: true, force: true });
      await fs.cp(src, dst, { recursive: true });
    }
  }

  await ensureProjectSubdirs(dir);
  return safety;
}

export async function deleteSnapshot(projectId: string, snapshotId: string): Promise<void> {
  assertSafeId(snapshotId, 'Snapshot-ID');
  const dir = await getProjectDir(projectId);
  const snapDir = assertInsideDir(dir, path.join(dir, 'snapshots', snapshotId));
  if (await pathExists(snapDir)) {
    await fs.rm(snapDir, { recursive: true, force: true });
  }
}
