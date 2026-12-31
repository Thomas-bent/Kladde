import type { ProjectMeta, WorldEntity } from '@kladde/shared';

export interface ReferenceSceneOption {
  sceneId: string;
  sceneTitle: string;
  chapterId: string;
  chapterTitle: string;
  wordCount: number;
  isActive: boolean;
}

export function buildReferenceSceneOptions(
  project: ProjectMeta,
  activeSceneId: string | null
): ReferenceSceneOption[] {
  const options: ReferenceSceneOption[] = [];
  for (const chapter of project.chapters) {
    for (const scene of chapter.scenes) {
      options.push({
        sceneId: scene.id,
        sceneTitle: scene.title,
        chapterId: chapter.id,
        chapterTitle: chapter.title,
        wordCount: scene.wordCount,
        isActive: scene.id === activeSceneId
      });
    }
  }
  return options;
}

export function pickDefaultReferenceSceneId(
  project: ProjectMeta,
  activeSceneId: string | null
): string | null {
  const flatScenes = project.chapters.flatMap((chapter) => chapter.scenes);
  if (flatScenes.length === 0) return null;

  if (!activeSceneId) return flatScenes[0].id;

  const activeIndex = flatScenes.findIndex((scene) => scene.id === activeSceneId);
  if (activeIndex < 0) return flatScenes[0].id;

  if (activeIndex > 0) return flatScenes[activeIndex - 1].id;
  if (activeIndex + 1 < flatScenes.length) return flatScenes[activeIndex + 1].id;
  return flatScenes[activeIndex].id;
}

export function filterReferenceEntities(entities: WorldEntity[], query: string): WorldEntity[] {
  const normalized = query.trim().toLocaleLowerCase('de-DE');
  if (!normalized) return entities;

  return entities.filter((entity) => {
    if (entity.name.toLocaleLowerCase('de-DE').includes(normalized)) return true;
    if (entity.aliases.some((alias) => alias.toLocaleLowerCase('de-DE').includes(normalized))) {
      return true;
    }
    if (entity.shortDescription.toLocaleLowerCase('de-DE').includes(normalized)) return true;
    if (
      Object.values(entity.fields).some(
        (value) => typeof value === 'string' && value.toLocaleLowerCase('de-DE').includes(normalized)
      )
    ) {
      return true;
    }
    return false;
  });
}
