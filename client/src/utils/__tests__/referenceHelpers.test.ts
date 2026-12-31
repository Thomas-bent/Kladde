import { describe, expect, it } from 'vitest';
import type { ProjectMeta, SceneMeta, WorldEntity } from '@kladde/shared';
import {
  buildReferenceSceneOptions,
  filterReferenceEntities,
  pickDefaultReferenceSceneId
} from '../referenceHelpers';

function makeScene(overrides: Partial<SceneMeta> & { id: string; title: string }): SceneMeta {
  return {
    summary: '',
    status: 'entwurf',
    timelineOrder: 0,
    wordCount: 0,
    charCount: 0,
    ...overrides
  };
}

function makeProject(chapters: ProjectMeta['chapters']): ProjectMeta {
  return {
    id: 'prj_test',
    title: 'Testroman',
    subtitle: '',
    author: 'Autor',
    language: 'de',
    genre: 'Roman',
    coverColor: '#8c5a3c',
    wordGoal: 50000,
    dailyWordGoal: 1000,
    writingLog: {},
    chapters,
    plotlines: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z'
  };
}

function makeEntity(
  overrides: Partial<WorldEntity> & Pick<WorldEntity, 'id' | 'type' | 'name'>
): WorldEntity {
  return {
    aliases: [],
    shortDescription: '',
    color: '#8c5a3c',
    fields: {},
    notes: '',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides
  };
}

describe('buildReferenceSceneOptions', () => {
  it('returns an empty array for a project without scenes', () => {
    expect(buildReferenceSceneOptions(makeProject([]), null)).toEqual([]);
    expect(
      buildReferenceSceneOptions(
        makeProject([{ id: 'ch_1', title: 'Kapitel 1', summary: '', scenes: [] }]),
        'sc_1'
      )
    ).toEqual([]);
  });

  it('flattens scenes across chapters in manuscript order and marks the active scene', () => {
    const project = makeProject([
      {
        id: 'ch_1',
        title: 'Kapitel 1: Nebel',
        summary: '',
        scenes: [
          makeScene({ id: 'sc_1', title: 'Der Kai', wordCount: 420 }),
          makeScene({ id: 'sc_2', title: 'Die Fähre', wordCount: 815 })
        ]
      },
      {
        id: 'ch_2',
        title: 'Kapitel 2: Sturm',
        summary: '',
        scenes: [makeScene({ id: 'sc_3', title: 'Am Leuchtturm', wordCount: 1200 })]
      }
    ]);

    expect(buildReferenceSceneOptions(project, 'sc_2')).toEqual([
      {
        sceneId: 'sc_1',
        sceneTitle: 'Der Kai',
        chapterId: 'ch_1',
        chapterTitle: 'Kapitel 1: Nebel',
        wordCount: 420,
        isActive: false
      },
      {
        sceneId: 'sc_2',
        sceneTitle: 'Die Fähre',
        chapterId: 'ch_1',
        chapterTitle: 'Kapitel 1: Nebel',
        wordCount: 815,
        isActive: true
      },
      {
        sceneId: 'sc_3',
        sceneTitle: 'Am Leuchtturm',
        chapterId: 'ch_2',
        chapterTitle: 'Kapitel 2: Sturm',
        wordCount: 1200,
        isActive: false
      }
    ]);
  });

  it('marks no scene active when activeSceneId is null', () => {
    const project = makeProject([
      {
        id: 'ch_1',
        title: 'Kapitel 1',
        summary: '',
        scenes: [makeScene({ id: 'sc_1', title: 'Anfang', wordCount: 100 })]
      }
    ]);

    const options = buildReferenceSceneOptions(project, null);
    expect(options).toHaveLength(1);
    expect(options[0].isActive).toBe(false);
  });
});

describe('pickDefaultReferenceSceneId', () => {
  it('returns null for an empty project or chapters without scenes', () => {
    expect(pickDefaultReferenceSceneId(makeProject([]), null)).toBeNull();
    expect(pickDefaultReferenceSceneId(makeProject([]), 'sc_missing')).toBeNull();
    expect(
      pickDefaultReferenceSceneId(
        makeProject([{ id: 'ch_1', title: 'Leer', summary: '', scenes: [] }]),
        null
      )
    ).toBeNull();
  });

  it('returns the active scene when there is only a single scene', () => {
    const project = makeProject([
      {
        id: 'ch_1',
        title: 'Kapitel 1',
        summary: '',
        scenes: [makeScene({ id: 'sc_only', title: 'Einzige Szene' })]
      }
    ]);

    expect(pickDefaultReferenceSceneId(project, 'sc_only')).toBe('sc_only');
  });

  it('returns the next scene when the first scene is active (including across chapters)', () => {
    const sameChapter = makeProject([
      {
        id: 'ch_1',
        title: 'Kapitel 1',
        summary: '',
        scenes: [
          makeScene({ id: 'sc_1', title: 'Szene 1' }),
          makeScene({ id: 'sc_2', title: 'Szene 2' })
        ]
      }
    ]);
    expect(pickDefaultReferenceSceneId(sameChapter, 'sc_1')).toBe('sc_2');

    const crossChapter = makeProject([
      {
        id: 'ch_1',
        title: 'Kapitel 1',
        summary: '',
        scenes: [makeScene({ id: 'sc_1', title: 'Szene 1' })]
      },
      {
        id: 'ch_2',
        title: 'Kapitel 2',
        summary: '',
        scenes: [makeScene({ id: 'sc_2', title: 'Szene 2' })]
      }
    ]);
    expect(pickDefaultReferenceSceneId(crossChapter, 'sc_1')).toBe('sc_2');
  });

  it('returns the previous scene for middle and last scenes (including across chapters)', () => {
    const project = makeProject([
      {
        id: 'ch_1',
        title: 'Kapitel 1',
        summary: '',
        scenes: [
          makeScene({ id: 'sc_1', title: 'Szene 1' }),
          makeScene({ id: 'sc_2', title: 'Szene 2' })
        ]
      },
      {
        id: 'ch_2',
        title: 'Kapitel 2',
        summary: '',
        scenes: [
          makeScene({ id: 'sc_3', title: 'Szene 3' }),
          makeScene({ id: 'sc_4', title: 'Szene 4' })
        ]
      }
    ]);

    expect(pickDefaultReferenceSceneId(project, 'sc_2')).toBe('sc_1');
    expect(pickDefaultReferenceSceneId(project, 'sc_3')).toBe('sc_2');
    expect(pickDefaultReferenceSceneId(project, 'sc_4')).toBe('sc_3');
  });

  it('falls back to the first scene when activeSceneId is null or not found', () => {
    const project = makeProject([
      {
        id: 'ch_1',
        title: 'Kapitel 1',
        summary: '',
        scenes: [
          makeScene({ id: 'sc_1', title: 'Szene 1' }),
          makeScene({ id: 'sc_2', title: 'Szene 2' })
        ]
      }
    ]);

    expect(pickDefaultReferenceSceneId(project, null)).toBe('sc_1');
    expect(pickDefaultReferenceSceneId(project, 'sc_unknown')).toBe('sc_1');
  });
});

describe('filterReferenceEntities', () => {
  const entities: WorldEntity[] = [
    makeEntity({
      id: 'ent_1',
      type: 'character',
      name: 'Clara Lindner',
      aliases: ['Die Archivarin', 'C.L.'],
      shortDescription: 'Sucht verschollene Seekarten aus dem 19. Jahrhundert.',
      fields: {
        Rolle: 'Protagonistin',
        Motivation: 'Wahrheit über ihren Großvater'
      }
    }),
    makeEntity({
      id: 'ent_2',
      type: 'location',
      name: 'Hafen von Lübeck',
      aliases: ['Trave-Kai'],
      shortDescription: 'Nebliger Umschlagplatz mit alten Backsteinspeichern.',
      fields: {
        Atmosphäre: 'Salzig, laut und geheimnisvoll'
      }
    }),
    makeEntity({
      id: 'ent_3',
      type: 'item',
      name: 'Messingkompass',
      aliases: ['Nordstern'],
      shortDescription: 'Ein schweres Erbstück mit eingravierter Rose.',
      fields: {
        Herkunft: 'Werft in Flensburg',
        Funktion: 'Zeigt zur verborgenen Insel'
      }
    })
  ];

  it('returns all entities when query is empty or whitespace', () => {
    expect(filterReferenceEntities(entities, '')).toEqual(entities);
    expect(filterReferenceEntities(entities, '   ')).toEqual(entities);
  });

  it('matches entity name case-insensitively including German umlauts', () => {
    expect(filterReferenceEntities(entities, 'clara').map((e) => e.id)).toEqual(['ent_1']);
    expect(filterReferenceEntities(entities, 'LÜBECK').map((e) => e.id)).toEqual(['ent_2']);
  });

  it('matches aliases case-insensitively', () => {
    expect(filterReferenceEntities(entities, 'archivarin').map((e) => e.id)).toEqual(['ent_1']);
    expect(filterReferenceEntities(entities, 'nordstern').map((e) => e.id)).toEqual(['ent_3']);
  });

  it('matches shortDescription case-insensitively', () => {
    expect(filterReferenceEntities(entities, 'backsteinspeichern').map((e) => e.id)).toEqual([
      'ent_2'
    ]);
  });

  it('matches field values case-insensitively', () => {
    expect(filterReferenceEntities(entities, 'großvater').map((e) => e.id)).toEqual(['ent_1']);
    expect(filterReferenceEntities(entities, 'flensburg').map((e) => e.id)).toEqual(['ent_3']);
    expect(filterReferenceEntities(entities, 'salzig').map((e) => e.id)).toEqual(['ent_2']);
  });

  it('returns an empty array when nothing matches', () => {
    expect(filterReferenceEntities(entities, 'Drachenfeuer')).toEqual([]);
  });
});
