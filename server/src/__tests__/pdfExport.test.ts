import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { sanitizeWinAnsi } from '../services/pdfService.js';
import { saveSettings, setSettingsFilePathForTests } from '../services/settingsService.js';
import { waitForPendingAutoSnapshots } from '../services/snapshotService.js';

function binaryParser(res: NodeJS.ReadableStream, cb: (err: Error | null, body: Buffer) => void) {
  const chunks: Buffer[] = [];
  res.on('data', (c: Buffer) => chunks.push(c));
  res.on('end', () => cb(null, Buffer.concat(chunks)));
  res.on('error', (err: Error) => cb(err, Buffer.alloc(0)));
}

describe('PDF Export API & Service', () => {
  let tmpDir: string;
  let projectsDir: string;
  let projectId: string;
  let chapterIds: string[];
  const app = createApp();

  beforeAll(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'kladde-pdf-test-'));
    projectsDir = path.join(tmpDir, 'projects');
    setSettingsFilePathForTests(path.join(tmpDir, 'app-settings.json'));
    await saveSettings({ projectsRootDir: projectsDir, autoBackupIntervalMinutes: 0 });

    const demoRes = await request(app).post('/api/projects/demo');
    expect(demoRes.status).toBe(201);
    projectId = demoRes.body.id as string;
    chapterIds = (demoRes.body.chapters as Array<{ id: string }>).map((c) => c.id);

    // Add rich TipTap content with German umlauts, typographic quotes, dashes, ellipsis,
    // unsupported Unicode symbols, headings, blockquotes, lists, horizontal rules, and marks.
    const sceneRes = await request(app).get(`/api/projects/${projectId}/scenes/scn_001`);
    expect(sceneRes.status).toBe(200);
    const richDoc = {
      ...sceneRes.body,
      plainText: '„Größer, älter, überflüssig…“ – »Straße« € 12,50 → Test ★ 😀',
      content: {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            attrs: { textAlign: 'justify' },
            content: [
              { type: 'text', text: '„Größer, älter, überflüssig…“ – ' },
              { type: 'text', text: 'fett', marks: [{ type: 'bold' }] },
              { type: 'text', text: ', ' },
              { type: 'text', text: 'kursiv', marks: [{ type: 'italic' }] },
              { type: 'text', text: ', ' },
              { type: 'text', text: 'unterstrichen', marks: [{ type: 'underline' }] },
              { type: 'text', text: ' und ' },
              { type: 'text', text: 'durchgestrichen', marks: [{ type: 'strike' }] },
              { type: 'text', text: '. »Straße« — «Wunder» 12,50\u00a0€ → ★ 😀' }
            ]
          },
          {
            type: 'heading',
            attrs: { level: 2 },
            content: [{ type: 'text', text: 'Zwischenüberschrift mit äöüÄÖÜß' }]
          },
          {
            type: 'blockquote',
            content: [
              {
                type: 'paragraph',
                content: [{ type: 'text', text: 'Ein Zitat aus dem Nebelhafen – voller Rätsel…' }]
              }
            ]
          },
          { type: 'horizontalRule' },
          {
            type: 'bulletList',
            content: [
              {
                type: 'listItem',
                content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Erster Punkt mit „Anführung“' }] }]
              },
              {
                type: 'listItem',
                content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Zweiter Punkt mit Zeilenumbruch' }, { type: 'hardBreak' }, { type: 'text', text: 'und Fortsetzung' }] }]
              }
            ]
          },
          {
            type: 'orderedList',
            content: [
              {
                type: 'listItem',
                content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Nummer eins' }] }]
              },
              {
                type: 'listItem',
                content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Nummer zwei' }] }]
              }
            ]
          },
          ...(sceneRes.body.content.content ?? [])
        ]
      }
    };
    const saveRes = await request(app)
      .put(`/api/projects/${projectId}/scenes/scn_001`)
      .send(richDoc);
    expect(saveRes.status).toBe(200);
  });

  afterAll(async () => {
    setSettingsFilePathForTests(null);
    await waitForPendingAutoSnapshots();
    await fs.rm(tmpDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  });

  it('preserves German WinAnsi characters and sanitizes unsupported Unicode', () => {
    const input = 'äöüÄÖÜß „Hallo…“ »Welt« – — €\u202f10\u2009→\u2011★ 😀';
    const out = sanitizeWinAnsi(input);
    expect(out).toBe('äöüÄÖÜß „Hallo…“ »Welt« – — € 10 ->-* ');
  });

  it('exports valid DIN A4 PDF with German text and magic bytes', async () => {
    const res = await request(app)
      .post(`/api/projects/${projectId}/export/pdf`)
      .send({ preset: 'a4', includeTitlePage: true, includeSceneTitles: false })
      .buffer(true)
      .parse(binaryParser);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/pdf');
    expect(res.headers['content-disposition']).toMatch(/attachment; filename=".*\.pdf"/);
    expect(res.headers['content-disposition']).not.toContain('-a5.pdf');
    expect(res.headers['content-disposition']).not.toContain('-normseite.pdf');
    expect(res.body.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(res.body.length).toBeGreaterThan(1500);
  });

  it('exports valid Taschenbuch A5 PDF', async () => {
    const res = await request(app)
      .post(`/api/projects/${projectId}/export/pdf`)
      .send({ preset: 'a5', includeTitlePage: true, includeSceneTitles: true })
      .buffer(true)
      .parse(binaryParser);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/pdf');
    expect(res.headers['content-disposition']).toContain('-a5.pdf');
    expect(res.body.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(res.body.length).toBeGreaterThan(1500);
  });

  it('exports valid Normseite 30x60 PDF', async () => {
    const res = await request(app)
      .post(`/api/projects/${projectId}/export/pdf`)
      .send({ preset: 'normseite', includeTitlePage: true, includeSceneTitles: true })
      .buffer(true)
      .parse(binaryParser);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/pdf');
    expect(res.headers['content-disposition']).toContain('-normseite.pdf');
    expect(res.body.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(res.body.length).toBeGreaterThan(1500);
  });

  it('filters chapters when chapterIds is specified', async () => {
    expect(chapterIds.length).toBeGreaterThanOrEqual(2);
    const fullRes = await request(app)
      .post(`/api/projects/${projectId}/export/pdf`)
      .send({ preset: 'a4', includeTitlePage: false, includeSceneTitles: false })
      .buffer(true)
      .parse(binaryParser);

    const singleRes = await request(app)
      .post(`/api/projects/${projectId}/export/pdf`)
      .send({
        preset: 'a4',
        includeTitlePage: false,
        includeSceneTitles: false,
        chapterIds: [chapterIds[0]]
      })
      .buffer(true)
      .parse(binaryParser);

    expect(fullRes.status).toBe(200);
    expect(singleRes.status).toBe(200);
    expect(singleRes.body.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(singleRes.body.length).toBeGreaterThan(1500);
    expect(singleRes.body.length).toBeLessThan(fullRes.body.length);
  });
});
