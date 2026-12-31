import { Router } from 'express';
import { parseImportedText, slugify, type SceneDocument } from '@kladde/shared';
import { generateDocxBuffer } from '../services/docxService.js';
import { generateMarkdown } from '../services/markdownService.js';
import { generatePdfBuffer, type PdfPreset } from '../services/pdfService.js';
import {
  addChapter,
  addScene,
  createEmptyProject,
  getProject,
  getScene,
  saveProject
} from '../services/storageService.js';

export const exportImportRouter = Router();

async function loadScenesMap(projectId: string, chapterIds?: string[]): Promise<Record<string, SceneDocument>> {
  const project = await getProject(projectId);
  const map: Record<string, SceneDocument> = {};
  for (const ch of project.chapters) {
    if (chapterIds && chapterIds.length > 0 && !chapterIds.includes(ch.id)) continue;
    for (const sc of ch.scenes) {
      try {
        map[sc.id] = await getScene(projectId, sc.id);
      } catch {
        // missing scene doc
      }
    }
  }
  return map;
}

exportImportRouter.post('/projects/:id/export/docx', async (req, res, next) => {
  try {
    const project = await getProject(req.params.id);
    const format = req.body?.format === 'normseite' ? 'normseite' : 'book';
    const includeTitlePage = req.body?.includeTitlePage !== false;
    const includeSceneTitles = Boolean(req.body?.includeSceneTitles);
    const chapterIds = Array.isArray(req.body?.chapterIds) ? (req.body.chapterIds as string[]) : undefined;

    const scenesMap = await loadScenesMap(req.params.id, chapterIds);
    const buffer = await generateDocxBuffer(project, scenesMap, {
      format,
      includeTitlePage,
      includeSceneTitles,
      chapterIds
    });

    const filename = `${slugify(project.title)}${format === 'normseite' ? '-normseite' : ''}.docx`;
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

exportImportRouter.post('/projects/:id/export/pdf', async (req, res, next) => {
  try {
    const project = await getProject(req.params.id);
    const rawPreset = req.body?.preset;
    const preset: PdfPreset =
      rawPreset === 'a5' || rawPreset === 'normseite' ? rawPreset : 'a4';
    const includeTitlePage = req.body?.includeTitlePage !== false;
    const includeSceneTitles = Boolean(req.body?.includeSceneTitles);
    const chapterIds = Array.isArray(req.body?.chapterIds) ? (req.body.chapterIds as string[]) : undefined;

    const scenesMap = await loadScenesMap(req.params.id, chapterIds);
    const buffer = await generatePdfBuffer(project, scenesMap, {
      preset,
      includeTitlePage,
      includeSceneTitles,
      chapterIds
    });

    const suffix = preset === 'a4' ? '' : `-${preset}`;
    const filename = `${slugify(project.title)}${suffix}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  } catch (err) {
    next(err);
  }
});

exportImportRouter.post('/projects/:id/export/markdown', async (req, res, next) => {
  try {
    const project = await getProject(req.params.id);
    const includeFrontmatter = req.body?.includeFrontmatter !== false;
    const includeSceneTitles = req.body?.includeSceneTitles !== false;
    const chapterIds = Array.isArray(req.body?.chapterIds) ? (req.body.chapterIds as string[]) : undefined;

    const scenesMap = await loadScenesMap(req.params.id, chapterIds);
    const md = generateMarkdown(project, scenesMap, {
      includeFrontmatter,
      includeSceneTitles,
      chapterIds
    });

    const filename = `${slugify(project.title)}.md`;
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(md);
  } catch (err) {
    next(err);
  }
});

exportImportRouter.post('/projects/import/preview', async (req, res, next) => {
  try {
    const text = String(req.body?.text ?? '');
    const filename = String(req.body?.filename ?? 'manuskript.md');
    if (!text.trim()) {
      res.status(400).json({ error: 'Die Datei ist leer.' });
      return;
    }
    res.json(parseImportedText(text, filename));
  } catch (err) {
    next(err);
  }
});

exportImportRouter.post('/projects/import/commit', async (req, res, next) => {
  try {
    const mode = req.body?.mode === 'new' ? 'new' : 'append';
    const text = String(req.body?.text ?? '');
    const filename = String(req.body?.filename ?? 'manuskript.md');
    const targetProjectId = req.body?.targetProjectId ? String(req.body.targetProjectId) : undefined;
    const titleOverride = req.body?.title ? String(req.body.title).trim() : '';

    const parsed = parseImportedText(text, filename);

    let projectId: string;
    let clearInitialEmpty = false;
    if (mode === 'new') {
      const created = await createEmptyProject({
        title: titleOverride || parsed.suggestedTitle,
        language: 'de',
        genre: 'Roman'
      });
      projectId = created.id;
      clearInitialEmpty = true;
    } else {
      if (!targetProjectId) {
        res.status(400).json({ error: 'Kein Zielprojekt angegeben.' });
        return;
      }
      projectId = targetProjectId;
    }

    if (clearInitialEmpty) {
      const proj = await getProject(projectId);
      proj.chapters = [];
      await saveProject(proj);
    }

    for (const ch of parsed.chapters) {
      const { chapter } = await addChapter(projectId, ch.title);
      for (const sc of ch.scenes) {
        await addScene(
          projectId,
          chapter.id,
          { title: sc.title, status: 'entwurf' },
          { content: sc.content, plainText: sc.plainText }
        );
      }
    }

    const updatedProject = await getProject(projectId);
    res.status(201).json({ project: updatedProject, importedChapters: parsed.chapters.length, importedScenes: parsed.totalScenes });
  } catch (err) {
    next(err);
  }
});
