import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, Clock, Minus, Pencil, Plus, X } from 'lucide-react';
import {
  countWords,
  WORDS_PER_MINUTE_READING,
  type ProjectDatabase,
  type ProjectMeta
} from '@kladde/shared';

interface ManuscriptReaderModalProps {
  project: ProjectMeta;
  database: ProjectDatabase;
  sceneTextIndex: Record<string, string>;
  onClose: () => void;
  onEditScene: (sceneId: string) => void;
}

const MIN_FONT_SIZE = 15;
const MAX_FONT_SIZE = 24;
const DEFAULT_FONT_SIZE = 18;

function formatReaderTime(minutes: number): string {
  if (minutes <= 0) return '0 Min.';
  if (minutes < 60) return `${minutes.toLocaleString('de-DE')} Min.`;
  const hours = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return rem === 0 ? `${hours} Std.` : `${hours} Std. ${rem} Min.`;
}

function splitParagraphs(text: string): string[] {
  return text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
}

export function ManuscriptReaderModal({
  project,
  database,
  sceneTextIndex,
  onClose,
  onEditScene
}: ManuscriptReaderModalProps) {
  const [selectedChapterId, setSelectedChapterId] = useState<string>('all');
  const [fontSize, setFontSize] = useState<number>(DEFAULT_FONT_SIZE);
  const [scrollProgress, setScrollProgress] = useState<number>(0);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const entityMap = useMemo(
    () => new Map(database.entities.map((e) => [e.id, e])),
    [database.entities]
  );

  const visibleChapters = useMemo(() => {
    if (selectedChapterId === 'all') return project.chapters;
    return project.chapters.filter((ch) => ch.id === selectedChapterId);
  }, [project.chapters, selectedChapterId]);

  const scopeStats = useMemo(() => {
    let words = 0;
    let sceneCount = 0;
    for (const ch of visibleChapters) {
      for (const sc of ch.scenes) {
        sceneCount += 1;
        const text = sceneTextIndex[sc.id] ?? '';
        words += sc.wordCount > 0 ? sc.wordCount : countWords(text);
      }
    }
    const readingMinutes =
      words === 0 ? 0 : Math.max(1, Math.ceil(words / WORDS_PER_MINUTE_READING));
    return { words, sceneCount, readingMinutes };
  }, [visibleChapters, sceneTextIndex]);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [onClose]);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (el) {
      el.scrollTop = 0;
    }
    setScrollProgress(0);
  }, [selectedChapterId]);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const maxScroll = el.scrollHeight - el.clientHeight;
    if (maxScroll <= 0) {
      setScrollProgress(100);
      return;
    }
    const pct = Math.max(0, Math.min(100, Math.round((el.scrollTop / maxScroll) * 100)));
    setScrollProgress(pct);
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Lesemodus: ${project.title}`}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1200,
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--bg-app)',
        color: 'var(--text-primary)',
        fontFamily: 'var(--font-ui)'
      }}
    >
      {/* Top Reader Toolbar */}
      <header
        style={{
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          padding: '10px 20px',
          background: 'var(--bg-elevated)',
          borderBottom: '1px solid var(--border)',
          boxShadow: 'var(--shadow-sm)',
          flexWrap: 'wrap',
          flexShrink: 0
        }}
      >
        {/* Left: Title */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <BookOpen size={18} style={{ color: 'var(--accent)', flexShrink: 0 }} />
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontFamily: 'var(--font-serif)',
                fontSize: 15.5,
                fontWeight: 700,
                color: 'var(--text-primary)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                maxWidth: 280
              }}
            >
              {project.title}
            </div>
            {project.author && (
              <div
                style={{
                  fontSize: 11.5,
                  color: 'var(--text-muted)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap'
                }}
              >
                {project.author}
              </div>
            )}
          </div>
        </div>

        {/* Center/Right Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <select
            aria-label="Kapitel auswählen"
            className="select"
            style={{ width: 210, height: 32, fontSize: 12.5 }}
            value={selectedChapterId}
            onChange={(e) => setSelectedChapterId(e.target.value)}
          >
            <option value="all">Gesamtes Buch ({project.chapters.length})</option>
            {project.chapters.map((ch) => (
              <option key={ch.id} value={ch.id}>
                {ch.title}
              </option>
            ))}
          </select>

          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 2,
              background: 'var(--bg-surface)',
              border: '1px solid var(--border)',
              borderRadius: 7,
              padding: '2px 4px'
            }}
          >
            <button
              type="button"
              className="btn-icon"
              aria-label="Schrift verkleinern"
              title="Schrift verkleinern"
              disabled={fontSize <= MIN_FONT_SIZE}
              onClick={() => setFontSize((prev) => Math.max(MIN_FONT_SIZE, prev - 1))}
              style={{
                width: 26,
                height: 26,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'transparent',
                border: 'none',
                borderRadius: 5,
                color: 'var(--text-primary)',
                opacity: fontSize <= MIN_FONT_SIZE ? 0.4 : 1
              }}
            >
              <Minus size={13} />
            </button>
            <span
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: 'var(--text-secondary)',
                minWidth: 38,
                textAlign: 'center',
                fontVariantNumeric: 'tabular-nums'
              }}
            >
              {fontSize} px
            </span>
            <button
              type="button"
              className="btn-icon"
              aria-label="Schrift vergrößern"
              title="Schrift vergrößern"
              disabled={fontSize >= MAX_FONT_SIZE}
              onClick={() => setFontSize((prev) => Math.min(MAX_FONT_SIZE, prev + 1))}
              style={{
                width: 26,
                height: 26,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'transparent',
                border: 'none',
                borderRadius: 5,
                color: 'var(--text-primary)',
                opacity: fontSize >= MAX_FONT_SIZE ? 0.4 : 1
              }}
            >
              <Plus size={13} />
            </button>
          </div>

          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 10,
              fontSize: 12,
              color: 'var(--text-secondary)',
              fontVariantNumeric: 'tabular-nums',
              padding: '0 4px'
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <Clock size={13} style={{ color: 'var(--accent-teal)' }} />
              {formatReaderTime(scopeStats.readingMinutes)}
            </span>
            <span style={{ color: 'var(--border-strong)' }}>·</span>
            <span>{scrollProgress} % gelesen</span>
          </div>

          <button type="button" className="btn" onClick={onClose} style={{ height: 32 }}>
            <X size={15} /> Schließen
          </button>
        </div>

        {/* Reading progress hairline */}
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            height: 2,
            background: 'transparent'
          }}
        >
          <div
            style={{
              height: '100%',
              width: `${scrollProgress}%`,
              background: 'var(--accent)',
              transition: 'width 0.12s linear'
            }}
          />
        </div>
      </header>

      {/* Scrollable Book Content */}
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '32px 20px 80px'
        }}
      >
        <article
          style={{
            maxWidth: 680,
            margin: '0 auto',
            background: 'var(--bg-paper)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 12,
            boxShadow: 'var(--shadow-paper)',
            padding: 'clamp(32px, 5vw, 60px) clamp(24px, 5vw, 64px)',
            fontFamily: 'var(--font-serif)',
            fontSize: `${fontSize}px`,
            lineHeight: 1.85,
            color: 'var(--text-primary)'
          }}
        >
          {selectedChapterId === 'all' && (
            <div
              style={{
                textAlign: 'center',
                paddingBottom: 36,
                marginBottom: 40,
                borderBottom: '1px solid var(--border-subtle)'
              }}
            >
              <h1
                style={{
                  margin: '0 0 8px',
                  fontSize: '1.75em',
                  lineHeight: 1.25,
                  fontWeight: 700,
                  color: 'var(--text-primary)'
                }}
              >
                {project.title}
              </h1>
              {project.subtitle && (
                <p
                  style={{
                    margin: '0 0 14px',
                    fontSize: '1.05em',
                    fontStyle: 'italic',
                    color: 'var(--text-secondary)'
                  }}
                >
                  {project.subtitle}
                </p>
              )}
              {project.author && (
                <p
                  style={{
                    margin: 0,
                    fontFamily: 'var(--font-ui)',
                    fontSize: 13,
                    letterSpacing: '0.06em',
                    textTransform: 'uppercase',
                    color: 'var(--text-muted)'
                  }}
                >
                  {project.author}
                </p>
              )}
              <p
                style={{
                  margin: '18px 0 0',
                  fontFamily: 'var(--font-ui)',
                  fontSize: 12,
                  color: 'var(--text-muted)',
                  fontVariantNumeric: 'tabular-nums'
                }}
              >
                {scopeStats.words.toLocaleString('de-DE')} Wörter · {scopeStats.sceneCount}{' '}
                {scopeStats.sceneCount === 1 ? 'Szene' : 'Szenen'} · Lesezeit ca.{' '}
                {formatReaderTime(scopeStats.readingMinutes)}
              </p>
            </div>
          )}

          {visibleChapters.length === 0 ? (
            <p
              style={{
                textAlign: 'center',
                fontFamily: 'var(--font-ui)',
                fontSize: 14,
                color: 'var(--text-muted)',
                margin: '40px 0'
              }}
            >
              Noch keine Kapitel im Manuskript vorhanden.
            </p>
          ) : (
            visibleChapters.map((chapter, chIndex) => (
              <section
                key={chapter.id}
                style={{
                  marginTop: chIndex > 0 ? 52 : 0,
                  paddingTop: chIndex > 0 ? 40 : 0,
                  borderTop: chIndex > 0 ? '1px solid var(--border-subtle)' : 'none'
                }}
              >
                <h2
                  style={{
                    margin: '0 0 28px',
                    fontSize: '1.35em',
                    fontWeight: 700,
                    lineHeight: 1.3,
                    textAlign: 'center',
                    color: 'var(--text-primary)'
                  }}
                >
                  {chapter.title}
                </h2>

                {chapter.scenes.length === 0 ? (
                  <p
                    style={{
                      textAlign: 'center',
                      fontFamily: 'var(--font-ui)',
                      fontSize: 13.5,
                      color: 'var(--text-muted)',
                      fontStyle: 'italic'
                    }}
                  >
                    Dieses Kapitel enthält noch keine Szenen.
                  </p>
                ) : (
                  chapter.scenes.map((scene, sIndex) => {
                    const rawText = sceneTextIndex[scene.id] ?? '';
                    const paragraphs = splitParagraphs(rawText);
                    const pov = scene.povEntityId ? entityMap.get(scene.povEntityId) : undefined;
                    const sceneWords = scene.wordCount > 0 ? scene.wordCount : countWords(rawText);

                    return (
                      <div key={scene.id} style={{ marginTop: sIndex > 0 ? 8 : 0 }}>
                        {sIndex > 0 && (
                          <div
                            aria-hidden="true"
                            style={{
                              textAlign: 'center',
                              margin: '32px 0 20px',
                              letterSpacing: '0.45em',
                              color: 'var(--text-muted)',
                              fontSize: '0.9em',
                              userSelect: 'none'
                            }}
                          >
                            * * *
                          </div>
                        )}

                        {/* Subtle per-scene header / edit pill */}
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 10,
                            marginBottom: 14,
                            padding: '5px 10px',
                            borderRadius: 8,
                            background: 'var(--bg-surface)',
                            border: '1px solid var(--border-subtle)',
                            fontFamily: 'var(--font-ui)',
                            fontSize: 12,
                            color: 'var(--text-secondary)',
                            flexWrap: 'wrap'
                          }}
                        >
                          <div
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 8,
                              minWidth: 0
                            }}
                          >
                            {pov && (
                              <span
                                title={`Perspektive: ${pov.name}`}
                                style={{
                                  width: 8,
                                  height: 8,
                                  borderRadius: '50%',
                                  background: pov.color || 'var(--accent)',
                                  flexShrink: 0
                                }}
                              />
                            )}
                            <span
                              style={{
                                fontWeight: 600,
                                color: 'var(--text-secondary)',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap'
                              }}
                            >
                              {scene.title}
                            </span>
                            {pov && (
                              <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                                · {pov.name}
                              </span>
                            )}
                            <span
                              style={{
                                fontSize: 11.5,
                                color: 'var(--text-muted)',
                                fontVariantNumeric: 'tabular-nums'
                              }}
                            >
                              · {sceneWords.toLocaleString('de-DE')} W.
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onEditScene(scene.id);
                            }}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 5,
                              padding: '3px 9px',
                              borderRadius: 6,
                              border: '1px solid var(--border)',
                              background: 'var(--bg-elevated)',
                              color: 'var(--text-primary)',
                              fontSize: 11.5,
                              fontWeight: 500,
                              whiteSpace: 'nowrap'
                            }}
                          >
                            <Pencil size={12} /> Szene bearbeiten
                          </button>
                        </div>

                        {paragraphs.length === 0 ? (
                          <p
                            style={{
                              margin: '0 0 1.1em',
                              fontFamily: 'var(--font-ui)',
                              fontSize: 13.5,
                              fontStyle: 'italic',
                              color: 'var(--text-muted)'
                            }}
                          >
                            (Noch kein Text in dieser Szene.)
                          </p>
                        ) : (
                          paragraphs.map((paragraph, pIdx) => (
                            <p
                              key={pIdx}
                              style={{
                                margin: '0 0 1.1em',
                                whiteSpace: 'pre-line',
                                textAlign: 'left',
                                hyphens: 'auto'
                              }}
                            >
                              {paragraph}
                            </p>
                          ))
                        )}
                      </div>
                    );
                  })
                )}
              </section>
            ))
          )}
        </article>
      </div>
    </div>,
    document.body
  );
}
