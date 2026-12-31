import { Keyboard } from 'lucide-react';
import { calculateNormseiten, formatNormseiten } from '@kladde/shared';
import { useAppStore } from '../../store/useAppStore';
import { useProjectStore } from '../../store/useProjectStore';
import { SprintTimerWidget } from './SprintTimerWidget';

interface StatusBarProps {
  onOpenShortcuts?: () => void;
}

export function StatusBar({ onOpenShortcuts }: StatusBarProps) {
  const { settings } = useAppStore();
  const { project, activeSceneId, saveStatus, readabilityFlesch } = useProjectStore();

  if (!project) return null;

  let sceneWords = 0;
  let sceneChars = 0;
  let totalWords = 0;
  let totalChars = 0;

  for (const ch of project.chapters) {
    for (const sc of ch.scenes) {
      totalWords += sc.wordCount;
      totalChars += sc.charCount;
      if (sc.id === activeSceneId) {
        sceneWords = sc.wordCount;
        sceneChars = sc.charCount;
      }
    }
  }

  const sceneNorm = calculateNormseiten(sceneChars, settings.normseiteCharsPerPage);
  const totalNorm = calculateNormseiten(totalChars, settings.normseiteCharsPerPage);
  const goalPct = project.wordGoal > 0 ? Math.min(100, Math.round((totalWords / project.wordGoal) * 100)) : 0;

  const saveLabel =
    saveStatus === 'saved'
      ? 'Lokal gespeichert'
      : saveStatus === 'saving'
        ? 'Speichert …'
        : saveStatus === 'dirty'
          ? 'Ungespeichert …'
          : 'Speicherfehler';

  const dotColor =
    saveStatus === 'saved'
      ? 'var(--success)'
      : saveStatus === 'error'
        ? 'var(--danger)'
        : 'var(--accent)';

  return (
    <footer className="statusbar">
      <div className="statusbar-group">
        <span>
          Szene: <strong>{sceneWords.toLocaleString('de-DE')}</strong> Wörter ({formatNormseiten(sceneNorm)} NS)
        </span>
        <span>
          Gesamt: <strong>{totalWords.toLocaleString('de-DE')}</strong> / {project.wordGoal.toLocaleString('de-DE')} ({goalPct}%)
        </span>
        <span>{formatNormseiten(totalNorm)} Normseiten</span>
      </div>
      <div className="statusbar-group">
        {readabilityFlesch > 0 && (
          <span className="status-pill" title="Flesch-Amstad Lesbarkeitsindex (Deutsch)">
            Lesbarkeit: <strong>{readabilityFlesch}</strong>
          </span>
        )}
        <span className="status-pill">
          {settings.editorLayoutMode === 'paper' ? 'Papierblatt' : 'Fließtext'}
        </span>
        <span className="status-pill">
          <span className="status-dot" style={{ background: dotColor }} />
          {saveLabel}
        </span>
        <SprintTimerWidget totalWords={totalWords} />
        <button
          type="button"
          className="status-pill"
          title="Tastenkürzel anzeigen (Shift+?)"
          aria-label="Tastenkürzel anzeigen"
          onClick={onOpenShortcuts}
          style={{ cursor: 'pointer', color: 'var(--text-secondary)' }}
        >
          <Keyboard size={12} />
          <span>?</span>
        </button>
      </div>
    </footer>
  );
}
