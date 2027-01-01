import { describe, expect, it } from 'vitest';
import { searchSettingsCatalog } from '../settingsCatalog';

describe('searchSettingsCatalog', () => {
  it('returns an empty list for empty or whitespace queries', () => {
    expect(searchSettingsCatalog('')).toEqual([]);
    expect(searchSettingsCatalog('   ')).toEqual([]);
  });

  it('finds the theme setting for English and German theme terms', () => {
    expect(searchSettingsCatalog('dark').some((e) => e.id === 'theme-mode' && e.section === 'appearance')).toBe(true);
    expect(searchSettingsCatalog('dunkel').some((e) => e.id === 'theme-mode' && e.section === 'appearance')).toBe(true);
    expect(searchSettingsCatalog('sepia').some((e) => e.id === 'theme-mode' && e.section === 'appearance')).toBe(true);
  });

  it('finds storage and backup settings in the storage section', () => {
    expect(searchSettingsCatalog('backup').some((e) => e.section === 'storage')).toBe(true);
    expect(searchSettingsCatalog('ordner').some((e) => e.id === 'projects-root-dir' && e.section === 'storage')).toBe(true);
  });

  it('narrows results across multiple search tokens', () => {
    const results = searchSettingsCatalog('papier normseite');
    expect(results.length).toBeGreaterThanOrEqual(1);
    expect(results.every((e) => e.section === 'general')).toBe(true);
    expect(results.some((e) => e.id === 'paper-format')).toBe(true);
  });

  it('supports case-insensitive German umlaut queries', () => {
    expect(searchSettingsCatalog('Füllwörter').some((e) => e.id === 'custom-fillers')).toBe(true);
    expect(searchSettingsCatalog('SCHRIFTGRÖßE').some((e) => e.id === 'font-size')).toBe(true);
    expect(searchSettingsCatalog('Über').some((e) => e.id === 'about-kladde')).toBe(true);
  });

  it('returns an empty list when nothing matches', () => {
    expect(searchSettingsCatalog('xyznonexistenttoken123')).toEqual([]);
  });
});
