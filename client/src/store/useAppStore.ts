import { create } from 'zustand';
import { DEFAULT_APP_SETTINGS, type AppSettings, type EntityType, type ProjectSummary, type ThemeMode } from '@kladde/shared';
import { api } from '../api/client';

function applyTheme(theme: ThemeMode): void {
  document.documentElement.setAttribute('data-theme', theme);
  void (
    window as unknown as {
      kladdeDesktop?: { setThemeBackground?: (t: ThemeMode) => Promise<void> };
    }
  ).kladdeDesktop?.setThemeBackground?.(theme)?.catch(() => {
    // Ignore if desktop window IPC is unavailable
  });
}

export type ActiveView = 'hub' | 'editor' | 'organizer' | 'timeline' | 'pinboard' | 'database' | 'stats' | 'export';

export interface ToastItem {
  id: string;
  message: string;
  type: 'info' | 'success' | 'error';
}

interface AppStoreState {
  settings: AppSettings;
  settingsLoaded: boolean;
  projects: ProjectSummary[];
  projectsLoaded: boolean;
  activeView: ActiveView;
  settingsOpen: boolean;
  searchOpen: boolean;
  focusMode: boolean;
  selectedEntityId: string | null;
  selectedDbTab: EntityType | 'graph';
  toasts: ToastItem[];

  loadInitial: () => Promise<void>;
  loadProjects: () => Promise<void>;
  updateSettings: (partial: Partial<AppSettings>) => Promise<void>;
  setActiveView: (view: ActiveView) => void;
  setSettingsOpen: (open: boolean) => void;
  setSearchOpen: (open: boolean) => void;
  setFocusMode: (focus: boolean) => void;
  setSelectedEntity: (entityId: string | null, tab?: EntityType | 'graph') => void;
  pushToast: (message: string, type?: ToastItem['type']) => void;
  dismissToast: (id: string) => void;
}

export const useAppStore = create<AppStoreState>((set, get) => ({
  settings: DEFAULT_APP_SETTINGS,
  settingsLoaded: false,
  projects: [],
  projectsLoaded: false,
  activeView: 'hub',
  settingsOpen: false,
  searchOpen: false,
  focusMode: false,
  selectedEntityId: null,
  selectedDbTab: 'character',
  toasts: [],

  loadInitial: async () => {
    try {
      const [settings, projects] = await Promise.all([api.getSettings(), api.listProjects()]);
      applyTheme(settings.theme);
      set({ settings, settingsLoaded: true, projects, projectsLoaded: true });
    } catch (err) {
      get().pushToast(
        `Verbindung zum lokalen Backend fehlgeschlagen: ${err instanceof Error ? err.message : String(err)}`,
        'error'
      );
      set({ settingsLoaded: true, projectsLoaded: true });
    }
  },

  loadProjects: async () => {
    try {
      const projects = await api.listProjects();
      set({ projects, projectsLoaded: true });
    } catch (err) {
      get().pushToast(`Projekte konnten nicht geladen werden: ${err instanceof Error ? err.message : ''}`, 'error');
    }
  },

  updateSettings: async (partial) => {
    const current = get().settings;
    const optimistic: AppSettings = {
      ...current,
      ...partial,
      styleConfig: partial.styleConfig
        ? {
            ...current.styleConfig,
            ...partial.styleConfig,
            categories: {
              ...current.styleConfig.categories,
              ...(partial.styleConfig.categories ?? {})
            }
          }
        : current.styleConfig,
      languageTool: partial.languageTool
        ? { ...current.languageTool, ...partial.languageTool }
        : current.languageTool
    };
    applyTheme(optimistic.theme);
    set({ settings: optimistic });
    try {
      const saved = await api.saveSettings(optimistic);
      applyTheme(saved.theme);
      set({ settings: saved });
    } catch (err) {
      get().pushToast(`Einstellungen konnten nicht gespeichert werden: ${err instanceof Error ? err.message : ''}`, 'error');
    }
  },

  setActiveView: (view) => set({ activeView: view, focusMode: view === 'editor' ? get().focusMode : false }),
  setSettingsOpen: (open) => set({ settingsOpen: open }),
  setSearchOpen: (open) => set({ searchOpen: open }),
  setFocusMode: (focus) => set({ focusMode: focus }),
  setSelectedEntity: (entityId, tab) =>
    set((s) => ({
      selectedEntityId: entityId,
      selectedDbTab: tab ?? s.selectedDbTab
    })),

  pushToast: (message, type = 'info') => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, message, type }] }));
    setTimeout(() => {
      get().dismissToast(id);
    }, 3600);
  },

  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }))
}));
