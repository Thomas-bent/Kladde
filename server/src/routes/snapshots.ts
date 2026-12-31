import { Router } from 'express';
import {
  createSnapshot,
  deleteSnapshot,
  listSnapshots,
  restoreSnapshot
} from '../services/snapshotService.js';
import { diffSnapshotAgainstCurrent } from '../services/snapshotDiffService.js';

export const snapshotsRouter = Router({ mergeParams: true });

snapshotsRouter.get('/', async (req, res, next) => {
  try {
    const projectId = (req.params as Record<string, string>).id;
    res.json({ snapshots: await listSnapshots(projectId) });
  } catch (err) {
    next(err);
  }
});

snapshotsRouter.post('/', async (req, res, next) => {
  try {
    const projectId = (req.params as Record<string, string>).id;
    const label = String(req.body?.label ?? 'Manueller Snapshot');
    const snap = await createSnapshot(projectId, label, 'manual');
    res.status(201).json(snap);
  } catch (err) {
    next(err);
  }
});

snapshotsRouter.get('/:snapId/diff', async (req, res, next) => {
  try {
    const params = req.params as Record<string, string>;
    const diff = await diffSnapshotAgainstCurrent(params.id, params.snapId);
    res.json(diff);
  } catch (err) {
    next(err);
  }
});

snapshotsRouter.post('/:snapId/restore', async (req, res, next) => {
  try {
    const params = req.params as Record<string, string>;
    const safety = await restoreSnapshot(params.id, params.snapId);
    res.json({ restored: params.snapId, safetySnapshot: safety });
  } catch (err) {
    next(err);
  }
});

snapshotsRouter.delete('/:snapId', async (req, res, next) => {
  try {
    const params = req.params as Record<string, string>;
    await deleteSnapshot(params.id, params.snapId);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});
