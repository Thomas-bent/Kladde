import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { saveSettings, setSettingsFilePathForTests } from '../services/settingsService.js';
import { waitForPendingAutoSnapshots } from '../services/snapshotService.js';

function binaryParser(res: NodeJS.ReadableStream, cb: (err: Error | null, body: Buffer) => void) {
  const chunks: Buffer[] = [];
  res.on('data', (c: Buffer) => chunks.push(c));
  res.on('end', () => cb(null, Buffer.concat(chunks)));
  res.on('error', (err: Error) => cb(err, Buffer.alloc(0)));
}

describe('Exposé & Pitch Generator API', () => {
  let tmpDir: string;
  let projectsDir: string;
  let projectId: string;
  const app = createApp();

  beforeAll(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'kladde-expose-test-'));
    projectsDir = path.join(tmpDir, 'projects');
    setSettingsFilePathForTests(path.join(tmpDir, 'app-settings.json'));
    await saveSettings({ projectsRootDir: projectsDir, autoBackupIntervalMinutes: 0, normseiteCharsPerPage: 1500 });

    const createRes = await request(app)
      .post('/api/projects')
      .send({
        title: 'Nachtzug nach Lübeck',
        subtitle: 'Ein hanseatischer Spannungsroman',
        author: 'Klara Berger',
        genre: 'Thriller',
        language: 'de',
        wordGoal: 60000
      });
    expect(createRes.status).toBe(201);
    projectId = createRes.body.id as string;
    const project = createRes.body;
    const scene1Id = project.chapters[0].scenes[0].id as string;

    // Seed entities (characters + location)
    const dbRes = await request(app)
      .put(`/api/projects/${projectId}/database`)
      .send({
        entities: [
          {
            id: 'ent_klara',
            type: 'character',
            name: 'Hanna Falk',
            aliases: ['Hanna'],
            shortDescription: 'Eine erfahrene Bahnermittlerin mit fotografischem Gedächtnis.',
            color: '#8C5A3C',
            fields: {
              Rolle: 'Protagonistin',
              Motivation: 'Ihren verschwundenen Bruder finden',
              Konflikt: 'Misstrauen gegenüber der eigenen Dienststelle',
              Alter: '38'
            },
            notes: '',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          },
          {
            id: 'ent_ort',
            type: 'location',
            name: 'Hauptbahnhof Lübeck',
            aliases: [],
            shortDescription: 'Backsteinbau im dichten Herbstnebel.',
            color: '#3E6F64',
            fields: {},
            notes: '',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          }
        ],
        relationships: []
      });
    expect(dbRes.status).toBe(200);

    // Update project with plotline, chapter summary, and scene metadata
    const updatedProj = {
      ...project,
      plotlines: [
        {
          id: 'pl_main',
          name: 'Die Verschwörung',
          color: '#8C5A3C',
          description: 'Eine Serie sabotierter Güterzüge führt in den Hafen.'
        }
      ],
      chapters: [
        {
          ...project.chapters[0],
          title: 'Kapitel 1: Abfahrt im Nebel',
          summary: 'Hanna entdeckt eine rätselhafte Fahrkarte im Nachlass ihres Bruders.',
          scenes: [
            {
              ...project.chapters[0].scenes[0],
              id: scene1Id,
              title: 'Gleis 4',
              summary: 'Im letzten Nachtzug begegnet Hanna einem unbekannten Zeugen.',
              povEntityId: 'ent_klara',
              locationEntityId: 'ent_ort',
              plotlineId: 'pl_main'
            }
          ]
        }
      ]
    };
    const saveProjRes = await request(app).put(`/api/projects/${projectId}`).send(updatedProj);
    expect(saveProjRes.status).toBe(200);

    // Save scene prose so word/char count and Normseiten are populated
    const scnRes = await request(app).get(`/api/projects/${projectId}/scenes/${scene1Id}`);
    expect(scnRes.status).toBe(200);
    const sampleText =
      'Der Regen peitschte gegen die hohen Fenster des Bahnhofs. Hanna Falk hielt die vergilbte Fahrkarte fest in ihrer Manteltasche und spähte durch den dichten Nebel auf das verlassene Gleis vier. '.repeat(
        10
      );
    const saveScnRes = await request(app)
      .put(`/api/projects/${projectId}/scenes/${scene1Id}`)
      .send({
        ...scnRes.body,
        plainText: sampleText,
        content: {
          type: 'doc',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: sampleText }] }]
        }
      });
    expect(saveScnRes.status).toBe(200);
  });

  afterAll(async () => {
    setSettingsFilePathForTests(null);
    await waitForPendingAutoSnapshots();
    await fs.rm(tmpDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  });

  it('generates a complete German Markdown exposé with metadata, pitch, target audience, characters, plotlines, and scenes', async () => {
    const res = await request(app)
      .post(`/api/projects/${projectId}/export/expose/markdown`)
      .send({
        pitch: 'Ein einziger Nachtzug entscheidet über Wahrheit oder Verrat.',
        targetAudience: 'Leserinnen und Leser von skandinavischen und norddeutschen Thrillern.',
        includeCharacters: true,
        includePlotlines: true,
        includeSceneSummaries: true
      });

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/markdown/i);
    expect(res.headers['content-disposition']).toContain('nachtzug-nach-luebeck-expose.md');

    const md = res.text;
    expect(md).toContain('# Exposé: Nachtzug nach Lübeck');
    expect(md).toContain('Klara Berger');
    expect(md).toContain('Thriller');
    expect(md).toContain('Wörter');
    expect(md).toContain('Normseiten');
    expect(md).toContain('Wortziel-Fortschritt');
    expect(md).toContain('Ein einziger Nachtzug entscheidet über Wahrheit oder Verrat.');
    expect(md).toContain('Leserinnen und Leser von skandinavischen und norddeutschen Thrillern.');
    expect(md).toContain('## Handlungsstränge');
    expect(md).toContain('Die Verschwörung');
    expect(md).toContain('Eine Serie sabotierter Güterzüge führt in den Hafen.');
    expect(md).toContain('## Hauptfiguren');
    expect(md).toContain('### Hanna Falk');
    expect(md).toContain('Protagonistin');
    expect(md).toContain('Ihren verschwundenen Bruder finden');
    expect(md).toContain('Misstrauen gegenüber der eigenen Dienststelle');
    expect(md).toContain('## Handlungsübersicht (Kapitel & Szenen)');
    expect(md).toContain('Kapitel 1: Abfahrt im Nebel');
    expect(md).toContain('Hanna entdeckt eine rätselhafte Fahrkarte im Nachlass ihres Bruders.');
    expect(md).toContain('Gleis 4');
    expect(md).toContain('Im letzten Nachtzug begegnet Hanna einem unbekannten Zeugen.');
    expect(md).toContain('POV: Hanna Falk');
    expect(md).toContain('Ort: Hauptbahnhof Lübeck');
  });

  it('respects boolean toggle options when omitting characters, plotlines, and scene summaries', async () => {
    const res = await request(app)
      .post(`/api/projects/${projectId}/export/expose/markdown`)
      .send({
        includeCharacters: false,
        includePlotlines: false,
        includeSceneSummaries: false
      });

    expect(res.status).toBe(200);
    expect(res.text).not.toContain('## Hauptfiguren');
    expect(res.text).not.toContain('## Handlungsstränge');
    expect(res.text).not.toContain('Im letzten Nachtzug begegnet Hanna');
    expect(res.text).toContain('Kapitel 1: Abfahrt im Nebel');
    expect(res.text).toContain('Hanna entdeckt eine rätselhafte Fahrkarte');
  });

  it('generates a valid DOCX exposé with OOXML PK magic bytes and > 2000 bytes', async () => {
    const res = await request(app)
      .post(`/api/projects/${projectId}/export/expose/docx`)
      .buffer(true)
      .parse(binaryParser)
      .send({
        pitch: 'Ein einziger Nachtzug entscheidet über Wahrheit oder Verrat.',
        targetAudience: 'Thriller-Leserschaft ab 16 Jahren.',
        includeCharacters: true,
        includePlotlines: true,
        includeSceneSummaries: true
      });

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain(
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    );
    expect(res.headers['content-disposition']).toContain('nachtzug-nach-luebeck-expose.docx');

    const buf = res.body as Buffer;
    expect(Buffer.isBuffer(buf)).toBe(true);
    expect(buf.length).toBeGreaterThan(2000);
    expect(buf.subarray(0, 2).toString('ascii')).toBe('PK');
  });

  it('returns 404 for unknown project IDs on both markdown and docx endpoints', async () => {
    const mdRes = await request(app)
      .post('/api/projects/does-not-exist-xyz/export/expose/markdown')
      .send({
        includeCharacters: true,
        includePlotlines: true,
        includeSceneSummaries: true
      });
    expect(mdRes.status).toBe(404);

    const docxRes = await request(app)
      .post('/api/projects/does-not-exist-xyz/export/expose/docx')
      .send({
        includeCharacters: true,
        includePlotlines: true,
        includeSceneSummaries: true
      });
    expect(docxRes.status).toBe(404);
  });
});
