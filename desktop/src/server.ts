import fs from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Express } from 'express';

export interface DesktopServerOptions {
  clientDistDir: string;
  settingsPath: string;
  defaultProjectsDir: string;
  port?: number;
  host?: string;
}

export interface DesktopServerHandle {
  app: Express;
  server: Server;
  host: string;
  port: number;
  url: string;
  close: () => Promise<void>;
}

interface ServerModules {
  createApp: () => Express;
  ensureDemoProjectIfEmpty: () => Promise<unknown>;
}

async function loadServerModules(): Promise<ServerModules> {
  const distAppUrl = new URL('../../server/dist/app.js', import.meta.url);
  const distDemoUrl = new URL('../../server/dist/services/demoProjectService.js', import.meta.url);

  if (fs.existsSync(fileURLToPath(distAppUrl)) && fs.existsSync(fileURLToPath(distDemoUrl))) {
    const [appMod, demoMod] = (await Promise.all([
      import(distAppUrl.href),
      import(distDemoUrl.href)
    ])) as [Pick<ServerModules, 'createApp'>, Pick<ServerModules, 'ensureDemoProjectIfEmpty'>];
    return {
      createApp: appMod.createApp,
      ensureDemoProjectIfEmpty: demoMod.ensureDemoProjectIfEmpty
    };
  }

  // Fallback for running Vitest directly against TypeScript sources before `npm run build`
  const srcAppUrl = new URL('../../server/src/app.ts', import.meta.url);
  const srcDemoUrl = new URL('../../server/src/services/demoProjectService.ts', import.meta.url);
  const [appMod, demoMod] = (await Promise.all([
    import(srcAppUrl.href),
    import(srcDemoUrl.href)
  ])) as [Pick<ServerModules, 'createApp'>, Pick<ServerModules, 'ensureDemoProjectIfEmpty'>];
  return {
    createApp: appMod.createApp,
    ensureDemoProjectIfEmpty: demoMod.ensureDemoProjectIfEmpty
  };
}

export async function startDesktopServer(options: DesktopServerOptions): Promise<DesktopServerHandle> {
  const host = options.host ?? '127.0.0.1';
  const requestedPort = options.port ?? 0;
  const resolvedClientDist = path.resolve(options.clientDistDir);
  const resolvedSettingsPath = path.resolve(options.settingsPath);
  const resolvedProjectsDir = path.resolve(options.defaultProjectsDir);

  // Set user-writable paths before importing or calling server modules
  process.env.KLADDE_SETTINGS_PATH = resolvedSettingsPath;
  process.env.KLADDE_DEFAULT_PROJECTS_DIR = resolvedProjectsDir;

  const { createApp, ensureDemoProjectIfEmpty } = await loadServerModules();

  try {
    await ensureDemoProjectIfEmpty();
  } catch (err) {
    console.warn('[Kladde Desktop] Konnte Beispielprojekt nicht anlegen:', err);
  }

  const app = createApp();

  // Serve built React frontend + SPA fallback (Express 4 skips 4-arg error handler for non-errors)
  app.use(express.static(resolvedClientDist));
  app.get('*', (req, res, next) => {
    if (req.path === '/api' || req.path.startsWith('/api/')) {
      res.status(404).json({ error: 'API-Route nicht gefunden' });
      return;
    }
    res.sendFile(path.join(resolvedClientDist, 'index.html'), (err) => {
      if (err) {
        next(err);
      }
    });
  });

  const server = await new Promise<Server>((resolve, reject) => {
    const instance = app.listen(requestedPort, host);
    const onError = (err: Error) => {
      instance.removeListener('listening', onListening);
      reject(err);
    };
    const onListening = () => {
      instance.removeListener('error', onError);
      resolve(instance);
    };
    instance.once('error', onError);
    instance.once('listening', onListening);
  });

  const address = server.address() as AddressInfo;
  const port = address.port;
  const url = `http://${host}:${port}`;

  let closed = false;
  const close = () =>
    new Promise<void>((resolve, reject) => {
      if (closed) {
        resolve();
        return;
      }
      closed = true;
      server.close((err) => {
        if (err) {
          reject(err);
        } else {
          resolve();
        }
      });
    });

  return { app, server, host, port, url, close };
}
