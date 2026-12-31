import { countWords } from './normseite.js';
import { analyzeStyle } from './style/index.js';
import {
  DEFAULT_STYLE_CONFIG,
  type ProjectDatabase,
  type ProjectMeta
} from './types.js';

export const UNASSIGNED_POV_LABEL = 'Ohne POV';
export const UNASSIGNED_POV_COLOR = '#9A8F82';
export const DEFAULT_POV_COLOR = '#8C5A3C';

export interface ScenePacingPoint {
  sceneId: string;
  title: string;
  chapterId: string;
  chapterTitle: string;
  wordCount: number;
  dialoguePercent: number;
  avgSentenceLength: number;
  povEntityId?: string;
  povName: string;
  povColor: string;
}

export interface PovBalanceEntry {
  entityId: string | null;
  name: string;
  color: string;
  sceneCount: number;
  wordCount: number;
  percent: number;
}

export interface PacingAnalysis {
  scenes: ScenePacingPoint[];
  avgSceneWords: number;
  shortestScene: ScenePacingPoint | null;
  longestScene: ScenePacingPoint | null;
  avgDialoguePercent: number;
  povBalance: PovBalanceEntry[];
}

const METRICS_ONLY_STYLE_CONFIG = {
  ...DEFAULT_STYLE_CONFIG,
  enabled: false
};

export function computePacingAnalysis(
  project: ProjectMeta,
  database: ProjectDatabase,
  sceneTextIndex: Record<string, string>
): PacingAnalysis {
  const entityMap = new Map(database.entities.map((e) => [e.id, e]));
  const scenes: ScenePacingPoint[] = [];

  const povAgg = new Map<
    string,
    { entityId: string | null; name: string; color: string; sceneCount: number; wordCount: number }
  >();

  let totalWords = 0;
  let dialogueSum = 0;
  let dialogueSamples = 0;
  let shortestScene: ScenePacingPoint | null = null;
  let longestScene: ScenePacingPoint | null = null;

  for (const chapter of project.chapters) {
    for (const scene of chapter.scenes) {
      const text = sceneTextIndex[scene.id] ?? '';
      const hasText = text.trim().length > 0;
      const wordCount =
        scene.wordCount > 0 ? Math.round(scene.wordCount) : hasText ? countWords(text) : 0;

      const { readability } = analyzeStyle(text, project.language, METRICS_ONLY_STYLE_CONFIG);
      const dialoguePercent = hasText ? readability.dialoguePercent : 0;
      const avgSentenceLength = hasText ? readability.avgSentenceLength : 0;

      const povEntity = scene.povEntityId ? entityMap.get(scene.povEntityId) : undefined;
      const povEntityId = povEntity ? povEntity.id : undefined;
      const povName = povEntity ? povEntity.name : UNASSIGNED_POV_LABEL;
      const povColor = povEntity ? povEntity.color || DEFAULT_POV_COLOR : UNASSIGNED_POV_COLOR;

      const point: ScenePacingPoint = {
        sceneId: scene.id,
        title: scene.title,
        chapterId: chapter.id,
        chapterTitle: chapter.title,
        wordCount,
        dialoguePercent,
        avgSentenceLength,
        povEntityId,
        povName,
        povColor
      };

      scenes.push(point);
      totalWords += wordCount;

      if (hasText || wordCount > 0) {
        dialogueSum += dialoguePercent;
        dialogueSamples += 1;
      }

      if (!shortestScene || point.wordCount < shortestScene.wordCount) {
        shortestScene = point;
      }
      if (!longestScene || point.wordCount > longestScene.wordCount) {
        longestScene = point;
      }

      const key = povEntityId ?? '__unassigned__';
      const existing = povAgg.get(key);
      if (existing) {
        existing.sceneCount += 1;
        existing.wordCount += wordCount;
      } else {
        povAgg.set(key, {
          entityId: povEntityId ?? null,
          name: povName,
          color: povColor,
          sceneCount: 1,
          wordCount
        });
      }
    }
  }

  const avgSceneWords = scenes.length > 0 ? Math.round(totalWords / scenes.length) : 0;
  const avgDialoguePercent =
    dialogueSamples > 0 ? Math.round(dialogueSum / dialogueSamples) : 0;

  const povBalance: PovBalanceEntry[] = Array.from(povAgg.values())
    .map((entry) => ({
      entityId: entry.entityId,
      name: entry.name,
      color: entry.color,
      sceneCount: entry.sceneCount,
      wordCount: entry.wordCount,
      percent:
        totalWords > 0 ? Math.round((entry.wordCount / totalWords) * 1000) / 10 : 0
    }))
    .sort((a, b) => {
      if (b.wordCount !== a.wordCount) return b.wordCount - a.wordCount;
      if (b.sceneCount !== a.sceneCount) return b.sceneCount - a.sceneCount;
      return a.name.localeCompare(b.name, 'de-DE');
    });

  return {
    scenes,
    avgSceneWords,
    shortestScene,
    longestScene,
    avgDialoguePercent,
    povBalance
  };
}
