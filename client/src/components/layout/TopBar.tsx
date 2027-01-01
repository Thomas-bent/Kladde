import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Check,
  ChevronDown,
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
import { resolveTopBarLayout } from '../../utils/topbarLayout';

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

  const topbarRef = useRef<HTMLElement | null>(null);
  const dropdownRef = useRef<HTMLElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const [containerWidth, setContainerWidth] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1600
  );
  const [measuredOverflowWidth, setMeasuredOverflowWidth] = useState(0);
  const [navMenuOpen, setNavMenuOpen] = useState(false);

  useEffect(() => {
    const el = topbarRef.current;
    const updateWidth = (width?: number) => {
      const nextWidth = width ?? el?.clientWidth ?? window.innerWidth;
      if (nextWidth > 0) {
        setContainerWidth(Math.round(nextWidth));
      }
    };

    updateWidth();

    if (typeof ResizeObserver !== 'undefined' && el) {
      const observer = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (entry) {
          updateWidth(entry.contentRect.width || el.clientWidth);
        }
      });
      observer.observe(el);
      return () => observer.disconnect();
    }

    const onResize = () => updateWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const { useCompactNav, hideThemeLabel } = resolveTopBarLayout({
    containerWidth,
    isDesktop,
    measuredOverflowWidth
  });

  useLayoutEffect(() => {
    if (!project || useCompactNav) return;
    const el = topbarRef.current;
    if (!el) return;
    if (el.scrollWidth > el.clientWidth + 1) {
      const overflowWidth = Math.ceil(el.clientWidth);
      setMeasuredOverflowWidth((prev) => Math.max(prev, overflowWidth));
    }
  }, [project, useCompactNav, containerWidth, hideThemeLabel, activeView, settings.theme]);

  useEffect(() => {
    if (!useCompactNav || !project) {
      setNavMenuOpen(false);
    }
  }, [useCompactNav, project]);

  useEffect(() => {
    if (!navMenuOpen) return;

    const onMouseDown = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setNavMenuOpen(false);
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setNavMenuOpen(false);
        triggerRef.current?.focus();
        return;
      }

      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        const menu = dropdownRef.current;
        if (!menu) return;
        const items = Array.from(menu.querySelectorAll<HTMLButtonElement>('.module-dropdown-item'));
        if (items.length === 0) return;
        event.preventDefault();
        const currentIndex = items.indexOf(document.activeElement as HTMLButtonElement);
        const delta = event.key === 'ArrowDown' ? 1 : -1;
        const nextIndex =
          currentIndex === -1
            ? delta === 1
              ? 0
              : items.length - 1
            : (currentIndex + delta + items.length) % items.length;
        items[nextIndex]?.focus();
      }
    };

    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [navMenuOpen]);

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

  const activeItem = NAV_ITEMS.find((item) => item.id === activeView) ?? NAV_ITEMS[0];
  const ActiveIcon = activeItem.icon;

  return (
    <header ref={topbarRef} className={`topbar${isDesktop ? ' topbar-desktop' : ''}`}>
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

      {project && !useCompactNav && (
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

      {project && useCompactNav && (
        <nav className="module-dropdown" ref={dropdownRef} aria-label="Module">
          <button
            ref={triggerRef}
            type="button"
            className={`module-dropdown-trigger ${navMenuOpen ? 'open' : ''}`}
            aria-haspopup="menu"
            aria-expanded={navMenuOpen}
            aria-label={`Aktiver Bereich: ${activeItem.label}. Bereich wechseln`}
            title="Bereich wechseln"
            onClick={() => setNavMenuOpen((open) => !open)}
          >
            <ActiveIcon size={14} />
            <span className="module-dropdown-label">{activeItem.label}</span>
            <ChevronDown
              size={14}
              className={`module-dropdown-chevron ${navMenuOpen ? 'open' : ''}`}
            />
          </button>
          {navMenuOpen && (
            <div className="module-dropdown-menu" role="menu" aria-label="Bereiche">
              {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={activeView === id}
                  className={`module-dropdown-item ${activeView === id ? 'active' : ''}`}
                  onClick={() => {
                    setActiveView(id);
                    setNavMenuOpen(false);
                  }}
                >
                  <Icon size={14} />
                  <span>{label}</span>
                  {activeView === id && <Check size={14} className="module-dropdown-check" />}
                </button>
              ))}
            </div>
          )}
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
          {!hideThemeLabel && (
            <span className="topbar-theme-label" style={{ fontSize: 11.5 }}>
              {THEME_LABELS[settings.theme]}
            </span>
          )}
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
