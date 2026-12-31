import { describe, expect, it } from 'vitest';
import { computeWordFrequency, findSynonymsDe } from '../index.js';

function flattenWords(groups: { groupLabel: string; words: string[] }[]): string[] {
  return groups.flatMap((g) => g.words);
}

describe('offline German thesaurus (findSynonymsDe)', () => {
  it('finds synonym groups for exact German verbs, adjectives, and nouns', () => {
    const sagenGroups = findSynonymsDe('sagen');
    expect(sagenGroups.length).toBeGreaterThan(0);
    const sagenWords = flattenWords(sagenGroups).map((w) => w.toLocaleLowerCase('de-DE'));
    expect(sagenWords).toContain('sprechen');
    expect(sagenWords).toContain('äußern');

    const dunkelGroups = findSynonymsDe('dunkel');
    expect(dunkelGroups.length).toBeGreaterThan(0);
    const dunkelWords = flattenWords(dunkelGroups).map((w) => w.toLocaleLowerCase('de-DE'));
    expect(dunkelWords).toContain('finster');
    expect(dunkelWords).toContain('düster');

    const angstGroups = findSynonymsDe('Angst');
    expect(angstGroups.length).toBeGreaterThan(0);
    expect(flattenWords(angstGroups)).toContain('Furcht');
    expect(flattenWords(angstGroups)).toContain('Schrecken');
  });

  it('finds synonyms for inflected forms via German stemming and irregular mapping', () => {
    const sagteWords = flattenWords(findSynonymsDe('sagte')).map((w) => w.toLocaleLowerCase('de-DE'));
    expect(sagteWords.length).toBeGreaterThan(0);
    expect(sagteWords).toContain('sprechen');
    expect(sagteWords).not.toContain('sagen');

    const dunklenWords = flattenWords(findSynonymsDe('dunklen')).map((w) => w.toLocaleLowerCase('de-DE'));
    expect(dunklenWords.length).toBeGreaterThan(0);
    expect(dunklenWords).toContain('finster');
    expect(dunklenWords).not.toContain('dunkel');

    const blickteWords = flattenWords(findSynonymsDe('blickte')).map((w) => w.toLocaleLowerCase('de-DE'));
    expect(blickteWords).toContain('starren');
    expect(blickteWords).not.toContain('blicken');

    const sahWords = flattenWords(findSynonymsDe('sah')).map((w) => w.toLocaleLowerCase('de-DE'));
    expect(sahWords).toContain('blicken');
    expect(sahWords).not.toContain('sehen');
  });

  it('returns [] for unknown, empty, or punctuation-only queries', () => {
    expect(findSynonymsDe('')).toEqual([]);
    expect(findSynonymsDe('   „…“  ')).toEqual([]);
    expect(findSynonymsDe('Xylophonquarz')).toEqual([]);
  });

  it('never suggests the query word itself and strips surrounding punctuation', () => {
    const results = findSynonymsDe('„flüstern“,');
    expect(results.length).toBeGreaterThan(0);
    const words = flattenWords(results).map((w) => w.toLocaleLowerCase('de-DE'));
    expect(words).toContain('murmeln');
    expect(words).not.toContain('flüstern');
  });

  it('preserves capitalization hint when query starts with an uppercase letter', () => {
    const results = findSynonymsDe('Sagte');
    expect(results.length).toBeGreaterThan(0);
    for (const word of flattenWords(results)) {
      expect(word[0]).toBe(word[0].toLocaleUpperCase('de-DE'));
    }

    const lowerResults = findSynonymsDe('sagen');
    expect(lowerResults.length).toBeGreaterThan(0);
    for (const word of flattenWords(lowerResults)) {
      expect(word[0]).toBe(word[0].toLocaleLowerCase('de-DE'));
    }
  });
});

describe('scene word frequency (computeWordFrequency)', () => {
  it('excludes stop words and short words, groups by stem, keeps most frequent surface form, and sorts descending', () => {
    const text = [
      'Der dunkle Nebel hing über dem Hafen.',
      'Im Nebel stand Elena am Hafen und hörte den Nebel über den dunklen Wellen.',
      'Der Nebel war kalt, die Nacht war dunkel, und die dunklen Schatten wuchsen.'
    ].join(' ');

    const freq = computeWordFrequency(text, 'de');
    expect(freq.length).toBeGreaterThan(0);

    // Top word should be Nebel (4x)
    expect(freq[0].word).toBe('Nebel');
    expect(freq[0].count).toBe(4);
    expect(freq[0].percent).toBeGreaterThan(0);

    // Stop words & short words (< 4 chars) must be absent
    const wordsLower = freq.map((e) => e.word.toLocaleLowerCase('de-DE'));
    expect(wordsLower).not.toContain('der');
    expect(wordsLower).not.toContain('und');
    expect(wordsLower).not.toContain('war');
    expect(wordsLower).not.toContain('über');
    expect(wordsLower).not.toContain('den');

    // Sorted descending by count
    for (let i = 1; i < freq.length; i++) {
      expect(freq[i - 1].count).toBeGreaterThanOrEqual(freq[i].count);
    }

    // "dunklen" (2x) beats "dunkle" (1x) in surface frequency for the same stem (total 3)
    const dunklenEntry = freq.find((e) => e.stem === 'dunkl');
    expect(dunklenEntry).toBeDefined();
    expect(dunklenEntry?.word).toBe('dunklen');
    expect(dunklenEntry?.count).toBe(3);
  });

  it('respects ignoredWords and limit', () => {
    const text = 'Nebel Nebel Nebel Hafen Hafen Schatten Schatten Licht Tür Fenster';
    const withoutIgnored = computeWordFrequency(text, 'de', [], 2);
    expect(withoutIgnored).toHaveLength(2);
    expect(withoutIgnored[0].word).toBe('Nebel');

    const withIgnored = computeWordFrequency(text, 'de', ['nebel', 'Hafen'], 15);
    const words = withIgnored.map((e) => e.word.toLocaleLowerCase('de-DE'));
    expect(words).not.toContain('nebel');
    expect(words).not.toContain('hafen');
    expect(words).toContain('schatten');
  });

  it('handles English text and stop words', () => {
    const text = 'The quiet harbor was quiet in the night. The quiet harbor waited in silence.';
    const freq = computeWordFrequency(text, 'en');
    const words = freq.map((e) => e.word.toLowerCase());
    expect(words).not.toContain('the');
    expect(words).not.toContain('was');
    expect(freq[0].word).toBe('quiet');
    expect(freq[0].count).toBe(3);
  });

  it('returns empty array for blank text or zero limit', () => {
    expect(computeWordFrequency('   ', 'de')).toEqual([]);
    expect(computeWordFrequency('Nebel Schatten Hafen', 'de', [], 0)).toEqual([]);
  });
});
