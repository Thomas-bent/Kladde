export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  const matches = trimmed.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu);
  return matches ? matches.length : 0;
}

export function countChars(text: string, includeWhitespace = true): number {
  if (!text) return 0;
  return includeWhitespace ? text.length : text.replace(/\s+/g, '').length;
}

export function calculateNormseiten(
  charCount: number,
  charsPerPage: 1500 | 1800 = 1500
): number {
  if (charCount <= 0) return 0;
  return Math.round((charCount / charsPerPage) * 10) / 10;
}

export function formatNormseiten(pages: number): string {
  return pages.toLocaleString('de-DE', {
    minimumFractionDigits: pages > 0 && pages % 1 !== 0 ? 1 : 0,
    maximumFractionDigits: 1
  });
}

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36).slice(-5);
  return `${prefix}_${ts}${rand}`;
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'buchprojekt';
}
