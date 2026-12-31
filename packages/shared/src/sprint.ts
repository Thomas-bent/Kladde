export interface SprintPreset {
  id: 'quick' | 'pomodoro' | 'deep';
  label: string;
  minutes: number;
  defaultTargetWords: number;
}

export interface SprintProgress {
  wordsWritten: number;
  percent: number;
  goalReached: boolean;
}

export const SPRINT_PRESETS: readonly SprintPreset[] = [
  { id: 'quick', label: '15 Min', minutes: 15, defaultTargetWords: 250 },
  { id: 'pomodoro', label: '25 Min', minutes: 25, defaultTargetWords: 500 },
  { id: 'deep', label: '45 Min', minutes: 45, defaultTargetWords: 900 }
];

export function formatSprintTime(totalSeconds: number): string {
  const safeSeconds = Number.isFinite(totalSeconds) ? Math.max(0, Math.floor(totalSeconds)) : 0;
  const minutes = Math.floor(safeSeconds / 60);
  const seconds = safeSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function computeSprintProgress(
  startWords: number,
  currentWords: number,
  targetWords: number
): SprintProgress {
  const safeStart = Number.isFinite(startWords) ? startWords : 0;
  const safeCurrent = Number.isFinite(currentWords) ? currentWords : 0;
  const safeTarget = Number.isFinite(targetWords) ? targetWords : 0;

  const wordsWritten = Math.max(0, safeCurrent - safeStart);
  const hasTarget = safeTarget > 0;
  const percent = hasTarget ? Math.min(100, Math.max(0, Math.round((wordsWritten / safeTarget) * 100))) : 0;
  const goalReached = hasTarget && wordsWritten >= safeTarget;

  return { wordsWritten, percent, goalReached };
}
