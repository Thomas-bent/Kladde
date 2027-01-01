import { useEffect, useState } from 'react';
import { useAppStore } from './store/useAppStore';
import { useProjectStore } from './store/useProjectStore';
import { TopBar } from './components/layout/TopBar';
import { StatusBar } from './components/layout/StatusBar';
import { ProjectHub } from './components/layout/ProjectHub';
import { CommandSearch } from './components/layout/CommandSearch';
import { ShortcutsModal } from './components/layout/ShortcutsModal';
import { DialogModal } from './components/layout/DialogModal';
import { SettingsModal } from './components/settings/SettingsModal';
import { WritingWorkspace } from './components/editor/WritingWorkspace';
import { OrganizerView } from './components/organizer/OrganizerView';
import { TimelineView } from './components/timeline/TimelineView';
import { PinboardView } from './components/pinboard/PinboardView';
import { DatabaseView } from './components/database/DatabaseView';
import { StatsView } from './components/stats/StatsView';
import { ExportImportView } from './components/export/ExportImportView';

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('[contenteditable="true"], [contenteditable=""], [contenteditable="plaintext-only"]'));
}

export function App() {
  const {
    activeView,
    focusMode,
    settingsOpen,
    loadInitial,
    setSearchOpen,
    setSettingsOpen,
    setFocusMode,
    toasts
  } = useAppStore();
  const { project, flushAllSaves } = useProjectStore();
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && project) {
        e.preventDefault();
        setSearchOpen(true);
      } else if ((e.ctrlKey || e.metaKey) && e.key === ',' && !e.altKey && !e.shiftKey) {
        e.preventDefault();
        setSettingsOpen(!useAppStore.getState().settingsOpen);
      } else if (e.key === '?' && e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (isEditableTarget(e.target) || isEditableTarget(document.activeElement)) {
          return;
        }
        e.preventDefault();
        setShortcutsOpen((prev) => !prev);
      } else if (e.key === 'F11' && activeView === 'editor') {
        e.preventDefault();
        setFocusMode(!useAppStore.getState().focusMode);
      } else if (e.key === 'Escape') {
        if (useAppStore.getState().settingsOpen) {
          e.preventDefault();
          setSettingsOpen(false);
        } else if (shortcutsOpen) {
          e.preventDefault();
          setShortcutsOpen(false);
        } else if (useAppStore.getState().focusMode) {
          setFocusMode(false);
        }
      }
    };
    const onBeforeUnload = () => {
      void flushAllSaves();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [project, activeView, settingsOpen, shortcutsOpen, setSearchOpen, setSettingsOpen, setFocusMode, flushAllSaves]);

  return (
    <div className={`app-shell ${focusMode ? 'focus-mode' : ''}`}>
      <TopBar />

      <main className="app-main">
        {(!project || activeView === 'hub') && <ProjectHub />}
        {project && activeView === 'editor' && <WritingWorkspace />}
        {project && activeView === 'organizer' && <OrganizerView />}
        {project && activeView === 'timeline' && <TimelineView />}
        {project && activeView === 'pinboard' && <PinboardView />}
        {project && activeView === 'database' && <DatabaseView />}
        {project && activeView === 'stats' && <StatsView />}
        {project && activeView === 'export' && <ExportImportView />}
      </main>

      {project && activeView !== 'hub' && <StatusBar onOpenShortcuts={() => setShortcutsOpen(true)} />}

      <CommandSearch />
      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      <SettingsModal />
      <DialogModal />

      {toasts.length > 0 && (
        <div className="toast-container">
          {toasts.map((t) => (
            <div key={t.id} className={`toast ${t.type}`}>
              {t.message}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
