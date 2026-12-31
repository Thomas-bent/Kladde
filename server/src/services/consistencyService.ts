import {
  countWords,
  ENTITY_TYPE_LABELS,
  findEntityAppearancesAcrossScenes,
  slugify,
  type EntityType,
  type SceneDocument,
  type SceneMeta,
  type WorldEntity
} from '@kladde/shared';
import { getDatabase, getProject, getScene, getTimeline } from './storageService.js';

export type ConsistencyCategory = 'structure' | 'timeline' | 'worldbuilding' | 'comments';
export type ConsistencySeverity = 'warning' | 'info';

export interface ConsistencyIssue {
  id: string;
  category: ConsistencyCategory;
  severity: ConsistencySeverity;
  title: string;
  description: string;
  sceneId?: string;
  entityId?: string;
}

export interface ConsistencyReport {
  checkedAt: string;
  stats: {
    totalIssues: number;
    warnings: number;
    infos: number;
    openComments: number;
    orphanEntities: number;
  };
  issues: ConsistencyIssue[];
}

interface ParsedTimelineDate {
  datePart: string;
  timePart: string | null;
  epochMs: number | null;
}

const ISO_DATE_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})(?:[T\s]+(\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(Z|[+-]\d{2}:?\d{2})?)?/;

function parseComparableTimelineDate(raw?: string): ParsedTimelineDate | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const match = trimmed.match(ISO_DATE_PATTERN);
  if (!match) return null;

  const [, year, month, day, hour, minute, second, tz] = match;
  const m = Number(month);
  const d = Number(day);
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;

  const datePart = `${year}-${month}-${day}`;
  const timePart = hour !== undefined && minute !== undefined
    ? `${hour}:${minute}:${second ?? '00'}`
    : null;

  let epochMs: number | null = null;
  if (tz) {
    const normalizedIso = `${datePart}T${timePart ?? '00:00:00'}${tz}`;
    const parsed = Date.parse(normalizedIso);
    if (Number.isFinite(parsed)) {
      epochMs = parsed;
    }
  }

  return { datePart, timePart, epochMs };
}

function isDateAfter(prev: ParsedTimelineDate, curr: ParsedTimelineDate): boolean {
  if (prev.epochMs !== null && curr.epochMs !== null) {
    return prev.epochMs > curr.epochMs;
  }
  if (prev.datePart !== curr.datePart) {
    return prev.datePart > curr.datePart;
  }
  if (prev.timePart !== null && curr.timePart !== null) {
    return prev.timePart > curr.timePart;
  }
  return false;
}

const CATEGORY_ORDER: Record<ConsistencyCategory, number> = {
  structure: 0,
  timeline: 1,
  worldbuilding: 2,
  comments: 3
};

const ENTITY_SECTION_ORDER: { type: EntityType; heading: string }[] = [
  { type: 'character', heading: 'Figuren' },
  { type: 'location', heading: 'Orte' },
  { type: 'item', heading: 'Gegenstände & Begriffe' },
  { type: 'research', heading: 'Recherche' }
];

function escapeTableCell(value: string): string {
  return value.replace(/\r?\n/g, ' ').replace(/\|/g, '\\|').trim();
}

export async function analyzeProjectConsistency(projectId: string): Promise<ConsistencyReport> {
  const [project, database, timeline] = await Promise.all([
    getProject(projectId),
    getDatabase(projectId),
    getTimeline(projectId)
  ]);

  // Keep reference to timeline data for future offscreen checks
  void timeline;

  const scenesById: Record<string, SceneDocument> = {};
  const sceneTexts: Record<string, string> = {};
  const allScenes: { scene: SceneMeta; chapterTitle: string; manuscriptIndex: number }[] = [];

  let manuscriptIndex = 0;
  for (const chapter of project.chapters) {
    for (const scene of chapter.scenes) {
      allScenes.push({ scene, chapterTitle: chapter.title, manuscriptIndex: manuscriptIndex++ });
      try {
        const doc = await getScene(projectId, scene.id);
        scenesById[scene.id] = doc;
        sceneTexts[scene.id] = doc.plainText ?? '';
      } catch {
        sceneTexts[scene.id] = '';
      }
    }
  }

  const entityById = new Map<string, WorldEntity>(database.entities.map((e) => [e.id, e]));
  const plotlineById = new Map(project.plotlines.map((pl) => [pl.id, pl]));

  const issues: ConsistencyIssue[] = [];
  let issueSeq = 0;
  const pushIssue = (issue: Omit<ConsistencyIssue, 'id'>) => {
    issueSeq += 1;
    issues.push({ id: `iss_${issue.category}_${issueSeq}`, ...issue });
  };

  // 1. Struktur
  for (const chapter of project.chapters) {
    if (chapter.scenes.length === 0) {
      pushIssue({
        category: 'structure',
        severity: 'info',
        title: `Leeres Kapitel: „${chapter.title}“`,
        description: 'Dieses Kapitel enthält noch keine Szenen.'
      });
      continue;
    }

    for (const scene of chapter.scenes) {
      const doc = scenesById[scene.id];
      const wordCount = doc ? countWords(doc.plainText ?? '') : scene.wordCount;

      if (wordCount === 0) {
        pushIssue({
          category: 'structure',
          severity: 'info',
          title: `Leere Szene: „${scene.title}“`,
          description: `Die Szene im Kapitel „${chapter.title}“ enthält noch keinen Text.`,
          sceneId: scene.id
        });
      }

      const missingMeta: string[] = [];
      if (!scene.summary || !scene.summary.trim()) {
        missingMeta.push('Zusammenfassung');
      }

      if (!scene.povEntityId) {
        missingMeta.push('POV-Figur');
      } else if (!entityById.has(scene.povEntityId)) {
        pushIssue({
          category: 'structure',
          severity: 'warning',
          title: `Verwaiste POV-Referenz: „${scene.title}“`,
          description: `Die zugewiesene POV-Figur („${scene.povEntityId}“) existiert nicht mehr in der Datenbank.`,
          sceneId: scene.id
        });
      }

      if (scene.locationEntityId && !entityById.has(scene.locationEntityId)) {
        pushIssue({
          category: 'structure',
          severity: 'warning',
          title: `Verwaiste Orts-Referenz: „${scene.title}“`,
          description: `Der zugewiesene Ort („${scene.locationEntityId}“) existiert nicht mehr in der Datenbank.`,
          sceneId: scene.id
        });
      }

      if (!scene.plotlineId) {
        missingMeta.push('Handlungsstrang');
      } else if (!plotlineById.has(scene.plotlineId)) {
        pushIssue({
          category: 'structure',
          severity: 'warning',
          title: `Verwaiste Handlungsstrang-Referenz: „${scene.title}“`,
          description: `Der zugewiesene Handlungsstrang („${scene.plotlineId}“) existiert nicht mehr im Projekt.`,
          sceneId: scene.id
        });
      }

      if (missingMeta.length > 0) {
        pushIssue({
          category: 'structure',
          severity: 'info',
          title: `Unvollständige Metadaten: „${scene.title}“`,
          description: `Im Kapitel „${chapter.title}“ fehlen: ${missingMeta.join(', ')}.`,
          sceneId: scene.id
        });
      }
    }
  }

  // 2. Zeitstrahl — chronologische Datums-Inversionen pro Handlungsstrang
  const scenesByPlotline = new Map<
    string,
    { scene: SceneMeta; chapterTitle: string; manuscriptIndex: number; parsedDate: ParsedTimelineDate }[]
  >();

  for (const item of allScenes) {
    const plotlineId = item.scene.plotlineId;
    if (!plotlineId) continue;
    const parsedDate = parseComparableTimelineDate(item.scene.timelineDate);
    if (!parsedDate) continue;
    const list = scenesByPlotline.get(plotlineId) ?? [];
    list.push({ ...item, parsedDate });
    scenesByPlotline.set(plotlineId, list);
  }

  for (const [plotlineId, items] of scenesByPlotline.entries()) {
    if (items.length < 2) continue;
    items.sort((a, b) => {
      if (a.scene.timelineOrder !== b.scene.timelineOrder) {
        return a.scene.timelineOrder - b.scene.timelineOrder;
      }
      return a.manuscriptIndex - b.manuscriptIndex;
    });

    const plotlineName = plotlineById.get(plotlineId)?.name ?? plotlineId;
    for (let i = 1; i < items.length; i += 1) {
      const prev = items[i - 1];
      const curr = items[i];
      if (isDateAfter(prev.parsedDate, curr.parsedDate)) {
        pushIssue({
          category: 'timeline',
          severity: 'warning',
          title: `Chronologie-Bruch: „${curr.scene.title}“`,
          description:
            `Auf dem Handlungsstrang „${plotlineName}“ liegt „${curr.scene.title}“ ` +
            `(${curr.scene.timelineDate}, Position ${curr.scene.timelineOrder}) zeitlich vor ` +
            `„${prev.scene.title}“ (${prev.scene.timelineDate}, Position ${prev.scene.timelineOrder}).`,
          sceneId: curr.scene.id
        });
      }
    }
  }

  // 3. Weltbau — ungenutzte Datenbank-Einträge & doppelte Aliase
  let orphanEntities = 0;
  const aliasOwners = new Map<string, { displayTerm: string; entities: WorldEntity[] }>();

  for (const entity of database.entities) {
    const appearances = findEntityAppearancesAcrossScenes(entity, project, sceneTexts);
    if (appearances.length === 0) {
      orphanEntities += 1;
      pushIssue({
        category: 'worldbuilding',
        severity: 'info',
        title: `Unbenutzter Datenbank-Eintrag: „${entity.name}“`,
        description: `Dieser Eintrag (${ENTITY_TYPE_LABELS[entity.type]}) wird in keiner Szene erwähnt und ist weder als POV noch als Ort verknüpft.`,
        entityId: entity.id
      });
    }

    const seenForEntity = new Set<string>();
    for (const rawAlias of entity.aliases) {
      const trimmed = rawAlias.trim();
      if (!trimmed) continue;
      const normalized = trimmed.toLocaleLowerCase('de-DE');
      if (seenForEntity.has(normalized)) continue;
      seenForEntity.add(normalized);

      const entry = aliasOwners.get(normalized);
      if (entry) {
        entry.entities.push(entity);
      } else {
        aliasOwners.set(normalized, { displayTerm: trimmed, entities: [entity] });
      }
    }
  }

  for (const { displayTerm, entities } of aliasOwners.values()) {
    if (entities.length < 2) continue;
    pushIssue({
      category: 'worldbuilding',
      severity: 'warning',
      title: `Doppelter Alias: „${displayTerm}“`,
      description: `Der Alias „${displayTerm}“ wird von mehreren Einträgen verwendet: ${entities.map((e) => e.name).join(', ')}.`,
      entityId: entities[0].id
    });
  }

  // 4. Offene Kommentare über alle Szenen
  let openComments = 0;
  for (const { scene, chapterTitle } of allScenes) {
    const doc = scenesById[scene.id];
    if (!doc) continue;
    for (const comment of doc.comments ?? []) {
      if (comment.resolved) continue;
      openComments += 1;
      const quotePart = comment.quote?.trim() ? `Stelle: „${comment.quote.trim()}“ — ` : '';
      const authorPart = comment.author?.trim() ? `${comment.author.trim()}: ` : '';
      pushIssue({
        category: 'comments',
        severity: 'info',
        title: `Offener Kommentar in „${scene.title}“`,
        description: `${quotePart}${authorPart}${comment.text.trim()} (${chapterTitle} · ${scene.title})`,
        sceneId: scene.id
      });
    }
  }

  issues.sort((a, b) => {
    if (a.severity !== b.severity) {
      return a.severity === 'warning' ? -1 : 1;
    }
    return CATEGORY_ORDER[a.category] - CATEGORY_ORDER[b.category];
  });

  const warnings = issues.filter((i) => i.severity === 'warning').length;
  const infos = issues.length - warnings;

  return {
    checkedAt: new Date().toISOString(),
    stats: {
      totalIssues: issues.length,
      warnings,
      infos,
      openComments,
      orphanEntities
    },
    issues
  };
}

export async function generateStoryBibleMarkdown(
  projectId: string
): Promise<{ filename: string; markdown: string }> {
  const [project, database] = await Promise.all([
    getProject(projectId),
    getDatabase(projectId)
  ]);

  const entityById = new Map<string, WorldEntity>(database.entities.map((e) => [e.id, e]));
  const lines: string[] = [];

  lines.push(`# Serienbibel: ${project.title}`);
  if (project.subtitle?.trim()) {
    lines.push('');
    lines.push(`> *${project.subtitle.trim()}*`);
  }

  const metaItems: string[] = [];
  if (project.author?.trim()) metaItems.push(`- **Autor:** ${project.author.trim()}`);
  if (project.genre?.trim()) metaItems.push(`- **Genre:** ${project.genre.trim()}`);
  metaItems.push(`- **Sprache:** ${project.language === 'en' ? 'Englisch' : 'Deutsch'}`);
  metaItems.push(`- **Exportiert am:** ${new Date().toLocaleDateString('de-DE')}`);
  lines.push('');
  lines.push(...metaItems);

  // Handlungsstränge
  lines.push('');
  lines.push('## Handlungsstränge');
  lines.push('');
  if (project.plotlines.length > 0) {
    lines.push('| Handlungsstrang | Farbe | Beschreibung |');
    lines.push('| --- | --- | --- |');
    for (const pl of project.plotlines) {
      lines.push(
        `| ${escapeTableCell(pl.name)} | \`${escapeTableCell(pl.color)}\` | ${escapeTableCell(pl.description || '—')} |`
      );
    }
  } else {
    lines.push('*Keine Handlungsstränge angelegt.*');
  }

  // Entitäten nach Kategorie
  for (const section of ENTITY_SECTION_ORDER) {
    const group = database.entities
      .filter((e) => e.type === section.type)
      .sort((a, b) => a.name.localeCompare(b.name, 'de-DE'));

    lines.push('');
    lines.push(`## ${section.heading}`);
    lines.push('');

    if (group.length === 0) {
      lines.push('*Keine Einträge vorhanden.*');
      continue;
    }

    for (const entity of group) {
      lines.push(`### ${entity.name}`);
      lines.push('');

      if (entity.aliases.length > 0) {
        lines.push(`**Aliase:** ${entity.aliases.join(', ')}`);
        lines.push('');
      }

      if (entity.shortDescription?.trim()) {
        const quoted = entity.shortDescription
          .trim()
          .split(/\r?\n/)
          .map((l) => `> ${l}`)
          .join('\n');
        lines.push(quoted);
        lines.push('');
      }

      const filledFields = Object.entries(entity.fields ?? {}).filter(
        ([, value]) => typeof value === 'string' && value.trim().length > 0
      );
      if (filledFields.length > 0) {
        for (const [key, value] of filledFields) {
          lines.push(`- **${key}:** ${value.trim().replace(/\r?\n/g, ' ')}`);
        }
        lines.push('');
      }

      if (entity.notes?.trim()) {
        lines.push('**Notizen:**');
        lines.push('');
        lines.push(entity.notes.trim());
        lines.push('');
      }
    }
  }

  // Beziehungen
  lines.push('## Beziehungen');
  lines.push('');
  if (database.relationships.length > 0) {
    lines.push('| Ausgangspunkt | Richtung | Beziehung | Ziel |');
    lines.push('| --- | --- | --- | --- |');
    for (const rel of database.relationships) {
      const sourceName = entityById.get(rel.sourceId)?.name ?? rel.sourceId;
      const targetName = entityById.get(rel.targetId)?.name ?? rel.targetId;
      const direction = rel.directed ? '→' : '↔';
      lines.push(
        `| ${escapeTableCell(sourceName)} | ${direction} | ${escapeTableCell(rel.label)} | ${escapeTableCell(targetName)} |`
      );
    }
  } else {
    lines.push('*Keine Beziehungen hinterlegt.*');
  }

  const filename = `${slugify(project.title)}-serienbibel.md`;
  const markdown = lines.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';

  return { filename, markdown };
}
