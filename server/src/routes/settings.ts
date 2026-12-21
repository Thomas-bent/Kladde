import { Router } from 'express';
import { loadSettings, saveSettings } from '../services/settingsService.js';

export const settingsRouter = Router();

settingsRouter.get('/', async (_req, res, next) => {
  try {
    const settings = await loadSettings();
    res.json(settings);
  } catch (err) {
    next(err);
  }
});

settingsRouter.put('/', async (req, res, next) => {
  try {
    const updated = await saveSettings(req.body ?? {});
    res.json(updated);
  } catch (err) {
    next(err);
  }
});
