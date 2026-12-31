import { Router } from 'express';
import {
  analyzeProjectConsistency,
  generateStoryBibleMarkdown
} from '../services/consistencyService.js';

export const consistencyRouter = Router({ mergeParams: true });

consistencyRouter.get('/consistency', async (req, res, next) => {
  try {
    const projectId = (req.params as Record<string, string>).id;
    const report = await analyzeProjectConsistency(projectId);
    res.json(report);
  } catch (err) {
    next(err);
  }
});

consistencyRouter.get('/bible/markdown', async (req, res, next) => {
  try {
    const projectId = (req.params as Record<string, string>).id;
    const { filename, markdown } = await generateStoryBibleMarkdown(projectId);
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(markdown);
  } catch (err) {
    next(err);
  }
});
