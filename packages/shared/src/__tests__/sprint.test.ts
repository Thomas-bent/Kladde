import { describe, expect, it } from 'vitest';
import { computeSprintProgress, formatSprintTime, SPRINT_PRESETS } from '../index.js';

describe('SPRINT_PRESETS', () => {
  it('defines quick, pomodoro, and deep sprint presets', () => {
    expect(SPRINT_PRESETS).toEqual([
      { id: 'quick', label: '15 Min', minutes: 15, defaultTargetWords: 250 },
      { id: 'pomodoro', label: '25 Min', minutes: 25, defaultTargetWords: 500 },
      { id: 'deep', label: '45 Min', minutes: 45, defaultTargetWords: 900 }
    ]);
  });
});

describe('formatSprintTime', () => {
  it('formats zero, negative, sub-minute, minute, and long durations as MM:SS', () => {
    expect(formatSprintTime(0)).toBe('00:00');
    expect(formatSprintTime(-1)).toBe('00:00');
    expect(formatSprintTime(-125)).toBe('00:00');
    expect(formatSprintTime(59)).toBe('00:59');
    expect(formatSprintTime(60)).toBe('01:00');
    expect(formatSprintTime(1500)).toBe('25:00');
    expect(formatSprintTime(3661)).toBe('61:01');
  });

  it('floors fractional seconds and guards non-finite values', () => {
    expect(formatSprintTime(65.9)).toBe('01:05');
    expect(formatSprintTime(Number.NaN)).toBe('00:00');
  });
});

describe('computeSprintProgress', () => {
  it('computes normal progress before reaching the target', () => {
    expect(computeSprintProgress(100, 350, 500)).toEqual({
      wordsWritten: 250,
      percent: 50,
      goalReached: false
    });
  });

  it('clamps wordsWritten to 0 when words are deleted below the starting count', () => {
    expect(computeSprintProgress(500, 420, 250)).toEqual({
      wordsWritten: 0,
      percent: 0,
      goalReached: false
    });
  });

  it('handles target 0 without dividing by zero or marking goal reached', () => {
    expect(computeSprintProgress(100, 250, 0)).toEqual({
      wordsWritten: 150,
      percent: 0,
      goalReached: false
    });
  });

  it('clamps percent to 100 and marks goalReached when target is met or exceeded', () => {
    expect(computeSprintProgress(100, 600, 500)).toEqual({
      wordsWritten: 500,
      percent: 100,
      goalReached: true
    });
    expect(computeSprintProgress(100, 820, 500)).toEqual({
      wordsWritten: 720,
      percent: 100,
      goalReached: true
    });
  });
});
