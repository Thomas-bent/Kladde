import type { Language } from '../types.js';

export type OrthographyKind =
  | 'duplicateWord'
  | 'doubleSpace'
  | 'spaceBeforePunct'
  | 'missingSpaceAfterPunct'
  | 'unclosedPair'
  | 'obsoleteSpelling'
  | 'mixedQuotes';

export interface OrthographyIssue {
  id: string;
  kind: OrthographyKind;
  from: number;
  to: number;
  text: string;
  message: string;
  replacement?: string;
  autoFixable: boolean;
}

/**
 * Unambiguous pre-1996 German spellings (short vowel + ß -> ss) mapped to modern spellings.
 * Intentionally excludes ambiguous/optional variants (e.g. Photo/Foto, Delphin/Delfin)
 * and long-vowel ß words (Straße, groß, Fuß, weiß, mäßig).
 */
const OBSOLETE_SPELLINGS_DE: Record<string, string> = {
  daß: 'dass',
  muß: 'muss',
  mußt: 'musst',
  mußte: 'musste',
  mußten: 'mussten',
  mußtest: 'musstest',
  mußtet: 'musstet',
  wußte: 'wusste',
  wußten: 'wussten',
  wußtest: 'wusstest',
  wußtet: 'wusstet',
  gewußt: 'gewusst',
  läßt: 'lässt',
  laßt: 'lasst',
  paßt: 'passt',
  paßte: 'passte',
  paßten: 'passten',
  schluß: 'schluss',
  entschluß: 'entschluss',
  beschluß: 'beschluss',
  anschluß: 'anschluss',
  abschluß: 'abschluss',
  fluß: 'fluss',
  einfluß: 'einfluss',
  überfluß: 'überfluss',
  zufluß: 'zufluss',
  abfluß: 'abfluss',
  kuß: 'kuss',
  schloß: 'schloss',
  guß: 'guss',
  erguß: 'erguss',
  schuß: 'schuss',
  genuß: 'genuss',
  verdruß: 'verdruss',
  bewußt: 'bewusst',
  unbewußt: 'unbewusst',
  bewußtsein: 'bewusstsein',
  selbstbewußt: 'selbstbewusst',
  zielbewußt: 'zielbewusst',
  mißverständnis: 'missverständnis',
  mißtrauen: 'misstrauen',
  mißerfolg: 'misserfolg',
  mißmut: 'missmut',
  mißachtung: 'missachtung',
  haß: 'hass',
  häßlich: 'hässlich',
  häßliche: 'hässliche',
  häßlichen: 'hässlichen',
  häßlicher: 'hässlicher',
  häßliches: 'hässliches',
  naß: 'nass',
  blaß: 'blass',
  faß: 'fass',
  paß: 'pass',
  riß: 'riss',
  biß: 'biss',
  bißchen: 'bisschen',
  vermißt: 'vermisst',
  vermißte: 'vermisste',
  vermißten: 'vermissten',
  verpaßt: 'verpasst',
  verpaßte: 'verpasste',
  umfaßt: 'umfasst',
  umfaßte: 'umfasste',
  faßte: 'fasste',
  faßten: 'fassten',
  erfaßt: 'erfasst',
  erfaßte: 'erfasste',
  küßte: 'küsste',
  küßten: 'küssten',
  vergißt: 'vergisst',
  meßbar: 'messbar',
  eßbar: 'essbar',
  preßte: 'presste',
  preßten: 'pressten'
};

/** Short interjections/onomatopoeia where consecutive repetition is intentional. */
const ALLOWED_DUPLICATE_WORDS = new Set([
  'ha',
  'he',
  'hi',
  'ho',
  'hm',
  'la',
  'na',
  'bla',
  'tick',
  'tock',
  'wau',
  'miau',
  'piep',
  'poch',
  'tuk'
]);

/** Dotted abbreviations after which a missing space should not trigger a warning. */
const ABBREVIATIONS = new Set([
  'dr',
  'prof',
  'nr',
  'str',
  'st',
  'mr',
  'mrs',
  'ms',
  'hr',
  'fr',
  'bzw',
  'usw',
  'etc',
  'vgl',
  'ca',
  'abs',
  'kap',
  'mio',
  'mrd',
  'std',
  'tel',
  'abb',
  'aufl',
  'hrsg',
  'bd',
  'jahrg',
  'evtl',
  'ggf',
  'inkl',
  'exkl',
  'max',
  'min',
  'bspw'
]);

const URL_EMAIL_DOMAIN_REGEX =
  /(?:https?:\/\/\S+|www\.\S+|[\p{L}\p{N}._+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}|(?<![\p{L}\p{N}_@/-])[\p{L}\p{N}][\p{L}\p{N}-]*\.(?:com|de|org|net|eu|at|ch|io|co|uk|info|biz|edu|gov|me|dev|app|ai|pdf|docx|doc|epub|txt|html|htm|css|js|ts|tsx|jsx|json|xml|csv|png|jpg|jpeg|webp|svg|zip|md)(?![\p{L}\p{N}_]))/giu;

const LETTER_OR_DIGIT_OR_JOINER = /[\p{L}\p{N}_\-’']/u;
const LETTER_REGEX = /\p{L}/u;
const WORD_TOKEN_REGEX = /[\p{L}\p{N}]+/gu;
const LETTER_WORD_REGEX = /(?<![\p{L}\p{N}_])([\p{L}]+)(?![\p{L}\p{N}_])/gu;

function preserveCaseDe(original: string, targetLower: string): string {
  const letters = Array.from(original);
  const allUpper =
    letters.length > 1 &&
    letters.every((ch) => ch === 'ß' || ch === ch.toLocaleUpperCase('de-DE'));
  if (allUpper) {
    return targetLower.toLocaleUpperCase('de-DE');
  }
  const first = original[0];
  if (first && first !== first.toLocaleLowerCase('de-DE')) {
    return targetLower[0].toLocaleUpperCase('de-DE') + targetLower.slice(1);
  }
  return targetLower;
}

function collectSkippedRanges(text: string): { from: number; to: number }[] {
  const ranges: { from: number; to: number }[] = [];
  URL_EMAIL_DOMAIN_REGEX.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = URL_EMAIL_DOMAIN_REGEX.exec(text)) !== null) {
    ranges.push({ from: m.index, to: m.index + m[0].length });
  }
  return ranges;
}

function isInRanges(index: number, ranges: { from: number; to: number }[]): boolean {
  for (const r of ranges) {
    if (index >= r.from && index < r.to) return true;
  }
  return false;
}

function detectDuplicateWords(text: string, locale: string): OrthographyIssue[] {
  const issues: OrthographyIssue[] = [];
  const tokens: { word: string; from: number; to: number }[] = [];
  WORD_TOKEN_REGEX.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = WORD_TOKEN_REGEX.exec(text)) !== null) {
    tokens.push({ word: m[0], from: m.index, to: m.index + m[0].length });
  }

  for (let i = 0; i < tokens.length - 1; i++) {
    const a = tokens[i];
    const b = tokens[i + 1];

    // Must be separated by a single regular space
    if (b.from !== a.to + 1 || text[a.to] !== ' ') continue;

    // Skip words containing digits (numbers / alphanumeric codes)
    if (/\d/.test(a.word) || /\d/.test(b.word)) continue;

    // Skip parts of hyphenated/apostrophized compounds (e.g., "eins-zwei", "d'art")
    const beforeA = a.from > 0 ? text[a.from - 1] : '';
    const afterB = b.to < text.length ? text[b.to] : '';
    if (LETTER_OR_DIGIT_OR_JOINER.test(beforeA) || LETTER_OR_DIGIT_OR_JOINER.test(afterB)) continue;

    const aLower = a.word.toLocaleLowerCase(locale);
    const bLower = b.word.toLocaleLowerCase(locale);
    if (aLower !== bLower) continue;
    if (ALLOWED_DUPLICATE_WORDS.has(aLower)) continue;

    const matched = text.slice(a.from, b.to);
    issues.push({
      id: `orth_dup_${a.from}_${b.to}`,
      kind: 'duplicateWord',
      from: a.from,
      to: b.to,
      text: matched,
      message: `Doppeltes Wort „${a.word}“.`,
      replacement: a.word,
      autoFixable: true
    });

    // Skip past the second token so triples don't emit overlapping edits
    i++;
  }

  return issues;
}

function detectDoubleSpaces(text: string): OrthographyIssue[] {
  const issues: OrthographyIssue[] = [];
  const regex = / {2,}/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(text)) !== null) {
    const from = m.index;
    const to = from + m[0].length;
    const nextChar = text[to] ?? '';

    // Avoid overlapping with spaceBeforePunct (unless it precedes an ellipsis "..")
    const beforeSinglePunct =
      '.,;:!?'.includes(nextChar) && !(nextChar === '.' && text[to + 1] === '.');
    if (beforeSinglePunct) continue;

    issues.push({
      id: `orth_dsp_${from}_${to}`,
      kind: 'doubleSpace',
      from,
      to,
      text: m[0],
      message: `Mehrfache Leerzeichen (${m[0].length}×) hintereinander.`,
      replacement: ' ',
      autoFixable: true
    });
  }
  return issues;
}

function detectSpaceBeforePunct(text: string): OrthographyIssue[] {
  const issues: OrthographyIssue[] = [];
  const regex = /[ \t]+([,.;:!?])/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(text)) !== null) {
    const from = m.index;
    const punct = m[1];
    const spaceEnd = from + m[0].length - 1;
    const afterPunct = text[spaceEnd + 1] ?? '';

    // Ignore leading line indentation before punctuation
    if (from === 0 || text[from - 1] === '\n') continue;

    // Exclude ellipses such as " ..." or " .."
    if (punct === '.' && afterPunct === '.') continue;

    // Exclude protocol-like " ://"
    if (punct === ':' && afterPunct === '/' && text[spaceEnd + 2] === '/') continue;

    issues.push({
      id: `orth_sbp_${from}_${spaceEnd}`,
      kind: 'spaceBeforePunct',
      from,
      to: spaceEnd,
      text: text.slice(from, spaceEnd),
      message: `Leerzeichen vor „${punct}“.`,
      replacement: '',
      autoFixable: true
    });
  }
  return issues;
}

function isPartOfAbbreviation(text: string, dotIndex: number, locale: string): boolean {
  // Multi-part single-letter abbreviations like z.B., d.h., u.a., o.ä., e.g., i.e., i.d.R.
  const prev = dotIndex > 0 ? text[dotIndex - 1] : '';
  const prevPrev = dotIndex > 1 ? text[dotIndex - 2] : '';
  const next = text[dotIndex + 1] ?? '';
  const nextNext = text[dotIndex + 2] ?? '';

  if (
    LETTER_REGEX.test(prev) &&
    !LETTER_REGEX.test(prevPrev) &&
    LETTER_REGEX.test(next) &&
    (nextNext === '.' || !LETTER_REGEX.test(nextNext))
  ) {
    return true;
  }

  // Known word abbreviations before dot: Dr., Prof., Nr., St., etc.
  let start = dotIndex;
  while (start > 0 && LETTER_REGEX.test(text[start - 1])) {
    start--;
  }
  if (start < dotIndex) {
    const wordBefore = text.slice(start, dotIndex).toLocaleLowerCase(locale);
    if (ABBREVIATIONS.has(wordBefore)) {
      return true;
    }
  }

  return false;
}

function detectMissingSpaceAfterPunct(text: string, locale: string): OrthographyIssue[] {
  const issues: OrthographyIssue[] = [];
  const skippedRanges = collectSkippedRanges(text);

  for (let i = 0; i < text.length - 1; i++) {
    const ch = text[i];
    if (ch !== ',' && ch !== '.' && ch !== ';' && ch !== ':' && ch !== '!' && ch !== '?') {
      continue;
    }

    const next = text[i + 1];
    // Only flag when immediately followed by a letter (skips whitespace, digits,
    // decimals like 12,50 / 3.14, times like 18:30, ellipses, closing quotes & parens).
    if (!LETTER_REGEX.test(next)) continue;

    if (ch === '.') {
      const prev = i > 0 ? text[i - 1] : '';
      // Skip ellipses like "...dann"
      if (prev === '.') continue;
      // Skip URLs, emails, domains, filenames (e.g. example.com, https://example.com)
      if (isInRanges(i, skippedRanges)) continue;
      // Skip abbreviations like z.B., d.h., u.a., Dr.
      if (isPartOfAbbreviation(text, i, locale)) continue;
    }

    if (ch === ':' && isInRanges(i, skippedRanges)) {
      continue;
    }

    // Read a short preview of the following word for a helpful message
    let wordEnd = i + 1;
    while (wordEnd < text.length && LETTER_REGEX.test(text[wordEnd]) && wordEnd - (i + 1) < 20) {
      wordEnd++;
    }
    const followingWord = text.slice(i + 1, wordEnd);

    issues.push({
      id: `orth_msa_${i}_${i + 1}`,
      kind: 'missingSpaceAfterPunct',
      from: i,
      to: i + 1,
      text: ch,
      message: `Fehlendes Leerzeichen nach „${ch}“ (vor „${followingWord}“).`,
      replacement: `${ch} `,
      autoFixable: true
    });
  }

  return issues;
}

function detectObsoleteSpellingDe(text: string): OrthographyIssue[] {
  const issues: OrthographyIssue[] = [];
  LETTER_WORD_REGEX.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = LETTER_WORD_REGEX.exec(text)) !== null) {
    const word = m[1];
    const lower = word.toLocaleLowerCase('de-DE');
    const modernLower = OBSOLETE_SPELLINGS_DE[lower];
    if (!modernLower) continue;

    const replacement = preserveCaseDe(word, modernLower);
    const from = m.index;
    const to = from + word.length;
    issues.push({
      id: `orth_obs_${from}_${to}`,
      kind: 'obsoleteSpelling',
      from,
      to,
      text: word,
      message: `Alte Rechtschreibung „${word}“ – neu: „${replacement}“.`,
      replacement,
      autoFixable: true
    });
  }
  return issues;
}

function checkPairInParagraph(
  paragraph: string,
  paraOffset: number,
  openChar: string,
  closeChar: string,
  unclosedMsg: string,
  unmatchedCloseMsg: string,
  idPrefix: string
): OrthographyIssue[] {
  const issues: OrthographyIssue[] = [];
  const stack: number[] = [];

  for (let i = 0; i < paragraph.length; i++) {
    const ch = paragraph[i];
    if (ch === openChar) {
      stack.push(i);
    } else if (ch === closeChar) {
      if (stack.length === 0) {
        const from = paraOffset + i;
        issues.push({
          id: `orth_pair_${idPrefix}_c_${from}`,
          kind: 'unclosedPair',
          from,
          to: from + 1,
          text: closeChar,
          message: unmatchedCloseMsg,
          autoFixable: false
        });
      } else {
        stack.pop();
      }
    }
  }

  for (const openPos of stack) {
    const from = paraOffset + openPos;
    issues.push({
      id: `orth_pair_${idPrefix}_o_${from}`,
      kind: 'unclosedPair',
      from,
      to: from + 1,
      text: openChar,
      message: unclosedMsg,
      autoFixable: false
    });
  }

  return issues;
}

function isBalancedSwissGuillemets(paragraph: string): boolean {
  let depth = 0;
  let seen = false;
  for (let i = 0; i < paragraph.length; i++) {
    const ch = paragraph[i];
    if (ch === '«') {
      depth++;
      seen = true;
    } else if (ch === '»') {
      if (depth === 0) return false;
      depth--;
    }
  }
  return seen && depth === 0;
}

function detectUnclosedPairs(text: string): OrthographyIssue[] {
  const issues: OrthographyIssue[] = [];
  let offset = 0;

  while (offset <= text.length) {
    const nl = text.indexOf('\n', offset);
    const end = nl === -1 ? text.length : nl;
    const paragraph = text.slice(offset, end);

    if (paragraph.length > 0) {
      issues.push(
        ...checkPairInParagraph(
          paragraph,
          offset,
          '„',
          '“',
          'Ungeschlossenes Anführungszeichen „…“ in diesem Absatz.',
          'Schließendes Anführungszeichen „““ ohne passendes „„“ in diesem Absatz.',
          'dq'
        )
      );

      if (!isBalancedSwissGuillemets(paragraph)) {
        issues.push(
          ...checkPairInParagraph(
            paragraph,
            offset,
            '»',
            '«',
            'Ungeschlossenes Anführungszeichen »…« in diesem Absatz.',
            'Schließendes Anführungszeichen „«“ ohne passendes „»“ in diesem Absatz.',
            'guil'
          )
        );
      }

      issues.push(
        ...checkPairInParagraph(
          paragraph,
          offset,
          '(',
          ')',
          'Ungeschlossene Klammer „(“ in diesem Absatz.',
          'Schließende Klammer „)“ ohne passende „(“ in diesem Absatz.',
          'paren'
        )
      );
    }

    if (nl === -1) break;
    offset = nl + 1;
  }

  return issues;
}

function detectMixedQuotes(text: string): OrthographyIssue[] {
  let firstStraight = -1;
  let firstTypo = -1;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"' && firstStraight === -1) {
      firstStraight = i;
    } else if ((ch === '„' || ch === '“' || ch === '»' || ch === '«') && firstTypo === -1) {
      firstTypo = i;
    }
    if (firstStraight !== -1 && firstTypo !== -1) break;
  }

  if (firstStraight === -1 || firstTypo === -1) return [];

  return [
    {
      id: `orth_mq_${firstStraight}`,
      kind: 'mixedQuotes',
      from: firstStraight,
      to: firstStraight + 1,
      text: '"',
      message:
        'Gemischte Anführungszeichen: gerade ("…") und typografische („…“ / »…«) werden in dieser Szene kombiniert.',
      autoFixable: false
    }
  ];
}

/**
 * Runs a 100% offline typo, duplicate-word, spelling, and typography check
 * on plain scene text. Results are sorted by ascending `from` offset.
 */
export function analyzeOrthography(text: string, language: Language): OrthographyIssue[] {
  if (!text) return [];

  const locale = language === 'en' ? 'en-US' : 'de-DE';
  const issues: OrthographyIssue[] = [
    ...detectDuplicateWords(text, locale),
    ...detectDoubleSpaces(text),
    ...detectSpaceBeforePunct(text),
    ...detectMissingSpaceAfterPunct(text, locale),
    ...detectUnclosedPairs(text),
    ...detectMixedQuotes(text)
  ];

  if (language === 'de') {
    issues.push(...detectObsoleteSpellingDe(text));
  }

  issues.sort((a, b) => a.from - b.from || a.to - b.to || a.kind.localeCompare(b.kind));
  return issues;
}
