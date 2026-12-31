import type {
  Language,
  StyleAnalysisResult,
  StyleCategory,
  StyleConfig,
  StyleMatch
} from '../types.js';
import {
  ADJECTIVE_SUFFIXES_DE,
  CLICHES_DE,
  COMMON_ADJECTIVES_DE,
  UNIQUE_FILLER_WORDS_DE
} from './wordlists-de.js';
import { CLICHES_EN, FILLER_WORDS_EN } from './wordlists-en.js';
import { calculateReadability, extractWords, splitIntoSentences } from './readability.js';
import { detectPassive } from './passive.js';
import { detectRepetitions, detectSentenceStartRepetitions } from './repetitions.js';

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const DIALOGUE_REGEX = /(?:„[^“\n]+“|»[^«\n]+«|«[^»\n]+»|"[^"\n]+")/g;
const NOMINAL_SUFFIX_REGEX = /\b[A-ZÄÖÜ][a-zäöüß]{3,}(?:ung|ungen|keit|keiten|heit|heiten|schaft|schaften|tion|tionen|ismus|ismen)\b/g;

function detectDialogue(text: string): { matches: StyleMatch[]; charCount: number } {
  const matches: StyleMatch[] = [];
  let charCount = 0;
  DIALOGUE_REGEX.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = DIALOGUE_REGEX.exec(text)) !== null) {
    const from = m.index;
    const to = m.index + m[0].length;
    charCount += m[0].replace(/\s+/g, '').length;
    matches.push({
      id: `dlg_${from}_${to}`,
      category: 'dialogue',
      from,
      to,
      text: m[0],
      message: 'Wörtliche Rede / Dialog.'
    });
  }
  return { matches, charCount };
}

function detectWordlist(
  text: string,
  terms: string[],
  category: StyleCategory,
  messagePrefix: string,
  suggestion: string,
  ignoredWords: Set<string>
): StyleMatch[] {
  const matches: StyleMatch[] = [];
  const filtered = Array.from(
    new Set(
      terms
        .map((t) => t.trim().toLocaleLowerCase('de-DE'))
        .filter((t) => t.length >= 2 && !ignoredWords.has(t))
    )
  ).sort((a, b) => b.length - a.length);

  if (filtered.length === 0) return matches;

  const pattern = new RegExp(
    `(?<![\\p{L}\\p{N}_])(${filtered.map(escapeRegex).join('|')})(?![\\p{L}\\p{N}_])`,
    'giu'
  );
  let m: RegExpExecArray | null;
  while ((m = pattern.exec(text)) !== null) {
    const from = m.index;
    const to = m.index + m[0].length;
    matches.push({
      id: `${category}_${from}_${to}`,
      category,
      from,
      to,
      text: m[0],
      message: `${messagePrefix}: „${m[0]}“.`,
      suggestion
    });
  }
  return matches;
}

function detectAdjectives(text: string, language: Language, ignoredWords: Set<string>): StyleMatch[] {
  const matches: StyleMatch[] = [];
  if (language !== 'de') return matches;

  const words = extractWords(text);
  for (const { word, from, to } of words) {
    const lower = word.toLocaleLowerCase('de-DE');
    if (lower.length < 4 || ignoredWords.has(lower)) continue;
    // Skip capitalized sentence-internal nouns unless they match common adjectives
    const isCapitalized = word[0] !== lower[0];
    if (COMMON_ADJECTIVES_DE.has(lower)) {
      matches.push({
        id: `adj_${from}_${to}`,
        category: 'adjective',
        from,
        to,
        text: word,
        message: `Adjektiv „${word}“ – prüfe, ob ein starkes Verb treffender ist.`
      });
      continue;
    }

    if (isCapitalized) continue;

    // Strip standard German inflection endings (-e, -en, -er, -es, -em)
    const base = lower.replace(/(?:en|er|es|em|e)$/, '');
    if (base.length >= 5 && ADJECTIVE_SUFFIXES_DE.some((suf) => base.endsWith(suf))) {
      matches.push({
        id: `adj_${from}_${to}`,
        category: 'adjective',
        from,
        to,
        text: word,
        message: `Mögliches Adjektiv/Adverb „${word}“.`
      });
    }
  }
  return matches;
}

function detectNominalStyle(
  text: string,
  language: Language,
  threshold: number,
  ignoredWords: Set<string>
): StyleMatch[] {
  const matches: StyleMatch[] = [];
  if (language !== 'de') return matches;

  const sentences = splitIntoSentences(text);
  for (const sentence of sentences) {
    NOMINAL_SUFFIX_REGEX.lastIndex = 0;
    const hits = Array.from(sentence.text.matchAll(NOMINAL_SUFFIX_REGEX)).filter(
      (h) => !ignoredWords.has(h[0].toLocaleLowerCase('de-DE'))
    );
    if (hits.length >= threshold) {
      for (const h of hits) {
        const from = sentence.from + (h.index ?? 0);
        const to = from + h[0].length;
        matches.push({
          id: `nom_${from}_${to}`,
          category: 'nominal',
          from,
          to,
          text: h[0],
          message: `Nominalstil-Häufung (${hits.length} Substantivierungen im Satz).`,
          suggestion: 'In ein lebendiges Verb auflösen.'
        });
      }
    }
  }
  return matches;
}

function detectLongSentences(text: string, maxWords: number): StyleMatch[] {
  const matches: StyleMatch[] = [];
  const sentences = splitIntoSentences(text);
  for (const sentence of sentences) {
    const wc = extractWords(sentence.text).length;
    if (wc > maxWords) {
      matches.push({
        id: `long_${sentence.from}_${sentence.to}`,
        category: 'longSentence',
        from: sentence.from,
        to: sentence.to,
        text: sentence.text.slice(0, 80) + (sentence.text.length > 80 ? '…' : ''),
        message: `Langer Satz (${wc} Wörter, Grenze: ${maxWords}).`,
        suggestion: 'Satz teilen oder rhythmisch straffen.'
      });
    }
  }
  return matches;
}

export function analyzeStyle(
  text: string,
  language: Language,
  config: StyleConfig
): StyleAnalysisResult {
  const ignoredWords = new Set(
    config.ignoredWords.map((w) => w.trim().toLocaleLowerCase(language === 'de' ? 'de-DE' : 'en-US')).filter(Boolean)
  );

  const dialogueResult = detectDialogue(text);
  const readability = calculateReadability(text, language, dialogueResult.charCount);

  const counts: Record<StyleCategory, number> = {
    filler: 0,
    repetition: 0,
    passive: 0,
    longSentence: 0,
    adjective: 0,
    nominal: 0,
    cliche: 0,
    dialogue: dialogueResult.matches.length
  };

  if (!config.enabled || !text.trim()) {
    return { matches: [], counts, readability };
  }

  const baseFillers = language === 'de' ? UNIQUE_FILLER_WORDS_DE : FILLER_WORDS_EN;
  const allFillers = [...baseFillers, ...config.customFillerWords];
  const cliches = language === 'de' ? CLICHES_DE : CLICHES_EN;

  const fillerMatches = detectWordlist(
    text,
    allFillers,
    'filler',
    'Füllwort',
    'Prüfen, ob ersatzlos streichbar.',
    ignoredWords
  );
  const repetitionMatches = [
    ...detectRepetitions(text, language, config.repetitionDistance, ignoredWords),
    ...detectSentenceStartRepetitions(text, language, ignoredWords)
  ];
  const passiveMatches = detectPassive(text, language);
  const longSentenceMatches = detectLongSentences(text, config.maxSentenceWords);
  const adjectiveMatches = detectAdjectives(text, language, ignoredWords);
  const nominalMatches = detectNominalStyle(text, language, config.nominalDensityThreshold, ignoredWords);
  const clicheMatches = detectWordlist(
    text,
    cliches,
    'cliche',
    'Floskel / Klischee',
    'Durch ein eigenes, konkretes Bild ersetzen.',
    ignoredWords
  );

  counts.filler = fillerMatches.length;
  counts.repetition = repetitionMatches.length;
  counts.passive = passiveMatches.length;
  counts.longSentence = longSentenceMatches.length;
  counts.adjective = adjectiveMatches.length;
  counts.nominal = nominalMatches.length;
  counts.cliche = clicheMatches.length;

  const matches: StyleMatch[] = [];
  if (config.categories.filler) matches.push(...fillerMatches);
  if (config.categories.repetition) matches.push(...repetitionMatches);
  if (config.categories.passive) matches.push(...passiveMatches);
  if (config.categories.longSentence) matches.push(...longSentenceMatches);
  if (config.categories.adjective) matches.push(...adjectiveMatches);
  if (config.categories.nominal) matches.push(...nominalMatches);
  if (config.categories.cliche) matches.push(...clicheMatches);
  if (config.categories.dialogue) matches.push(...dialogueResult.matches);

  matches.sort((a, b) => a.from - b.from || a.to - b.to);

  return { matches, counts, readability };
}

export { calculateReadability, splitIntoSentences, extractWords, countSyllablesDe, countSyllablesEn } from './readability.js';
export { stemWordDe, stemWordEn } from './stemmer-de.js';
export { UNIQUE_FILLER_WORDS_DE, STOP_WORDS_DE, CLICHES_DE } from './wordlists-de.js';
export { FILLER_WORDS_EN, STOP_WORDS_EN, CLICHES_EN } from './wordlists-en.js';
