import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import { ZodError } from 'zod';
import { settingsRouter } from './routes/settings.js';
import { projectsRouter } from './routes/projects.js';
import { assetsRouter } from './routes/assets.js';
import { snapshotsRouter } from './routes/snapshots.js';
import { revisionsRouter } from './routes/revisions.js';
import { consistencyRouter } from './routes/consistency.js';
import { exposeRouter } from './routes/expose.js';
import { exportImportRouter } from './routes/exportImport.js';
import { epubDocxRouter } from './routes/epubDocx.js';
import { archiveRouter } from './routes/archive.js';
import { languageToolRouter } from './routes/languageTool.js';

export function createApp() {
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'kladde-server' });
  });

  app.use('/api/settings', settingsRouter);
  app.use('/api', archiveRouter);
  app.use('/api', exportImportRouter);
  app.use('/api', epubDocxRouter);
  app.use('/api/projects', projectsRouter);
  app.use('/api/projects/:id/assets', assetsRouter);
  app.use('/api/projects/:id/snapshots', snapshotsRouter);
  app.use('/api/projects/:id/scenes/:sceneId/revisions', revisionsRouter);
  app.use('/api/projects/:id', consistencyRouter);
  app.use('/api/projects/:id', exposeRouter);
  app.use('/api/languagetool', languageToolRouter);

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof ZodError) {
      res.status(400).json({
        error: 'Validierungsfehler',
        details: err.issues.map((i) => `${i.path.join('.')}: ${i.message}`)
      });
      return;
    }

    const status = typeof (err as { status?: number })?.status === 'number'
      ? (err as { status: number }).status
      : 500;
    const message = err instanceof Error ? err.message : 'Interner Serverfehler';
    res.status(status).json({ error: message });
  });

  return app;
}
