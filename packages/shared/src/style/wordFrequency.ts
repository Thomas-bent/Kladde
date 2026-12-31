import type { Language } from '../types.js';
import { extractWords } from './readability.js';
import { stemWordDe, stemWordEn } from './stemmer-de.js';
import { STOP_WORDS_DE } from './wordlists-de.js';
import { STOP_WORDS_EN } from './wordlists-en.js';

export interface WordFrequencyEntry {
  word: string;
  stem: string;
  count: number;
  percent: number;
}

interface StemBucket {
  stem: string;
  count: number;
  forms: Map<string, number>;
}

/**
 * Computes the most frequent content words in a scene, grouped by word stem.
 * Excludes words shorter than 4 chars, pure numbers, language stop words, and ignoredWords.
 */
export function computeWordFrequency(
  text: string,
  language: Language,
  ignoredWords: string[] = [],
  limit = 15
): WordFrequencyEntry[] {
  if (!text.trim() || limit <= 0) return [];

  const locale = language === 'de' ? 'de-DE' : 'en-US';
  const stopWords = language === 'de' ? STOP_WORDS_DE : STOP_WORDS_EN;
  const stemFn = language === 'de' ? stemWordDe : stemWordEn;

  const ignoredSet = new Set(
    ignoredWords
      .map((w) => w.trim().toLocaleLowerCase(locale))
      .filter(Boolean)
  );

  const buckets = new Map<string, StemBucket>();
  let totalContentWords = 0;

  for (const { word } of extractWords(text)) {
    const lower = word.toLocaleLowerCase(locale);
    if (lower.length < 4) continue;
    if (/^\d+$/.test(lower)) continue;
    if (stopWords.has(lower)) continue;
    if (ignoredSet.has(lower)) continue;

    const stem = stemFn(lower);
    if (stem.length < 3 || ignoredSet.has(stem)) continue;

    totalContentWords += 1;

    let bucket = buckets.get(stem);
    if (!bucket) {
      bucket = { stem, count: 0, forms: new Map<string, number>() };
      buckets.set(stem, bucket);
    }
    bucket.count += 1;
    bucket.forms.set(word, (bucket.forms.get(word) ?? 0) + 1);
  }

  if (totalContentWords === 0) return [];

  const entries: WordFrequencyEntry[] = [];
  for (const bucket of buckets.values()) {
    let bestWord = '';
    let bestCount = -1;
    for (const [surface, count] of bucket.forms.entries()) {
      if (
        count > bestCount ||
        (count === bestCount && (bestWord === '' || surface.localeCompare(bestWord, locale) < 0))
      ) {
        bestWord = surface;
        bestCount = count;
      }
    }
    entries.push({
      word: bestWord,
      stem: bucket.stem,
      count: bucket.count,
      percent: Math.round((bucket.count / totalContentWords) * 1000) / 10
    });
  }

  entries.sort((a, b) => b.count - a.count || a.word.localeCompare(b.word, locale));

  return entries.slice(0, limit);
}
