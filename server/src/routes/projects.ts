import { Router } from 'express';
import { z } from 'zod';
import {
  chapterMetaSchema,
  createProjectInputSchema,
  pinboardSchema,
  projectDatabaseSchema,
  projectMetaSchema,
  sceneDocumentSchema,
  timelineDataSchema
} from '@kladde/shared';
import {
  addChapter,
  addScene,
  createEmptyProject,
  deleteBoard,
  deleteProject,
  deleteScene,
  duplicateProject,
  getDatabase,
  getProject,
  getScene,
  getScenePlainTextIndex,
  getTimeline,
  listBoards,
  listProjects,
  saveBoard,
  saveDatabase,
  saveProject,
  saveScene,
  saveTimeline,
  searchProject,
  summarizeProject
} from '../services/storageService.js';
import { seedDemoProjectWithStatus } from '../services/demoProjectService.js';
import { maybeCreateAutoSnapshot } from '../services/snapshotService.js';
import { trashRouter } from './trash.js';

export const projectsRouter = Router();

projectsRouter.use('/:id/trash', trashRouter);

projectsRouter.get('/', async (_req, res, next) => {
  try {
    res.json(await listProjects());
  } catch (err) {
    next(err);
  }
});

projectsRouter.post('/', async (req, res, next) => {
  try {
    const input = createProjectInputSchema.parse(req.body);
    const meta = await createEmptyProject(input);
    res.status(201).json(meta);
  } catch (err) {
    next(err);
  }
});

projectsRouter.post('/demo', async (req, res, next) => {
  try {
    const forceNew = req.body?.force === true;
    const { project } = await seedDemoProjectWithStatus({ forceNew });
    // Keep 201 for backwards compatibility with existing callers/tests (e.g. snapshotDiff.test.ts)
    res.status(201).json(project);
  } catch (err) {
    next(err);
  }
});

projectsRouter.get('/:id', async (req, res, next) => {
  try {
    res.json(await getProject(req.params.id));
  } catch (err) {
    next(err);
  }
});

projectsRouter.put('/:id', async (req, res, next) => {
  try {
    const parsed = projectMetaSchema.parse({ ...req.body, id: req.params.id });
    const saved = await saveProject(parsed);
    res.json(saved);
  } catch (err) {
    next(err);
  }
});

projectsRouter.delete('/:id', async (req, res, next) => {
  try {
    await deleteProject(req.params.id);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

projectsRouter.post('/:id/duplicate', async (req, res, next) => {
  try {
    const copy = await duplicateProject(req.params.id);
    res.status(201).json(summarizeProject(copy));
  } catch (err) {
    next(err);
  }
});

projectsRouter.put('/:id/structure', async (req, res, next) => {
  try {
    const chapters = z.array(chapterMetaSchema).parse(req.body?.chapters);
    const meta = await getProject(req.params.id);
    meta.chapters = chapters;
    const saved = await saveProject(meta);
    res.json(saved);
  } catch (err) {
    next(err);
  }
});

projectsRouter.post('/:id/chapters', async (req, res, next) => {
  try {
    const title = String(req.body?.title ?? '');
    const summary = String(req.body?.summary ?? '');
    res.status(201).json(await addChapter(req.params.id, title, summary));
  } catch (err) {
    next(err);
  }
});

projectsRouter.post('/:id/scenes', async (req, res, next) => {
  try {
    const chapterId = String(req.body?.chapterId ?? '');
    const result = await addScene(req.params.id, chapterId, req.body ?? {});
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

projectsRouter.get('/:id/scenes/:sceneId', async (req, res, next) => {
  try {
    res.json(await getScene(req.params.id, req.params.sceneId));
  } catch (err) {
    next(err);
  }
});

projectsRouter.put('/:id/scenes/:sceneId', async (req, res, next) => {
  try {
    const parsed = sceneDocumentSchema.parse({ ...req.body, id: req.params.sceneId });
    const result = await saveScene(req.params.id, parsed);
    // Fire-and-forget auto-backup check
    maybeCreateAutoSnapshot(req.params.id).catch(() => {});
    res.json(result);
  } catch (err) {
    next(err);
  }
});

projectsRouter.delete('/:id/scenes/:sceneId', async (req, res, next) => {
  try {
    res.json(await deleteScene(req.params.id, req.params.sceneId));
  } catch (err) {
    next(err);
  }
});

projectsRouter.get('/:id/text-index', async (req, res, next) => {
  try {
    res.json(await getScenePlainTextIndex(req.params.id));
  } catch (err) {
    next(err);
  }
});

projectsRouter.post('/:id/search', async (req, res, next) => {
  try {
    const query = String(req.body?.query ?? '');
    res.json({ hits: await searchProject(req.params.id, query) });
  } catch (err) {
    next(err);
  }
});

projectsRouter.get('/:id/database', async (req, res, next) => {
  try {
    res.json(await getDatabase(req.params.id));
  } catch (err) {
    next(err);
  }
});

projectsRouter.put('/:id/database', async (req, res, next) => {
  try {
    const parsed = projectDatabaseSchema.parse(req.body);
    res.json(await saveDatabase(req.params.id, parsed));
  } catch (err) {
    next(err);
  }
});

projectsRouter.get('/:id/timeline', async (req, res, next) => {
  try {
    res.json(await getTimeline(req.params.id));
  } catch (err) {
    next(err);
  }
});

projectsRouter.put('/:id/timeline', async (req, res, next) => {
  try {
    const parsed = timelineDataSchema.parse(req.body);
    res.json(await saveTimeline(req.params.id, parsed));
  } catch (err) {
    next(err);
  }
});

projectsRouter.get('/:id/boards', async (req, res, next) => {
  try {
    res.json(await listBoards(req.params.id));
  } catch (err) {
    next(err);
  }
});

projectsRouter.post('/:id/boards', async (req, res, next) => {
  try {
    const parsed = pinboardSchema.parse(req.body);
    res.status(201).json(await saveBoard(req.params.id, parsed));
  } catch (err) {
    next(err);
  }
});

projectsRouter.put('/:id/boards/:boardId', async (req, res, next) => {
  try {
    const parsed = pinboardSchema.parse({ ...req.body, id: req.params.boardId });
    res.json(await saveBoard(req.params.id, parsed));
  } catch (err) {
    next(err);
  }
});

projectsRouter.delete('/:id/boards/:boardId', async (req, res, next) => {
  try {
    await deleteBoard(req.params.id, req.params.boardId);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});
