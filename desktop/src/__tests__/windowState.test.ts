import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_WINDOW_STATE,
  MIN_WINDOW_HEIGHT,
  MIN_WINDOW_WIDTH,
  clampWindowStateToDisplays,
  loadWindowState,
  saveWindowState,
  type DisplayWorkArea,
  type WindowState
} from '../windowState.js';

const PRIMARY_DISPLAY: DisplayWorkArea = { x: 0, y: 0, width: 1920, height: 1040 };
const SECONDARY_DISPLAY: DisplayWorkArea = { x: 1920, y: 0, width: 1440, height: 860 };
const LEFT_DISPLAY: DisplayWorkArea = { x: -1920, y: 0, width: 1920, height: 1040 };

describe('windowState', () => {
  const tempDirs: string[] = [];

  const createTempDir = (): string => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kladde-window-state-'));
    tempDirs.push(dir);
    return dir;
  };

  afterEach(() => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop()!;
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('restores valid window state on primary or secondary monitors', () => {
    const primaryState: WindowState = {
      x: 140,
      y: 80,
      width: 1400,
      height: 900,
      isMaximized: false
    };
    expect(clampWindowStateToDisplays(primaryState, [PRIMARY_DISPLAY])).toEqual(primaryState);

    const secondaryState: WindowState = {
      x: 2050,
      y: 40,
      width: 1200,
      height: 760,
      isMaximized: true
    };
    expect(
      clampWindowStateToDisplays(secondaryState, [PRIMARY_DISPLAY, SECONDARY_DISPLAY])
    ).toEqual(secondaryState);

    const leftMonitorState: WindowState = {
      x: -1600,
      y: 50,
      width: 1300,
      height: 800,
      isMaximized: false
    };
    expect(
      clampWindowStateToDisplays(leftMonitorState, [PRIMARY_DISPLAY, LEFT_DISPLAY])
    ).toEqual(leftMonitorState);
  });

  it('clears coordinates when the saved monitor was unplugged or intersection is too small', () => {
    const unplugged: WindowState = {
      x: 2200,
      y: 100,
      width: 1380,
      height: 880,
      isMaximized: false
    };
    expect(clampWindowStateToDisplays(unplugged, [PRIMARY_DISPLAY])).toEqual({
      width: 1380,
      height: 880,
      isMaximized: false
    });

    // Only 100x880 visible (< 120px width threshold)
    const barelyVisibleX: WindowState = {
      x: 1820,
      y: 100,
      width: 1200,
      height: 800,
      isMaximized: false
    };
    expect(clampWindowStateToDisplays(barelyVisibleX, [PRIMARY_DISPLAY])).toEqual({
      width: 1200,
      height: 800,
      isMaximized: false
    });

    // Only 1200x70 visible (< 80px height threshold)
    const barelyVisibleY: WindowState = {
      x: 100,
      y: 970,
      width: 1200,
      height: 800,
      isMaximized: false
    };
    expect(clampWindowStateToDisplays(barelyVisibleY, [PRIMARY_DISPLAY])).toEqual({
      width: 1200,
      height: 800,
      isMaximized: false
    });

    // Exactly 120x80 intersection is still considered visible
    const thresholdVisible: WindowState = {
      x: 1800,
      y: 960,
      width: 1200,
      height: 800,
      isMaximized: false
    };
    expect(clampWindowStateToDisplays(thresholdVisible, [PRIMARY_DISPLAY])).toEqual(
      thresholdVisible
    );
  });

  it('enforces minimum width and height of 1024x680', () => {
    const tooSmall: WindowState = {
      x: 100,
      y: 100,
      width: 640,
      height: 400,
      isMaximized: false
    };
    expect(clampWindowStateToDisplays(tooSmall, [PRIMARY_DISPLAY])).toEqual({
      x: 100,
      y: 100,
      width: MIN_WINDOW_WIDTH,
      height: MIN_WINDOW_HEIGHT,
      isMaximized: false
    });
  });

  it('clamps oversized windows to fit inside the display workArea', () => {
    const laptopDisplay: DisplayWorkArea = { x: 0, y: 0, width: 1280, height: 720 };

    // Off-screen oversized window -> centered and clamped to primary display
    const offScreenOversized: WindowState = {
      x: 3000,
      y: 200,
      width: 2200,
      height: 1400,
      isMaximized: false
    };
    expect(clampWindowStateToDisplays(offScreenOversized, [laptopDisplay])).toEqual({
      width: 1280,
      height: 720,
      isMaximized: false
    });

    // Visible oversized window -> keeps position and clamps dimensions to matched display
    const visibleOversized: WindowState = {
      x: 0,
      y: 0,
      width: 2000,
      height: 1100,
      isMaximized: true
    };
    expect(clampWindowStateToDisplays(visibleOversized, [laptopDisplay])).toEqual({
      x: 0,
      y: 0,
      width: 1280,
      height: 720,
      isMaximized: true
    });
  });

  it('handles missing coordinates and empty display lists safely', () => {
    const noCoords: WindowState = {
      width: 1380,
      height: 880,
      isMaximized: false
    };
    expect(clampWindowStateToDisplays(noCoords, [PRIMARY_DISPLAY])).toEqual(noCoords);

    const partialCoords: WindowState = {
      x: 200,
      width: 1380,
      height: 880,
      isMaximized: false
    };
    expect(clampWindowStateToDisplays(partialCoords, [PRIMARY_DISPLAY])).toEqual({
      width: 1380,
      height: 880,
      isMaximized: false
    });

    expect(
      clampWindowStateToDisplays({ x: 50, y: 50, width: 900, height: 500, isMaximized: true }, [])
    ).toEqual({
      width: MIN_WINDOW_WIDTH,
      height: MIN_WINDOW_HEIGHT,
      isMaximized: true
    });
  });

  it('falls back to default window state on missing or corrupt JSON', () => {
    const dir = createTempDir();
    const missingFile = path.join(dir, 'does-not-exist.json');
    expect(loadWindowState(missingFile, [PRIMARY_DISPLAY])).toEqual(DEFAULT_WINDOW_STATE);

    const corruptFile = path.join(dir, 'corrupt.json');
    fs.writeFileSync(corruptFile, '{not valid json!!!', 'utf-8');
    expect(loadWindowState(corruptFile, [PRIMARY_DISPLAY])).toEqual(DEFAULT_WINDOW_STATE);

    const arrayFile = path.join(dir, 'array.json');
    fs.writeFileSync(arrayFile, '[1, 2, 3]', 'utf-8');
    expect(loadWindowState(arrayFile, [PRIMARY_DISPLAY])).toEqual(DEFAULT_WINDOW_STATE);

    const nullFile = path.join(dir, 'null.json');
    fs.writeFileSync(nullFile, 'null', 'utf-8');
    expect(loadWindowState(nullFile, [PRIMARY_DISPLAY])).toEqual(DEFAULT_WINDOW_STATE);
  });

  it('saves atomically and reloads persisted window state cleanly', () => {
    const dir = createTempDir();
    const stateFile = path.join(dir, 'nested', 'window-state.json');
    const saved: WindowState = {
      x: 210.4,
      y: 95.8,
      width: 1480.2,
      height: 910.6,
      isMaximized: true
    };

    saveWindowState(stateFile, saved);

    // Ensure no temp files were left behind
    const files = fs.readdirSync(path.dirname(stateFile));
    expect(files).toEqual(['window-state.json']);

    expect(loadWindowState(stateFile, [PRIMARY_DISPLAY])).toEqual({
      x: 210,
      y: 96,
      width: 1480,
      height: 911,
      isMaximized: true
    });
  });
});
