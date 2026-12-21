import fs from 'node:fs/promises';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { createId } from '@kladde/shared';
import { assertInsideDir, getProjectDir } from '../services/storageService.js';

export const assetsRouter = Router({ mergeParams: true });

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Nur Bilddateien (PNG, JPG, WebP, GIF) sind erlaubt.'));
    }
  }
});

const EXT_BY_MIME: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif'
};

assetsRouter.get('/', async (req, res, next) => {
  try {
    const projectId = (req.params as Record<string, string>).id;
    const dir = await getProjectDir(projectId);
    const assetsDir = path.join(dir, 'assets');
    await fs.mkdir(assetsDir, { recursive: true });
    const files = await fs.readdir(assetsDir);
    res.json({ assets: files.filter((f) => /\.(png|jpe?g|webp|gif)$/i.test(f)) });
  } catch (err) {
    next(err);
  }
});

assetsRouter.post('/', upload.single('file'), async (req, res, next) => {
  try {
    const projectId = (req.params as Record<string, string>).id;
    if (!req.file) {
      res.status(400).json({ error: 'Keine Datei übermittelt.' });
      return;
    }
    const dir = await getProjectDir(projectId);
    const assetsDir = path.join(dir, 'assets');
    await fs.mkdir(assetsDir, { recursive: true });

    const ext = EXT_BY_MIME[req.file.mimetype] ?? '.png';
    const filename = `${createId('img')}${ext}`;
    const target = assertInsideDir(assetsDir, path.join(assetsDir, filename));
    await fs.writeFile(target, req.file.buffer);
    res.status(201).json({ filename, url: `/api/projects/${projectId}/assets/${filename}` });
  } catch (err) {
    next(err);
  }
});

assetsRouter.get('/:filename', async (req, res, next) => {
  try {
    const params = req.params as Record<string, string>;
    const filename = path.basename(params.filename);
    const dir = await getProjectDir(params.id);
    const assetsDir = path.join(dir, 'assets');
    const filePath = assertInsideDir(assetsDir, path.join(assetsDir, filename));
    res.sendFile(filePath);
  } catch (err) {
    next(err);
  }
});

assetsRouter.delete('/:filename', async (req, res, next) => {
  try {
    const params = req.params as Record<string, string>;
    const filename = path.basename(params.filename);
    const dir = await getProjectDir(params.id);
    const assetsDir = path.join(dir, 'assets');
    const filePath = assertInsideDir(assetsDir, path.join(assetsDir, filename));
    await fs.rm(filePath, { force: true });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});
