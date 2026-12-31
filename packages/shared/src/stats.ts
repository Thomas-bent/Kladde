import { calculateNormseiten, todayIsoDate } from './normseite.js';
import { findEntityMatches } from './entities/entityMatcher.js';
import {
  SCENE_STATUS_LABELS,
  type EntityType,
  type ProjectDatabase,
  type ProjectMeta,
  type SceneStatus
} from './types.js';

export const WORDS_PER_MINUTE_READING = 220;

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MS_PER_DAY = 86_400_000;
const SERIES_DAYS = 14;
const TOP_ENTITIES_LIMIT = 8;

const STATUS_ORDER: SceneStatus[] = ['entwurf', 'rohfassung', 'ueberarbeitet', 'fertig'];

export interface DailyWritingPoint {
  date: string;
  label: string;
  words: number;
  goalMet: boolean;
}

export interface ChapterBreakdownItem {
  chapterId: string;
  title: string;
  words: number;
  scenes: number;
  normseiten: number;
}

export interface StatusDistributionItem {
  status: SceneStatus;
  label: string;
  count: number;
  words: number;
}

export interface TopEntityStat {
  entityId: string;
  name: string;
  type: EntityType;
  color: string;
  mentions: number;
  sceneCount: number;
}

export interface WritingStats {
  totalWords: number;
  totalChars: number;
  totalNormseiten: number;
  estimatedReadingMinutes: number;
  goalProgressPercent: number;
  wordsRemaining: number;
  estimatedDaysToGoal: number | null;
  currentStreakDays: number;
  longestStreakDays: number;
  todayWords: number;
  dailyGoalReachedToday: boolean;
  dailySeries: DailyWritingPoint[];
  chapterBreakdown: ChapterBreakdownItem[];
  statusDistribution: StatusDistributionItem[];
  topEntities: TopEntityStat[];
}

function parseIsoDateUtc(iso: string): number | null {
  if (!ISO_DATE_RE.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  const ms = Date.UTC(y, m - 1, d);
  const check = new Date(ms);
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() !== m - 1 ||
    check.getUTCDate() !== d
  ) {
    return null;
  }
  return ms;
}

function formatIsoDateUtc(ms: number): string {
  const dt = new Date(ms);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatShortLabel(iso: string): string {
  const [, m, d] = iso.split('-');
  return `${d}.${m}.`;
}

function sanitizeLogWords(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0) return 0;
  return Math.round(raw);
}

export function computeWritingStats(
  project: ProjectMeta,
  database: ProjectDatabase,
  sceneTextIndex: Record<string, string>,
  charsPerPage: 1500 | 1800 = 1500,
  todayIso: string = todayIsoDate()
): WritingStats {
  const safeTodayMs = parseIsoDateUtc(todayIso) ?? parseIsoDateUtc(todayIsoDate())!;
  const safeTodayIso = formatIsoDateUtc(safeTodayMs);
  const dailyGoal = project.dailyWordGoal > 0 ? Math.round(project.dailyWordGoal) : 0;
  const wordGoal = project.wordGoal > 0 ? Math.round(project.wordGoal) : 0;
  const writingLog = project.writingLog ?? {};

  // Chapter breakdown, totals, and status distribution
  let totalWords = 0;
  let totalChars = 0;

  const statusAgg = new Map<SceneStatus, { count: number; words: number }>();
  for (const status of STATUS_ORDER) {
    statusAgg.set(status, { count: 0, words: 0 });
  }

  const chapterBreakdown: ChapterBreakdownItem[] = project.chapters.map((chapter) => {
    let chWords = 0;
    let chChars = 0;

    for (const scene of chapter.scenes) {
      const sw = scene.wordCount > 0 ? scene.wordCount : 0;
      const sc = scene.charCount > 0 ? scene.charCount : 0;
      chWords += sw;
      chChars += sc;

      const bucket = statusAgg.get(scene.status);
      if (bucket) {
        bucket.count += 1;
        bucket.words += sw;
      }
    }

    totalWords += chWords;
    totalChars += chChars;

    return {
      chapterId: chapter.id,
      title: chapter.title,
      words: chWords,
      scenes: chapter.scenes.length,
      normseiten: calculateNormseiten(chChars, charsPerPage)
    };
  });

  const totalNormseiten = calculateNormseiten(totalChars, charsPerPage);
  const estimatedReadingMinutes =
    totalWords === 0 ? 0 : Math.max(1, Math.ceil(totalWords / WORDS_PER_MINUTE_READING));

  const goalProgressPercent =
    wordGoal > 0 ? Math.min(100, Math.round((totalWords / wordGoal) * 100)) : 0;
  const wordsRemaining = wordGoal > 0 ? Math.max(0, wordGoal - totalWords) : 0;

  // Last 14 days series (oldest -> today)
  const dailySeries: DailyWritingPoint[] = [];
  let activeDaysSum = 0;
  let activeDaysCount = 0;

  for (let offset = SERIES_DAYS - 1; offset >= 0; offset--) {
    const date = formatIsoDateUtc(safeTodayMs - offset * MS_PER_DAY);
    const words = sanitizeLogWords(writingLog[date]);
    const goalMet = dailyGoal > 0 ? words >= dailyGoal : words > 0;
    dailySeries.push({
      date,
      label: formatShortLabel(date),
      words,
      goalMet
    });
    if (words > 0) {
      activeDaysSum += words;
      activeDaysCount += 1;
    }
  }

  const todayWords = sanitizeLogWords(writingLog[safeTodayIso]);
  const dailyGoalReachedToday = dailyGoal > 0 ? todayWords >= dailyGoal : todayWords > 0;

  let estimatedDaysToGoal: number | null = null;
  if (wordGoal > 0) {
    if (wordsRemaining === 0) {
      estimatedDaysToGoal = 0;
    } else if (activeDaysCount > 0) {
      const activeAvg = activeDaysSum / activeDaysCount;
      estimatedDaysToGoal = activeAvg > 0 ? Math.ceil(wordsRemaining / activeAvg) : null;
    }
  }

  // Streaks computed across all valid writingLog entries with positive words
  const activeDayMsSet = new Set<number>();
  for (const [dateKey, rawWords] of Object.entries(writingLog)) {
    if (sanitizeLogWords(rawWords) <= 0) continue;
    const ms = parseIsoDateUtc(dateKey);
    if (ms !== null) {
      activeDayMsSet.add(ms);
    }
  }

  let currentStreakDays = 0;
  let streakCursorMs: number | null = null;
  if (activeDayMsSet.has(safeTodayMs)) {
    streakCursorMs = safeTodayMs;
  } else if (activeDayMsSet.has(safeTodayMs - MS_PER_DAY)) {
    streakCursorMs = safeTodayMs - MS_PER_DAY;
  }
  while (streakCursorMs !== null && activeDayMsSet.has(streakCursorMs)) {
    currentStreakDays += 1;
    streakCursorMs -= MS_PER_DAY;
  }

  const sortedActiveDays = Array.from(activeDayMsSet).sort((a, b) => a - b);
  let longestStreakDays = 0;
  let currentRun = 0;
  let prevMs: number | null = null;
  for (const ms of sortedActiveDays) {
    if (prevMs !== null && ms - prevMs === MS_PER_DAY) {
      currentRun += 1;
    } else {
      currentRun = 1;
    }
    if (currentRun > longestStreakDays) {
      longestStreakDays = currentRun;
    }
    prevMs = ms;
  }

  const statusDistribution: StatusDistributionItem[] = STATUS_ORDER.map((status) => {
    const agg = statusAgg.get(status)!;
    return {
      status,
      label: SCENE_STATUS_LABELS[status],
      count: agg.count,
      words: agg.words
    };
  });

  // Top entities by total mentions across project scenes
  const entityMap = new Map(database.entities.map((e) => [e.id, e]));
  const entityAgg = new Map<string, { mentions: number; sceneCount: number }>();

  if (database.entities.length > 0) {
    for (const chapter of project.chapters) {
      for (const scene of chapter.scenes) {
        const text = sceneTextIndex[scene.id] ?? '';
        if (!text) continue;
        const matches = findEntityMatches(text, database.entities);
        if (matches.length === 0) continue;

        const seenInScene = new Set<string>();
        for (const match of matches) {
          let entry = entityAgg.get(match.entityId);
          if (!entry) {
            entry = { mentions: 0, sceneCount: 0 };
            entityAgg.set(match.entityId, entry);
          }
          entry.mentions += 1;
          if (!seenInScene.has(match.entityId)) {
            seenInScene.add(match.entityId);
            entry.sceneCount += 1;
          }
        }
      }
    }
  }

  const topEntities: TopEntityStat[] = Array.from(entityAgg.entries())
    .map(([entityId, agg]) => {
      const entity = entityMap.get(entityId);
      if (!entity) return null;
      return {
        entityId: entity.id,
        name: entity.name,
        type: entity.type,
        color: entity.color,
        mentions: agg.mentions,
        sceneCount: agg.sceneCount
      };
    })
    .filter((item): item is TopEntityStat => item !== null)
    .sort((a, b) => {
      if (b.mentions !== a.mentions) return b.mentions - a.mentions;
      if (b.sceneCount !== a.sceneCount) return b.sceneCount - a.sceneCount;
      return a.name.localeCompare(b.name, 'de-DE');
    })
    .slice(0, TOP_ENTITIES_LIMIT);

  return {
    totalWords,
    totalChars,
    totalNormseiten,
    estimatedReadingMinutes,
    goalProgressPercent,
    wordsRemaining,
    estimatedDaysToGoal,
    currentStreakDays,
    longestStreakDays,
    todayWords,
    dailyGoalReachedToday,
    dailySeries,
    chapterBreakdown,
    statusDistribution,
    topEntities
  };
}
