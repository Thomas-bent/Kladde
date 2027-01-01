import { describe, expect, it } from 'vitest';
import {
  TOPBAR_OVERFLOW_HYSTERESIS_PX,
  resolveTopBarLayout
} from '../topbarLayout';

describe('resolveTopBarLayout', () => {
  it('keeps full module tabs on wide desktop windows', () => {
    expect(resolveTopBarLayout({ containerWidth: 1920, isDesktop: true })).toEqual({
      useCompactNav: false
    });
    expect(resolveTopBarLayout({ containerWidth: 1440, isDesktop: true })).toEqual({
      useCompactNav: false
    });
  });

  it('switches to dropdown menu on narrow desktop windows', () => {
    expect(resolveTopBarLayout({ containerWidth: 1360, isDesktop: true })).toEqual({
      useCompactNav: true
    });
    expect(resolveTopBarLayout({ containerWidth: 1200, isDesktop: true })).toEqual({
      useCompactNav: true
    });
    expect(resolveTopBarLayout({ containerWidth: 1024, isDesktop: true })).toEqual({
      useCompactNav: true
    });
  });

  it('uses web-specific thresholds when not running in desktop mode', () => {
    expect(resolveTopBarLayout({ containerWidth: 1300, isDesktop: false })).toEqual({
      useCompactNav: false
    });
    expect(resolveTopBarLayout({ containerWidth: 1200, isDesktop: false })).toEqual({
      useCompactNav: true
    });
    expect(resolveTopBarLayout({ containerWidth: 800, isDesktop: false })).toEqual({
      useCompactNav: true
    });
  });

  it('applies hysteresis to dynamically measured overflow widths to avoid oscillation', () => {
    const measuredOverflowWidth = 1420;
    expect(
      resolveTopBarLayout({
        containerWidth: 1430,
        isDesktop: true,
        measuredOverflowWidth
      }).useCompactNav
    ).toBe(true);
    expect(
      resolveTopBarLayout({
        containerWidth: measuredOverflowWidth + TOPBAR_OVERFLOW_HYSTERESIS_PX - 1,
        isDesktop: true,
        measuredOverflowWidth
      }).useCompactNav
    ).toBe(true);
    expect(
      resolveTopBarLayout({
        containerWidth: 1450,
        isDesktop: true,
        measuredOverflowWidth
      }).useCompactNav
    ).toBe(false);
  });

  it('guards non-positive container widths', () => {
    expect(resolveTopBarLayout({ containerWidth: 0, isDesktop: true })).toEqual({
      useCompactNav: false
    });
    expect(resolveTopBarLayout({ containerWidth: -10, isDesktop: false })).toEqual({
      useCompactNav: false
    });
  });
});
