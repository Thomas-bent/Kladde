import type { Language, StyleMatch } from '../types.js';
import { splitIntoSentences } from './readability.js';

const DE_AUX_REGEX = /\b(werden|werde|wirst|wird|werdet|wurde|wurdest|wurden|wurdet|würde|würdest|würden|würdet|worden)\b/gi;
const DE_PARTICIPLE_REGEX = /\b(ge[a-zäöüß]{2,}(?:t|en)|(?:be|ver|ent|er|zer|emp|miss)[a-zäöüß]{2,}(?:t|en)|[a-zäöüß]{3,}iert)\b/gi;
const DE_NON_PARTICIPLES = new Set([
  'gestern', 'gerade', 'genau', 'gegen', 'genug', 'gesamten', 'gesamte', 'gesetz',
  'gewalt', 'gefahr', 'gesicht', 'geschäft', 'gespräch', 'gegend', 'geduld',
  'vielleicht', 'bemerken', 'verstehen', 'erzählen', 'beginnen', 'bekommen',
  'entdecken', 'entscheiden', 'erinnern', 'erwarten', 'versuchen', 'verlassen',
  'verlieren', 'bereits', 'gebiet', 'gewesen', 'gern', 'gerne', 'geheim', 'geheime',
  'gespannt', 'gemeinsam', 'gewöhnlich', 'geöffnet', 'geschlossen'
]);

// Explicitly allow genuine past participles even if in edge patterns
const DE_FORCE_PARTICIPLES = new Set(['geöffnet', 'geschlossen', 'verlassen', 'entdeckt', 'verloren', 'gefunden', 'gesehen', 'gehört', 'gesagt', 'gemacht', 'gelegt', 'gestellt', 'gesetzt', 'getragen', 'gebracht', 'geschrieben', 'gelesen', 'genommen', 'gegeben', 'gestohlen', 'ermordet', 'getötet', 'verhaftet', 'untersucht', 'beschädigt', 'zerstört', 'verschwunden', 'überrascht', 'gefragt', 'beantwortet', 'erklärt', 'gemeldet', 'erwähnt', 'gesperrt', 'verschlossen']);

const EN_PASSIVE_REGEX = /\b(?:am|is|are|was|were|be|been|being)\s+(?:\w+ly\s+)?([a-z]{3,}(?:ed|en|wn|ht|lt)|built|made|found|done|seen|given|taken|told|left|kept|read|sent|felt|heard|held|sold|paid|put|cut|hit|set)\b/gi;

export function detectPassive(text: string, language: Language): StyleMatch[] {
  const matches: StyleMatch[] = [];
  const sentences = splitIntoSentences(text);

  if (language === 'de') {
    for (const sentence of sentences) {
      DE_AUX_REGEX.lastIndex = 0;
      const auxHits = Array.from(sentence.text.matchAll(DE_AUX_REGEX));
      if (auxHits.length === 0) continue;

      DE_PARTICIPLE_REGEX.lastIndex = 0;
      const partHits = Array.from(sentence.text.matchAll(DE_PARTICIPLE_REGEX)).filter((h) => {
        const lw = h[0].toLocaleLowerCase('de-DE');
        if (DE_FORCE_PARTICIPLES.has(lw)) return true;
        if (DE_NON_PARTICIPLES.has(lw)) return false;
        // Exclude verbs ending in -en that look like infinitives after future "wird ... gehen"
        if (lw.startsWith('ge') && lw.endsWith('t')) return true;
        if (lw.endsWith('iert')) return true;
        if (/^(be|ver|ent|er|zer|emp|miss)/.test(lw) && lw.endsWith('t')) return true;
        return DE_FORCE_PARTICIPLES.has(lw);
      });

      if (partHits.length === 0) continue;

      const aux = auxHits[0];
      const part = partHits[0];
      const auxWord = aux[0].toLowerCase();
      const partWord = part[0];

      // Mark the auxiliary verb (or span if adjacent within 24 chars)
      const auxStart = sentence.from + (aux.index ?? 0);
      const auxEnd = auxStart + aux[0].length;
      const partStart = sentence.from + (part.index ?? 0);
      const partEnd = partStart + part[0].length;

      let from = auxStart;
      let to = auxEnd;
      if (partStart >= auxStart && partStart - auxEnd <= 2 && partEnd - auxStart <= 36) {
        to = partEnd;
      } else if (auxStart >= partStart && auxStart - partEnd <= 2 && auxEnd - partStart <= 36) {
        from = partStart;
      }

      // Skip plain "worden" without context duplicate
      if (auxWord === 'worden' && auxHits.length > 1) continue;

      matches.push({
        id: `passive_${from}_${to}`,
        category: 'passive',
        from,
        to,
        text: text.slice(from, to),
        message: `Mögliches Passiv („${aux[0]} … ${partWord}“).`,
        suggestion: 'Aktiv formulieren macht die Szene direkter.'
      });
    }
  } else {
    EN_PASSIVE_REGEX.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = EN_PASSIVE_REGEX.exec(text)) !== null) {
      const from = m.index;
      const to = m.index + m[0].length;
      matches.push({
        id: `passive_${from}_${to}`,
        category: 'passive',
        from,
        to,
        text: m[0],
        message: `Mögliches Passiv („${m[0]}“).`,
        suggestion: 'Aktiv formulieren für mehr Dynamik.'
      });
    }
  }

  return matches;
}
