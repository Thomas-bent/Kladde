import { describe, expect, it } from 'vitest';
import { analyzeOrthography } from '../index.js';

describe('offline orthography & typography checker (analyzeOrthography)', () => {
  it('returns no issues for empty or clean German prose', () => {
    expect(analyzeOrthography('', 'de')).toEqual([]);
    expect(analyzeOrthography('„Hallo“, sagte er leise und sah hinaus.', 'de')).toEqual([]);
    expect(analyzeOrthography('»Komm mit«, flüsterte sie (sehr vorsichtig).', 'de')).toEqual([]);
    expect(analyzeOrthography('Er sagte: „Ich rief »Hilfe« und rannte los.“', 'de')).toEqual([]);
  });

  it('detects duplicate consecutive words case-insensitively and preserves the first word', () => {
    const text = 'Das war der der Anfang und und Sie sie gingen weiter.';
    const issues = analyzeOrthography(text, 'de').filter((i) => i.kind === 'duplicateWord');
    expect(issues).toHaveLength(3);
    expect(issues.map((i) => [i.text, i.replacement, i.autoFixable])).toEqual([
      ['der der', 'der', true],
      ['und und', 'und', true],
      ['Sie sie', 'Sie', true]
    ]);

    // Must not flag hyphenated words, numbers, punctuation-separated pairs, or interjections
    expect(
      analyzeOrthography('Eins-zwei, die, die dort standen. 20 20 ha ha.', 'de').filter(
        (i) => i.kind === 'duplicateWord'
      )
    ).toEqual([]);
  });

  it('detects consecutive double/multiple spaces', () => {
    const text = 'Ein  Satz mit   Abständen.';
    const issues = analyzeOrthography(text, 'de').filter((i) => i.kind === 'doubleSpace');
    expect(issues).toHaveLength(2);
    expect(issues[0]).toMatchObject({ text: '  ', replacement: ' ', autoFixable: true });
    expect(issues[1]).toMatchObject({ text: '   ', replacement: ' ', autoFixable: true });
  });

  it('detects spaces before punctuation while skipping ellipses', () => {
    const text = 'Hallo , Welt ! Was ist los ? Und dann ... nichts.';
    const issues = analyzeOrthography(text, 'de').filter((i) => i.kind === 'spaceBeforePunct');
    expect(issues).toHaveLength(3);
    expect(issues.map((i) => [i.text, i.replacement, i.autoFixable])).toEqual([
      [' ', '', true],
      [' ', '', true],
      [' ', '', true]
    ]);
    // Verify ellipses are ignored
    expect(text.slice(issues[2].to, issues[2].to + 1)).toBe('?');
  });

  it('detects missing spaces after punctuation and guards false positives', () => {
    const text = 'Er lief,aber fiel.Dann rief er!Er war weg.';
    const issues = analyzeOrthography(text, 'de').filter((i) => i.kind === 'missingSpaceAfterPunct');
    expect(issues).toHaveLength(3);
    expect(issues.map((i) => [text.slice(i.from, i.to), i.replacement, i.autoFixable])).toEqual([
      [',', ', ', true],
      ['.', '. ', true],
      ['!', '! ', true]
    ]);

    const cleanSpecialCases = [
      'Der Preis beträgt 12,50 Euro, ungefähr 3.14 Meter.',
      'Treffpunkt ist um 18:30 Uhr.',
      'Sie kamen, z.B. Dr. Müller, d.h. alle u.a. Freunde.',
      'Besuche https://example.com/seite oder schreibe an test@example.com.',
      'Die Domain example.com war erreichbar.',
      '„Hallo“, sagte er (und lachte).',
      'Er schwieg...dann ging er.'
    ].join(' ');
    expect(
      analyzeOrthography(cleanSpecialCases, 'de').filter((i) => i.kind === 'missingSpaceAfterPunct')
    ).toEqual([]);
  });

  it('flags obsolete pre-1996 German spellings only when language is de and preserves case', () => {
    const text = 'Ich wußte, daß er es muß. Schluß! Der Fluß läßt sich nicht aufhalten; es paßt.';
    const deIssues = analyzeOrthography(text, 'de').filter((i) => i.kind === 'obsoleteSpelling');
    expect(deIssues.map((i) => [i.text, i.replacement, i.autoFixable])).toEqual([
      ['wußte', 'wusste', true],
      ['daß', 'dass', true],
      ['muß', 'muss', true],
      ['Schluß', 'Schluss', true],
      ['Fluß', 'Fluss', true],
      ['läßt', 'lässt', true],
      ['paßt', 'passt', true]
    ]);

    // Must not run for English projects
    expect(analyzeOrthography(text, 'en').filter((i) => i.kind === 'obsoleteSpelling')).toEqual([]);

    // Modern words with long vowel + ß must NOT be flagged
    expect(
      analyzeOrthography('Die große Straße war weiß und mäßig heiß.', 'de').filter(
        (i) => i.kind === 'obsoleteSpelling'
      )
    ).toEqual([]);
  });

  it('detects unclosed quotes and parentheses per paragraph', () => {
    const text = [
      '„Dieser Satz ist offen.',
      '»Auch hier fehlt etwas.',
      'Ein Test (ohne Ende.'
    ].join('\n');
    const issues = analyzeOrthography(text, 'de').filter((i) => i.kind === 'unclosedPair');
    expect(issues).toHaveLength(3);
    expect(issues.every((i) => i.autoFixable === false)).toBe(true);
    expect(issues.map((i) => i.text)).toEqual(['„', '»', '(']);

    // Balanced Swiss/French guillemets should not produce false positives
    expect(
      analyzeOrthography('«Hallo», sagte sie.', 'de').filter((i) => i.kind === 'unclosedPair')
    ).toEqual([]);
  });

  it('detects mixed straight and typographic quotation marks', () => {
    const text = '„Hallo“, sagte er. "Wie geht es dir?"';
    const issues = analyzeOrthography(text, 'de').filter((i) => i.kind === 'mixedQuotes');
    expect(issues).toHaveLength(1);
    expect(issues[0].autoFixable).toBe(false);
    expect(issues[0].text).toBe('"');

    // Pure straight quotes only (no mixing) -> no mixedQuotes issue
    expect(
      analyzeOrthography('"Hello", she said.', 'en').filter((i) => i.kind === 'mixedQuotes')
    ).toEqual([]);
  });

  it('returns all issues sorted by from offset ascending and produces valid non-overlapping fixes', () => {
    const text = 'Ich wußte ,daß  der der Hund bellte.';
    const issues = analyzeOrthography(text, 'de');

    for (let i = 1; i < issues.length; i++) {
      expect(issues[i].from).toBeGreaterThanOrEqual(issues[i - 1].from);
    }

    // Simulate "Alle automatisch beheben" from highest offset to lowest
    let fixed = text;
    let minAppliedFrom = Number.POSITIVE_INFINITY;
    const fixable = issues
      .filter((i): i is typeof i & { replacement: string } => i.autoFixable && i.replacement !== undefined)
      .sort((a, b) => b.from - a.from || b.to - a.to);

    for (const issue of fixable) {
      if (issue.to > minAppliedFrom) continue;
      fixed = fixed.slice(0, issue.from) + issue.replacement + fixed.slice(issue.to);
      minAppliedFrom = issue.from;
    }

    expect(fixed).toBe('Ich wusste, dass der Hund bellte.');
    expect(analyzeOrthography(fixed, 'de')).toEqual([]);
  });
});
