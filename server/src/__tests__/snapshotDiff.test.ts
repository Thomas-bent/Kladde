import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { saveSettings, setSettingsFilePathForTests } from '../services/settingsService.js';
import { waitForPendingAutoSnapshots } from '../services/snapshotService.js';
import { computeLineDiff } from '../services/snapshotDiffService.js';

describe('computeLineDiff', () => {
  it('returns empty array for identical texts', () => {
    expect(computeLineDiff('Zeile 1\nZeile 2', 'Zeile 1\nZeile 2')).toEqual([]);
    expect(computeLineDiff('', '')).toEqual([]);
  });

  it('normalizes CRLF and LF line endings', () => {
    expect(computeLineDiff('Zeile 1\r\nZeile 2', 'Zeile 1\nZeile 2')).toEqual([]);
  });

  it('detects added lines', () => {
    const diff = computeLineDiff('Alpha\nBeta', 'Alpha\nBeta\nGamma');
    expect(diff).toEqual([
      { type: 'context', text: 'Alpha' },
      { type: 'context', text: 'Beta' },
      { type: 'added', text: 'Gamma' }
    ]);
  });

  it('detects removed lines', () => {
    const diff = computeLineDiff('Alpha\nBeta\nGamma', 'Alpha\nGamma');
    expect(diff).toEqual([
      { type: 'context', text: 'Alpha' },
      { type: 'removed', text: 'Beta' },
      { type: 'context', text: 'Gamma' }
    ]);
  });

  it('detects modified lines with surrounding context', () => {
    const diff = computeLineDiff('Anfang\nAlt\nEnde', 'Anfang\nNeu\nEnde');
    expect(diff).toEqual([
      { type: 'context', text: 'Anfang' },
      { type: 'removed', text: 'Alt' },
      { type: 'added', text: 'Neu' },
      { type: 'context', text: 'Ende' }
    ]);
  });

  it('collapses long identical stretches with ellipsis context marker', () => {
    const lines = Array.from({ length: 15 }, (_, i) => `Zeile ${i + 1}`);
    const updated = [...lines];
    updated[7] = 'Zeile 8 geändert';

    const diff = computeLineDiff(lines.join('\n'), updated.join('\n'));
    expect(diff[0]).toEqual({ type: 'context', text: '…' });
    expect(diff[diff.length - 1]).toEqual({ type: 'context', text: '…' });
    expect(diff.some((l) => l.type === 'removed' && l.text === 'Zeile 8')).toBe(true);
    expect(diff.some((l) => l.type === 'added' && l.text === 'Zeile 8 geändert')).toBe(true);
    // Should keep at most 2 context lines before and after the change
    expect(diff.filter((l) => l.type === 'context' && l.text !== '…').length).toBe(4);
  });

  it('falls back cleanly when line count exceeds 2000', () => {
    const oldLines = Array.from({ length: 2100 }, (_, i) => `L${i}`);
    const newLines = [...oldLines];
    newLines[1050] = 'L1050_MODIFIED';

    const diff = computeLineDiff(oldLines.join('\n'), newLines.join('\n'));
    expect(diff.some((l) => l.type === 'removed' && l.text === 'L1050')).toBe(true);
    expect(diff.some((l) => l.type === 'added' && l.text === 'L1050_MODIFIED')).toBe(true);
  });
});

describe('GET /api/projects/:id/snapshots/:snapId/diff', () => {
  let tmpDir: string;
  let projectsDir: string;
  const app = createApp();

  beforeAll(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'kladde-snapdiff-test-'));
    projectsDir = path.join(tmpDir, 'projects');
    setSettingsFilePathForTests(path.join(tmpDir, 'app-settings.json'));
    await saveSettings({ projectsRootDir: projectsDir, autoBackupIntervalMinutes: 0 });
  });

  afterAll(async () => {
    setSettingsFilePathForTests(null);
    await waitForPendingAutoSnapshots();
    await fs.rm(tmpDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  });

  it('reports modified, added, and removed scenes plus accurate word and entity deltas', async () => {
    const demoRes = await request(app).post('/api/projects/demo');
    expect(demoRes.status).toBe(201);
    const projectId = demoRes.body.id as string;
    const chapter1Id = demoRes.body.chapters[0].id as string;

    // Take baseline snapshot
    const snapRes = await request(app)
      .post(`/api/projects/${projectId}/snapshots`)
      .send({ label: 'Basisstand' });
    expect(snapRes.status).toBe(201);
    const snapId = snapRes.body.id as string;

    // 1. Immediately diffing unchanged project shows zero deltas
    const emptyDiffRes = await request(app).get(`/api/projects/${projectId}/snapshots/${snapId}/diff`);
    expect(emptyDiffRes.status).toBe(200);
    expect(emptyDiffRes.body.wordDelta).toBe(0);
    expect(emptyDiffRes.body.entityDelta).toBe(0);
    expect(emptyDiffRes.body.summary.added).toBe(0);
    expect(emptyDiffRes.body.summary.removed).toBe(0);
    expect(emptyDiffRes.body.summary.modified).toBe(0);
    expect(emptyDiffRes.body.summary.unchanged).toBeGreaterThan(0);

    // 2. Modify an existing scene (scn_001)
    const scn1Res = await request(app).get(`/api/projects/${projectId}/scenes/scn_001`);
    expect(scn1Res.status).toBe(200);
    const addedLine = 'Ein völlig neuer Satz für den Diff-Test.';
    await request(app)
      .put(`/api/projects/${projectId}/scenes/scn_001`)
      .send({
        ...scn1Res.body,
        plainText: `${scn1Res.body.plainText}\n${addedLine}`
      })
      .expect(200);

    // 3. Add a new scene in chapter 1
    const newSceneRes = await request(app)
      .post(`/api/projects/${projectId}/scenes`)
      .send({ chapterId: chapter1Id, title: 'Neue Szene im Hafen' });
    expect(newSceneRes.status).toBe(201);
    const newSceneId = newSceneRes.body.sceneMeta.id as string;
    await request(app)
      .put(`/api/projects/${projectId}/scenes/${newSceneId}`)
      .send({
        ...newSceneRes.body.sceneDoc,
        plainText: 'Der Wind peitschte über das dunkle Wasser.'
      })
      .expect(200);

    // 4. Delete an existing scene (scn_002)
    await request(app).delete(`/api/projects/${projectId}/scenes/scn_002`).expect(200);

    // 5. Add a new database entity
    const dbRes = await request(app).get(`/api/projects/${projectId}/database`);
    expect(dbRes.status).toBe(200);
    await request(app)
      .put(`/api/projects/${projectId}/database`)
      .send({
        ...dbRes.body,
        entities: [
          ...dbRes.body.entities,
          {
            id: 'ent_diff_test',
            type: 'item',
            name: 'Alter Kompass',
            aliases: [],
            shortDescription: 'Testobjekt',
            color: '#6B5B95',
            fields: {},
            notes: '',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          }
        ]
      })
      .expect(200);

    // 6. Compute diff
    const diffRes = await request(app).get(`/api/projects/${projectId}/snapshots/${snapId}/diff`);
    expect(diffRes.status).toBe(200);

    const diff = diffRes.body;
    expect(diff.snapshot.id).toBe(snapId);
    expect(diff.snapshot.label).toBe('Basisstand');
    expect(diff.summary.modified).toBe(1);
    expect(diff.summary.added).toBe(1);
    expect(diff.summary.removed).toBe(1);
    expect(diff.entityDelta).toBe(1);

    // Word delta invariant across whole project and per-scene sum
    expect(diff.wordDelta).toBe(diff.currentTotalWords - diff.snapshotTotalWords);
    const sumSceneDelta = diff.scenes.reduce(
      (acc: number, s: { wordDelta: number }) => acc + s.wordDelta,
      0
    );
    expect(diff.wordDelta).toBe(sumSceneDelta);

    // Check modified scene
    const modifiedScene = diff.scenes.find((s: { sceneId: string }) => s.sceneId === 'scn_001');
    expect(modifiedScene).toBeDefined();
    expect(modifiedScene.status).toBe('modified');
    expect(modifiedScene.wordDelta).toBe(7); // "Ein völlig neuer Satz für den Diff-Test."
    expect(
      modifiedScene.lines.some(
        (l: { type: string; text: string }) => l.type === 'added' && l.text === addedLine
      )
    ).toBe(true);

    // Check added scene
    const addedScene = diff.scenes.find((s: { sceneId: string }) => s.sceneId === newSceneId);
    expect(addedScene).toBeDefined();
    expect(addedScene.status).toBe('added');
    expect(addedScene.title).toBe('Neue Szene im Hafen');
    expect(addedScene.snapshotWords).toBe(0);
    expect(addedScene.currentWords).toBe(7);
    expect(addedScene.wordDelta).toBe(7);
    expect(
      addedScene.lines.some((l: { type: string; text: string }) =>
        l.type === 'added' && l.text.includes('dunkle Wasser')
      )
    ).toBe(true);

    // Check removed scene
    const removedScene = diff.scenes.find((s: { sceneId: string }) => s.sceneId === 'scn_002');
    expect(removedScene).toBeDefined();
    expect(removedScene.status).toBe('removed');
    expect(removedScene.currentWords).toBe(0);
    expect(removedScene.snapshotWords).toBeGreaterThan(0);
    expect(removedScene.wordDelta).toBe(-removedScene.snapshotWords);
    expect(removedScene.lines.some((l: { type: string }) => l.type === 'removed')).toBe(true);
  });

  it('returns 404 for unknown snapshot ID', async () => {
    const demoRes = await request(app).post('/api/projects/demo');
    expect(demoRes.status).toBe(201);
    const projectId = demoRes.body.id as string;

    const res = await request(app).get(`/api/projects/${projectId}/snapshots/does-not-exist/diff`);
    expect(res.status).toBe(404);
  });

  it('returns 400 for invalid snapshot ID', async () => {
    const demoRes = await request(app).post('/api/projects/demo');
    expect(demoRes.status).toBe(201);
    const projectId = demoRes.body.id as string;

    const res = await request(app).get(`/api/projects/${projectId}/snapshots/bad..snap/diff`);
    expect(res.status).toBe(400);
  });
});
