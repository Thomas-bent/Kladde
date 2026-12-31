import { useEffect, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Clock,
  Copy,
  Download,
  Feather,
  Home,
  LayoutGrid,
  Maximize2,
  Minus,
  Moon,
  Save,
  Search,
  Settings,
  Sparkles,
  Square,
  Sun,
  Table2,
  Users,
  X
} from 'lucide-react';
import type { ThemeMode } from '@kladde/shared';
import { useAppStore, type ActiveView } from '../../store/useAppStore';
import { useProjectStore } from '../../store/useProjectStore';

const NAV_ITEMS: { id: ActiveView; label: string; icon: typeof Feather }[] = [
  { id: 'editor', label: 'Schreiben', icon: Feather },
  { id: 'organizer', label: 'Organizer', icon: Table2 },
  { id: 'timeline', label: 'Zeitstrahl', icon: Clock },
  { id: 'pinboard', label: 'Denkbrett', icon: LayoutGrid },
  { id: 'database', label: 'Datenbank', icon: Users },
  { id: 'stats', label: 'Statistik', icon: BarChart3 },
  { id: 'export', label: 'Export & Backups', icon: Download }
];

const NEXT_THEME: Record<ThemeMode, ThemeMode> = {
  light: 'sepia',
  sepia: 'dark',
  dark: 'light'
};

const THEME_LABELS: Record<ThemeMode, string> = {
  light: 'Hell (Papier)',
  sepia: 'Sepia',
  dark: 'Dunkelmodus'
};

interface KladdeDesktopApi {
  isDesktop?: boolean;
  minimizeWindow?: () => Promise<void>;
  toggleMaximizeWindow?: () => Promise<boolean>;
  closeWindow?: () => Promise<void>;
  isWindowMaximized?: () => Promise<boolean>;
  onMaximizedChange?: (listener: (maximized: boolean) => void) => () => void;
}

export function TopBar() {
  const {
    settings,
    activeView,
    setActiveView,
    setSettingsOpen,
    setSearchOpen,
    focusMode,
    setFocusMode,
    updateSettings
  } = useAppStore();
  const { project, closeProject, createSnapshotNow } = useProjectStore();
  const desktopApi = (window as unknown as { kladdeDesktop?: KladdeDesktopApi }).kladdeDesktop;
  const isDesktop = Boolean(desktopApi?.isDesktop);
  const [isMaximized, setIsMaximized] = useState(false);

  useEffect(() => {
    if (!isDesktop || !desktopApi) return;
    let active = true;
    if (desktopApi.isWindowMaximized) {
      void desktopApi
        .isWindowMaximized()
        .then((maximized) => {
          if (active) setIsMaximized(Boolean(maximized));
        })
        .catch(() => {
          // Ignore if desktop window IPC is unavailable during teardown
        });
    }
    const unsubscribe = desktopApi.onMaximizedChange?.((maximized) => {
      if (active) setIsMaximized(Boolean(maximized));
    });
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [isDesktop, desktopApi]);

  const cycleTheme = () => {
    void updateSettings({ theme: NEXT_THEME[settings.theme] });
  };

  const toggleStyle = () => {
    void updateSettings({
      styleConfig: { ...settings.styleConfig, enabled: !settings.styleConfig.enabled }
    });
  };

  return (
    <header className={`topbar${isDesktop ? ' topbar-desktop' : ''}`}>
      <div className="topbar-left">
        <button
          className="icon-btn"
          title="Zur Projektübersicht"
          onClick={() => void closeProject()}
        >
          <Home size={16} />
        </button>
        <div className="topbar-brand">
          <BookOpen size={17} />
          <span>Kladde</span>
        </div>
        {project && (
          <>
            <div className="topbar-divider" />
            <span className="topbar-title" title={project.title}>
              {project.title}
            </span>
          </>
        )}
      </div>

      {project && (
        <nav className="module-tabs" aria-label="Module">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              className={`module-tab ${activeView === id ? 'active' : ''}`}
              onClick={() => setActiveView(id)}
            >
              <Icon size={14} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
      )}

      <div className="topbar-right">
        {project && (
          <>
            <button
              className="icon-btn"
              title="Projektweite Suche (Strg+K)"
              onClick={() => setSearchOpen(true)}
            >
              <Search size={15} />
            </button>
            <button
              className={`icon-btn ${settings.styleConfig.enabled ? 'active' : ''}`}
              title="Stilanalyse ein-/ausschalten"
              onClick={toggleStyle}
            >
              <Sparkles size={15} />
            </button>
            {activeView === 'editor' && (
              <button
                className={`icon-btn ${focusMode ? 'active' : ''}`}
                title="Schreibfokus (F11)"
                onClick={() => setFocusMode(!focusMode)}
              >
                <Maximize2 size={15} />
              </button>
            )}
            <button
              className="icon-btn"
              title="Snapshot-Backup jetzt anlegen"
              onClick={() => void createSnapshotNow('Schnellsicherung')}
            >
              <Save size={15} />
            </button>
          </>
        )}
        <button
          className="icon-btn"
          title={`Design wechseln (aktuell: ${THEME_LABELS[settings.theme]})`}
          onClick={cycleTheme}
        >
          {settings.theme === 'dark' ? <Moon size={15} /> : <Sun size={15} />}
          <span style={{ fontSize: 11.5 }}>{THEME_LABELS[settings.theme]}</span>
        </button>
        <button
          className="icon-btn"
          title="Programmeinstellungen"
          onClick={() => setSettingsOpen(true)}
        >
          <Settings size={15} />
        </button>
        {isDesktop && (
          <div className="window-controls" role="group" aria-label="Fenstersteuerung">
            <button
              type="button"
              className="window-btn"
              aria-label="Minimieren"
              title="Minimieren"
              onClick={() => void desktopApi?.minimizeWindow?.()}
            >
              <Minus size={14} strokeWidth={1.75} />
            </button>
            <button
              type="button"
              className="window-btn"
              aria-label={isMaximized ? 'Wiederherstellen' : 'Maximieren'}
              title={isMaximized ? 'Wiederherstellen' : 'Maximieren'}
              onClick={() => {
                void desktopApi
                  ?.toggleMaximizeWindow?.()
                  .then((maximized) => setIsMaximized(Boolean(maximized)));
              }}
            >
              {isMaximized ? (
                <Copy size={12} strokeWidth={1.75} />
              ) : (
                <Square size={12} strokeWidth={1.75} />
              )}
            </button>
            <button
              type="button"
              className="window-btn window-btn-close"
              aria-label="Schließen"
              title="Schließen"
              onClick={() => void desktopApi?.closeWindow?.()}
            >
              <X size={15} strokeWidth={1.75} />
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
