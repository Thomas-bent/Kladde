import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { saveSettings, setSettingsFilePathForTests } from '../services/settingsService.js';
import { waitForPendingAutoSnapshots } from '../services/snapshotService.js';

describe('Kladde Backend API Integration Tests', () => {
  let tmpDir: string;
  let projectsDir: string;
  const app = createApp();

  beforeAll(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'papyrus-test-'));
    projectsDir = path.join(tmpDir, 'projects');
    setSettingsFilePathForTests(path.join(tmpDir, 'app-settings.json'));
    await saveSettings({ projectsRootDir: projectsDir, autoBackupIntervalMinutes: 0 });
  });

  afterAll(async () => {
    setSettingsFilePathForTests(null);
    await waitForPendingAutoSnapshots();
    await fs.rm(tmpDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  });

  it('reports healthy status', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('seeds demo project, supports CRUD, search, snapshots + pre-restore, and DOCX/MD export', async () => {
    // 1. Seed demo project
    const demoRes = await request(app).post('/api/projects/demo');
    expect(demoRes.status).toBe(201);
    const projectId = demoRes.body.id as string;
    expect(demoRes.body.title).toContain('Nebelhafen');

    // 2. List projects
    const listRes = await request(app).get('/api/projects');
    expect(listRes.status).toBe(200);
    expect(listRes.body.some((p: { id: string }) => p.id === projectId)).toBe(true);

    // 3. Load and save scene (atomic update)
    const sceneRes = await request(app).get(`/api/projects/${projectId}/scenes/scn_001`);
    expect(sceneRes.status).toBe(200);
    const updatedDoc = {
      ...sceneRes.body,
      plainText: sceneRes.body.plainText + '\n\nEin neuer Absatz für den Integrationstest.',
      content: {
        type: 'doc',
        content: [
          ...(sceneRes.body.content.content ?? []),
          { type: 'paragraph', content: [{ type: 'text', text: 'Ein neuer Absatz für den Integrationstest.' }] }
        ]
      }
    };
    const saveRes = await request(app)
      .put(`/api/projects/${projectId}/scenes/scn_001`)
      .send(updatedDoc);
    expect(saveRes.status).toBe(200);
    expect(saveRes.body.scene.plainText).toContain('Integrationstest');

    // 4. Full-text search
    const searchRes = await request(app)
      .post(`/api/projects/${projectId}/search`)
      .send({ query: 'Integrationstest' });
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.hits.length).toBeGreaterThanOrEqual(1);

    // 5. Database & Timeline & Boards
    const dbRes = await request(app).get(`/api/projects/${projectId}/database`);
    expect(dbRes.status).toBe(200);
    expect(dbRes.body.entities.length).toBeGreaterThanOrEqual(8);

    const tlRes = await request(app).get(`/api/projects/${projectId}/timeline`);
    expect(tlRes.status).toBe(200);
    expect(tlRes.body.offscreenEvents.length).toBeGreaterThanOrEqual(2);

    const boardsRes = await request(app).get(`/api/projects/${projectId}/boards`);
    expect(boardsRes.status).toBe(200);
    expect(boardsRes.body.length).toBe(2);

    // 6. Snapshots & safe restore (creates pre-restore backup)
    const snapRes = await request(app)
      .post(`/api/projects/${projectId}/snapshots`)
      .send({ label: 'Vor Änderung' });
    expect(snapRes.status).toBe(201);
    const snapId = snapRes.body.id as string;

    const restoreRes = await request(app)
      .post(`/api/projects/${projectId}/snapshots/${snapId}/restore`)
      .send({});
    expect(restoreRes.status).toBe(200);
    expect(restoreRes.body.safetySnapshot.type).toBe('pre-restore');

    const snapsAfter = await request(app).get(`/api/projects/${projectId}/snapshots`);
    expect(snapsAfter.body.snapshots.some((s: { type: string }) => s.type === 'pre-restore')).toBe(true);

    // 7. DOCX export (book & normseite) — verify ZIP PK magic bytes
    const docxBook = await request(app)
      .post(`/api/projects/${projectId}/export/docx`)
      .send({ format: 'book', includeTitlePage: true, includeSceneTitles: false })
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(docxBook.status).toBe(200);
    expect(docxBook.body.length).toBeGreaterThan(2000);
    expect(docxBook.body[0]).toBe(0x50); // 'P'
    expect(docxBook.body[1]).toBe(0x4b); // 'K'

    const docxNorm = await request(app)
      .post(`/api/projects/${projectId}/export/docx`)
      .send({ format: 'normseite', includeTitlePage: true, includeSceneTitles: true })
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(docxNorm.status).toBe(200);
    expect(docxNorm.body[0]).toBe(0x50);
    expect(docxNorm.body[1]).toBe(0x4b);

    // 8. Markdown export
    const mdRes = await request(app)
      .post(`/api/projects/${projectId}/export/markdown`)
      .send({ includeFrontmatter: true, includeSceneTitles: true });
    expect(mdRes.status).toBe(200);
    expect(mdRes.text).toContain('title: "Schatten über dem Nebelhafen"');
    expect(mdRes.text).toContain('# Kapitel 1:');

    // 9. Import preview & commit as new project
    const mdImport = '# Importiertes Buch\n# Kapitel 1\n## Auftakt\nEs regnete in Strömen.';
    const prevRes = await request(app)
      .post('/api/projects/import/preview')
      .send({ text: mdImport, filename: 'test.md' });
    expect(prevRes.status).toBe(200);
    expect(prevRes.body.totalScenes).toBe(1);

    const commitRes = await request(app)
      .post('/api/projects/import/commit')
      .send({ mode: 'new', text: mdImport, filename: 'test.md', title: 'Testimport' });
    expect(commitRes.status).toBe(201);
    expect(commitRes.body.project.title).toBe('Testimport');

    // 10. LanguageTool disabled guard
    const ltRes = await request(app)
      .post('/api/languagetool/check')
      .send({ text: 'Das ist ein Test.' });
    expect(ltRes.status).toBe(403);
    expect(ltRes.body.error).toContain('deaktiviert');
  });

  it('rejects path traversal IDs cleanly', async () => {
    const res = await request(app).get('/api/projects/bad..id');
    expect(res.status).toBe(400);
  });
});
