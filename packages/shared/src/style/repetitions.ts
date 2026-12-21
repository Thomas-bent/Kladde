import type { Language, StyleMatch } from '../types.js';
import { extractWords } from './readability.js';
import { STOP_WORDS_DE } from './wordlists-de.js';
import { STOP_WORDS_EN } from './wordlists-en.js';
import { stemWordDe, stemWordEn } from './stemmer-de.js';

export function detectRepetitions(
  text: string,
  language: Language,
  distance: number,
  ignoredWords: Set<string>
): StyleMatch[] {
  const matches: StyleMatch[] = [];
  const stopWords = language === 'de' ? STOP_WORDS_DE : STOP_WORDS_EN;
  const stemFn = language === 'de' ? stemWordDe : stemWordEn;

  const words = extractWords(text);
  const lastSeenByStem = new Map<string, { wordIdx: number; surface: string; from: number }>();

  for (let i = 0; i < words.length; i++) {
    const { word, from, to } = words[i];
    const lower = word.toLocaleLowerCase(language === 'de' ? 'de-DE' : 'en-US');

    if (lower.length < 4) continue;
    if (/^\d+$/.test(lower)) continue;
    if (stopWords.has(lower)) continue;
    if (ignoredWords.has(lower)) continue;

    const stem = stemFn(lower);
    if (stem.length < 3 || ignoredWords.has(stem)) continue;

    const prev = lastSeenByStem.get(stem);
    if (prev && i - prev.wordIdx <= distance) {
      const gap = i - prev.wordIdx;
      matches.push({
        id: `rep_${from}_${to}`,
        category: 'repetition',
        from,
        to,
        text: word,
        message: `Wortwiederholung von „${prev.surface}“ (${gap} ${gap === 1 ? 'Wort' : 'Wörter'} Abstand).`,
        suggestion: 'Synonym verwenden oder umformulieren.'
      });
    }

    lastSeenByStem.set(stem, { wordIdx: i, surface: word, from });
  }

  return matches;
}
