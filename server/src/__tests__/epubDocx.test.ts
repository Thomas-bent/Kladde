import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { parseDocxBuffer } from '../services/docxImportService.js';
import { saveSettings, setSettingsFilePathForTests } from '../services/settingsService.js';
import { waitForPendingAutoSnapshots } from '../services/snapshotService.js';

function binaryParser(res: NodeJS.ReadableStream, cb: (err: Error | null, body: Buffer) => void) {
  const chunks: Buffer[] = [];
  res.on('data', (chunk: Buffer) => chunks.push(chunk));
  res.on('end', () => cb(null, Buffer.concat(chunks)));
  res.on('error', (err: Error) => cb(err, Buffer.alloc(0)));
}

describe('EPUB 3 Export & DOCX Import API', () => {
  let tmpDir: string;
  let projectsDir: string;
  let projectId: string;
  let sourceProject: {
    id: string;
    title: string;
    author: string;
    chapters: Array<{ id: string; title: string; scenes: Array<{ id: string; title: string }> }>;
  };
  const app = createApp();

  beforeAll(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'kladde-epub-docx-test-'));
    projectsDir = path.join(tmpDir, 'projects');
    setSettingsFilePathForTests(path.join(tmpDir, 'app-settings.json'));
    await saveSettings({ projectsRootDir: projectsDir, autoBackupIntervalMinutes: 0 });

    const demoRes = await request(app).post('/api/projects/demo');
    expect(demoRes.status).toBe(201);
    sourceProject = demoRes.body;
    projectId = sourceProject.id;

    // Enrich first scene with German umlauts, XML special characters, formatting marks, and block elements
    const firstSceneId = sourceProject.chapters[0].scenes[0].id;
    const scRes = await request(app).get(`/api/projects/${projectId}/scenes/${firstSceneId}`);
    expect(scRes.status).toBe(200);

    const richDoc = {
      ...scRes.body,
      plainText: 'Größer & älter <als> „überflüssig“ — Straße \'Test\'.',
      content: {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              { type: 'text', text: 'Größer & älter <als> "überflüssig" \'Test\' — ' },
              { type: 'text', text: 'fett', marks: [{ type: 'bold' }] },
              { type: 'text', text: ', ' },
              { type: 'text', text: 'kursiv', marks: [{ type: 'italic' }] },
              { type: 'text', text: ', ' },
              { type: 'text', text: 'unterstrichen', marks: [{ type: 'underline' }] },
              { type: 'text', text: ' und ' },
              { type: 'text', text: 'durchgestrichen', marks: [{ type: 'strike' }] },
              { type: 'hardBreak' },
              { type: 'text', text: 'Nächste Zeile in der Straße.' }
            ]
          },
          {
            type: 'heading',
            attrs: { level: 3 },
            content: [{ type: 'text', text: 'Abschnitt mit äöüÄÖÜß' }]
          },
          {
            type: 'blockquote',
            content: [
              {
                type: 'paragraph',
                content: [{ type: 'text', text: 'Ein Zitat im Nebel & Regen.' }]
              }
            ]
          },
          { type: 'horizontalRule' },
          {
            type: 'bulletList',
            content: [
              {
                type: 'listItem',
                content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Listenpunkt eins' }] }]
              }
            ]
          },
          {
            type: 'orderedList',
            content: [
              {
                type: 'listItem',
                content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Nummer eins' }] }]
              }
            ]
          },
          ...(scRes.body.content.content ?? [])
        ]
      }
    };

    const saveRes = await request(app)
      .put(`/api/projects/${projectId}/scenes/${firstSceneId}`)
      .send(richDoc);
    expect(saveRes.status).toBe(200);
  });

  afterAll(async () => {
    setSettingsFilePathForTests(null);
    await waitForPendingAutoSnapshots();
    await fs.rm(tmpDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  });

  it('exports a valid EPUB 3 archive with uncompressed mimetype, OPF, NAV, NCX, and escaped German XHTML', async () => {
    const res = await request(app)
      .post(`/api/projects/${projectId}/export/epub`)
      .send({ includeTitlePage: true, includeSceneTitles: true })
      .buffer(true)
      .parse(binaryParser);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/epub+zip');
    expect(res.headers['content-disposition']).toMatch(/attachment; filename=".*\.epub"/);

    const epubBuffer = res.body as Buffer;
    expect(epubBuffer[0]).toBe(0x50); // 'P'
    expect(epubBuffer[1]).toBe(0x4b); // 'K'

    // Verify first local file header is `mimetype` with compression method 0 (STORE)
    const compressionMethod = epubBuffer.readUInt16LE(8);
    const filenameLen = epubBuffer.readUInt16LE(26);
    const extraLen = epubBuffer.readUInt16LE(28);
    const firstName = epubBuffer.subarray(30, 30 + filenameLen).toString('ascii');
    const firstDataOffset = 30 + filenameLen + extraLen;
    const firstContent = epubBuffer
      .subarray(firstDataOffset, firstDataOffset + 'application/epub+zip'.length)
      .toString('ascii');

    expect(firstName).toBe('mimetype');
    expect(compressionMethod).toBe(0);
    expect(firstContent).toBe('application/epub+zip');

    const zip = await JSZip.loadAsync(epubBuffer);
    expect(await zip.file('mimetype')!.async('text')).toBe('application/epub+zip');

    const containerXml = await zip.file('META-INF/container.xml')!.async('text');
    expect(containerXml).toContain('OEBPS/content.opf');

    const contentOpf = await zip.file('OEBPS/content.opf')!.async('text');
    expect(contentOpf).toContain('version="3.0"');
    expect(contentOpf).toContain('<dc:identifier');
    expect(contentOpf).toContain('<dc:title>');
    expect(contentOpf).toContain('<dc:language>de</dc:language>');
    expect(contentOpf).toContain('dcterms:modified');
    expect(contentOpf).toContain('properties="nav"');

    const navXhtml = await zip.file('OEBPS/nav.xhtml')!.async('text');
    expect(navXhtml).toContain('epub:type="toc"');
    expect(navXhtml).toContain('chapter-01.xhtml');

    const tocNcx = await zip.file('OEBPS/toc.ncx')!.async('text');
    expect(tocNcx).toContain('<navMap>');

    const titleXhtml = await zip.file('OEBPS/title.xhtml')!.async('text');
    expect(titleXhtml).toContain('cover-accent');

    const stylesCss = await zip.file('OEBPS/styles.css')!.async('text');
    expect(stylesCss).toContain('Georgia');

    const chapter1 = await zip.file('OEBPS/chapter-01.xhtml')!.async('text');
    expect(chapter1).toContain('Größer &amp; älter &lt;als&gt; &quot;überflüssig&quot; &apos;Test&apos;');
    expect(chapter1).toContain('<strong>fett</strong>');
    expect(chapter1).toContain('<em>kursiv</em>');
    expect(chapter1).toContain('<u>unterstrichen</u>');
    expect(chapter1).toContain('<s>durchgestrichen</s>');
    expect(chapter1).toContain('<br/>');
    expect(chapter1).toContain('<blockquote>');
    expect(chapter1).toContain('<ul>');
    expect(chapter1).toContain('<ol>');
    expect(chapter1).toContain('* * *');
    expect(chapter1).toContain('äöüÄÖÜß');
  });

  it('round-trips a real exported DOCX through preview and commit preserving chapters, scenes, and umlauts', async () => {
    const docxExportRes = await request(app)
      .post(`/api/projects/${projectId}/export/docx`)
      .send({ format: 'book', includeTitlePage: false, includeSceneTitles: true })
      .buffer(true)
      .parse(binaryParser);

    expect(docxExportRes.status).toBe(200);
    const docxBuffer = docxExportRes.body as Buffer;
    expect(docxBuffer.length).toBeGreaterThan(500);

    // Preview
    const previewRes = await request(app)
      .post('/api/projects/import/docx/preview')
      .attach('file', docxBuffer, {
        filename: 'nebelhafen-test.docx',
        contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      });

    expect(previewRes.status).toBe(200);
    expect(previewRes.body.chapters.length).toBe(sourceProject.chapters.length);
    // The injected horizontalRule in scn_001 exports as `* * *`, which parseImportedText splits into +1 scene.
    const expectedSceneCount = sourceProject.chapters.reduce((sum, ch) => sum + ch.scenes.length, 0) + 1;
    expect(previewRes.body.totalScenes).toBe(expectedSceneCount);
    expect(previewRes.body.totalWords).toBeGreaterThan(50);

    const firstChapter = previewRes.body.chapters[0];
    expect(firstChapter.title).toBe(sourceProject.chapters[0].title);
    expect(firstChapter.scenes[0].title).toBe(sourceProject.chapters[0].scenes[0].title);
    expect(firstChapter.scenes[0].plainText).toContain('Größer & älter <als>');
    expect(firstChapter.scenes[0].plainText).toContain('Straße');
    expect(firstChapter.scenes[0].plainText).toContain('äöüÄÖÜß');

    // Commit as new project
    const commitRes = await request(app)
      .post('/api/projects/import/docx/commit')
      .field('mode', 'new')
      .field('title', 'DOCX Rückimport Test')
      .attach('file', docxBuffer, {
        filename: 'nebelhafen-test.docx',
        contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      });

    expect(commitRes.status).toBe(201);
    expect(commitRes.body.importedChapters).toBe(sourceProject.chapters.length);
    expect(commitRes.body.importedScenes).toBe(expectedSceneCount);
    expect(commitRes.body.project.title).toBe('DOCX Rückimport Test');
    expect(commitRes.body.project.chapters.length).toBe(sourceProject.chapters.length);

    const importedSceneId = commitRes.body.project.chapters[0].scenes[0].id as string;
    const importedSceneRes = await request(app).get(
      `/api/projects/${commitRes.body.project.id}/scenes/${importedSceneId}`
    );
    expect(importedSceneRes.status).toBe(200);
    expect(importedSceneRes.body.plainText).toContain('Größer & älter <als>');
    expect(importedSceneRes.body.plainText).toContain('äöüÄÖÜß');
  });

  it('parses German Word heading styles, entities, tabs, and breaks from document.xml', async () => {
    const zip = new JSZip();
    zip.file(
      'word/document.xml',
      `<?xml version="1.0" encoding="UTF-8"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p>
      <w:pPr><w:pStyle w:val="berschrift1"/></w:pPr>
      <w:r><w:t>Der &#228;u&#xDF;ere Sturm</w:t></w:r>
    </w:p>
    <w:p>
      <w:pPr><w:pStyle w:val="berschrift2"/></w:pPr>
      <w:r><w:t>Ankunft &amp; Abschied</w:t></w:r>
    </w:p>
    <w:p/>
    <w:p>
      <w:r><w:t>Hallo</w:t><w:tab/><w:t>Welt &lt;1&gt;</w:t><w:br/><w:t>Zweite Zeile</w:t></w:r>
    </w:p>
  </w:body>
</w:document>`
    );
    const buffer = await zip.generateAsync({ type: 'nodebuffer' });
    const parsed = await parseDocxBuffer(buffer, 'deutsch-stil.docx');

    expect(parsed.chapters.length).toBe(1);
    expect(parsed.chapters[0].title).toBe('Der äußere Sturm');
    expect(parsed.chapters[0].scenes.length).toBe(1);
    expect(parsed.chapters[0].scenes[0].title).toBe('Ankunft & Abschied');
    expect(parsed.chapters[0].scenes[0].plainText).toContain('Hallo Welt <1>');
    expect(parsed.chapters[0].scenes[0].plainText).toContain('Zweite Zeile');
  });

  it('returns 400 for invalid non-DOCX buffers, missing document.xml, and missing upload', async () => {
    const badRes = await request(app)
      .post('/api/projects/import/docx/preview')
      .attach('file', Buffer.from('this is not a docx file'), {
        filename: 'fake.docx',
        contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      });
    expect(badRes.status).toBe(400);

    const zipWithoutDoc = new JSZip();
    zipWithoutDoc.file('hello.txt', 'no word xml');
    const emptyDocx = await zipWithoutDoc.generateAsync({ type: 'nodebuffer' });
    const missingXmlRes = await request(app)
      .post('/api/projects/import/docx/commit')
      .field('mode', 'new')
      .attach('file', emptyDocx, {
        filename: 'missing.docx',
        contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      });
    expect(missingXmlRes.status).toBe(400);

    const noFileRes = await request(app).post('/api/projects/import/docx/preview');
    expect(noFileRes.status).toBe(400);
  });
});
