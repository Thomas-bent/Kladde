import type { Language, ReadabilityMetrics, SentenceLengthBuckets } from '../types.js';

export function splitIntoSentences(text: string): { text: string; from: number; to: number }[] {
  const sentences: { text: string; from: number; to: number }[] = [];
  if (!text.trim()) return sentences;

  // Split on sentence-ending punctuation followed by whitespace/newline or end of text,
  // avoiding simple single-letter/common German abbreviations.
  const abbrs = /\b(?:z\.B|d\.h|u\.a|bzw|etc|ca|Dr|Prof|Nr|Str|Mr|Mrs|St|vgl|usw|o\.ä|i\.d\.R|Hr|Fr)\.$/i;
  const regex = /[.!?…]+(?:[“"«»'’)\]]*)?(?=\s|\n|$)/g;

  let start = 0;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(text)) !== null) {
    const end = m.index + m[0].length;
    const rawChunk = text.slice(start, end);
    const trimmedBeforePunct = text.slice(start, m.index + 1).trim();
    if (abbrs.test(trimmedBeforePunct)) {
      continue;
    }
    const leadingWs = rawChunk.length - rawChunk.trimStart().length;
    const trailingWs = rawChunk.length - rawChunk.trimEnd().length;
    const from = start + leadingWs;
    const to = end - trailingWs;
    if (to > from) {
      sentences.push({ text: text.slice(from, to), from, to });
    }
    start = end;
  }

  if (start < text.length) {
    const tail = text.slice(start);
    const trimmed = tail.trim();
    if (trimmed.length > 0) {
      const leadingWs = tail.length - tail.trimStart().length;
      const from = start + leadingWs;
      sentences.push({ text: trimmed, from, to: from + trimmed.length });
    }
  }

  return sentences;
}

export function extractWords(text: string): { word: string; from: number; to: number }[] {
  const words: { word: string; from: number; to: number }[] = [];
  const regex = /[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(text)) !== null) {
    words.push({ word: m[0], from: m.index, to: m.index + m[0].length });
  }
  return words;
}

export function countSyllablesDe(word: string): number {
  const clean = word.toLocaleLowerCase('de-DE').replace(/[^\p{L}]/gu, '');
  if (!clean) return 0;
  if (clean.length <= 3) return 1;

  // Replace diphthongs and double vowels with single placeholder
  const normalized = clean
    .replace(/(ei|ie|eu|äu|au|ai|oi|ui|aa|ee|oo)/g, 'a')
    .replace(/[^aeiouyäöü]/g, '');

  return Math.max(1, normalized.length);
}

export function countSyllablesEn(word: string): number {
  const clean = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!clean) return 0;
  if (clean.length <= 3) return 1;

  const trimmed = clean.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
  const groups = trimmed.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
}

export function getFleschLabelDe(score: number): string {
  if (score >= 80) return 'Sehr leicht lesbar';
  if (score >= 70) return 'Leicht lesbar';
  if (score >= 60) return 'Gut lesbar (Roman)';
  if (score >= 50) return 'Mittel (anspruchsvoll)';
  if (score >= 30) return 'Schwer lesbar';
  return 'Sehr schwer lesbar';
}

export function calculateReadability(
  text: string,
  language: Language,
  dialogueCharCount = 0
): ReadabilityMetrics {
  const sentences = splitIntoSentences(text);
  const words = extractWords(text);
  const wordCount = words.length;
  const sentenceCount = sentences.length;

  const buckets: SentenceLengthBuckets = { short: 0, medium: 0, long: 0, veryLong: 0 };

  if (wordCount === 0 || sentenceCount === 0) {
    return {
      fleschScore: 0,
      fleschLabel: 'Noch kein Text',
      wstfScore: 0,
      avgSentenceLength: 0,
      avgSyllablesPerWord: 0,
      wordCount: 0,
      sentenceCount: 0,
      dialoguePercent: 0,
      sentenceLengthBuckets: buckets
    };
  }

  let totalSyllables = 0;
  let threeOrMoreSyllables = 0;
  let singleSyllable = 0;
  let overSixChars = 0;

  for (const { word } of words) {
    const syl = language === 'de' ? countSyllablesDe(word) : countSyllablesEn(word);
    totalSyllables += syl;
    if (syl >= 3) threeOrMoreSyllables++;
    if (syl === 1) singleSyllable++;
    if (word.length > 6) overSixChars++;
  }

  for (const s of sentences) {
    const len = extractWords(s.text).length;
    if (len <= 10) buckets.short++;
    else if (len <= 20) buckets.medium++;
    else if (len <= 30) buckets.long++;
    else buckets.veryLong++;
  }

  const asl = wordCount / sentenceCount;
  const asw = totalSyllables / wordCount;

  const rawFlesch =
    language === 'de'
      ? 180 - asl - 58.5 * asw
      : 206.835 - 1.015 * asl - 84.6 * asw;
  const fleschScore = Math.max(0, Math.min(100, Math.round(rawFlesch * 10) / 10));

  // Wiener Sachtextformel 1 (WSTF 1)
  const ms = (threeOrMoreSyllables / wordCount) * 100;
  const iw = (overSixChars / wordCount) * 100;
  const es = (singleSyllable / wordCount) * 100;
  const rawWstf = 0.1935 * ms + 0.1672 * asl + 0.1297 * iw - 0.0327 * es - 0.875;
  const wstfScore = Math.max(0, Math.round(rawWstf * 10) / 10);

  const nonWhitespaceChars = Math.max(1, text.replace(/\s+/g, '').length);
  const dialoguePercent = Math.min(100, Math.round((dialogueCharCount / nonWhitespaceChars) * 100));

  return {
    fleschScore,
    fleschLabel: getFleschLabelDe(fleschScore),
    wstfScore,
    avgSentenceLength: Math.round(asl * 10) / 10,
    avgSyllablesPerWord: Math.round(asw * 100) / 100,
    wordCount,
    sentenceCount,
    dialoguePercent,
    sentenceLengthBuckets: buckets
  };
}
