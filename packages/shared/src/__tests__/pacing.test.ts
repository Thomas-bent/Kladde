import { describe, expect, it } from 'vitest';
import {
  computePacingAnalysis,
  UNASSIGNED_POV_COLOR,
  UNASSIGNED_POV_LABEL,
  type ProjectDatabase,
  type ProjectMeta,
  type WorldEntity
} from '../index.js';

function makeEntity(id: string, name: string, color: string): WorldEntity {
  return {
    id,
    type: 'character',
    name,
    aliases: [],
    shortDescription: '',
    color,
    fields: {},
    notes: '',
    createdAt: '',
    updatedAt: ''
  };
}

function makeProject(overrides: Partial<ProjectMeta> = {}): ProjectMeta {
  return {
    id: 'proj_pacing',
    title: 'Der Leuchtturm',
    subtitle: 'Ein Küstenroman',
    author: 'Autorin',
    language: 'de',
    genre: 'Roman',
    coverColor: '#8C5A3C',
    wordGoal: 20000,
    dailyWordGoal: 500,
    writingLog: {},
    plotlines: [],
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-31T10:00:00.000Z',
    chapters: [],
    ...overrides
  };
}

describe('computePacingAnalysis', () => {
  const db: ProjectDatabase = {
    entities: [
      makeEntity('pov_elena', 'Elena Voss', '#8C5A3C'),
      makeEntity('pov_jonas', 'Jonas Berg', '#3E6F64')
    ],
    relationships: []
  };

  it('safely handles an empty manuscript with no chapters', () => {
    const res = computePacingAnalysis(makeProject({ chapters: [] }), db, {});

    expect(res).toEqual({
      scenes: [],
      avgSceneWords: 0,
      shortestScene: null,
      longestScene: null,
      avgDialoguePercent: 0,
      povBalance: []
    });
  });

  it('handles chapters containing only empty scenes without dividing by zero', () => {
    const project = makeProject({
      chapters: [
        {
          id: 'ch_1',
          title: 'Kapitel 1',
          summary: '',
          scenes: [
            {
              id: 'sc_empty',
              title: 'Leere Szene',
              summary: '',
              status: 'entwurf',
              timelineOrder: 1,
              wordCount: 0,
              charCount: 0
            }
          ]
        }
      ]
    });

    const res = computePacingAnalysis(project, db, {});

    expect(res.scenes).toHaveLength(1);
    expect(res.scenes[0]).toMatchObject({
      sceneId: 'sc_empty',
      wordCount: 0,
      dialoguePercent: 0,
      avgSentenceLength: 0,
      povName: UNASSIGNED_POV_LABEL,
      povColor: UNASSIGNED_POV_COLOR
    });
    expect(res.avgSceneWords).toBe(0);
    expect(res.avgDialoguePercent).toBe(0);
    expect(res.shortestScene?.sceneId).toBe('sc_empty');
    expect(res.longestScene?.sceneId).toBe('sc_empty');
    expect(res.povBalance).toEqual([
      {
        entityId: null,
        name: UNASSIGNED_POV_LABEL,
        color: UNASSIGNED_POV_COLOR,
        sceneCount: 1,
        wordCount: 0,
        percent: 0
      }
    ]);
  });

  it('detects German dialogue quotes („…“ and »…«) and average sentence length accurately', () => {
    const project = makeProject({
      chapters: [
        {
          id: 'ch_1',
          title: 'Kapitel 1: Stimmen',
          summary: '',
          scenes: [
            {
              id: 'sc_1',
              title: 'Anführungszeichen unten/oben',
              summary: '',
              status: 'rohfassung',
              povEntityId: 'pov_elena',
              timelineOrder: 1,
              wordCount: 0, // force fallback to countWords(text)
              charCount: 0
            },
            {
              id: 'sc_2',
              title: 'Guillemets',
              summary: '',
              status: 'rohfassung',
              povEntityId: 'pov_jonas',
              timelineOrder: 2,
              wordCount: 0,
              charCount: 0
            },
            {
              id: 'sc_3',
              title: 'Reine Erzählung',
              summary: '',
              status: 'rohfassung',
              povEntityId: 'pov_elena',
              timelineOrder: 3,
              wordCount: 0,
              charCount: 0
            }
          ]
        }
      ]
    });

    const sceneTextIndex: Record<string, string> = {
      sc_1: '„Kommst du heute noch mit?“ „Ja, sofort!“',
      sc_2: 'Er blickte hinaus. »Der Nebel zieht auf.«',
      sc_3: 'Der Wind heulte über die Klippen. Kein Mensch war zu sehen.'
    };

    const res = computePacingAnalysis(project, db, sceneTextIndex);

    expect(res.scenes[0].wordCount).toBe(7);
    expect(res.scenes[0].dialoguePercent).toBe(100);
    expect(res.scenes[0].avgSentenceLength).toBe(3.5);

    expect(res.scenes[1].wordCount).toBe(7);
    expect(res.scenes[1].dialoguePercent).toBeGreaterThan(50);
    expect(res.scenes[1].dialoguePercent).toBeLessThan(70);

    expect(res.scenes[2].wordCount).toBe(11);
    expect(res.scenes[2].dialoguePercent).toBe(0);
    expect(res.scenes[2].avgSentenceLength).toBe(5.5);

    expect(res.avgDialoguePercent).toBe(
      Math.round((res.scenes[0].dialoguePercent + res.scenes[1].dialoguePercent + 0) / 3)
    );
  });

  it('computes shortest/longest scene, preserves manuscript order, and sorts POV balance including Ohne POV', () => {
    const project = makeProject({
      chapters: [
        {
          id: 'ch_1',
          title: 'Kapitel 1',
          summary: '',
          scenes: [
            {
              id: 'sc_1',
              title: 'Eröffnung',
              summary: '',
              status: 'fertig',
              povEntityId: 'pov_elena',
              timelineOrder: 1,
              wordCount: 600,
              charCount: 4000
            },
            {
              id: 'sc_2',
              title: 'Kurzer Schnitt',
              summary: '',
              status: 'fertig',
              povEntityId: 'pov_deleted', // orphaned entity ID -> Ohne POV
              timelineOrder: 2,
              wordCount: 200,
              charCount: 1200
            }
          ]
        },
        {
          id: 'ch_2',
          title: 'Kapitel 2',
          summary: '',
          scenes: [
            {
              id: 'sc_3',
              title: 'Finale am Turm',
              summary: '',
              status: 'ueberarbeitet',
              povEntityId: 'pov_jonas',
              timelineOrder: 3,
              wordCount: 1000,
              charCount: 6500
            },
            {
              id: 'sc_4',
              title: 'Epilog',
              summary: '',
              status: 'entwurf',
              timelineOrder: 4,
              wordCount: 200,
              charCount: 1300
            }
          ]
        }
      ]
    });

    const sceneTextIndex: Record<string, string> = {
      sc_1: 'Elena atmete tief ein. „Wir bleiben hier.“',
      sc_2: 'Ein Schuss fiel.',
      sc_3: 'Jonas rannte die Treppe hinauf. »Warte!«',
      sc_4: '' // intentionally empty text index entry with pre-set wordCount
    };

    const res = computePacingAnalysis(project, db, sceneTextIndex);

    expect(res.scenes.map((s) => s.sceneId)).toEqual(['sc_1', 'sc_2', 'sc_3', 'sc_4']);
    expect(res.avgSceneWords).toBe(500); // (600 + 200 + 1000 + 200) / 4
    expect(res.shortestScene?.sceneId).toBe('sc_2');
    expect(res.longestScene?.sceneId).toBe('sc_3');

    // Total words = 2000: Jonas 1000 (50%), Elena 600 (30%), Ohne POV 400 (20%)
    expect(res.povBalance).toEqual([
      {
        entityId: 'pov_jonas',
        name: 'Jonas Berg',
        color: '#3E6F64',
        sceneCount: 1,
        wordCount: 1000,
        percent: 50
      },
      {
        entityId: 'pov_elena',
        name: 'Elena Voss',
        color: '#8C5A3C',
        sceneCount: 1,
        wordCount: 600,
        percent: 30
      },
      {
        entityId: null,
        name: UNASSIGNED_POV_LABEL,
        color: UNASSIGNED_POV_COLOR,
        sceneCount: 2,
        wordCount: 400,
        percent: 20
      }
    ]);
  });
});
