import { describe, expect, it } from 'vitest';
import { BOOK_TEMPLATES, getBookTemplate } from '../index.js';

describe('BOOK_TEMPLATES & getBookTemplate', () => {
  it('provides all 5 expected German templates with unique IDs', () => {
    const ids = BOOK_TEMPLATES.map((t) => t.id);
    expect(ids).toEqual(['blank', 'three-act', 'heros-journey', 'crime-mystery', 'nonfiction']);
    expect(new Set(ids).size).toBe(BOOK_TEMPLATES.length);
  });

  it('ensures every template has non-empty plotlines, chapters, scenes, and valid plotlineIndex bounds', () => {
    for (const tpl of BOOK_TEMPLATES) {
      expect(tpl.name.trim().length).toBeGreaterThan(0);
      expect(tpl.subtitle.trim().length).toBeGreaterThan(0);
      expect(tpl.genre.trim().length).toBeGreaterThan(0);
      expect(tpl.wordGoal).toBeGreaterThan(0);
      expect(tpl.dailyWordGoal).toBeGreaterThan(0);
      expect(tpl.coverColor).toMatch(/^#[0-9a-fA-F]{6}$/);

      expect(tpl.plotlines.length).toBeGreaterThan(0);
      expect(tpl.chapters.length).toBeGreaterThan(0);

      for (const pl of tpl.plotlines) {
        expect(pl.name.trim().length).toBeGreaterThan(0);
        expect(pl.color).toMatch(/^#[0-9a-fA-F]{6}$/);
      }

      for (const ch of tpl.chapters) {
        expect(ch.title.trim().length).toBeGreaterThan(0);
        expect(ch.scenes.length).toBeGreaterThan(0);

        for (const sc of ch.scenes) {
          expect(sc.title.trim().length).toBeGreaterThan(0);
          if (sc.plotlineIndex !== undefined) {
            expect(Number.isInteger(sc.plotlineIndex)).toBe(true);
            expect(sc.plotlineIndex).toBeGreaterThanOrEqual(0);
            expect(sc.plotlineIndex).toBeLessThan(tpl.plotlines.length);
          }
        }
      }
    }
  });

  it('matches the planned chapter, scene, and plotline counts for each template', () => {
    const countScenes = (id: string) =>
      getBookTemplate(id).chapters.reduce((sum, ch) => sum + ch.scenes.length, 0);

    expect(getBookTemplate('blank').chapters).toHaveLength(1);
    expect(countScenes('blank')).toBe(1);
    expect(getBookTemplate('blank').plotlines).toHaveLength(1);

    expect(getBookTemplate('three-act').chapters).toHaveLength(3);
    expect(countScenes('three-act')).toBe(7);
    expect(getBookTemplate('three-act').plotlines).toHaveLength(2);

    expect(getBookTemplate('heros-journey').chapters).toHaveLength(4);
    expect(countScenes('heros-journey')).toBe(12);
    expect(getBookTemplate('heros-journey').plotlines).toHaveLength(2);

    expect(getBookTemplate('crime-mystery').chapters).toHaveLength(4);
    expect(countScenes('crime-mystery')).toBe(8);
    expect(getBookTemplate('crime-mystery').plotlines).toHaveLength(3);

    expect(getBookTemplate('nonfiction').chapters).toHaveLength(4);
    expect(countScenes('nonfiction')).toBe(6);
  });

  it('falls back cleanly to the blank template for missing or unknown IDs', () => {
    expect(getBookTemplate()).toBe(BOOK_TEMPLATES[0]);
    expect(getBookTemplate('')).toBe(BOOK_TEMPLATES[0]);
    expect(getBookTemplate('does-not-exist')).toBe(BOOK_TEMPLATES[0]);
    expect(getBookTemplate('crime-mystery').id).toBe('crime-mystery');
  });
});
