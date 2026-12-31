import { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play, Square, Timer, X } from 'lucide-react';
import {
  computeSprintProgress,
  formatSprintTime,
  SPRINT_PRESETS,
  type SprintPreset,
  type SprintProgress
} from '@kladde/shared';
import { useAppStore } from '../../store/useAppStore';
import { useProjectStore } from '../../store/useProjectStore';

type SprintPhase = 'idle' | 'running' | 'paused';
type PresetSelection = SprintPreset['id'] | 'custom';

interface PopoverCoords {
  bottom: number;
  right: number;
}

const TARGET_CHIPS = [0, 250, 500, 900];
const DEFAULT_PRESET = SPRINT_PRESETS[1] ?? SPRINT_PRESETS[0];

function clampMinutes(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_PRESET.minutes;
  return Math.min(120, Math.max(1, Math.round(value)));
}

function clampTargetWords(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100000, Math.max(0, Math.round(value)));
}

function formatSummaryMessage(prefix: string, progress: SprintProgress, targetWords: number): string {
  const writtenStr = progress.wordsWritten.toLocaleString('de-DE');
  if (targetWords > 0) {
    const targetStr = targetWords.toLocaleString('de-DE');
    if (progress.goalReached) {
      return `${prefix} ${writtenStr} von ${targetStr} Wörtern geschrieben — Ziel erreicht!`;
    }
    return `${prefix} ${writtenStr} von ${targetStr} Wörtern geschrieben (${progress.percent} %).`;
  }
  return `${prefix} ${writtenStr} Wörter geschrieben.`;
}

interface SprintTimerWidgetProps {
  totalWords: number;
}

export function SprintTimerWidget({ totalWords }: SprintTimerWidgetProps) {
  const pushToast = useAppStore((s) => s.pushToast);
  const projectId = useProjectStore((s) => s.project?.id ?? null);

  const [phase, setPhase] = useState<SprintPhase>('idle');
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [popoverCoords, setPopoverCoords] = useState<PopoverCoords>({ bottom: 36, right: 14 });
  const [selectedPreset, setSelectedPreset] = useState<PresetSelection>(DEFAULT_PRESET.id);
  const [minutesDraft, setMinutesDraft] = useState<number>(DEFAULT_PRESET.minutes);
  const [targetWords, setTargetWords] = useState<number>(DEFAULT_PRESET.defaultTargetWords);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(0);
  const [durationSeconds, setDurationSeconds] = useState<number>(DEFAULT_PRESET.minutes * 60);
  const [startWords, setStartWords] = useState<number>(0);
  const [sprintProjectId, setSprintProjectId] = useState<string | null>(null);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const endTimeRef = useRef<number | null>(null);
  const latestWordsRef = useRef<number>(totalWords);

  useEffect(() => {
    latestWordsRef.current = totalWords;
  }, [totalWords]);

  // Reset silently if the user opens a different project while a sprint is active
  useEffect(() => {
    if (sprintProjectId !== null && projectId !== sprintProjectId) {
      endTimeRef.current = null;
      setPhase('idle');
      setRemainingSeconds(0);
      setSprintProjectId(null);
      setPopoverOpen(false);
    }
  }, [projectId, sprintProjectId]);

  const updatePopoverPosition = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    setPopoverCoords({
      bottom: Math.max(8, window.innerHeight - rect.top + 8),
      right: Math.max(8, window.innerWidth - rect.right)
    });
  }, []);

  useEffect(() => {
    if (!popoverOpen) return;
    updatePopoverPosition();

    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target) || popoverRef.current?.contains(target)) {
        return;
      }
      setPopoverOpen(false);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setPopoverOpen(false);
      }
    };

    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', updatePopoverPosition);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', updatePopoverPosition);
    };
  }, [popoverOpen, updatePopoverPosition]);

  // Drift-free countdown tick
  useEffect(() => {
    if (phase !== 'running') return;
    const tick = () => {
      const endTime = endTimeRef.current;
      if (endTime === null) return;
      const left = Math.max(0, Math.ceil((endTime - Date.now()) / 1000));
      setRemainingSeconds(left);
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [phase]);

  // Handle sprint completion cleanly outside state updaters
  useEffect(() => {
    if (phase !== 'running' || remainingSeconds > 0) return;
    endTimeRef.current = null;
    const progress = computeSprintProgress(startWords, latestWordsRef.current, targetWords);
    setPhase('idle');
    setSprintProjectId(null);
    setPopoverOpen(false);
    pushToast(formatSummaryMessage('Schreib-Sprint beendet!', progress, targetWords), 'success');
  }, [phase, remainingSeconds, startWords, targetWords, pushToast]);

  const selectPreset = (preset: SprintPreset) => {
    setSelectedPreset(preset.id);
    setMinutesDraft(preset.minutes);
    setTargetWords(preset.defaultTargetWords);
  };

  const handleStart = () => {
    const mins = clampMinutes(minutesDraft);
    const goal = clampTargetWords(targetWords);
    const secs = mins * 60;
    setMinutesDraft(mins);
    setTargetWords(goal);
    setDurationSeconds(secs);
    setRemainingSeconds(secs);
    setStartWords(latestWordsRef.current);
    setSprintProjectId(projectId);
    endTimeRef.current = Date.now() + secs * 1000;
    setPhase('running');
    setPopoverOpen(false);
  };

  const handlePause = () => {
    const left =
      endTimeRef.current !== null ? Math.max(0, Math.ceil((endTimeRef.current - Date.now()) / 1000)) : remainingSeconds;
    endTimeRef.current = null;
    setRemainingSeconds(left);
    setPhase('paused');
  };

  const handleResume = () => {
    if (remainingSeconds <= 0) {
      const progress = computeSprintProgress(startWords, latestWordsRef.current, targetWords);
      setPhase('idle');
      setSprintProjectId(null);
      setPopoverOpen(false);
      pushToast(formatSummaryMessage('Schreib-Sprint beendet!', progress, targetWords), 'success');
      return;
    }
    endTimeRef.current = Date.now() + remainingSeconds * 1000;
    setPhase('running');
  };

  const handleStop = () => {
    const progress = computeSprintProgress(startWords, latestWordsRef.current, targetWords);
    endTimeRef.current = null;
    setPhase('idle');
    setRemainingSeconds(0);
    setSprintProjectId(null);
    setPopoverOpen(false);
    pushToast(
      formatSummaryMessage('Schreib-Sprint gestoppt.', progress, targetWords),
      progress.goalReached ? 'success' : 'info'
    );
  };

  const progress = computeSprintProgress(startWords, totalWords, targetWords);
  const timeText = formatSprintTime(remainingSeconds);
  const isActive = phase !== 'idle';
  const timeProgressPct =
    durationSeconds > 0 ? Math.min(100, Math.max(0, Math.round(((durationSeconds - remainingSeconds) / durationSeconds) * 100))) : 0;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="status-pill"
        aria-expanded={popoverOpen}
        aria-haspopup="dialog"
        title={isActive ? 'Schreib-Sprint verwalten' : 'Schreib-Sprint starten'}
        onClick={() => {
          if (!popoverOpen) updatePopoverPosition();
          setPopoverOpen((prev) => !prev);
        }}
        style={{
          cursor: 'pointer',
          color: progress.goalReached && isActive
            ? 'var(--success)'
            : phase === 'running'
              ? 'var(--accent)'
              : 'var(--text-secondary)',
          borderColor: progress.goalReached && isActive
            ? 'var(--success)'
            : phase === 'running'
              ? 'var(--accent)'
              : popoverOpen
                ? 'var(--border-strong)'
                : undefined,
          background: progress.goalReached && isActive
            ? 'var(--success-soft)'
            : phase === 'running'
              ? 'var(--accent-soft)'
              : undefined,
          fontVariantNumeric: isActive ? 'tabular-nums' : undefined
        }}
      >
        <Timer size={12} />
        {!isActive && <span>Schreib-Sprint</span>}
        {isActive && (
          <>
            <strong>{timeText}</strong>
            <span style={{ opacity: 0.7 }}>·</span>
            <span>
              +{progress.wordsWritten.toLocaleString('de-DE')}
              {targetWords > 0 ? ` / ${targetWords.toLocaleString('de-DE')}` : ''} W.
            </span>
            {phase === 'paused' && <span style={{ opacity: 0.8 }}>(Pause)</span>}
          </>
        )}
      </button>

      {popoverOpen && (
        <div
          ref={popoverRef}
          role="dialog"
          aria-label="Schreib-Sprint"
          style={{
            position: 'fixed',
            bottom: popoverCoords.bottom,
            right: popoverCoords.right,
            width: 280,
            zIndex: 120,
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border)',
            borderRadius: 10,
            boxShadow: 'var(--shadow-lg)',
            overflow: 'hidden',
            color: 'var(--text-primary)'
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '9px 12px',
              borderBottom: '1px solid var(--border-subtle)',
              background: 'var(--bg-surface)'
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600, fontSize: 12.5 }}>
              <Timer size={14} style={{ color: 'var(--accent)' }} />
              Schreib-Sprint
            </span>
            <button
              type="button"
              className="icon-btn"
              style={{ height: 24, minWidth: 24, padding: 0 }}
              aria-label="Schließen"
              onClick={() => setPopoverOpen(false)}
            >
              <X size={14} />
            </button>
          </div>

          <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 12 }}>
            {!isActive ? (
              <>
                <div>
                  <label className="field-label">Dauer wählen</label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
                    {SPRINT_PRESETS.map((preset) => {
                      const active = selectedPreset === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          className="btn btn-sm"
                          style={{
                            borderColor: active ? 'var(--accent)' : undefined,
                            background: active ? 'var(--accent-soft)' : undefined,
                            color: active ? 'var(--accent)' : undefined,
                            fontWeight: active ? 600 : 500
                          }}
                          onClick={() => selectPreset(preset)}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="field-label" htmlFor="sprint-custom-minutes">
                    Eigene Dauer (1–120 Min.)
                  </label>
                  <input
                    id="sprint-custom-minutes"
                    type="number"
                    min={1}
                    max={120}
                    className="input"
                    value={minutesDraft}
                    onChange={(e) => {
                      setSelectedPreset('custom');
                      setMinutesDraft(Number(e.target.value));
                    }}
                  />
                </div>

                <div>
                  <label className="field-label" htmlFor="sprint-target-words">
                    Wortziel (optional, 0 = ohne Ziel)
                  </label>
                  <input
                    id="sprint-target-words"
                    type="number"
                    min={0}
                    step={50}
                    className="input"
                    value={targetWords}
                    onChange={(e) => setTargetWords(Math.max(0, Number(e.target.value)))}
                  />
                  <div style={{ display: 'flex', gap: 5, marginTop: 6 }}>
                    {TARGET_CHIPS.map((chip) => {
                      const active = targetWords === chip;
                      return (
                        <button
                          key={chip}
                          type="button"
                          className="status-pill"
                          style={{
                            cursor: 'pointer',
                            borderColor: active ? 'var(--accent)' : undefined,
                            background: active ? 'var(--accent-soft)' : undefined,
                            color: active ? 'var(--accent)' : 'var(--text-secondary)'
                          }}
                          onClick={() => setTargetWords(chip)}
                        >
                          {chip === 0 ? 'Ohne' : `${chip} W.`}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button type="button" className="btn btn-primary" style={{ width: '100%' }} onClick={handleStart}>
                  <Play size={14} />
                  Sprint starten
                </button>
              </>
            ) : (
              <>
                <div style={{ textAlign: 'center', padding: '4px 0' }}>
                  <div
                    style={{
                      fontSize: 30,
                      fontWeight: 700,
                      fontVariantNumeric: 'tabular-nums',
                      letterSpacing: '0.02em',
                      color: phase === 'paused' ? 'var(--text-muted)' : 'var(--text-primary)',
                      lineHeight: 1.15
                    }}
                  >
                    {timeText}
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 3 }}>
                    {phase === 'running' ? 'Sprint läuft …' : 'Pausiert'} ({timeProgressPct} % der Zeit)
                  </div>
                </div>

                <div
                  style={{
                    padding: '9px 10px',
                    borderRadius: 8,
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Geschrieben</span>
                    <strong style={{ color: progress.goalReached ? 'var(--success)' : 'var(--text-primary)' }}>
                      +{progress.wordsWritten.toLocaleString('de-DE')}
                      {targetWords > 0 ? ` / ${targetWords.toLocaleString('de-DE')} W.` : ' W.'}
                    </strong>
                  </div>
                  {targetWords > 0 && (
                    <>
                      <div className="progress-track">
                        <div
                          className="progress-fill"
                          style={{
                            width: `${progress.percent}%`,
                            background: progress.goalReached ? 'var(--success)' : 'var(--accent)'
                          }}
                        />
                      </div>
                      <div style={{ fontSize: 11, color: progress.goalReached ? 'var(--success)' : 'var(--text-muted)' }}>
                        {progress.goalReached ? 'Wortziel erreicht!' : `${progress.percent} % des Wortziels`}
                      </div>
                    </>
                  )}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  {phase === 'running' ? (
                    <button type="button" className="btn btn-sm" onClick={handlePause}>
                      <Pause size={13} />
                      Pause
                    </button>
                  ) : (
                    <button type="button" className="btn btn-primary btn-sm" onClick={handleResume}>
                      <Play size={13} />
                      Fortsetzen
                    </button>
                  )}
                  <button type="button" className="btn btn-danger btn-sm" onClick={handleStop}>
                    <Square size={12} />
                    Beenden
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
