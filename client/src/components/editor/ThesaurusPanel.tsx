import { useEffect, useMemo, useState } from 'react';
import { BookOpen, CornerDownLeft, EyeOff, Search, X } from 'lucide-react';
import { computeWordFrequency, findSynonymsDe } from '@kladde/shared';
import { useAppStore } from '../../store/useAppStore';
import { useProjectStore } from '../../store/useProjectStore';

interface ThesaurusPanelProps {
  selectedWord: string;
  onReplaceSelection: (word: string) => boolean;
}

function normalizeLookupKey(raw: string): string {
  return raw
    .trim()
    .replace(/^[„“"«»'’.,;:!?()[\]{}–—…\-]+|[„“"«»'’.,;:!?()[\]{}–—…\-]+$/g, '')
    .toLocaleLowerCase('de-DE');
}

export function ThesaurusPanel({ selectedWord, onReplaceSelection }: ThesaurusPanelProps) {
  const { settings, updateSettings, pushToast } = useAppStore();
  const { activeScene, project } = useProjectStore();

  const [query, setQuery] = useState(selectedWord);
  const [hasManualQuery, setHasManualQuery] = useState(false);

  const language = project?.language ?? 'de';
  const locale = language === 'en' ? 'en-US' : 'de-DE';

  // Auto-sync query with editor selection when the user hasn't typed a manual query
  useEffect(() => {
    if (!hasManualQuery) {
      setQuery(selectedWord);
    }
  }, [selectedWord, hasManualQuery]);

  const trimmedQuery = query.trim();
  const groups = useMemo(() => findSynonymsDe(trimmedQuery), [trimmedQuery]);

  const frequency = useMemo(
    () =>
      computeWordFrequency(
        activeScene?.plainText ?? '',
        language,
        settings.styleConfig.ignoredWords,
        15
      ),
    [activeScene?.plainText, language, settings.styleConfig.ignoredWords]
  );

  const maxCount = frequency[0]?.count ?? 1;

  const canAdoptSelection =
    Boolean(selectedWord) &&
    (hasManualQuery || normalizeLookupKey(query) !== normalizeLookupKey(selectedWord));

  const queryMatchesSelection =
    Boolean(selectedWord) &&
    normalizeLookupKey(query) === normalizeLookupKey(selectedWord);

  const handleAdoptSelection = () => {
    if (!selectedWord) return;
    setQuery(selectedWord);
    setHasManualQuery(false);
  };

  const handleClearQuery = () => {
    setQuery('');
    setHasManualQuery(Boolean(selectedWord));
  };

  const handleSynonymClick = async (word: string) => {
    if (queryMatchesSelection && onReplaceSelection(word)) {
      pushToast(`„${selectedWord}“ durch „${word}“ ersetzt.`, 'success');
      return;
    }

    try {
      await navigator.clipboard.writeText(word);
      pushToast(`„${word}“ in die Zwischenablage kopiert.`, 'success');
    } catch {
      pushToast(`„${word}“ konnte nicht kopiert werden.`, 'error');
    }
  };

  const handleIgnoreWord = (rawWord: string) => {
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

  const handleFrequencyWordClick = (word: string) => {
    setQuery(word);
    setHasManualQuery(true);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="readability-card">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, fontWeight: 700, color: 'var(--text-secondary)' }}>
            <BookOpen size={13} />
            <span>Synonym-Finder (Offline)</span>
          </div>
          {canAdoptSelection && (
            <button
              type="button"
              className="btn btn-sm"
              style={{ height: 22, fontSize: 10.5, padding: '0 6px', display: 'inline-flex', alignItems: 'center', gap: 4 }}
              title={`Markiertes Wort „${selectedWord}“ übernehmen`}
              onClick={handleAdoptSelection}
            >
              <CornerDownLeft size={10} />
              Auswahl übernehmen
            </button>
          )}
        </div>

        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
          <Search
            size={13}
            style={{
              position: 'absolute',
              left: 8,
              color: 'var(--text-muted)',
              pointerEvents: 'none'
            }}
          />
          <input
            type="text"
            className="input"
            style={{ width: '100%', padding: '6px 28px 6px 28px', fontSize: 12.5 }}
            placeholder="Wort suchen (z. B. sagte, dunkel) …"
            value={query}
            onChange={(e) => {
              const value = e.target.value;
              setQuery(value);
              setHasManualQuery(value.trim().length > 0 || Boolean(selectedWord));
            }}
          />
          {query && (
            <button
              type="button"
              className="icon-btn"
              aria-label="Suche leeren"
              style={{
                position: 'absolute',
                right: 4,
                height: 22,
                minWidth: 22,
                padding: 0
              }}
              onClick={handleClearQuery}
            >
              <X size={12} />
            </button>
          )}
        </div>

        {language === 'en' && (
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            Hinweis: Das integrierte Offline-Synonymwörterbuch ist derzeit auf Deutsch ausgelegt.
          </div>
        )}

        {!trimmedQuery ? (
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.45 }}>
            Wort oben eingeben oder ein einzelnes Wort im Text markieren, um passende Synonyme offline zu finden.
          </div>
        ) : groups.length === 0 ? (
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.45 }}>
            Keine offline gespeicherten Synonyme für „{trimmedQuery}“ gefunden.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
              {queryMatchesSelection
                ? `Klick ersetzt „${selectedWord}“ direkt im Text.`
                : 'Klick kopiert das Synonym in die Zwischenablage.'}
            </div>
            {groups.map((group) => (
              <div key={group.groupLabel} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)' }}>
                  {group.groupLabel}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                  {group.words.map((word) => (
                    <button
                      key={`${group.groupLabel}_${word}`}
                      type="button"
                      className="btn btn-sm"
                      style={{
                        height: 'auto',
                        padding: '3px 8px',
                        fontSize: 11.5,
                        borderRadius: 999,
                        background: 'var(--bg-surface)',
                        borderColor: 'var(--border)'
                      }}
                      title={
                        queryMatchesSelection
                          ? `„${selectedWord}“ durch „${word}“ ersetzen`
                          : `„${word}“ kopieren`
                      }
                      onClick={() => void handleSynonymClick(word)}
                    >
                      {word}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
          <span className="field-label" style={{ margin: 0 }}>
            Häufigste Wörter in dieser Szene
          </span>
          {frequency.length > 0 && (
            <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>Top {frequency.length}</span>
          )}
        </div>

        {frequency.length === 0 ? (
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', padding: '4px 0' }}>
            Noch keine Inhaltswörter (ab 4 Buchstaben) in dieser Szene vorhanden.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            {frequency.map((entry) => {
              const widthPct = Math.max(6, Math.round((entry.count / maxCount) * 100));
              return (
                <div
                  key={entry.stem}
                  style={{
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 7,
                    padding: '6px 8px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                    <button
                      type="button"
                      style={{
                        background: 'transparent',
                        border: 'none',
                        padding: 0,
                        fontSize: 12,
                        fontWeight: 600,
                        color: 'var(--text-primary)',
                        textAlign: 'left',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        flex: 1
                      }}
                      title={`Synonyme für „${entry.word}“ suchen (${entry.percent} %)`}
                      onClick={() => handleFrequencyWordClick(entry.word)}
                    >
                      {entry.word}
                    </button>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
                      <span
                        className="badge"
                        style={{ fontVariantNumeric: 'tabular-nums', fontSize: 10.5, padding: '1px 6px' }}
                        title={`${entry.percent} % aller Inhaltswörter in dieser Szene`}
                      >
                        {entry.count}×
                      </span>
                      <button
                        type="button"
                        className="btn btn-sm"
                        style={{
                          height: 20,
                          fontSize: 10,
                          padding: '0 5px',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 3
                        }}
                        title={`„${entry.word}“ zur Ignorierliste hinzufügen`}
                        onClick={() => handleIgnoreWord(entry.word)}
                      >
                        <EyeOff size={10} />
                        Ignorieren
                      </button>
                    </div>
                  </div>
                  <div className="progress-track" style={{ height: 4 }}>
                    <div
                      className="progress-fill"
                      style={{
                        width: `${widthPct}%`,
                        background: 'var(--accent)',
                        opacity: 0.72
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
