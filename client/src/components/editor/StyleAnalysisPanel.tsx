import { useMemo, useState } from 'react';
import { BookCheck, EyeOff, ShieldCheck } from 'lucide-react';
import {
  extractWords,
  STYLE_CATEGORY_LABELS,
  type LanguageToolMatch,
  type StyleAnalysisResult,
  type StyleCategory
} from '@kladde/shared';
import { api } from '../../api/client';
import { useAppStore } from '../../store/useAppStore';
import { useProjectStore } from '../../store/useProjectStore';
import { OrthographyCard } from './OrthographyCard';

const CAT_COLORS: Record<StyleCategory, string> = {
  filler: '#c78b18',
  repetition: '#c44a3d',
  passive: '#734da0',
  longSentence: '#427ab8',
  adjective: '#2a8579',
  nominal: '#cf6b24',
  cliche: '#a83a70',
  dialogue: '#4a8a5c'
};

const ALL_CATEGORIES = Object.keys(STYLE_CATEGORY_LABELS) as StyleCategory[];
const PROTECT_DB_NAMES_STORAGE_KEY = 'kladde.protectDbNames';

function loadProtectDbNamesDefault(): boolean {
  try {
    const raw = window.localStorage.getItem(PROTECT_DB_NAMES_STORAGE_KEY);
    if (raw === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

interface StyleAnalysisPanelProps {
  analysis: StyleAnalysisResult;
  onJumpToRange: (from: number, to: number) => void;
  onApplyReplacement?: (offset: number, length: number, replacement: string) => void;
}

export function StyleAnalysisPanel({ analysis, onJumpToRange, onApplyReplacement }: StyleAnalysisPanelProps) {
  const { settings, updateSettings, setSettingsOpen, pushToast } = useAppStore();
  const { activeScene, project, database } = useProjectStore();
  const [selectedCat, setSelectedCat] = useState<StyleCategory | 'all'>('all');
  const [ltLoading, setLtLoading] = useState(false);
  const [ltMatches, setLtMatches] = useState<LanguageToolMatch[] | null>(null);
  const [protectDbNames, setProtectDbNames] = useState<boolean>(loadProtectDbNamesDefault);

  const locale = project?.language === 'en' ? 'en-US' : 'de-DE';
  const allCategoriesEnabled = ALL_CATEGORIES.every((cat) => settings.styleConfig.categories[cat]);

  const dbNameTokens = useMemo(() => {
    const tokens = new Set<string>();
    for (const ent of database.entities) {
      const sources = [ent.name, ...(ent.aliases ?? [])];
      for (const source of sources) {
        if (!source) continue;
        for (const { word } of extractWords(source)) {
          const normalized = word.trim().toLocaleLowerCase(locale);
          if (normalized.length >= 2 && normalized.length <= 60) {
            tokens.add(normalized);
          }
        }
      }
    }
    return Array.from(tokens).sort((a, b) => a.localeCompare(b, locale));
  }, [database.entities, locale]);

  const ignoredSet = useMemo(
    () =>
      new Set(
        settings.styleConfig.ignoredWords
          .map((w) => w.trim().toLocaleLowerCase(locale))
          .filter(Boolean)
      ),
    [settings.styleConfig.ignoredWords, locale]
  );

  const protectedTokenSet = useMemo(
    () => new Set(protectDbNames ? dbNameTokens : []),
    [protectDbNames, dbNameTokens]
  );

  const unsyncedDbTokens = useMemo(
    () => dbNameTokens.filter((token) => !ignoredSet.has(token)),
    [dbNameTokens, ignoredSet]
  );

  const syncedDbCount = dbNameTokens.length - unsyncedDbTokens.length;

  const toggleProtectDbNames = (checked: boolean) => {
    setProtectDbNames(checked);
    try {
      window.localStorage.setItem(PROTECT_DB_NAMES_STORAGE_KEY, String(checked));
    } catch {
      // ignore storage quota/access errors
    }
  };

  const syncDbNamesToDictionary = () => {
    if (unsyncedDbTokens.length === 0) {
      pushToast('Alle Datenbank-Namen sind bereits im Wörterbuch.', 'info');
      return;
    }
    const merged = Array.from(new Set([...ignoredSet, ...unsyncedDbTokens]));
    void updateSettings({
      styleConfig: {
        ...settings.styleConfig,
        ignoredWords: merged
      }
    });
    pushToast(
      `${unsyncedDbTokens.length} Datenbank-Namen ins Wörterbuch übernommen.`,
      'success'
    );
  };

  const toggleCategory = (cat: StyleCategory) => {
    void updateSettings({
      styleConfig: {
        ...settings.styleConfig,
        categories: {
          ...settings.styleConfig.categories,
          [cat]: !settings.styleConfig.categories[cat]
        }
      }
    });
  };

  const toggleAllCategories = () => {
    const targetValue = !allCategoriesEnabled;
    const nextCategories = ALL_CATEGORIES.reduce(
      (acc, cat) => {
        acc[cat] = targetValue;
        return acc;
      },
      {} as Record<StyleCategory, boolean>
    );
    void updateSettings({
      styleConfig: {
        ...settings.styleConfig,
        categories: nextCategories
      }
    });
  };

  const ignoreWord = (rawWord: string) => {
    const cleaned = rawWord.trim();
    if (!cleaned) return;
    const normalized = cleaned.toLocaleLowerCase(locale);
    const existing = settings.styleConfig.ignoredWords.map((w) => w.trim().toLocaleLowerCase(locale));
    if (existing.includes(normalized)) {
      pushToast(`„${cleaned}“ steht bereits auf der Ignorierliste.`, 'info');
      return;
    }
    void updateSettings({
      styleConfig: {
        ...settings.styleConfig,
        ignoredWords: [...settings.styleConfig.ignoredWords, normalized]
      }
    });
    pushToast(`„${cleaned}“ wird künftig ignoriert.`, 'success');
  };

  const runLanguageTool = async () => {
    if (!activeScene?.plainText.trim()) return;
    setLtLoading(true);
    try {
      const res = await api.checkLanguageTool(activeScene.plainText, settings.languageTool.language);
      setLtMatches(res.matches);
      pushToast(`LanguageTool: ${res.matches.length} Hinweise gefunden.`, 'info');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'LanguageTool-Prüfung fehlgeschlagen.', 'error');
    } finally {
      setLtLoading(false);
    }
  };

  const r = analysis.readability;
  const maxBucket = Math.max(
    1,
    r.sentenceLengthBuckets.short,
    r.sentenceLengthBuckets.medium,
    r.sentenceLengthBuckets.long,
    r.sentenceLengthBuckets.veryLong
  );

  const filteredMatches = useMemo(() => {
    if (!protectDbNames || protectedTokenSet.size === 0) return analysis.matches;
    return analysis.matches.filter((m) => {
      if (m.category !== 'filler' && m.category !== 'repetition') return true;
      const normalized = m.text.trim().toLocaleLowerCase(locale);
      return !protectedTokenSet.has(normalized);
    });
  }, [analysis.matches, protectDbNames, protectedTokenSet, locale]);

  const hiddenDbMatchCount = analysis.matches.length - filteredMatches.length;

  const displayCounts = useMemo(() => {
    if (!protectDbNames || protectedTokenSet.size === 0) return analysis.counts;
    const next = { ...analysis.counts };
    for (const m of analysis.matches) {
      if (m.category !== 'filler' && m.category !== 'repetition') continue;
      const normalized = m.text.trim().toLocaleLowerCase(locale);
      if (protectedTokenSet.has(normalized)) {
        next[m.category] = Math.max(0, next[m.category] - 1);
      }
    }
    return next;
  }, [analysis.counts, analysis.matches, protectDbNames, protectedTokenSet, locale]);

  const visibleHits =
    selectedCat === 'all'
      ? filteredMatches.slice(0, 60)
      : filteredMatches.filter((m) => m.category === selectedCat).slice(0, 60);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="readability-card">
        <div className="readability-score">
          <div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>
              Lesbarkeit (Flesch-Amstad)
            </div>
            <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-secondary)' }}>
              {r.fleschLabel}
            </div>
          </div>
          <div className="readability-num">{r.fleschScore}</div>
        </div>
        <div className="progress-track">
          <div
            className="progress-fill"
            style={{
              width: `${Math.min(100, r.fleschScore)}%`,
              background: r.fleschScore >= 60 ? 'var(--success)' : r.fleschScore >= 40 ? '#c78b18' : 'var(--danger)'
            }}
          />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6, fontSize: 11.5 }}>
          <div>
            <span style={{ color: 'var(--text-muted)', display: 'block' }}>WSTF 1</span>
            <strong>{r.wstfScore}</strong>
          </div>
          <div>
            <span style={{ color: 'var(--text-muted)', display: 'block' }}>Ø Satzlänge</span>
            <strong>{r.avgSentenceLength} W.</strong>
          </div>
          <div>
            <span style={{ color: 'var(--text-muted)', display: 'block' }}>Dialog-Anteil</span>
            <strong>{r.dialoguePercent}%</strong>
          </div>
        </div>
        <div style={{ marginTop: 4 }}>
          <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginBottom: 4 }}>Satzlängen-Verteilung</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4, alignItems: 'end', height: 40 }}>
            {[
              ['1–10', r.sentenceLengthBuckets.short, '#4a8a5c'],
              ['11–20', r.sentenceLengthBuckets.medium, '#8c5a3c'],
              ['21–30', r.sentenceLengthBuckets.long, '#c78b18'],
              ['>30', r.sentenceLengthBuckets.veryLong, '#c44a3d']
            ].map(([label, count, color]) => (
              <div key={String(label)} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                <div
                  title={`${label} Wörter: ${count} Sätze`}
                  style={{
                    width: '100%',
                    height: Math.max(3, Math.round((Number(count) / maxBucket) * 26)),
                    background: String(color),
                    borderRadius: 3
                  }}
                />
                <span style={{ fontSize: 9.5, color: 'var(--text-muted)' }}>{label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="readability-card" style={{ gap: 7 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
          <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <ShieldCheck size={13} color="var(--accent)" />
            Datenbank-Wörterbuch
          </span>
          <span
            className="badge"
            title="Anzahl geschützter Begriffe aus Figuren, Orten, Gegenständen & Aliasen"
            style={{
              background: protectDbNames && dbNameTokens.length > 0 ? 'var(--success-soft)' : undefined,
              color: protectDbNames && dbNameTokens.length > 0 ? 'var(--success)' : undefined
            }}
          >
            {dbNameTokens.length} {dbNameTokens.length === 1 ? 'Name' : 'Namen'} geschützt
          </span>
        </div>

        <label style={{ fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', color: 'var(--text-primary)' }}>
          <input
            type="checkbox"
            checked={protectDbNames}
            onChange={(e) => toggleProtectDbNames(e.target.checked)}
          />
          Datenbank-Namen schützen
        </label>

        {hiddenDbMatchCount > 0 && (
          <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
            {hiddenDbMatchCount} {hiddenDbMatchCount === 1 ? 'Hinweis' : 'Hinweise'} zu Datenbank-Namen ausgeblendet.
          </div>
        )}

        <button
          type="button"
          className="btn btn-sm"
          style={{ justifyContent: 'center', fontSize: 11 }}
          disabled={dbNameTokens.length === 0 || unsyncedDbTokens.length === 0}
          onClick={syncDbNamesToDictionary}
        >
          <BookCheck size={12} />
          {dbNameTokens.length === 0
            ? 'Keine Datenbank-Namen vorhanden'
            : unsyncedDbTokens.length === 0
              ? `Alle im Wörterbuch (${syncedDbCount})`
              : `Alle Datenbank-Namen ins Wörterbuch übernehmen (+${unsyncedDbTokens.length})`}
        </button>
      </div>

      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, gap: 6 }}>
          <span className="field-label" style={{ margin: 0 }}>Stil-Kategorien (Live im Text)</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              className="btn btn-sm"
              style={{ height: 22, fontSize: 10.5, padding: '0 7px' }}
              title={allCategoriesEnabled ? 'Alle Stil-Kategorien deaktivieren' : 'Alle Stil-Kategorien aktivieren'}
              onClick={toggleAllCategories}
            >
              {allCategoriesEnabled ? 'Alle aus' : 'Alle ein'}
            </button>
            <label style={{ fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={settings.styleConfig.enabled}
                onChange={(e) =>
                  void updateSettings({
                    styleConfig: { ...settings.styleConfig, enabled: e.target.checked }
                  })
                }
              />
              Aktiv
            </label>
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {ALL_CATEGORIES.map((cat) => {
            const active = settings.styleConfig.categories[cat];
            const count = displayCounts[cat];
            return (
              <div
                key={cat}
                className="style-cat-row"
                onClick={() => setSelectedCat(selectedCat === cat ? 'all' : cat)}
                style={{ borderColor: selectedCat === cat ? CAT_COLORS[cat] : undefined }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                  <input
                    type="checkbox"
                    checked={active}
                    onClick={(e) => e.stopPropagation()}
                    onChange={() => toggleCategory(cat)}
                  />
                  <span className="status-dot" style={{ background: CAT_COLORS[cat] }} />
                  <span>{STYLE_CATEGORY_LABELS[cat]}</span>
                </div>
                <span className="badge" style={{ fontVariantNumeric: 'tabular-nums' }}>{count}</span>
              </div>
            );
          })}
        </div>
      </div>

      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
          <span className="field-label" style={{ margin: 0 }}>
            Fundstellen ({selectedCat === 'all' ? 'Alle' : STYLE_CATEGORY_LABELS[selectedCat]})
          </span>
          {selectedCat !== 'all' && (
            <button className="btn btn-sm" style={{ height: 22, fontSize: 10.5 }} onClick={() => setSelectedCat('all')}>
              Alle zeigen
            </button>
          )}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          {visibleHits.map((m) => {
            const canIgnore = m.category === 'filler' || m.category === 'repetition';
            return (
              <div
                key={m.id}
                role="button"
                tabIndex={0}
                className="style-hit-item"
                style={{ textAlign: 'left', borderLeft: `3px solid ${CAT_COLORS[m.category]}` }}
                onClick={() => onJumpToRange(m.from, m.to)}
                onKeyDown={(e) => {
                  if (e.target !== e.currentTarget) return;
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onJumpToRange(m.from, m.to);
                  }
                }}
              >
                <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                  „{m.text.length > 42 ? `${m.text.slice(0, 42)}…` : m.text}“
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{m.message}</div>
                {canIgnore && (
                  <div style={{ marginTop: 4 }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      style={{ height: 21, fontSize: 10.5, padding: '0 6px', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                      title={`„${m.text}“ zur Ignorierliste hinzufügen`}
                      onClick={(e) => {
                        e.stopPropagation();
                        ignoreWord(m.text);
                      }}
                      onKeyDown={(e) => e.stopPropagation()}
                    >
                      <EyeOff size={11} />
                      Wort ignorieren
                    </button>
                  </div>
                )}
              </div>
            );
          })}
          {visibleHits.length === 0 && (
            <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: '6px 0' }}>
              Keine aktiven Fundstellen in dieser Auswahl.
            </div>
          )}
        </div>
      </div>

      <OrthographyCard
        onJumpToRange={onJumpToRange}
        onApplyReplacement={onApplyReplacement}
      />

      <div className="readability-card">
        <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-secondary)' }}>
          Grammatikprüfung (LanguageTool)
        </div>
        {!settings.languageTool.enabled ? (
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span>Standardmäßig deaktiviert (100 % offline). Kann optional in den Einstellungen aktiviert werden.</span>
            <button className="btn btn-sm" onClick={() => setSettingsOpen(true)}>
              In Einstellungen konfigurieren
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <button className="btn btn-sm btn-primary" disabled={ltLoading} onClick={() => void runLanguageTool()}>
              {ltLoading ? 'Prüfe …' : 'Aktuelle Szene prüfen'}
            </button>
            {ltMatches && ltMatches.length === 0 && (
              <div style={{ fontSize: 12, color: 'var(--success)' }}>Keine Hinweise gefunden.</div>
            )}
            {ltMatches && ltMatches.slice(0, 20).map((m, i) => (
              <div key={`${m.ruleId}_${i}`} className="style-hit-item">
                <div style={{ fontSize: 11.5, fontWeight: 600 }}>{m.message}</div>
                {m.replacements.length > 0 && onApplyReplacement && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
                    {m.replacements.map((rep) => (
                      <button
                        key={rep}
                        type="button"
                        className="btn btn-sm"
                        style={{ height: 22, fontSize: 11 }}
                        onClick={() => onApplyReplacement(m.offset, m.length, rep)}
                      >
                        {rep}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
