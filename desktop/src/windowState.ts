import fs from 'node:fs';
import path from 'node:path';

export interface WindowState {
  x?: number;
  y?: number;
  width: number;
  height: number;
  isMaximized: boolean;
}

export interface DisplayWorkArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const DEFAULT_WINDOW_STATE: WindowState = {
  width: 1380,
  height: 880,
  isMaximized: false
};

export const MIN_WINDOW_WIDTH = 1024;
export const MIN_WINDOW_HEIGHT = 680;
export const MIN_VISIBLE_WIDTH = 120;
export const MIN_VISIBLE_HEIGHT = 80;

function hasValidIntersection(
  x: number,
  y: number,
  width: number,
  height: number,
  display: DisplayWorkArea
): boolean {
  const overlapWidth = Math.min(x + width, display.x + display.width) - Math.max(x, display.x);
  const overlapHeight = Math.min(y + height, display.y + display.height) - Math.max(y, display.y);
  return overlapWidth >= MIN_VISIBLE_WIDTH && overlapHeight >= MIN_VISIBLE_HEIGHT;
}

function clampSizeToDisplay(
  width: number,
  height: number,
  display: DisplayWorkArea
): { width: number; height: number } {
  return {
    width: Math.max(MIN_WINDOW_WIDTH, Math.min(width, Math.round(display.width))),
    height: Math.max(MIN_WINDOW_HEIGHT, Math.min(height, Math.round(display.height)))
  };
}

export function clampWindowStateToDisplays(
  state: WindowState,
  displays: DisplayWorkArea[]
): WindowState {
  const rawWidth = Number.isFinite(state.width) ? Math.round(state.width) : DEFAULT_WINDOW_STATE.width;
  const rawHeight = Number.isFinite(state.height) ? Math.round(state.height) : DEFAULT_WINDOW_STATE.height;
  const baseWidth = Math.max(MIN_WINDOW_WIDTH, rawWidth);
  const baseHeight = Math.max(MIN_WINDOW_HEIGHT, rawHeight);
  const isMaximized = Boolean(state.isMaximized);

  if (displays.length === 0) {
    return {
      width: baseWidth,
      height: baseHeight,
      isMaximized
    };
  }

  const primary = displays[0];
  const hasCoordinates =
    typeof state.x === 'number' &&
    Number.isFinite(state.x) &&
    typeof state.y === 'number' &&
    Number.isFinite(state.y);

  if (hasCoordinates) {
    const x = Math.round(state.x as number);
    const y = Math.round(state.y as number);
    const matchedDisplay = displays.find((display) =>
      hasValidIntersection(x, y, baseWidth, baseHeight, display)
    );

    if (matchedDisplay) {
      const sized = clampSizeToDisplay(baseWidth, baseHeight, matchedDisplay);
      return {
        x,
        y,
        width: sized.width,
        height: sized.height,
        isMaximized
      };
    }
  }

  const sized = clampSizeToDisplay(baseWidth, baseHeight, primary);
  return {
    width: sized.width,
    height: sized.height,
    isMaximized
  };
}

export function loadWindowState(filePath: string, displays: DisplayWorkArea[]): WindowState {
  try {
    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return clampWindowStateToDisplays(DEFAULT_WINDOW_STATE, displays);
    }

    const obj = parsed as Record<string, unknown>;
    const candidate: WindowState = {
      x: typeof obj.x === 'number' && Number.isFinite(obj.x) ? obj.x : undefined,
      y: typeof obj.y === 'number' && Number.isFinite(obj.y) ? obj.y : undefined,
      width:
        typeof obj.width === 'number' && Number.isFinite(obj.width)
          ? obj.width
          : DEFAULT_WINDOW_STATE.width,
      height:
        typeof obj.height === 'number' && Number.isFinite(obj.height)
          ? obj.height
          : DEFAULT_WINDOW_STATE.height,
      isMaximized: typeof obj.isMaximized === 'boolean' ? obj.isMaximized : false
    };

    return clampWindowStateToDisplays(candidate, displays);
  } catch {
    return clampWindowStateToDisplays(DEFAULT_WINDOW_STATE, displays);
  }
}

export function saveWindowState(filePath: string, state: WindowState): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });

  const hasCoordinates =
    typeof state.x === 'number' &&
    Number.isFinite(state.x) &&
    typeof state.y === 'number' &&
    Number.isFinite(state.y);

  const payload: WindowState = {
    ...(hasCoordinates ? { x: Math.round(state.x as number), y: Math.round(state.y as number) } : {}),
    width: Math.max(
      MIN_WINDOW_WIDTH,
      Math.round(Number.isFinite(state.width) ? state.width : DEFAULT_WINDOW_STATE.width)
    ),
    height: Math.max(
      MIN_WINDOW_HEIGHT,
      Math.round(Number.isFinite(state.height) ? state.height : DEFAULT_WINDOW_STATE.height)
    ),
    isMaximized: Boolean(state.isMaximized)
  };

  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), 'utf-8');
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) {
        fs.unlinkSync(tmpPath);
      }
    } catch {
      // Ignore cleanup failure
    }
    throw err;
  }
}
