import { Router } from 'express';
import {
  createSceneRevision,
  deleteSceneRevision,
  diffSceneRevision,
  listSceneRevisions,
  restoreSceneRevision
} from '../services/sceneRevisionService.js';

export const revisionsRouter = Router({ mergeParams: true });

revisionsRouter.get('/', async (req, res, next) => {
  try {
    const params = req.params as Record<string, string>;
    const revisions = await listSceneRevisions(params.id, params.sceneId);
    res.json({ revisions });
  } catch (err) {
    next(err);
  }
});

revisionsRouter.post('/', async (req, res, next) => {
  try {
    const params = req.params as Record<string, string>;
    const rawLabel = req.body?.label;
    if (rawLabel !== undefined && rawLabel !== null && typeof rawLabel !== 'string') {
      res.status(400).json({ error: 'Ungültiger Versionsname.' });
      return;
    }
    const revision = await createSceneRevision(
      params.id,
      params.sceneId,
      typeof rawLabel === 'string' ? rawLabel : undefined
    );
    res.status(201).json(revision);
  } catch (err) {
    next(err);
  }
});

revisionsRouter.get('/:revId/diff', async (req, res, next) => {
  try {
    const params = req.params as Record<string, string>;
    const diff = await diffSceneRevision(params.id, params.sceneId, params.revId);
    res.json(diff);
  } catch (err) {
    next(err);
  }
});

revisionsRouter.post('/:revId/restore', async (req, res, next) => {
  try {
    const params = req.params as Record<string, string>;
    const result = await restoreSceneRevision(params.id, params.sceneId, params.revId);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

revisionsRouter.delete('/:revId', async (req, res, next) => {
  try {
    const params = req.params as Record<string, string>;
    await deleteSceneRevision(params.id, params.sceneId, params.revId);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});
