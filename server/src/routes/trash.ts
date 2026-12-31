import { Router } from 'express';
import {
  emptyTrash,
  listTrash,
  purgeTrashItem,
  restoreSceneFromTrash
} from '../services/trashService.js';

export const trashRouter = Router({ mergeParams: true });

trashRouter.get('/', async (req, res, next) => {
  try {
    const projectId = (req.params as Record<string, string>).id;
    const items = await listTrash(projectId);
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

trashRouter.post('/:trashId/restore', async (req, res, next) => {
  try {
    const params = req.params as Record<string, string>;
    const result = await restoreSceneFromTrash(params.id, params.trashId);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

trashRouter.delete('/:trashId', async (req, res, next) => {
  try {
    const params = req.params as Record<string, string>;
    await purgeTrashItem(params.id, params.trashId);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

trashRouter.delete('/', async (req, res, next) => {
  try {
    const projectId = (req.params as Record<string, string>).id;
    await emptyTrash(projectId);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});
