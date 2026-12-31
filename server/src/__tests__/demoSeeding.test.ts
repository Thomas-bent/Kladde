import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { DEMO_PROJECT_ID, ensureDemoProjectIfEmpty } from '../services/demoProjectService.js';
import { saveSettings, setSettingsFilePathForTests } from '../services/settingsService.js';
import { waitForPendingAutoSnapshots } from '../services/snapshotService.js';

describe('Demo Project Seeding Idempotency & Concurrency', () => {
  let tmpDir: string;
  let projectsDir: string;
  const app = createApp();

  beforeAll(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'kladde-demo-seed-test-'));
    projectsDir = path.join(tmpDir, 'projects');
    setSettingsFilePathForTests(path.join(tmpDir, 'app-settings.json'));
    await saveSettings({ projectsRootDir: projectsDir, autoBackupIntervalMinutes: 0 });
  });

  beforeEach(async () => {
    await waitForPendingAutoSnapshots();
    await fs.rm(projectsDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
    await fs.mkdir(projectsDir, { recursive: true });
  });

  afterAll(async () => {
    setSettingsFilePathForTests(null);
    await waitForPendingAutoSnapshots();
    await fs.rm(tmpDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  });

  it('creates exactly one demo project when 5 concurrent POST /api/projects/demo requests arrive', async () => {
    const responses = await Promise.all(
      Array.from({ length: 5 }, () => request(app).post('/api/projects/demo'))
    );

    for (const res of responses) {
      expect(res.status).toBe(201);
      expect(res.body.id).toBe(DEMO_PROJECT_ID);
      expect(res.body.title).toContain('Nebelhafen');
    }

    expect(new Set(responses.map((res) => res.body.createdAt)).size).toBe(1);

    const listRes = await request(app).get('/api/projects');
    expect(listRes.status).toBe(200);
    expect(listRes.body).toHaveLength(1);
    expect(listRes.body[0].id).toBe(DEMO_PROJECT_ID);
  });

  it('returns the existing demo project on a sequential second call without force', async () => {
    const firstRes = await request(app).post('/api/projects/demo');
    expect(firstRes.status).toBe(201);
    expect(firstRes.body.id).toBe(DEMO_PROJECT_ID);

    const secondRes = await request(app).post('/api/projects/demo');
    expect(secondRes.status).toBe(201);
    expect(secondRes.body.id).toBe(DEMO_PROJECT_ID);
    expect(secondRes.body.createdAt).toBe(firstRes.body.createdAt);

    const listRes = await request(app).get('/api/projects');
    expect(listRes.status).toBe(200);
    expect(listRes.body).toHaveLength(1);
    expect(listRes.body[0].id).toBe(DEMO_PROJECT_ID);
  });

  it('cleanly recreates exactly one demo project after deletion', async () => {
    const firstRes = await request(app).post('/api/projects/demo');
    expect(firstRes.status).toBe(201);
    expect(firstRes.body.id).toBe(DEMO_PROJECT_ID);

    const deleteRes = await request(app).delete(`/api/projects/${DEMO_PROJECT_ID}`);
    expect(deleteRes.status).toBe(204);

    const afterDeleteRes = await request(app).get('/api/projects');
    expect(afterDeleteRes.status).toBe(200);
    expect(afterDeleteRes.body).toHaveLength(0);

    const recreatedRes = await request(app).post('/api/projects/demo');
    expect(recreatedRes.status).toBe(201);
    expect(recreatedRes.body.id).toBe(DEMO_PROJECT_ID);

    const listRes = await request(app).get('/api/projects');
    expect(listRes.status).toBe(200);
    expect(listRes.body).toHaveLength(1);
    expect(listRes.body[0].id).toBe(DEMO_PROJECT_ID);
  });

  it('shares the singleton lock between ensureDemoProjectIfEmpty and POST /api/projects/demo', async () => {
    const [ensured, postRes] = await Promise.all([
      ensureDemoProjectIfEmpty(),
      request(app).post('/api/projects/demo')
    ]);

    expect(postRes.status).toBe(201);
    expect(postRes.body.id).toBe(DEMO_PROJECT_ID);
    if (ensured) {
      expect(ensured.id).toBe(DEMO_PROJECT_ID);
      expect(ensured.createdAt).toBe(postRes.body.createdAt);
    }

    const listRes = await request(app).get('/api/projects');
    expect(listRes.status).toBe(200);
    expect(listRes.body).toHaveLength(1);
    expect(listRes.body[0].id).toBe(DEMO_PROJECT_ID);
  });
});
