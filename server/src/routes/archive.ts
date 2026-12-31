import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import {
  exportProjectZipBuffer,
  importProjectZipBuffer
} from '../services/projectArchiveService.js';

export const archiveRouter = Router();

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES }
});

function handleArchiveUpload(req: Request, res: Response, next: NextFunction) {
  upload.single('file')(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }
    if (err instanceof multer.MulterError) {
      const message =
        err.code === 'LIMIT_FILE_SIZE'
          ? 'Das Archiv ist zu groß (maximal 25 MB).'
          : `Upload-Fehler: ${err.message}`;
      next(Object.assign(new Error(message), { status: 400 }));
      return;
    }
    next(err);
  });
}

archiveRouter.get('/projects/:id/archive/zip', async (req, res, next) => {
  try {
    const { filename, buffer } = await exportProjectZipBuffer(req.params.id);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', String(buffer.length));
    res.send(buffer);
  } catch (err) {
    next(err);
  }
});

archiveRouter.post('/projects/import/zip', handleArchiveUpload, async (req, res, next) => {
  try {
    if (!req.file?.buffer) {
      res.status(400).json({ error: 'Keine ZIP-Datei übermittelt.' });
      return;
    }
    const rawTitle = req.body?.title;
    const titleOverride =
      typeof rawTitle === 'string' && rawTitle.trim() ? rawTitle.trim() : undefined;
    const project = await importProjectZipBuffer(req.file.buffer, titleOverride);
    res.status(201).json({ project });
  } catch (err) {
    next(err);
  }
});
