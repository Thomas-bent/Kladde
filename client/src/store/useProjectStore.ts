import { create } from 'zustand';
import {
  countChars,
  countWords,
  createId,
  type ChapterMeta,
  type Pinboard,
  type Plotline,
  type ProjectDatabase,
  type ProjectMeta,
  type SceneDocument,
  type SceneMeta,
  type SnapshotMeta,
  type TimelineData,
  type TipTapNode
} from '@kladde/shared';
import { api } from '../api/client';
import { useAppStore } from './useAppStore';

export type SaveStatus = 'saved' | 'saving' | 'dirty' | 'error';

let sceneSaveTimer: ReturnType<typeof setTimeout> | null = null;
let dbSaveTimer: ReturnType<typeof setTimeout> | null = null;
let timelineSaveTimer: ReturnType<typeof setTimeout> | null = null;
let metaSaveTimer: ReturnType<typeof setTimeout> | null = null;
const boardTimers = new Map<string, ReturnType<typeof setTimeout>>();

interface ProjectStoreState {
  project: ProjectMeta | null;
  activeSceneId: string | null;
  activeScene: SceneDocument | null;
  sceneTextIndex: Record<string, string>;
  database: ProjectDatabase;
  timeline: TimelineData;
  boards: Pinboard[];
  snapshots: SnapshotMeta[];
  assets: string[];
  saveStatus: SaveStatus;
  loading: boolean;
  readabilityFlesch: number;
  jumpToMatch: { from: number; to: number; seq: number } | null;

  openProject: (projectId: string) => Promise<void>;
  closeProject: () => Promise<void>;
  flushAllSaves: () => Promise<void>;

  openScene: (sceneId: string, switchView?: boolean) => Promise<void>;
  openEntity: (entityId: string) => void;
  setReadabilityFlesch: (score: number) => void;
  requestJumpToMatch: (from: number, to: number) => void;
  clearJumpToMatch: () => void;

  updateSceneDraft: (patch: Partial<Pick<SceneDocument, 'content' | 'plainText' | 'stickyNotes' | 'comments'>>) => void;
  updateSceneMeta: (sceneId: string, patch: Partial<SceneMeta>) => void;
  updateChapterMeta: (chapterId: string, patch: Partial<Pick<ChapterMeta, 'title' | 'summary'>>) => void;
  replaceChapters: (chapters: ChapterMeta[]) => Promise<void>;
  addChapter: (title?: string) => Promise<void>;
  addScene: (chapterId: string, input?: Partial<SceneMeta> & { title?: string }) => Promise<SceneMeta | null>;
  deleteScene: (sceneId: string) => Promise<void>;
  deleteChapter: (chapterId: string) => Promise<void>;
  updateProjectMeta: (patch: Partial<ProjectMeta>) => void;
  updatePlotlines: (plotlines: Plotline[]) => void;

  updateDatabase: (db: ProjectDatabase) => void;
  updateTimeline: (timeline: TimelineData) => void;
  upsertBoard: (board: Pinboard, immediate?: boolean) => void;
  removeBoard: (boardId: string) => Promise<void>;

  refreshSnapshots: () => Promise<void>;
  createSnapshotNow: (label?: string) => Promise<void>;
  restoreSnapshotById: (snapId: string) => Promise<void>;
  deleteSnapshotById: (snapId: string) => Promise<void>;
  refreshAssets: () => Promise<void>;
  uploadAssetFile: (file: File) => Promise<string | null>;
}

export const useProjectStore = create<ProjectStoreState>((set, get) => ({
  project: null,
  activeSceneId: null,
  activeScene: null,
  sceneTextIndex: {},
  database: { entities: [], relationships: [] },
  timeline: { mode: 'order', offscreenEvents: [] },
  boards: [],
  snapshots: [],
  assets: [],
  saveStatus: 'saved',
  loading: false,
  readabilityFlesch: 0,
  jumpToMatch: null,

  openProject: async (projectId) => {
    await get().flushAllSaves();
    set({ loading: true });
    try {
      const [project, database, timeline, boards, textIndex, snapsRes, assetsRes] = await Promise.all([
        api.getProject(projectId),
        api.getDatabase(projectId),
        api.getTimeline(projectId),
        api.listBoards(projectId),
        api.getTextIndex(projectId),
        api.listSnapshots(projectId),
        api.listAssets(projectId)
      ]);

      const firstSceneId = project.chapters.flatMap((c) => c.scenes)[0]?.id ?? null;
      let activeScene: SceneDocument | null = null;
      if (firstSceneId) {
        activeScene = await api.getScene(projectId, firstSceneId);
      }

      set({
        project,
        activeSceneId: firstSceneId,
        activeScene,
        database,
        timeline,
        boards,
        sceneTextIndex: textIndex,
        snapshots: snapsRes.snapshots,
        assets: assetsRes.assets,
        saveStatus: 'saved',
        loading: false,
        jumpToMatch: null
      });

      useAppStore.getState().setActiveView('editor');
    } catch (err) {
      set({ loading: false });
      useAppStore.getState().pushToast(
        `Projekt konnte nicht geöffnet werden: ${err instanceof Error ? err.message : String(err)}`,
        'error'
      );
    }
  },

  closeProject: async () => {
    await get().flushAllSaves();
    await useAppStore.getState().loadProjects();
    set({
      project: null,
      activeSceneId: null,
      activeScene: null,
      sceneTextIndex: {},
      database: { entities: [], relationships: [] },
      timeline: { mode: 'order', offscreenEvents: [] },
      boards: [],
      snapshots: [],
      assets: [],
      saveStatus: 'saved',
      jumpToMatch: null
    });
    useAppStore.getState().setActiveView('hub');
  },

  flushAllSaves: async () => {
    const state = get();
    if (!state.project) return;
    const pid = state.project.id;

    if (sceneSaveTimer) {
      clearTimeout(sceneSaveTimer);
      sceneSaveTimer = null;
      if (state.activeScene) {
        await api.saveScene(pid, state.activeScene).catch(() => {});
      }
    }
    if (metaSaveTimer) {
      clearTimeout(metaSaveTimer);
      metaSaveTimer = null;
      await api.saveProject(state.project).catch(() => {});
    }
    if (dbSaveTimer) {
      clearTimeout(dbSaveTimer);
      dbSaveTimer = null;
      await api.saveDatabase(pid, state.database).catch(() => {});
    }
    if (timelineSaveTimer) {
      clearTimeout(timelineSaveTimer);
      timelineSaveTimer = null;
      await api.saveTimeline(pid, state.timeline).catch(() => {});
    }
    for (const [boardId, timer] of boardTimers.entries()) {
      clearTimeout(timer);
      boardTimers.delete(boardId);
      const board = state.boards.find((b) => b.id === boardId);
      if (board) {
        await api.saveBoard(pid, board).catch(() => {});
      }
    }
  },

  openScene: async (sceneId, switchView = true) => {
    const state = get();
    if (!state.project) return;
    if (sceneSaveTimer && state.activeScene) {
      clearTimeout(sceneSaveTimer);
      sceneSaveTimer = null;
      try {
        await api.saveScene(state.project.id, state.activeScene);
      } catch {
        // ignore transient
      }
    }
    try {
      const doc = await api.getScene(state.project.id, sceneId);
      set({ activeSceneId: sceneId, activeScene: doc, saveStatus: 'saved', jumpToMatch: null });
      if (switchView) {
        useAppStore.getState().setActiveView('editor');
      }
    } catch (err) {
      useAppStore.getState().pushToast(`Szene konnte nicht geladen werden: ${err instanceof Error ? err.message : ''}`, 'error');
    }
  },

  openEntity: (entityId) => {
    const ent = get().database.entities.find((e) => e.id === entityId);
    useAppStore.getState().setSelectedEntity(entityId, ent?.type ?? 'character');
    useAppStore.getState().setActiveView('database');
  },

  setReadabilityFlesch: (score) => set({ readabilityFlesch: score }),
  requestJumpToMatch: (from, to) => set({ jumpToMatch: { from, to, seq: Date.now() } }),
  clearJumpToMatch: () => set({ jumpToMatch: null }),

  updateSceneDraft: (patch) => {
    const { project, activeScene, sceneTextIndex } = get();
    if (!project || !activeScene) return;

    const nextScene: SceneDocument = {
      ...activeScene,
      ...patch,
      updatedAt: new Date().toISOString()
    };

    const nextPlain = nextScene.plainText;
    const wc = countWords(nextPlain);
    const cc = countChars(nextPlain);

    const nextChapters = project.chapters.map((ch) => ({
      ...ch,
      scenes: ch.scenes.map((sc) =>
        sc.id === activeScene.id ? { ...sc, wordCount: wc, charCount: cc } : sc
      )
    }));

    set({
      activeScene: nextScene,
      project: { ...project, chapters: nextChapters },
      sceneTextIndex: { ...sceneTextIndex, [activeScene.id]: nextPlain },
      saveStatus: 'dirty'
    });

    if (sceneSaveTimer) clearTimeout(sceneSaveTimer);
    sceneSaveTimer = setTimeout(async () => {
      sceneSaveTimer = null;
      const latest = get();
      if (!latest.project || !latest.activeScene) return;
      set({ saveStatus: 'saving' });
      try {
        await api.saveScene(latest.project.id, latest.activeScene);
        set({ saveStatus: 'saved' });
      } catch {
        set({ saveStatus: 'error' });
      }
    }, 600);
  },

  updateSceneMeta: (sceneId, patch) => {
    const { project } = get();
    if (!project) return;
    const nextChapters = project.chapters.map((ch) => ({
      ...ch,
      scenes: ch.scenes.map((sc) => (sc.id === sceneId ? { ...sc, ...patch } : sc))
    }));
    get().updateProjectMeta({ chapters: nextChapters });
  },

  updateChapterMeta: (chapterId, patch) => {
    const { project } = get();
    if (!project) return;
    const nextChapters = project.chapters.map((ch) =>
      ch.id === chapterId ? { ...ch, ...patch } : ch
    );
    get().updateProjectMeta({ chapters: nextChapters });
  },

  replaceChapters: async (chapters) => {
    const { project } = get();
    if (!project) return;
    set({ project: { ...project, chapters }, saveStatus: 'saving' });
    try {
      const saved = await api.saveStructure(project.id, chapters);
      set({ project: saved, saveStatus: 'saved' });
    } catch {
      set({ saveStatus: 'error' });
    }
  },

  addChapter: async (title) => {
    const { project } = get();
    if (!project) return;
    const nextTitle = title ?? `Kapitel ${project.chapters.length + 1}`;
    try {
      const { project: updated } = await api.addChapter(project.id, nextTitle);
      set({ project: updated });
      useAppStore.getState().pushToast(`„${nextTitle}“ angelegt.`, 'success');
    } catch (err) {
      useAppStore.getState().pushToast(`Kapitel fehlgeschlagen: ${err instanceof Error ? err.message : ''}`, 'error');
    }
  },

  addScene: async (chapterId, input = {}) => {
    const { project, sceneTextIndex } = get();
    if (!project) return null;
    try {
      const { project: updated, sceneMeta, sceneDoc } = await api.addScene(project.id, chapterId, input);
      set({
        project: updated,
        sceneTextIndex: { ...sceneTextIndex, [sceneMeta.id]: sceneDoc.plainText }
      });
      return sceneMeta;
    } catch (err) {
      useAppStore.getState().pushToast(`Szene fehlgeschlagen: ${err instanceof Error ? err.message : ''}`, 'error');
      return null;
    }
  },

  deleteScene: async (sceneId) => {
    const { project, activeSceneId, sceneTextIndex } = get();
    if (!project) return;
    try {
      const updated = await api.deleteScene(project.id, sceneId);
      const nextIndex = { ...sceneTextIndex };
      delete nextIndex[sceneId];
      let nextActiveId = activeSceneId;
      let nextActiveDoc = get().activeScene;
      if (activeSceneId === sceneId) {
        nextActiveId = updated.chapters.flatMap((c) => c.scenes)[0]?.id ?? null;
        nextActiveDoc = nextActiveId ? await api.getScene(project.id, nextActiveId) : null;
      }
      set({ project: updated, sceneTextIndex: nextIndex, activeSceneId: nextActiveId, activeScene: nextActiveDoc });
      useAppStore.getState().pushToast('Szene gelöscht.', 'info');
    } catch (err) {
      useAppStore.getState().pushToast(`Löschen fehlgeschlagen: ${err instanceof Error ? err.message : ''}`, 'error');
    }
  },

  deleteChapter: async (chapterId) => {
    const { project } = get();
    if (!project) return;
    const ch = project.chapters.find((c) => c.id === chapterId);
    if (!ch) return;
    const remaining = project.chapters.filter((c) => c.id !== chapterId);
    await get().replaceChapters(remaining);
    const activeStillExists = remaining.flatMap((c) => c.scenes).some((s) => s.id === get().activeSceneId);
    if (!activeStillExists) {
      const firstId = remaining.flatMap((c) => c.scenes)[0]?.id ?? null;
      if (firstId) {
        await get().openScene(firstId, false);
      } else {
        set({ activeSceneId: null, activeScene: null });
      }
    }
  },

  updateProjectMeta: (patch) => {
    const { project } = get();
    if (!project) return;
    const next = { ...project, ...patch, updatedAt: new Date().toISOString() };
    set({ project: next, saveStatus: 'dirty' });
    if (metaSaveTimer) clearTimeout(metaSaveTimer);
    metaSaveTimer = setTimeout(async () => {
      metaSaveTimer = null;
      const latest = get().project;
      if (!latest) return;
      set({ saveStatus: 'saving' });
      try {
        await api.saveProject(latest);
        set({ saveStatus: 'saved' });
      } catch {
        set({ saveStatus: 'error' });
      }
    }, 450);
  },

  updatePlotlines: (plotlines) => get().updateProjectMeta({ plotlines }),

  updateDatabase: (db) => {
    const { project } = get();
    if (!project) return;
    set({ database: db, saveStatus: 'dirty' });
    if (dbSaveTimer) clearTimeout(dbSaveTimer);
    dbSaveTimer = setTimeout(async () => {
      dbSaveTimer = null;
      const latest = get();
      if (!latest.project) return;
      set({ saveStatus: 'saving' });
      try {
        await api.saveDatabase(latest.project.id, latest.database);
        set({ saveStatus: 'saved' });
      } catch {
        set({ saveStatus: 'error' });
      }
    }, 450);
  },

  updateTimeline: (timeline) => {
    const { project } = get();
    if (!project) return;
    set({ timeline, saveStatus: 'dirty' });
    if (timelineSaveTimer) clearTimeout(timelineSaveTimer);
    timelineSaveTimer = setTimeout(async () => {
      timelineSaveTimer = null;
      const latest = get();
      if (!latest.project) return;
      set({ saveStatus: 'saving' });
      try {
        await api.saveTimeline(latest.project.id, latest.timeline);
        set({ saveStatus: 'saved' });
      } catch {
        set({ saveStatus: 'error' });
      }
    }, 450);
  },

  upsertBoard: (board, immediate = false) => {
    const { project, boards } = get();
    if (!project) return;
    const exists = boards.some((b) => b.id === board.id);
    const nextBoards = exists ? boards.map((b) => (b.id === board.id ? board : b)) : [...boards, board];
    set({ boards: nextBoards, saveStatus: 'dirty' });

    const existingTimer = boardTimers.get(board.id);
    if (existingTimer) clearTimeout(existingTimer);

    const doSave = async () => {
      boardTimers.delete(board.id);
      const latest = get().boards.find((b) => b.id === board.id);
      const pid = get().project?.id;
      if (!latest || !pid) return;
      set({ saveStatus: 'saving' });
      try {
        await api.saveBoard(pid, latest);
        set({ saveStatus: 'saved' });
      } catch {
        set({ saveStatus: 'error' });
      }
    };

    if (immediate) {
      void doSave();
    } else {
      boardTimers.set(board.id, setTimeout(doSave, 450));
    }
  },

  removeBoard: async (boardId) => {
    const { project, boards } = get();
    if (!project) return;
    try {
      await api.deleteBoard(project.id, boardId);
      set({ boards: boards.filter((b) => b.id !== boardId) });
      useAppStore.getState().pushToast('Denkbrett gelöscht.', 'info');
    } catch (err) {
      useAppStore.getState().pushToast(`Löschen fehlgeschlagen: ${err instanceof Error ? err.message : ''}`, 'error');
    }
  },

  refreshSnapshots: async () => {
    const pid = get().project?.id;
    if (!pid) return;
    const res = await api.listSnapshots(pid);
    set({ snapshots: res.snapshots });
  },

  createSnapshotNow: async (label) => {
    const pid = get().project?.id;
    if (!pid) return;
    await get().flushAllSaves();
    try {
      await api.createSnapshot(pid, label || 'Manueller Snapshot');
      await get().refreshSnapshots();
      useAppStore.getState().pushToast('Snapshot erfolgreich gespeichert.', 'success');
    } catch (err) {
      useAppStore.getState().pushToast(`Snapshot fehlgeschlagen: ${err instanceof Error ? err.message : ''}`, 'error');
    }
  },

  restoreSnapshotById: async (snapId) => {
    const pid = get().project?.id;
    if (!pid) return;
    try {
      await api.restoreSnapshot(pid, snapId);
      await get().openProject(pid);
      useAppStore.getState().pushToast('Snapshot wiederhergestellt (Sicherungs-Snapshot angelegt).', 'success');
    } catch (err) {
      useAppStore.getState().pushToast(`Wiederherstellung fehlgeschlagen: ${err instanceof Error ? err.message : ''}`, 'error');
    }
  },

  deleteSnapshotById: async (snapId) => {
    const pid = get().project?.id;
    if (!pid) return;
    await api.deleteSnapshot(pid, snapId);
    await get().refreshSnapshots();
  },

  refreshAssets: async () => {
    const pid = get().project?.id;
    if (!pid) return;
    const res = await api.listAssets(pid);
    set({ assets: res.assets });
  },

  uploadAssetFile: async (file) => {
    const pid = get().project?.id;
    if (!pid) return null;
    try {
      const res = await api.uploadAsset(pid, file);
      await get().refreshAssets();
      return res.filename;
    } catch (err) {
      useAppStore.getState().pushToast(`Bild-Upload fehlgeschlagen: ${err instanceof Error ? err.message : ''}`, 'error');
      return null;
    }
  }
}));

export function createEmptyBoard(name: string): Pinboard {
  return {
    id: createId('brd'),
    name,
    cards: [],
    groups: [],
    edges: [],
    viewport: { x: 40, y: 40, zoom: 1 },
    updatedAt: new Date().toISOString()
  };
}

export function createEmptyTipTapDoc(): TipTapNode {
  return { type: 'doc', content: [{ type: 'paragraph' }] };
}
