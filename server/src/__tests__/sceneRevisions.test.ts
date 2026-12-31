import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { saveSettings, setSettingsFilePathForTests } from '../services/settingsService.js';
import { waitForPendingAutoSnapshots } from '../services/snapshotService.js';
import { MAX_SCENE_REVISIONS } from '../services/sceneRevisionService.js';

describe('Scene Revisions API (/api/projects/:id/scenes/:sceneId/revisions)', () => {
  let tmpDir: string;
  let projectsDir: string;
  const app = createApp();

  beforeAll(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'kladde-revisions-test-'));
    projectsDir = path.join(tmpDir, 'projects');
    setSettingsFilePathForTests(path.join(tmpDir, 'app-settings.json'));
    await saveSettings({ projectsRootDir: projectsDir, autoBackupIntervalMinutes: 0 });
  });

  afterAll(async () => {
    setSettingsFilePathForTests(null);
    await waitForPendingAutoSnapshots();
    await fs.rm(tmpDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  });

  async function createProjectWithScene() {
    const projRes = await request(app)
      .post('/api/projects')
      .send({ title: 'Revisions Testroman' });
    expect(projRes.status).toBe(201);
    const projectId = projRes.body.id as string;
    const sceneId = projRes.body.chapters[0].scenes[0].id as string;

    const initialScene = {
      id: sceneId,
      content: {
        type: 'doc',
        content: [
          { type: 'paragraph', content: [{ type: 'text', text: 'Erste Zeile.' }] },
          { type: 'paragraph', content: [{ type: 'text', text: 'Alte zweite Zeile.' }] }
        ]
      },
      plainText: 'Erste Zeile.\nAlte zweite Zeile.',
      stickyNotes: [
        {
          id: 'note_1',
          title: 'Idee',
          text: 'Wichtiger Hinweis',
          color: 'yellow',
          createdAt: new Date().toISOString()
        }
      ],
      comments: [
        {
          id: 'cmt_1',
          text: 'Stil prüfen',
          author: 'Autor',
          resolved: false,
          createdAt: new Date().toISOString()
        }
      ],
      updatedAt: new Date().toISOString()
    };

    const saveRes = await request(app)
      .put(`/api/projects/${projectId}/scenes/${sceneId}`)
      .send(initialScene);
    expect(saveRes.status).toBe(200);

    return { projectId, sceneId, initialScene };
  }

  it('creates revisions, computes exact diff & wordDelta, restores with safety revision, and deletes', async () => {
    const { projectId, sceneId, initialScene } = await createProjectWithScene();
    const baseUrl = `/api/projects/${projectId}/scenes/${sceneId}/revisions`;

    // Initially empty
    const emptyRes = await request(app).get(baseUrl);
    expect(emptyRes.status).toBe(200);
    expect(emptyRes.body.revisions).toEqual([]);

    // Create revision
    const createRes = await request(app).post(baseUrl).send({ label: 'Rohfassung A' });
    expect(createRes.status).toBe(201);
    const revId = createRes.body.id as string;
    expect(createRes.body.sceneId).toBe(sceneId);
    expect(createRes.body.label).toBe('Rohfassung A');
    expect(createRes.body.wordCount).toBe(5);
    expect(createRes.body.plainText).toBe(initialScene.plainText);

    // Stored atomically in revisions/<sceneId>.json
    const storedRaw = await fs.readFile(
      path.join(projectsDir, projectId, 'revisions', `${sceneId}.json`),
      'utf-8'
    );
    const stored = JSON.parse(storedRaw);
    expect(Array.isArray(stored.revisions)).toBe(true);
    expect(stored.revisions).toHaveLength(1);
    expect(stored.revisions[0].id).toBe(revId);

    // Modify scene text, sticky notes, and comments
    const modifiedText = 'Erste Zeile.\nNeue zweite Zeile hier.\nDritte Zeile.';
    const modifyRes = await request(app)
      .put(`/api/projects/${projectId}/scenes/${sceneId}`)
      .send({
        ...initialScene,
        plainText: modifiedText,
        content: {
          type: 'doc',
          content: [
            { type: 'paragraph', content: [{ type: 'text', text: 'Erste Zeile.' }] },
            { type: 'paragraph', content: [{ type: 'text', text: 'Neue zweite Zeile hier.' }] },
            { type: 'paragraph', content: [{ type: 'text', text: 'Dritte Zeile.' }] }
          ]
        },
        stickyNotes: [],
        comments: []
      });
    expect(modifyRes.status).toBe(200);

    // Diff revision against current scene
    const diffRes = await request(app).get(`${baseUrl}/${revId}/diff`);
    expect(diffRes.status).toBe(200);
    expect(diffRes.body.revision.id).toBe(revId);
    expect(diffRes.body.revision.label).toBe('Rohfassung A');
    expect(diffRes.body.currentWordCount).toBe(8);
    expect(diffRes.body.wordDelta).toBe(3);
    expect(diffRes.body.lines).toEqual([
      { type: 'context', text: 'Erste Zeile.' },
      { type: 'removed', text: 'Alte zweite Zeile.' },
      { type: 'added', text: 'Neue zweite Zeile hier.' },
      { type: 'added', text: 'Dritte Zeile.' }
    ]);

    // Restore revision -> creates safety revision and restores text, stickyNotes, comments
    const restoreRes = await request(app).post(`${baseUrl}/${revId}/restore`).send({});
    expect(restoreRes.status).toBe(200);
    expect(restoreRes.body.safetyRevision).toBeDefined();
    expect(restoreRes.body.safetyRevision.label).toContain('Vor Wiederherstellung');
    expect(restoreRes.body.safetyRevision.plainText).toBe(modifiedText);
    expect(restoreRes.body.scene.plainText).toBe(initialScene.plainText);
    expect(restoreRes.body.scene.stickyNotes).toHaveLength(1);
    expect(restoreRes.body.scene.comments).toHaveLength(1);
    expect(restoreRes.body.project.chapters[0].scenes[0].wordCount).toBe(5);

    // Verify persisted scene file matches restored state
    const sceneAfterRes = await request(app).get(`/api/projects/${projectId}/scenes/${sceneId}`);
    expect(sceneAfterRes.status).toBe(200);
    expect(sceneAfterRes.body.plainText).toBe(initialScene.plainText);
    expect(sceneAfterRes.body.stickyNotes[0].title).toBe('Idee');

    // List now contains safety revision first (newest) and original revision
    const listAfterRestore = await request(app).get(baseUrl);
    expect(listAfterRestore.status).toBe(200);
    expect(listAfterRestore.body.revisions).toHaveLength(2);
    expect(listAfterRestore.body.revisions[0].id).toBe(restoreRes.body.safetyRevision.id);

    // Delete original revision
    const delRes = await request(app).delete(`${baseUrl}/${revId}`);
    expect(delRes.status).toBe(204);

    const listAfterDelete = await request(app).get(baseUrl);
    expect(listAfterDelete.status).toBe(200);
    expect(listAfterDelete.body.revisions).toHaveLength(1);
    expect(listAfterDelete.body.revisions[0].id).toBe(restoreRes.body.safetyRevision.id);
  });

  it('caps stored revisions per scene at MAX_SCENE_REVISIONS (25)', async () => {
    const { projectId, sceneId } = await createProjectWithScene();
    const baseUrl = `/api/projects/${projectId}/scenes/${sceneId}/revisions`;

    for (let i = 1; i <= MAX_SCENE_REVISIONS + 4; i++) {
      const res = await request(app).post(baseUrl).send({ label: `Version ${i}` });
      expect(res.status).toBe(201);
    }

    const listRes = await request(app).get(baseUrl);
    expect(listRes.status).toBe(200);
    expect(listRes.body.revisions).toHaveLength(MAX_SCENE_REVISIONS);
    expect(listRes.body.revisions[0].label).toBe(`Version ${MAX_SCENE_REVISIONS + 4}`);
  });

  it('returns 404 and 400 error responses for invalid or missing IDs', async () => {
    const { projectId, sceneId } = await createProjectWithScene();
    const baseUrl = `/api/projects/${projectId}/scenes/${sceneId}/revisions`;

    // 404 for unknown revision ID
    expect((await request(app).get(`${baseUrl}/rev_missing/diff`)).status).toBe(404);
    expect((await request(app).post(`${baseUrl}/rev_missing/restore`).send({})).status).toBe(404);
    expect((await request(app).delete(`${baseUrl}/rev_missing`)).status).toBe(404);

    // 404 for unknown scene ID on create
    expect(
      (await request(app).post(`/api/projects/${projectId}/scenes/scn_missing/revisions`).send({ label: 'Test' })).status
    ).toBe(404);

    // 400 for invalid IDs
    expect((await request(app).get(`/api/projects/${projectId}/scenes/bad..scene/revisions`)).status).toBe(400);
    expect((await request(app).get(`${baseUrl}/bad..rev/diff`)).status).toBe(400);
    expect((await request(app).post(`${baseUrl}/bad..rev/restore`).send({})).status).toBe(400);
    expect((await request(app).delete(`${baseUrl}/bad..rev`)).status).toBe(400);

    // 400 for non-string label
    expect((await request(app).post(baseUrl).send({ label: 12345 })).status).toBe(400);
  });
});
