import type { EntityMatch, EntitySceneAppearance, ProjectMeta, WorldEntity } from '../types.js';

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

interface LookupEntry {
  term: string;
  normalized: string;
  entity: WorldEntity;
}

export function findEntityMatches(text: string, entities: WorldEntity[]): EntityMatch[] {
  if (!text || entities.length === 0) return [];

  const entries: LookupEntry[] = [];
  for (const entity of entities) {
    const terms = [entity.name, ...entity.aliases];
    for (const raw of terms) {
      const term = raw.trim();
      if (term.length < 2) continue;
      entries.push({ term, normalized: term.toLocaleLowerCase('de-DE'), entity });
    }
  }

  if (entries.length === 0) return [];

  // Longest terms first so "Kommissarin Elena Voss" beats "Elena"
  entries.sort((a, b) => b.term.length - a.term.length);

  // Deduplicate normalized keys preserving first (longest / earliest entity)
  const lookupMap = new Map<string, WorldEntity>();
  const uniqueTerms: string[] = [];
  for (const entry of entries) {
    if (!lookupMap.has(entry.normalized)) {
      lookupMap.set(entry.normalized, entry.entity);
      uniqueTerms.push(escapeRegex(entry.term));
    }
  }

  const pattern = new RegExp(`(?<![\\p{L}\\p{N}_])(${uniqueTerms.join('|')})(?![\\p{L}\\p{N}_])`, 'giu');
  const matches: EntityMatch[] = [];
  let m: RegExpExecArray | null;

  while ((m = pattern.exec(text)) !== null) {
    const matchedText = m[0];
    const entity = lookupMap.get(matchedText.toLocaleLowerCase('de-DE'));
    if (!entity) continue;
    matches.push({
      entityId: entity.id,
      entityType: entity.type,
      entityName: entity.name,
      matchedText,
      from: m.index,
      to: m.index + matchedText.length
    });
  }

  return matches;
}

function buildSnippet(text: string, index: number, length: number, radius = 48): string {
  const start = Math.max(0, index - radius);
  const end = Math.min(text.length, index + length + radius);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < text.length ? '…' : '';
  return `${prefix}${text.slice(start, end).replace(/\s+/g, ' ').trim()}${suffix}`;
}

export function findEntityAppearancesAcrossScenes(
  entity: WorldEntity,
  project: ProjectMeta,
  sceneTexts: Record<string, string>
): EntitySceneAppearance[] {
  const results: EntitySceneAppearance[] = [];

  for (const chapter of project.chapters) {
    for (const scene of chapter.scenes) {
      const text = sceneTexts[scene.id] ?? '';
      const matches = findEntityMatches(text, [entity]);
      const isPov = scene.povEntityId === entity.id;
      const isLocation = scene.locationEntityId === entity.id;

      if (matches.length > 0 || isPov || isLocation) {
        const snippet =
          matches.length > 0
            ? buildSnippet(text, matches[0].from, matches[0].to - matches[0].from)
            : scene.summary || 'Über Szenen-Metadaten verknüpft.';

        results.push({
          sceneId: scene.id,
          sceneTitle: scene.title,
          chapterId: chapter.id,
          chapterTitle: chapter.title,
          matchCount: matches.length,
          isPov,
          isLocation,
          snippet
        });
      }
    }
  }

  return results;
}
