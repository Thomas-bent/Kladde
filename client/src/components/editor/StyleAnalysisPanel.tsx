import { useState } from 'react';
import { EyeOff } from 'lucide-react';
import {
  STYLE_CATEGORY_LABELS,
  type LanguageToolMatch,
  type StyleAnalysisResult,
  type StyleCategory
} from '@kladde/shared';
import { api } from '../../api/client';
import { useAppStore } from '../../store/useAppStore';
import { useProjectStore } from '../../store/useProjectStore';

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

interface StyleAnalysisPanelProps {
  analysis: StyleAnalysisResult;
  onJumpToRange: (from: number, to: number) => void;
  onApplyReplacement?: (offset: number, length: number, replacement: string) => void;
}

export function StyleAnalysisPanel({ analysis, onJumpToRange, onApplyReplacement }: StyleAnalysisPanelProps) {
  const { settings, updateSettings, setSettingsOpen, pushToast } = useAppStore();
  const { activeScene, project } = useProjectStore();
  const [selectedCat, setSelectedCat] = useState<StyleCategory | 'all'>('all');
  const [ltLoading, setLtLoading] = useState(false);
  const [ltMatches, setLtMatches] = useState<LanguageToolMatch[] | null>(null);

  const locale = project?.language === 'en' ? 'en-US' : 'de-DE';
  const allCategoriesEnabled = ALL_CATEGORIES.every((cat) => settings.styleConfig.categories[cat]);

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

  const visibleHits =
    selectedCat === 'all'
      ? analysis.matches.slice(0, 60)
      : analysis.matches.filter((m) => m.category === selectedCat).slice(0, 60);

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
            const count = analysis.counts[cat];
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
