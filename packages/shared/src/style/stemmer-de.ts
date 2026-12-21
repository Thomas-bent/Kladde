const DE_SUFFIXES = ['ungen', 'keiten', 'heiten', 'schaft', 'lichen', 'ischen', 'ern', 'end', 'ung', 'ste', 'ten', 'ter', 'tes', 'tem', 'en', 'er', 'es', 'em', 'st', 'te', 'e', 's', 'n'];

export function stemWordDe(rawWord: string): string {
  const w = rawWord.toLocaleLowerCase('de-DE');
  if (w.length < 4) return w;

  for (const suffix of DE_SUFFIXES) {
    if (w.endsWith(suffix) && w.length - suffix.length >= 3) {
      const stemmed = w.slice(0, -suffix.length);
      return normalizeUmlaut(stemmed);
    }
  }
  return normalizeUmlaut(w);
}

function normalizeUmlaut(word: string): string {
  return word.replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u');
}

export function stemWordEn(rawWord: string): string {
  const w = rawWord.toLowerCase();
  if (w.length < 4) return w;
  for (const suffix of ['ingly', 'edly', 'tion', 'ment', 'ness', 'ing', 'ers', 'ies', 'ed', 'er', 'es', 'ly', 's']) {
    if (w.endsWith(suffix) && w.length - suffix.length >= 3) {
      return w.slice(0, -suffix.length);
    }
  }
  return w;
}
