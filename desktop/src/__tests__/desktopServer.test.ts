import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { startDesktopServer, type DesktopServerHandle } from '../server.js';

describe('startDesktopServer', () => {
  let tmpDir: string | null = null;
  let handle: DesktopServerHandle | null = null;
  const origSettingsPath = process.env.KLADDE_SETTINGS_PATH;
  const origProjectsDir = process.env.KLADDE_DEFAULT_PROJECTS_DIR;

  afterEach(async () => {
    if (handle) {
      await handle.close();
      handle = null;
    }
    if (origSettingsPath === undefined) {
      delete process.env.KLADDE_SETTINGS_PATH;
    } else {
      process.env.KLADDE_SETTINGS_PATH = origSettingsPath;
    }
    if (origProjectsDir === undefined) {
      delete process.env.KLADDE_DEFAULT_PROJECTS_DIR;
    } else {
      process.env.KLADDE_DEFAULT_PROJECTS_DIR = origProjectsDir;
    }
    if (tmpDir) {
      await fs.rm(tmpDir, { recursive: true, force: true });
      tmpDir = null;
    }
  });

  it('serves API endpoints and SPA HTML on an ephemeral localhost port with user-writable paths', async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'kladde-desktop-test-'));
    const clientDistDir = path.join(tmpDir, 'client-dist');
    const settingsPath = path.join(tmpDir, 'user-data', 'app-settings.json');
    const defaultProjectsDir = path.join(tmpDir, 'documents', 'Kladde');

    await fs.mkdir(clientDistDir, { recursive: true });
    await fs.writeFile(
      path.join(clientDistDir, 'index.html'),
      '<!doctype html><html><head><title>Kladde Test</title></head><body><div id="root"></div></body></html>',
      'utf-8'
    );

    handle = await startDesktopServer({
      clientDistDir,
      settingsPath,
      defaultProjectsDir,
      port: 0
    });

    expect(handle.host).toBe('127.0.0.1');
    expect(handle.port).toBeGreaterThan(0);
    expect(process.env.KLADDE_SETTINGS_PATH).toBe(path.resolve(settingsPath));
    expect(process.env.KLADDE_DEFAULT_PROJECTS_DIR).toBe(path.resolve(defaultProjectsDir));

    // GET /api/health -> 200
    const healthRes = await fetch(`${handle.url}/api/health`);
    expect(healthRes.status).toBe(200);
    const healthJson = (await healthRes.json()) as { status: string; service: string };
    expect(healthJson.status).toBe('ok');

    // GET /api/projects -> 200 (seeded demo project inside temp dir)
    const projectsRes = await fetch(`${handle.url}/api/projects`);
    expect(projectsRes.status).toBe(200);
    const projectsJson = (await projectsRes.json()) as unknown[];
    expect(Array.isArray(projectsJson)).toBe(true);
    expect(projectsJson.length).toBeGreaterThanOrEqual(1);

    // GET / -> serves SPA HTML (200)
    const indexRes = await fetch(`${handle.url}/`);
    expect(indexRes.status).toBe(200);
    const html = await indexRes.text();
    expect(html).toContain('Kladde Test');

    // SPA fallback on unknown non-API route
    const fallbackRes = await fetch(`${handle.url}/some/client/route`);
    expect(fallbackRes.status).toBe(200);
    expect(await fallbackRes.text()).toContain('Kladde Test');

    // Unknown API route stays JSON 404 instead of returning HTML
    const missingApiRes = await fetch(`${handle.url}/api/does-not-exist`);
    expect(missingApiRes.status).toBe(404);

    // Clean shutdown
    await handle.close();
    handle = null;
  });
});
