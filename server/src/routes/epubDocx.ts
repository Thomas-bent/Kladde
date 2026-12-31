import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { slugify, type SceneDocument } from '@kladde/shared';
import { parseDocxBuffer } from '../services/docxImportService.js';
import { generateEpubBuffer } from '../services/epubService.js';
import {
  addChapter,
  addScene,
  createEmptyProject,
  getProject,
  getScene,
  saveProject
} from '../services/storageService.js';

export const epubDocxRouter = Router();

const MAX_DOCX_UPLOAD_BYTES = 20 * 1024 * 1024; // 20 MB

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_DOCX_UPLOAD_BYTES }
});

function handleDocxUpload(req: Request, res: Response, next: NextFunction) {
  upload.single('file')(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }
    if (err instanceof multer.MulterError) {
      const message =
        err.code === 'LIMIT_FILE_SIZE'
          ? 'Die DOCX-Datei ist zu groß (maximal 20 MB).'
          : `Upload-Fehler: ${err.message}`;
      next(Object.assign(new Error(message), { status: 400 }));
      return;
    }
    next(err);
  });
}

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

epubDocxRouter.post('/projects/:id/export/epub', async (req, res, next) => {
  try {
    const project = await getProject(req.params.id);
    const includeTitlePage = req.body?.includeTitlePage !== false;
    const includeSceneTitles = Boolean(req.body?.includeSceneTitles);
    const chapterIds = Array.isArray(req.body?.chapterIds)
      ? (req.body.chapterIds as string[])
      : undefined;

    const scenesMap = await loadScenesMap(req.params.id, chapterIds);
    const buffer = await generateEpubBuffer(project, scenesMap, {
      includeTitlePage,
      includeSceneTitles,
      chapterIds
    });

    const filename = `${slugify(project.title)}.epub`;
    res.setHeader('Content-Type', 'application/epub+zip');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', String(buffer.length));
    res.send(buffer);
  } catch (err) {
    next(err);
  }
});

epubDocxRouter.post('/projects/import/docx/preview', handleDocxUpload, async (req, res, next) => {
  try {
    if (!req.file?.buffer) {
      res.status(400).json({ error: 'Keine DOCX-Datei übermittelt.' });
      return;
    }
    const parsed = await parseDocxBuffer(
      req.file.buffer,
      req.file.originalname || 'manuskript.docx'
    );
    res.json(parsed);
  } catch (err) {
    next(err);
  }
});

epubDocxRouter.post('/projects/import/docx/commit', handleDocxUpload, async (req, res, next) => {
  try {
    if (!req.file?.buffer) {
      res.status(400).json({ error: 'Keine DOCX-Datei übermittelt.' });
      return;
    }

    const mode = req.body?.mode === 'new' ? 'new' : 'append';
    const targetProjectId = req.body?.targetProjectId
      ? String(req.body.targetProjectId).trim()
      : undefined;
    const titleOverride = req.body?.title ? String(req.body.title).trim() : '';

    if (mode === 'append') {
      if (!targetProjectId) {
        res.status(400).json({ error: 'Kein Zielprojekt angegeben.' });
        return;
      }
      await getProject(targetProjectId);
    }

    const parsed = await parseDocxBuffer(
      req.file.buffer,
      req.file.originalname || 'manuskript.docx'
    );

    let projectId: string;
    if (mode === 'new') {
      const created = await createEmptyProject({
        title: titleOverride || parsed.suggestedTitle,
        language: 'de',
        genre: 'Roman'
      });
      projectId = created.id;
      const proj = await getProject(projectId);
      proj.chapters = [];
      await saveProject(proj);
    } else {
      projectId = targetProjectId!;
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
    res.status(201).json({
      project: updatedProject,
      importedChapters: parsed.chapters.length,
      importedScenes: parsed.totalScenes
    });
  } catch (err) {
    next(err);
  }
});
