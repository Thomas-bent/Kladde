import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { saveSettings, setSettingsFilePathForTests } from '../services/settingsService.js';
import { waitForPendingAutoSnapshots } from '../services/snapshotService.js';

// 1x1 transparent PNG
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
);

function parseBinary(res: NodeJS.ReadableStream, cb: (err: Error | null, body: Buffer) => void) {
  const chunks: Buffer[] = [];
  res.on('data', (chunk: Buffer) => chunks.push(chunk));
  res.on('end', () => cb(null, Buffer.concat(chunks)));
}

describe('Project Archive (.kladde.zip) API', () => {
  let tmpDir: string;
  let projectsDir: string;
  const app = createApp();

  beforeAll(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'kladde-archive-test-'));
    projectsDir = path.join(tmpDir, 'projects');
    setSettingsFilePathForTests(path.join(tmpDir, 'app-settings.json'));
    await saveSettings({ projectsRootDir: projectsDir, autoBackupIntervalMinutes: 0 });
  });

  afterAll(async () => {
    setSettingsFilePathForTests(null);
    await waitForPendingAutoSnapshots();
    await fs.rm(tmpDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  });

  it('performs full round-trip export and import including assets while excluding snapshots', async () => {
    // 1. Seed demo project
    const demoRes = await request(app).post('/api/projects/demo');
    expect(demoRes.status).toBe(201);
    const srcId = demoRes.body.id as string;
    const srcProject = demoRes.body;

    // 2. Capture source data before export
    const srcDb = (await request(app).get(`/api/projects/${srcId}/database`)).body;
    const srcTl = (await request(app).get(`/api/projects/${srcId}/timeline`)).body;
    const srcBoards = (await request(app).get(`/api/projects/${srcId}/boards`)).body;
    expect(srcBoards.length).toBe(2);

    // Count sticky notes across all scenes
    const allSceneIds: string[] = srcProject.chapters.flatMap((ch: { scenes: Array<{ id: string }> }) =>
      ch.scenes.map((sc) => sc.id)
    );
    const srcStickyCounts: Record<string, number> = {};
    for (const sceneId of allSceneIds) {
      const scRes = await request(app).get(`/api/projects/${srcId}/scenes/${sceneId}`);
      expect(scRes.status).toBe(200);
      srcStickyCounts[sceneId] = (scRes.body.stickyNotes ?? []).length;
    }

    // 3. Create a snapshot (must NOT be included in ZIP)
    const snapRes = await request(app)
      .post(`/api/projects/${srcId}/snapshots`)
      .send({ label: 'Sollte nicht im ZIP sein' });
    expect(snapRes.status).toBe(201);

    // 4. Upload a tiny PNG asset
    const assetUpload = await request(app)
      .post(`/api/projects/${srcId}/assets`)
      .attach('file', TINY_PNG, { filename: 'cover.png', contentType: 'image/png' });
    expect(assetUpload.status).toBe(201);
    const assetFilename = assetUpload.body.filename as string;

    // 5. Export archive ZIP
    const exportRes = await request(app)
      .get(`/api/projects/${srcId}/archive/zip`)
      .buffer(true)
      .parse(parseBinary);
    expect(exportRes.status).toBe(200);
    expect(exportRes.headers['content-type']).toContain('application/zip');
    expect(exportRes.headers['content-disposition']).toContain('.kladde.zip"');
    const zipBuffer = exportRes.body as Buffer;
    expect(zipBuffer.length).toBeGreaterThan(200);
    expect(zipBuffer[0]).toBe(0x50); // 'P'
    expect(zipBuffer[1]).toBe(0x4b); // 'K'

    // Inspect ZIP contents directly
    const exportedZip = await JSZip.loadAsync(zipBuffer);
    const entryNames = Object.keys(exportedZip.files);
    expect(entryNames).toContain('kladde-archive.json');
    expect(entryNames).toContain('project.json');
    expect(entryNames).toContain('database.json');
    expect(entryNames).toContain('timeline.json');
    expect(entryNames).toContain(`assets/${assetFilename}`);
    expect(entryNames.some((n) => n.startsWith('snapshots/'))).toBe(false);

    const manifest = JSON.parse(await exportedZip.file('kladde-archive.json')!.async('text'));
    expect(manifest.formatVersion).toBe(1);
    expect(manifest.app).toBe('kladde');
    expect(manifest.sourceId).toBe(srcId);

    // 6. Import archive ZIP with custom title
    const customTitle = 'Nebelhafen Importiert';
    const importRes = await request(app)
      .post('/api/projects/import/zip')
      .field('title', customTitle)
      .attach('file', zipBuffer, { filename: 'backup.kladde.zip', contentType: 'application/zip' });
    expect(importRes.status).toBe(201);
    const importedProject = importRes.body.project;
    expect(importedProject.title).toBe(customTitle);
    expect(importedProject.id).not.toBe(srcId);
    const dstId = importedProject.id as string;

    // 7. Verify chapters & scenes & sticky notes
    expect(importedProject.chapters.length).toBe(srcProject.chapters.length);
    const dstSceneIds: string[] = importedProject.chapters.flatMap((ch: { scenes: Array<{ id: string }> }) =>
      ch.scenes.map((sc) => sc.id)
    );
    expect(dstSceneIds).toEqual(allSceneIds);
    for (const sceneId of dstSceneIds) {
      const scRes = await request(app).get(`/api/projects/${dstId}/scenes/${sceneId}`);
      expect(scRes.status).toBe(200);
      expect((scRes.body.stickyNotes ?? []).length).toBe(srcStickyCounts[sceneId]);
    }

    // 8. Verify database entities & relationships
    const dstDb = (await request(app).get(`/api/projects/${dstId}/database`)).body;
    expect(dstDb.entities.length).toBe(srcDb.entities.length);
    expect(dstDb.relationships.length).toBe(srcDb.relationships.length);

    // 9. Verify timeline events
    const dstTl = (await request(app).get(`/api/projects/${dstId}/timeline`)).body;
    expect(dstTl.offscreenEvents.length).toBe(srcTl.offscreenEvents.length);

    // 10. Verify 2 boards
    const dstBoards = (await request(app).get(`/api/projects/${dstId}/boards`)).body;
    expect(dstBoards.length).toBe(2);

    // 11. Verify uploaded PNG asset round-tripped byte-for-byte
    const dstAssetsList = (await request(app).get(`/api/projects/${dstId}/assets`)).body;
    expect(dstAssetsList.assets).toContain(assetFilename);
    const dstAssetRes = await request(app)
      .get(`/api/projects/${dstId}/assets/${assetFilename}`)
      .buffer(true)
      .parse(parseBinary);
    expect(dstAssetRes.status).toBe(200);
    expect(Buffer.compare(dstAssetRes.body as Buffer, TINY_PNG)).toBe(0);
  });

  it('rejects ZIP archives containing path traversal entries (../evil.txt)', async () => {
    const zip = new JSZip();
    zip.file('project.json', JSON.stringify({ id: 'x', title: 'Evil' }));
    zip.file('../evil.txt', 'pwned');
    const maliciousBuffer = await zip.generateAsync({ type: 'nodebuffer' });

    const res = await request(app)
      .post('/api/projects/import/zip')
      .attach('file', maliciousBuffer, { filename: 'evil.zip', contentType: 'application/zip' });
    expect(res.status).toBe(400);
    expect(res.body.error).toBeTruthy();
  });

  it('rejects ZIP archives with disallowed file types or folders', async () => {
    const zip = new JSZip();
    zip.file('assets/malware.exe', Buffer.from('MZ'));
    const badAssetZip = await zip.generateAsync({ type: 'nodebuffer' });

    const res1 = await request(app)
      .post('/api/projects/import/zip')
      .attach('file', badAssetZip, { filename: 'bad.zip', contentType: 'application/zip' });
    expect(res1.status).toBe(400);

    const zip2 = new JSZip();
    zip2.file('snapshots/old.json', '{}');
    const badDirZip = await zip2.generateAsync({ type: 'nodebuffer' });

    const res2 = await request(app)
      .post('/api/projects/import/zip')
      .attach('file', badDirZip, { filename: 'snap.zip', contentType: 'application/zip' });
    expect(res2.status).toBe(400);
  });

  it('rejects corrupt non-ZIP buffers and missing uploads with 400', async () => {
    const corruptBuffer = Buffer.from('definitely not a zip archive at all');
    const resCorrupt = await request(app)
      .post('/api/projects/import/zip')
      .attach('file', corruptBuffer, { filename: 'corrupt.zip', contentType: 'application/zip' });
    expect(resCorrupt.status).toBe(400);

    const resEmpty = await request(app).post('/api/projects/import/zip');
    expect(resEmpty.status).toBe(400);
  });

  it('returns 400 when project.json fails validation and leaves no partial folder', async () => {
    const beforeEntries = await fs.readdir(projectsDir);

    const zip = new JSZip();
    zip.file('project.json', JSON.stringify({ title: 'Missing required fields' }));
    const invalidZip = await zip.generateAsync({ type: 'nodebuffer' });

    const res = await request(app)
      .post('/api/projects/import/zip')
      .attach('file', invalidZip, { filename: 'invalid.zip', contentType: 'application/zip' });
    expect(res.status).toBe(400);

    const afterEntries = await fs.readdir(projectsDir);
    expect(afterEntries).toEqual(beforeEntries);
  });

  it('returns 404 when exporting an unknown project and 400 for invalid project IDs', async () => {
    const notFoundRes = await request(app).get('/api/projects/nonexistent-book/archive/zip');
    expect(notFoundRes.status).toBe(404);

    const invalidIdRes = await request(app).get('/api/projects/bad..id/archive/zip');
    expect(invalidIdRes.status).toBe(400);
  });
});
