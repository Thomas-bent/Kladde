import { describe, expect, it } from 'vitest';
import { chapterMetaSchema, projectMetaSchema } from '../schemas.js';

function makeBaseChapter() {
  return {
    id: 'ch_01',
    title: 'Kapitel 1',
    summary: 'Auftakt am Hafen',
    scenes: [
      {
        id: 'sc_01',
        title: 'Szene 1',
        summary: '',
        status: 'entwurf' as const,
        timelineOrder: 0,
        wordCount: 420,
        charCount: 2700
      }
    ]
  };
}

function makeBaseProject() {
  return {
    id: 'proj_01',
    title: 'Nebel über der Förde',
    subtitle: 'Ein Küstenroman',
    author: 'Elena Berger',
    language: 'de' as const,
    genre: 'Krimi',
    coverColor: '#6E473B',
    wordGoal: 60000,
    dailyWordGoal: 1200,
    writingLog: { '2027-01-01': 420 },
    chapters: [makeBaseChapter()],
    plotlines: [],
    createdAt: '2027-01-01T10:00:00.000Z',
    updatedAt: '2027-01-01T10:00:00.000Z'
  };
}

describe('chapterMetaSchema wordGoal', () => {
  it('accepts legacy chapters without wordGoal (backwards-compatible)', () => {
    const parsed = chapterMetaSchema.parse(makeBaseChapter());
    expect(parsed.wordGoal).toBeUndefined();
    expect(parsed.title).toBe('Kapitel 1');
  });

  it('accepts valid non-negative integer wordGoal values including 0 and max', () => {
    expect(chapterMetaSchema.parse({ ...makeBaseChapter(), wordGoal: 0 }).wordGoal).toBe(0);
    expect(chapterMetaSchema.parse({ ...makeBaseChapter(), wordGoal: 2500 }).wordGoal).toBe(2500);
    expect(chapterMetaSchema.parse({ ...makeBaseChapter(), wordGoal: 500000 }).wordGoal).toBe(500000);
  });

  it('rejects negative, fractional, or oversized wordGoal values', () => {
    expect(chapterMetaSchema.safeParse({ ...makeBaseChapter(), wordGoal: -1 }).success).toBe(false);
    expect(chapterMetaSchema.safeParse({ ...makeBaseChapter(), wordGoal: -2500 }).success).toBe(false);
    expect(chapterMetaSchema.safeParse({ ...makeBaseChapter(), wordGoal: 1500.5 }).success).toBe(false);
    expect(chapterMetaSchema.safeParse({ ...makeBaseChapter(), wordGoal: 500001 }).success).toBe(false);
  });
});

describe('projectMetaSchema scratchpad & chapter goals', () => {
  it('accepts legacy projects without scratchpad (backwards-compatible)', () => {
    const parsed = projectMetaSchema.parse(makeBaseProject());
    expect(parsed.scratchpad).toBeUndefined();
    expect(parsed.chapters[0].wordGoal).toBeUndefined();
  });

  it('accepts empty and multiline German scratchpad text alongside chapter wordGoals', () => {
    const emptyParsed = projectMetaSchema.parse({ ...makeBaseProject(), scratchpad: '' });
    expect(emptyParsed.scratchpad).toBe('');

    const notes =
      '--- 01.01.2027 11:45 ---\nGestrichener Dialog: „Wir treffen uns beim Leuchtturm.“\nÜbrige Ideen: Motiv des Schlüssels vertiefen.';
    const parsed = projectMetaSchema.parse({
      ...makeBaseProject(),
      scratchpad: notes,
      chapters: [{ ...makeBaseChapter(), wordGoal: 3500 }]
    });

    expect(parsed.scratchpad).toBe(notes);
    expect(parsed.chapters[0].wordGoal).toBe(3500);
  });

  it('accepts large scratchpad text up to 200.000 characters and rejects larger input', () => {
    const large = 'Idee für Kapitel 3: Der Hafen im Morgengrauen.\n'.repeat(3500);
    expect(large.length).toBeGreaterThan(150000);
    expect(large.length).toBeLessThanOrEqual(200000);
    expect(projectMetaSchema.parse({ ...makeBaseProject(), scratchpad: large }).scratchpad).toBe(large);

    const exactMax = 'a'.repeat(200000);
    expect(projectMetaSchema.safeParse({ ...makeBaseProject(), scratchpad: exactMax }).success).toBe(true);

    const overMax = 'a'.repeat(200001);
    expect(projectMetaSchema.safeParse({ ...makeBaseProject(), scratchpad: overMax }).success).toBe(false);
  });

  it('rejects projects containing a chapter with negative wordGoal', () => {
    const result = projectMetaSchema.safeParse({
      ...makeBaseProject(),
      chapters: [{ ...makeBaseChapter(), wordGoal: -10 }]
    });
    expect(result.success).toBe(false);
  });
});
