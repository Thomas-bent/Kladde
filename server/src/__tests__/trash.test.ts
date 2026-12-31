import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { saveSettings, setSettingsFilePathForTests } from '../services/settingsService.js';
import { waitForPendingAutoSnapshots } from '../services/snapshotService.js';

describe('Project Trash & Soft-Delete Recovery API', () => {
  let tmpDir: string;
  let projectsDir: string;
  const app = createApp();

  beforeAll(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'kladde-trash-test-'));
    projectsDir = path.join(tmpDir, 'projects');
    setSettingsFilePathForTests(path.join(tmpDir, 'app-settings.json'));
    await saveSettings({ projectsRootDir: projectsDir, autoBackupIntervalMinutes: 0 });
  });

  afterAll(async () => {
    setSettingsFilePathForTests(null);
    await waitForPendingAutoSnapshots();
    await fs.rm(tmpDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  });

  it('archives deleted scenes with text, stickyNotes, and comments and restores them intact', async () => {
    // 1. Create a fresh project
    const createRes = await request(app)
      .post('/api/projects')
      .send({ title: 'Papierkorb Testroman', author: 'Testautor' });
    expect(createRes.status).toBe(201);
    const projectId = createRes.body.id as string;
    const chapterId = createRes.body.chapters[0].id as string;
    const sceneId = createRes.body.chapters[0].scenes[0].id as string;

    // Trash starts empty
    const emptyRes = await request(app).get(`/api/projects/${projectId}/trash`);
    expect(emptyRes.status).toBe(200);
    expect(emptyRes.body.items).toEqual([]);

    // 2. Populate scene with text, stickyNotes, and comments
    const now = new Date().toISOString();
    const stickyNote = {
      id: 'stk_test_1',
      title: 'Wichtige Notiz',
      text: 'Hinweis zum späteren Wendepunkt.',
      color: 'yellow',
      createdAt: now
    };
    const comment = {
      id: 'cmt_test_1',
      text: 'Diesen Absatz noch straffen.',
      author: 'Lektorat',
      resolved: false,
      quote: 'Nebel lag über dem Hafen.',
      createdAt: now
    };
    const fullText = 'Nebel lag über dem Hafen.\n\nEine Laterne schwankte im Wind.';

    const saveRes = await request(app)
      .put(`/api/projects/${projectId}/scenes/${sceneId}`)
      .send({
        id: sceneId,
        content: {
          type: 'doc',
          content: [
            { type: 'paragraph', content: [{ type: 'text', text: 'Nebel lag über dem Hafen.' }] },
            {
              type: 'paragraph',
              content: [{ type: 'text', text: 'Eine Laterne schwankte im Wind.' }]
            }
          ]
        },
        plainText: fullText,
        stickyNotes: [stickyNote],
        comments: [comment],
        updatedAt: now
      });
    expect(saveRes.status).toBe(200);

    // 3. Delete the scene -> archived to trash
    const delRes = await request(app).delete(`/api/projects/${projectId}/scenes/${sceneId}`);
    expect(delRes.status).toBe(200);
    expect(delRes.body.chapters[0].scenes).toHaveLength(0);

    // Scene file is gone
    const missingSceneRes = await request(app).get(`/api/projects/${projectId}/scenes/${sceneId}`);
    expect(missingSceneRes.status).toBe(404);

    // Trash contains the deleted scene with full payload
    const trashRes = await request(app).get(`/api/projects/${projectId}/trash`);
    expect(trashRes.status).toBe(200);
    expect(trashRes.body.items).toHaveLength(1);
    const trashed = trashRes.body.items[0];
    expect(trashed.originalChapterId).toBe(chapterId);
    expect(trashed.originalChapterTitle).toBe('Kapitel 1');
    expect(trashed.sceneMeta.id).toBe(sceneId);
    expect(trashed.sceneDoc.plainText).toBe(fullText);
    expect(trashed.sceneDoc.stickyNotes).toEqual([stickyNote]);
    expect(trashed.sceneDoc.comments).toEqual([comment]);

    // 4. Restore scene -> removed from trash, back in original chapter, document intact
    const restoreRes = await request(app)
      .post(`/api/projects/${projectId}/trash/${trashed.trashId}/restore`)
      .send({});
    expect(restoreRes.status).toBe(200);
    expect(restoreRes.body.restoredScene.id).toBe(sceneId);
    expect(restoreRes.body.project.chapters[0].id).toBe(chapterId);
    expect(
      restoreRes.body.project.chapters[0].scenes.some((s: { id: string }) => s.id === sceneId)
    ).toBe(true);

    const trashAfterRestore = await request(app).get(`/api/projects/${projectId}/trash`);
    expect(trashAfterRestore.status).toBe(200);
    expect(trashAfterRestore.body.items).toHaveLength(0);

    const restoredDocRes = await request(app).get(`/api/projects/${projectId}/scenes/${sceneId}`);
    expect(restoredDocRes.status).toBe(200);
    expect(restoredDocRes.body.plainText).toBe(fullText);
    expect(restoredDocRes.body.stickyNotes).toEqual([stickyNote]);
    expect(restoredDocRes.body.comments).toEqual([comment]);
  });

  it('supports single purge, empty trash, 404 on unknown trashId, and 400 on invalid id', async () => {
    const createRes = await request(app)
      .post('/api/projects')
      .send({ title: 'Papierkorb Bereinigung' });
    expect(createRes.status).toBe(201);
    const projectId = createRes.body.id as string;
    const chapterId = createRes.body.chapters[0].id as string;
    const scene1Id = createRes.body.chapters[0].scenes[0].id as string;

    const add2 = await request(app)
      .post(`/api/projects/${projectId}/scenes`)
      .send({ chapterId, title: 'Szene 2' });
    expect(add2.status).toBe(201);
    const scene2Id = add2.body.sceneMeta.id as string;

    const add3 = await request(app)
      .post(`/api/projects/${projectId}/scenes`)
      .send({ chapterId, title: 'Szene 3' });
    expect(add3.status).toBe(201);
    const scene3Id = add3.body.sceneMeta.id as string;

    // Delete all 3 scenes
    await request(app).delete(`/api/projects/${projectId}/scenes/${scene1Id}`).expect(200);
    await request(app).delete(`/api/projects/${projectId}/scenes/${scene2Id}`).expect(200);
    await request(app).delete(`/api/projects/${projectId}/scenes/${scene3Id}`).expect(200);

    const trashList1 = await request(app).get(`/api/projects/${projectId}/trash`);
    expect(trashList1.status).toBe(200);
    expect(trashList1.body.items).toHaveLength(3);

    const itemToPurge = trashList1.body.items.find(
      (i: { sceneMeta: { id: string } }) => i.sceneMeta.id === scene2Id
    );
    expect(itemToPurge).toBeTruthy();

    // Purge single item
    await request(app)
      .delete(`/api/projects/${projectId}/trash/${itemToPurge.trashId}`)
      .expect(204);

    const trashList2 = await request(app).get(`/api/projects/${projectId}/trash`);
    expect(trashList2.body.items).toHaveLength(2);
    expect(
      trashList2.body.items.some((i: { trashId: string }) => i.trashId === itemToPurge.trashId)
    ).toBe(false);

    // Unknown trashId -> 404 on both restore and purge
    await request(app)
      .post(`/api/projects/${projectId}/trash/trsh_nonexistent/restore`)
      .send({})
      .expect(404);
    await request(app).delete(`/api/projects/${projectId}/trash/trsh_nonexistent`).expect(404);

    // Invalid traversal ID -> 400
    await request(app).delete(`/api/projects/${projectId}/trash/bad..id`).expect(400);

    // Empty remaining trash
    await request(app).delete(`/api/projects/${projectId}/trash`).expect(204);
    const trashList3 = await request(app).get(`/api/projects/${projectId}/trash`);
    expect(trashList3.status).toBe(200);
    expect(trashList3.body.items).toEqual([]);
  });

  it('creates a recovery chapter if project has zero chapters on restore and resolves ID collisions', async () => {
    const createRes = await request(app)
      .post('/api/projects')
      .send({ title: 'Papierkorb Edge Cases' });
    expect(createRes.status).toBe(201);
    const projectId = createRes.body.id as string;
    const originalSceneId = createRes.body.chapters[0].scenes[0].id as string;

    // Delete scene into trash
    await request(app).delete(`/api/projects/${projectId}/scenes/${originalSceneId}`).expect(200);
    const trashRes = await request(app).get(`/api/projects/${projectId}/trash`);
    const trashId = trashRes.body.items[0].trashId as string;

    // Remove all chapters from project
    await request(app).put(`/api/projects/${projectId}/structure`).send({ chapters: [] }).expect(200);

    // Restore -> creates "Wiederhergestellte Szenen" chapter
    const restoreRes = await request(app)
      .post(`/api/projects/${projectId}/trash/${trashId}/restore`)
      .send({});
    expect(restoreRes.status).toBe(200);
    expect(restoreRes.body.project.chapters).toHaveLength(1);
    expect(restoreRes.body.project.chapters[0].title).toBe('Wiederhergestellte Szenen');
    expect(restoreRes.body.restoredScene.id).toBe(originalSceneId);

    // Test ID collision: delete scene, re-create a scene file with the same ID on disk, then restore
    const secondTrashRes = await request(app)
      .delete(`/api/projects/${projectId}/scenes/${originalSceneId}`)
      .expect(200);
    expect(secondTrashRes.status).toBe(200);
    const trashRes2 = await request(app).get(`/api/projects/${projectId}/trash`);
    const trashId2 = trashRes2.body.items[0].trashId as string;

    const collidingFile = path.join(projectsDir, projectId, 'scenes', `${originalSceneId}.json`);
    await fs.writeFile(
      collidingFile,
      JSON.stringify({
        id: originalSceneId,
        content: { type: 'doc', content: [{ type: 'paragraph' }] },
        plainText: 'Kollision',
        stickyNotes: [],
        comments: [],
        updatedAt: new Date().toISOString()
      })
    );

    const collisionRestore = await request(app)
      .post(`/api/projects/${projectId}/trash/${trashId2}/restore`)
      .send({});
    expect(collisionRestore.status).toBe(200);
    expect(collisionRestore.body.restoredScene.id).not.toBe(originalSceneId);
  });
});
