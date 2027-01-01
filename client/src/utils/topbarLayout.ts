export const TOPBAR_COMPACT_NAV_WIDTH_DESKTOP = 1500;
export const TOPBAR_COMPACT_NAV_WIDTH_WEB = 1360;
export const TOPBAR_HIDE_THEME_LABEL_WIDTH_DESKTOP = 980;
export const TOPBAR_HIDE_THEME_LABEL_WIDTH_WEB = 840;
export const TOPBAR_OVERFLOW_HYSTERESIS_PX = 24;

export interface TopBarLayoutInput {
  containerWidth: number;
  isDesktop: boolean;
  measuredOverflowWidth?: number;
}

export interface TopBarLayoutState {
  useCompactNav: boolean;
  hideThemeLabel: boolean;
}

export function resolveTopBarLayout({
  containerWidth,
  isDesktop,
  measuredOverflowWidth = 0
}: TopBarLayoutInput): TopBarLayoutState {
  if (!Number.isFinite(containerWidth) || containerWidth <= 0) {
    return { useCompactNav: false, hideThemeLabel: false };
  }

  const baseCompactThreshold = isDesktop
    ? TOPBAR_COMPACT_NAV_WIDTH_DESKTOP
    : TOPBAR_COMPACT_NAV_WIDTH_WEB;
  const dynamicThreshold =
    measuredOverflowWidth > 0 ? measuredOverflowWidth + TOPBAR_OVERFLOW_HYSTERESIS_PX : 0;
  const effectiveCompactThreshold = Math.max(baseCompactThreshold, dynamicThreshold);

  const hideThemeLabelThreshold = isDesktop
    ? TOPBAR_HIDE_THEME_LABEL_WIDTH_DESKTOP
    : TOPBAR_HIDE_THEME_LABEL_WIDTH_WEB;

  return {
    useCompactNav: containerWidth < effectiveCompactThreshold,
    hideThemeLabel: containerWidth < hideThemeLabelThreshold
  };
}
