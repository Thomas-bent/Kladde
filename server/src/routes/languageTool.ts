import { Router } from 'express';
import { languageToolCheckSchema } from '@kladde/shared';
import { checkWithLanguageTool } from '../services/languageToolService.js';

export const languageToolRouter = Router();

languageToolRouter.post('/check', async (req, res, next) => {
  try {
    const parsed = languageToolCheckSchema.parse(req.body);
    const matches = await checkWithLanguageTool(parsed.text, parsed.language);
    res.json({ matches });
  } catch (err) {
    next(err);
  }
});
