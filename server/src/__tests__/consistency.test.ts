import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { saveSettings, setSettingsFilePathForTests } from '../services/settingsService.js';
import { waitForPendingAutoSnapshots } from '../services/snapshotService.js';
import type { ConsistencyIssue, ConsistencyReport } from '../services/consistencyService.js';

describe('Manuscript Consistency Checker & Story Bible Export', () => {
  let tmpDir: string;
  let projectsDir: string;
  const app = createApp();
  let projectId: string;
  let scene2Id: string;
  let scene3Id: string;

  beforeAll(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'kladde-consistency-'));
    projectsDir = path.join(tmpDir, 'projects');
    setSettingsFilePathForTests(path.join(tmpDir, 'app-settings.json'));
    await saveSettings({ projectsRootDir: projectsDir, autoBackupIntervalMinutes: 0 });

    // Create base project
    const createRes = await request(app)
      .post('/api/projects')
      .send({
        title: 'Nebel über Föhr',
        subtitle: 'Ein Küstenkrimi',
        author: 'Mara Lindner',
        genre: 'Krimi',
        language: 'de'
      });
    expect(createRes.status).toBe(201);
    projectId = createRes.body.id as string;

    const project = createRes.body;
    const chapter1Id = project.chapters[0].id as string;
    const scene1Id = project.chapters[0].scenes[0].id as string;

    // Add second scene (will have chronological inversion)
    const addScn2 = await request(app)
      .post(`/api/projects/${projectId}/scenes`)
      .send({
        chapterId: chapter1Id,
        title: 'Rückkehr zum Hafen',
        summary: 'Mara sucht Spuren am Anleger.',
        povEntityId: 'ent_deleted_pov',
        locationEntityId: 'ent_deleted_loc',
        plotlineId: 'pl_main',
        timelineDate: '2026-10-14 09:00',
        timelineOrder: 2
      });
    expect(addScn2.status).toBe(201);
    scene2Id = addScn2.body.sceneMeta.id as string;

    // Add third scene (empty, missing summary/POV/plotline)
    const addScn3 = await request(app)
      .post(`/api/projects/${projectId}/scenes`)
      .send({
        chapterId: chapter1Id,
        title: 'Leeres Fragment',
        summary: '',
        plotlineId: 'pl_deleted_line',
        timelineOrder: 3
      });
    expect(addScn3.status).toBe(201);
    scene3Id = addScn3.body.sceneMeta.id as string;

    // Add an empty chapter
    const addEmptyCh = await request(app)
      .post(`/api/projects/${projectId}/chapters`)
      .send({ title: 'Kapitel 2 (leer)', summary: '' });
    expect(addEmptyCh.status).toBe(201);

    // Update project metadata with plotlines & scene 1 date later than scene 2
    const projRes = await request(app).get(`/api/projects/${projectId}`);
    const updatedProj = projRes.body;
    updatedProj.plotlines = [
      {
        id: 'pl_main',
        name: 'Haupthandlung',
        color: '#8C5A3C',
        description: 'Aufklärung des Vermisstenfalls'
      },
      {
        id: 'pl_secret',
        name: 'Familiengeheimnis',
        color: '#3E6F64',
        description: 'Vergangenheit von 1984'
      }
    ];
    updatedProj.chapters[0].scenes[0] = {
      ...updatedProj.chapters[0].scenes[0],
      title: 'Die erste Spur',
      summary: 'Elena findet den Schlüssel.',
      povEntityId: 'ent_elena',
      locationEntityId: 'ent_hafen',
      plotlineId: 'pl_main',
      timelineDate: '2026-10-14 18:30',
      timelineOrder: 1
    };
    // Ensure scene 3 has no plotlineId? Keep deleted plotlineId to test broken ref as well
    const saveProjRes = await request(app).put(`/api/projects/${projectId}`).send(updatedProj);
    expect(saveProjRes.status).toBe(200);

    // Save scene 1 text with an open comment and a resolved comment
    const scn1 = await request(app).get(`/api/projects/${projectId}/scenes/${scene1Id}`);
    await request(app)
      .put(`/api/projects/${projectId}/scenes/${scene1Id}`)
      .send({
        ...scn1.body,
        plainText: 'Elena Voss stand allein im Hafen und blickte auf den grauen Horizont.',
        content: {
          type: 'doc',
          content: [
            {
              type: 'paragraph',
              content: [{ type: 'text', text: 'Elena Voss stand allein im Hafen und blickte auf den grauen Horizont.' }]
            }
          ]
        },
        comments: [
          {
            id: 'cmt_open',
            text: 'Wetterbeschreibung später noch verdichten.',
            author: 'Mara',
            resolved: false,
            quote: 'grauen Horizont',
            createdAt: new Date().toISOString()
          },
          {
            id: 'cmt_done',
            text: 'Schon erledigt.',
            author: 'Mara',
            resolved: true,
            quote: 'allein',
            createdAt: new Date().toISOString()
          }
        ]
      });

    // Save scene 2 with some words so only scene 3 is empty
    const scn2 = await request(app).get(`/api/projects/${projectId}/scenes/${scene2Id}`);
    await request(app)
      .put(`/api/projects/${projectId}/scenes/${scene2Id}`)
      .send({
        ...scn2.body,
        plainText: 'Am Steg lag noch ein altes Tau.',
        content: {
          type: 'doc',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Am Steg lag noch ein altes Tau.' }] }]
        }
      });

    // Save database with used entities, duplicate alias, and unused entity
    const now = new Date().toISOString();
    const dbRes = await request(app)
      .put(`/api/projects/${projectId}/database`)
      .send({
        entities: [
          {
            id: 'ent_elena',
            type: 'character',
            name: 'Elena Voss',
            aliases: ['Leni', 'Der Schatten'],
            shortDescription: 'Erfahrene Ermittlerin aus Hamburg.',
            color: '#8C5A3C',
            fields: {
              Rolle: 'Protagonistin',
              Alter: '38',
              Konflikt: ''
            },
            notes: 'Trägt immer den Messingkompass ihres Vaters bei sich.',
            createdAt: now,
            updatedAt: now
          },
          {
            id: 'ent_hafen',
            type: 'location',
            name: 'Nebelhafen',
            aliases: [],
            shortDescription: 'Kleiner Küstenort im Herbst.',
            color: '#3E6F64',
            fields: { Atmosphäre: 'Rau und neblig' },
            notes: '',
            createdAt: now,
            updatedAt: now
          },
          {
            id: 'ent_kompass',
            type: 'item',
            name: 'Messingkompass',
            aliases: ['der schatten'],
            shortDescription: 'Erbstück mit Gravur.',
            color: '#6B5B95',
            fields: { Herkunft: 'Erbstück' },
            notes: '',
            createdAt: now,
            updatedAt: now
          },
          {
            id: 'ent_archiv',
            type: 'research',
            name: 'Gezeitentabelle 1984',
            aliases: [],
            shortDescription: 'Historische Pegelstände.',
            color: '#4A6FA5',
            fields: { Thema: 'Nordsee-Sturmfluten' },
            notes: 'Noch im Landesarchiv prüfen.',
            createdAt: now,
            updatedAt: now
          }
        ],
        relationships: [
          {
            id: 'rel_1',
            sourceId: 'ent_elena',
            targetId: 'ent_hafen',
            label: 'ermittelt in',
            directed: true
          }
        ]
      });
    expect(dbRes.status).toBe(200);
  });

  afterAll(async () => {
    setSettingsFilePathForTests(null);
    await waitForPendingAutoSnapshots();
    await fs.rm(tmpDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  });

  it('detects structural, timeline, worldbuilding, and open comment issues', async () => {
    const res = await request(app).get(`/api/projects/${projectId}/consistency`);
    expect(res.status).toBe(200);

    const report = res.body as ConsistencyReport;
    expect(report.checkedAt).toBeTruthy();
    expect(report.stats.totalIssues).toBe(report.issues.length);
    expect(report.stats.warnings).toBe(report.issues.filter((i) => i.severity === 'warning').length);
    expect(report.stats.infos).toBe(report.issues.filter((i) => i.severity === 'info').length);

    // 1. Open comment detected, resolved comment ignored
    expect(report.stats.openComments).toBe(1);
    const commentIssues = report.issues.filter((i: ConsistencyIssue) => i.category === 'comments');
    expect(commentIssues).toHaveLength(1);
    expect(commentIssues[0].description).toContain('grauen Horizont');
    expect(commentIssues[0].description).toContain('Wetterbeschreibung später noch verdichten.');
    expect(commentIssues[0].sceneId).toBeTruthy();

    // 2. Chronological timeline inversion detected
    const timelineIssues = report.issues.filter((i: ConsistencyIssue) => i.category === 'timeline');
    expect(timelineIssues).toHaveLength(1);
    expect(timelineIssues[0].severity).toBe('warning');
    expect(timelineIssues[0].sceneId).toBe(scene2Id);
    expect(timelineIssues[0].description).toContain('2026-10-14 09:00');
    expect(timelineIssues[0].description).toContain('2026-10-14 18:30');

    // 3. Broken POV, location, and plotline references detected as warnings
    const structureWarnings = report.issues.filter(
      (i: ConsistencyIssue) => i.category === 'structure' && i.severity === 'warning'
    );
    expect(structureWarnings.some((i) => i.sceneId === scene2Id && i.title.includes('POV'))).toBe(true);
    expect(structureWarnings.some((i) => i.sceneId === scene2Id && i.title.includes('Orts'))).toBe(true);
    expect(structureWarnings.some((i) => i.sceneId === scene3Id && i.title.includes('Handlungsstrang'))).toBe(true);

    // 4. Empty chapter and empty scene detected
    const structureInfos = report.issues.filter(
      (i: ConsistencyIssue) => i.category === 'structure' && i.severity === 'info'
    );
    expect(structureInfos.some((i) => i.title.includes('Leeres Kapitel'))).toBe(true);
    expect(structureInfos.some((i) => i.sceneId === scene3Id && i.title.includes('Leere Szene'))).toBe(true);
    expect(structureInfos.some((i) => i.sceneId === scene3Id && i.title.includes('Unvollständige Metadaten'))).toBe(true);

    // 5. Unused entities detected (Kompass & Gezeitentabelle; Elena is POV + mentioned, Hafen is location)
    expect(report.stats.orphanEntities).toBe(2);
    const orphanIssues = report.issues.filter(
      (i: ConsistencyIssue) => i.category === 'worldbuilding' && i.severity === 'info'
    );
    expect(orphanIssues.some((i) => i.entityId === 'ent_kompass')).toBe(true);
    expect(orphanIssues.some((i) => i.entityId === 'ent_archiv')).toBe(true);
    expect(orphanIssues.some((i) => i.entityId === 'ent_elena')).toBe(false);
    expect(orphanIssues.some((i) => i.entityId === 'ent_hafen')).toBe(false);

    // 6. Duplicate alias detected across two entities (case-insensitive)
    const duplicateAliasIssues = report.issues.filter(
      (i: ConsistencyIssue) => i.category === 'worldbuilding' && i.severity === 'warning'
    );
    expect(duplicateAliasIssues).toHaveLength(1);
    expect(duplicateAliasIssues[0].description).toContain('Elena Voss');
    expect(duplicateAliasIssues[0].description).toContain('Messingkompass');
  });

  it('generates a clean German Story Bible Markdown download', async () => {
    const res = await request(app).get(`/api/projects/${projectId}/bible/markdown`);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/markdown');
    expect(res.headers['content-disposition']).toMatch(/attachment; filename="nebel-ueber-foehr-serienbibel\.md"/);

    const md = res.text;
    expect(md).toContain('# Serienbibel: Nebel über Föhr');
    expect(md).toContain('Mara Lindner');
    expect(md).toContain('## Handlungsstränge');
    expect(md).toContain('Haupthandlung');
    expect(md).toContain('Familiengeheimnis');
    expect(md).toContain('## Figuren');
    expect(md).toContain('### Elena Voss');
    expect(md).toContain('**Aliase:** Leni, Der Schatten');
    expect(md).toContain('**Rolle:** Protagonistin');
    expect(md).toContain('**Alter:** 38');
    // Empty field should not be printed
    expect(md).not.toContain('**Konflikt:**');
    expect(md).toContain('Trägt immer den Messingkompass ihres Vaters bei sich.');
    expect(md).toContain('## Orte');
    expect(md).toContain('### Nebelhafen');
    expect(md).toContain('## Gegenstände & Begriffe');
    expect(md).toContain('### Messingkompass');
    expect(md).toContain('## Recherche');
    expect(md).toContain('### Gezeitentabelle 1984');
    expect(md).toContain('## Beziehungen');
    expect(md).toContain('| Elena Voss | → | ermittelt in | Nebelhafen |');
  });

  it('returns 404 for unknown project IDs', async () => {
    const res1 = await request(app).get('/api/projects/does-not-exist/consistency');
    expect(res1.status).toBe(404);
    const res2 = await request(app).get('/api/projects/does-not-exist/bible/markdown');
    expect(res2.status).toBe(404);
  });
});
