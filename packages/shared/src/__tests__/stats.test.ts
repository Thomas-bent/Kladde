import { describe, expect, it } from 'vitest';
import {
  computeWritingStats,
  WORDS_PER_MINUTE_READING,
  type ProjectDatabase,
  type ProjectMeta,
  type WorldEntity
} from '../index.js';

function makeProject(overrides: Partial<ProjectMeta> = {}): ProjectMeta {
  return {
    id: 'proj_stats',
    title: 'Nebelchronik',
    subtitle: '',
    author: 'Autorin',
    language: 'de',
    genre: 'Krimi',
    coverColor: '#8C5A3C',
    wordGoal: 10000,
    dailyWordGoal: 500,
    writingLog: {},
    plotlines: [],
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-31T10:00:00.000Z',
    chapters: [
      {
        id: 'ch_1',
        title: 'Kapitel 1: Nebel',
        summary: '',
        scenes: [
          {
            id: 'sc_1',
            title: 'Am Pier',
            summary: '',
            status: 'fertig',
            timelineOrder: 1,
            wordCount: 440,
            charCount: 3000
          },
          {
            id: 'sc_2',
            title: 'Das Bootshaus',
            summary: '',
            status: 'ueberarbeitet',
            timelineOrder: 2,
            wordCount: 660,
            charCount: 4500
          }
        ]
      },
      {
        id: 'ch_2',
        title: 'Kapitel 2: Spuren',
        summary: '',
        scenes: [
          {
            id: 'sc_3',
            title: 'Verhör',
            summary: '',
            status: 'rohfassung',
            timelineOrder: 3,
            wordCount: 1100,
            charCount: 7500
          },
          {
            id: 'sc_4',
            title: 'Notizen',
            summary: '',
            status: 'entwurf',
            timelineOrder: 4,
            wordCount: 0,
            charCount: 0
          }
        ]
      }
    ],
    ...overrides
  };
}

function makeEntity(id: string, name: string, type: WorldEntity['type'], aliases: string[] = []): WorldEntity {
  return {
    id,
    type,
    name,
    aliases,
    shortDescription: '',
    color: '#8C5A3C',
    fields: {},
    notes: '',
    createdAt: '',
    updatedAt: ''
  };
}

describe('computeWritingStats', () => {
  const emptyDb: ProjectDatabase = { entities: [], relationships: [] };

  it('computes totals, normseiten, reading time and goal progress accurately', () => {
    const stats = computeWritingStats(makeProject(), emptyDb, {}, 1500, '2026-12-31');

    expect(stats.totalWords).toBe(2200);
    expect(stats.totalChars).toBe(15000);
    expect(stats.totalNormseiten).toBe(10);
    expect(stats.estimatedReadingMinutes).toBe(2200 / WORDS_PER_MINUTE_READING);
    expect(stats.goalProgressPercent).toBe(22);
    expect(stats.wordsRemaining).toBe(7800);
    expect(stats.estimatedDaysToGoal).toBeNull();
  });

  it('handles 1800 chars/page normseiten and caps progress at 100%', () => {
    const stats = computeWritingStats(
      makeProject({ wordGoal: 1500 }),
      emptyDb,
      {},
      1800,
      '2026-12-31'
    );

    expect(stats.totalNormseiten).toBe(8.3);
    expect(stats.goalProgressPercent).toBe(100);
    expect(stats.wordsRemaining).toBe(0);
    expect(stats.estimatedDaysToGoal).toBe(0);
  });

  it('returns 0 reading time for empty manuscripts', () => {
    const stats = computeWritingStats(
      makeProject({ chapters: [], wordGoal: 0, dailyWordGoal: 0 }),
      emptyDb,
      {},
      1500,
      '2026-12-31'
    );

    expect(stats.totalWords).toBe(0);
    expect(stats.estimatedReadingMinutes).toBe(0);
    expect(stats.goalProgressPercent).toBe(0);
    expect(stats.estimatedDaysToGoal).toBeNull();
    expect(stats.currentStreakDays).toBe(0);
    expect(stats.longestStreakDays).toBe(0);
    expect(stats.todayWords).toBe(0);
    expect(stats.dailyGoalReachedToday).toBe(false);
  });

  it('computes consecutive streaks ending today and estimates days to goal', () => {
    const writingLog = {
      '2026-12-28': 400,
      '2026-12-29': 600,
      '2026-12-30': 500,
      '2026-12-31': 500
    };
    const stats = computeWritingStats(
      makeProject({ writingLog, wordGoal: 10000, dailyWordGoal: 500 }),
      emptyDb,
      {},
      1500,
      '2026-12-31'
    );

    expect(stats.currentStreakDays).toBe(4);
    expect(stats.longestStreakDays).toBe(4);
    expect(stats.todayWords).toBe(500);
    expect(stats.dailyGoalReachedToday).toBe(true);
    // Remaining: 7800, active avg over 4 active days: 2000/4 = 500 => 16 days
    expect(stats.estimatedDaysToGoal).toBe(16);
  });

  it('keeps current streak alive if user wrote yesterday but not yet today', () => {
    const writingLog = {
      '2026-12-28': 300,
      '2026-12-29': 300,
      '2026-12-30': 300
    };
    const stats = computeWritingStats(
      makeProject({ writingLog, dailyWordGoal: 500 }),
      emptyDb,
      {},
      1500,
      '2026-12-31'
    );

    expect(stats.currentStreakDays).toBe(3);
    expect(stats.longestStreakDays).toBe(3);
    expect(stats.todayWords).toBe(0);
    expect(stats.dailyGoalReachedToday).toBe(false);
  });

  it('detects broken streaks while preserving longest historical streak', () => {
    const writingLog = {
      '2026-11-01': 200,
      '2026-11-02': 250,
      '2026-11-03': 300,
      '2026-11-04': 400,
      '2026-11-05': 500,
      '2026-12-29': 600
      // Gap on Dec 30 and Dec 31 -> current streak is broken (0)
    };
    const stats = computeWritingStats(
      makeProject({ writingLog }),
      emptyDb,
      {},
      1500,
      '2026-12-31'
    );

    expect(stats.currentStreakDays).toBe(0);
    expect(stats.longestStreakDays).toBe(5);
  });

  it('builds a 14-day series in chronological order with labels and goalMet flags', () => {
    const writingLog = {
      '2026-12-17': 999, // outside 14-day window
      '2026-12-18': 500, // first day in window
      '2026-12-25': 250,
      '2026-12-31': 700,
      'invalid-date': 100
    };
    const stats = computeWritingStats(
      makeProject({ writingLog, dailyWordGoal: 500 }),
      emptyDb,
      {},
      1500,
      '2026-12-31'
    );

    expect(stats.dailySeries).toHaveLength(14);
    expect(stats.dailySeries[0]).toEqual({
      date: '2026-12-18',
      label: '18.12.',
      words: 500,
      goalMet: true
    });
    expect(stats.dailySeries[7]).toEqual({
      date: '2026-12-25',
      label: '25.12.',
      words: 250,
      goalMet: false
    });
    expect(stats.dailySeries[13]).toEqual({
      date: '2026-12-31',
      label: '31.12.',
      words: 700,
      goalMet: true
    });
  });

  it('computes chapter breakdown and scene status distribution', () => {
    const stats = computeWritingStats(makeProject(), emptyDb, {}, 1500, '2026-12-31');

    expect(stats.chapterBreakdown).toEqual([
      { chapterId: 'ch_1', title: 'Kapitel 1: Nebel', words: 1100, scenes: 2, normseiten: 5 },
      { chapterId: 'ch_2', title: 'Kapitel 2: Spuren', words: 1100, scenes: 2, normseiten: 5 }
    ]);

    expect(stats.statusDistribution).toEqual([
      { status: 'entwurf', label: 'Entwurf', count: 1, words: 0 },
      { status: 'rohfassung', label: 'Rohfassung', count: 1, words: 1100 },
      { status: 'ueberarbeitet', label: 'Überarbeitet', count: 1, words: 660 },
      { status: 'fertig', label: 'Fertig', count: 1, words: 440 }
    ]);
  });

  it('ranks top entities (max 8) by total mentions and counts distinct scenes', () => {
    const entities: WorldEntity[] = [
      makeEntity('e1', 'Elena Voss', 'character', ['Leni']),
      makeEntity('e2', 'Hafen', 'location'),
      makeEntity('e3', 'Jonas', 'character'),
      makeEntity('e4', 'Klara', 'character'),
      makeEntity('e5', 'Martin', 'character'),
      makeEntity('e6', 'Nora', 'character'),
      makeEntity('e7', 'Otto', 'character'),
      makeEntity('e8', 'Paula', 'character'),
      makeEntity('e9', 'Quinn', 'character'),
      makeEntity('e10', 'Unbenutzt', 'item')
    ];

    const sceneTextIndex: Record<string, string> = {
      sc_1: 'Elena Voss traf Leni im Hafen. Am Hafen wartete Jonas. Klara, Martin, Nora, Otto, Paula, Quinn.',
      sc_2: 'Elena Voss ging wieder zum Hafen. Leni nickte Jonas zu.',
      sc_3: 'Elena Voss sprach allein.',
      orphan_scene: 'Unbenutzt Unbenutzt Unbenutzt'
    };

    const stats = computeWritingStats(
      makeProject(),
      { entities, relationships: [] },
      sceneTextIndex,
      1500,
      '2026-12-31'
    );

    expect(stats.topEntities).toHaveLength(8);
    expect(stats.topEntities[0]).toMatchObject({
      entityId: 'e1',
      name: 'Elena Voss',
      mentions: 5, // Elena Voss x3 + Leni x2
      sceneCount: 3
    });
    expect(stats.topEntities[1]).toMatchObject({
      entityId: 'e2',
      name: 'Hafen',
      mentions: 3,
      sceneCount: 2
    });
    expect(stats.topEntities[2]).toMatchObject({
      entityId: 'e3',
      name: 'Jonas',
      mentions: 2,
      sceneCount: 2
    });
    expect(stats.topEntities.find((e) => e.entityId === 'e10')).toBeUndefined();
  });
});
