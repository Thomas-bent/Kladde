import { Router } from 'express';
import { z } from 'zod';
import {
  generateExposeDocxBuffer,
  generateExposeMarkdown
} from '../services/exposeService.js';

const exposeOptionsSchema = z.object({
  pitch: z.string().max(10000).optional(),
  targetAudience: z.string().max(2000).optional(),
  includeCharacters: z.boolean().default(true),
  includePlotlines: z.boolean().default(true),
  includeSceneSummaries: z.boolean().default(true)
});

export const exposeRouter = Router({ mergeParams: true });

exposeRouter.post('/export/expose/markdown', async (req, res, next) => {
  try {
    const projectId = (req.params as Record<string, string>).id;
    const options = exposeOptionsSchema.parse(req.body ?? {});
    const { filename, markdown } = await generateExposeMarkdown(projectId, options);
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(markdown);
  } catch (err) {
    next(err);
  }
});

exposeRouter.post('/export/expose/docx', async (req, res, next) => {
  try {
    const projectId = (req.params as Record<string, string>).id;
    const options = exposeOptionsSchema.parse(req.body ?? {});
    const { filename, buffer } = await generateExposeDocxBuffer(projectId, options);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  } catch (err) {
    next(err);
  }
});
