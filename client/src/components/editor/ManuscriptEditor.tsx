import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import TextAlign from '@tiptap/extension-text-align';
import Placeholder from '@tiptap/extension-placeholder';
import { X } from 'lucide-react';
import {
  analyzeStyle,
  createId,
  type StyleAnalysisResult,
  type TipTapNode,
  type WorldEntity
} from '@kladde/shared';
import { useAppStore } from '../../store/useAppStore';
import { promptDialog } from '../../store/useDialogStore';
import { useProjectStore } from '../../store/useProjectStore';
import { EditorToolbar } from './EditorToolbar';
import { KlemmbrettPanel } from './KlemmbrettPanel';
import { EntityHoverCard } from './EntityHoverCard';
import { CommentMark } from './extensions/commentMark';
import { SmartQuotesExtension, type SmartQuoteStyle } from './extensions/smartQuotes';
import { StyleDecorationsExtension, styleDecorationsKey } from './extensions/styleDecorations';
import { EntityDecorationsExtension, entityDecorationsKey } from './extensions/entityDecorations';
import { extractDocumentTextWithMap, mapPlainRangeToPm } from './extensions/pmTextMap';

function extractSelectedSingleWord(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/^[„“"«»'’.,;:!?()[\]{}–—…\-]+|[„“"«»'’.,;:!?()[\]{}–—…\-]+$/g, '')
    .trim();
  if (!cleaned || cleaned.length > 48 || /\s/.test(cleaned) || !/\p{L}/u.test(cleaned)) {
    return '';
  }
  return cleaned;
}

interface ManuscriptEditorProps {
  showNavigator: boolean;
  showInspector: boolean;
  showReferencePane: boolean;
  onToggleNavigator: () => void;
  onToggleInspector: () => void;
  onToggleReferencePane: () => void;
  onAnalysisChange: (result: StyleAnalysisResult) => void;
  jumpTarget: { from: number; to: number; seq: number } | null;
  onRegisterReplacer: (fn: (offset: number, length: number, replacement: string) => void) => void;
  onSelectionWordChange?: (word: string) => void;
  onRegisterSelectionReplacer?: (fn: (word: string) => boolean) => void;
}

export function ManuscriptEditor({
  showNavigator,
  showInspector,
  showReferencePane,
  onToggleNavigator,
  onToggleInspector,
  onToggleReferencePane,
  onAnalysisChange,
  jumpTarget,
  onRegisterReplacer,
  onSelectionWordChange,
  onRegisterSelectionReplacer
}: ManuscriptEditorProps) {
  const { settings, pushToast } = useAppStore();
  const {
    project,
    activeSceneId,
    activeScene,
    sceneContentVersion,
    database,
    updateSceneDraft,
    updateSceneMeta,
    splitActiveSceneAtBlock,
    openEntity,
    setReadabilityFlesch,
    clearJumpToMatch
  } = useProjectStore();

  const [showFindBar, setShowFindBar] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [replaceQuery, setReplaceQuery] = useState('');
  const [typewriterMode, setTypewriterMode] = useState(false);
  const [smartQuotesEnabled, setSmartQuotesEnabled] = useState((project?.language ?? 'de') === 'de');
  const [smartQuoteStyle, setSmartQuoteStyle] = useState<SmartQuoteStyle>('german');
  const [hoverInfo, setHoverInfo] = useState<{ entity: WorldEntity; x: number; y: number } | null>(null);
  const hoverCloseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loadedSceneIdRef = useRef<string | null>(null);
  const lastSmartQuotesProjectIdRef = useRef<string | null>(project?.id ?? null);
  const analysisTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastHandledJumpSeqRef = useRef<number | null>(null);
  const runAnalysisRef = useRef<(activeRange?: { from: number; to: number } | null) => void>(() => {});
  const editorScrollRef = useRef<HTMLDivElement | null>(null);
  const typewriterModeRef = useRef(false);
  const isPointerDownRef = useRef(false);
  const typewriterRafRef = useRef<number | null>(null);
  const scheduleTypewriterScrollRef = useRef<(behavior?: ScrollBehavior) => void>(() => {});
  const onSelectionWordChangeRef = useRef<((word: string) => void) | undefined>(onSelectionWordChange);
  const lastSelectedWordRef = useRef('');
  const projectLanguage = project?.language ?? 'de';

  onSelectionWordChangeRef.current = onSelectionWordChange;

  const chapterMeta = project?.chapters.find((c) => c.scenes.some((s) => s.id === activeSceneId));
  const sceneMeta = chapterMeta?.scenes.find((s) => s.id === activeSceneId);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] }
      }),
      Underline,
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Placeholder.configure({ placeholder: 'Beginne hier mit deinem Text …' }),
      CommentMark,
      SmartQuotesExtension.configure({
        enabled: projectLanguage === 'de',
        style: 'german'
      }),
      StyleDecorationsExtension,
      EntityDecorationsExtension
    ],
    editorProps: {
      attributes: {
        spellcheck: 'true',
        lang: project?.language === 'en' ? 'en' : 'de'
      }
    },
    content: activeScene?.content ?? { type: 'doc', content: [{ type: 'paragraph' }] },
    onUpdate: ({ editor: ed }) => {
      const json = ed.getJSON() as TipTapNode;
      const { text } = extractDocumentTextWithMap(ed.state.doc);
      updateSceneDraft({ content: json, plainText: text });
      scheduleTypewriterScrollRef.current('smooth');
    },
    onSelectionUpdate: ({ editor: ed }) => {
      const { from, to } = ed.state.selection;
      const word =
        from < to && to - from <= 80
          ? extractSelectedSingleWord(ed.state.doc.textBetween(from, to, ' '))
          : '';
      if (lastSelectedWordRef.current !== word) {
        lastSelectedWordRef.current = word;
        onSelectionWordChangeRef.current?.(word);
      }
      scheduleTypewriterScrollRef.current('smooth');
    }
  });

  // Reset smart quotes default when switching projects
  useEffect(() => {
    if (!project) return;
    if (lastSmartQuotesProjectIdRef.current !== project.id) {
      lastSmartQuotesProjectIdRef.current = project.id;
      setSmartQuotesEnabled(project.language === 'de');
    }
  }, [project?.id, project?.language]);

  // Sync smart quotes settings into extension storage without recreating editor
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const storage = editor.storage.smartQuotes as { enabled: boolean; style: SmartQuoteStyle } | undefined;
    if (storage) {
      storage.enabled = smartQuotesEnabled;
      storage.style = smartQuoteStyle;
    }
  }, [editor, smartQuotesEnabled, smartQuoteStyle]);

  // Typewriter scrolling (Schreibmaschinen-Modus)
  const scheduleTypewriterScroll = useCallback(
    (behavior: ScrollBehavior = 'smooth') => {
      if (!typewriterModeRef.current || isPointerDownRef.current) return;
      if (!editor || editor.isDestroyed || !editor.isFocused) return;
      if (typewriterRafRef.current !== null) {
        cancelAnimationFrame(typewriterRafRef.current);
      }
      typewriterRafRef.current = requestAnimationFrame(() => {
        typewriterRafRef.current = null;
        if (!typewriterModeRef.current || isPointerDownRef.current) return;
        const container = editorScrollRef.current;
        if (!container || editor.isDestroyed || !editor.isFocused) return;

        let coords: { top: number; bottom: number };
        try {
          coords = editor.view.coordsAtPos(editor.state.selection.head);
        } catch {
          return;
        }

        const containerRect = container.getBoundingClientRect();
        const cursorCenterY = (coords.top + coords.bottom) / 2;
        const containerCenterY = containerRect.top + containerRect.height / 2;
        const delta = cursorCenterY - containerCenterY;
        if (Math.abs(delta) < 24) return;

        const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
        const targetTop = Math.max(0, Math.min(maxScroll, container.scrollTop + delta));
        container.scrollTo({ top: targetTop, behavior });
      });
    },
    [editor]
  );

  useEffect(() => {
    typewriterModeRef.current = typewriterMode;
    scheduleTypewriterScrollRef.current = scheduleTypewriterScroll;
    if (typewriterMode) {
      scheduleTypewriterScroll('smooth');
    }
  }, [typewriterMode, scheduleTypewriterScroll]);

  useEffect(() => {
    const handlePointerUp = () => {
      isPointerDownRef.current = false;
    };
    window.addEventListener('mouseup', handlePointerUp);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('mouseup', handlePointerUp);
      window.removeEventListener('pointerup', handlePointerUp);
      if (typewriterRafRef.current !== null) {
        cancelAnimationFrame(typewriterRafRef.current);
        typewriterRafRef.current = null;
      }
    };
  }, []);

  // Load new scene content when switching scenes or after an external replace (e.g. merge)
  useEffect(() => {
    if (!editor || !activeScene) return;
    const loadKey = `${activeScene.id}:${sceneContentVersion}`;
    if (loadedSceneIdRef.current !== loadKey) {
      loadedSceneIdRef.current = loadKey;
      lastHandledJumpSeqRef.current = null;
      lastSelectedWordRef.current = '';
      onSelectionWordChangeRef.current?.('');
      editor.commands.setContent(activeScene.content ?? { type: 'doc', content: [{ type: 'paragraph' }] }, false);
    }
  }, [editor, activeScene, sceneContentVersion]);

  // Run style analysis & update ProseMirror decorations (debounced)
  const runAnalysisAndDecorate = useCallback(
    (activeRange?: { from: number; to: number } | null) => {
      if (!editor) return;
      const { text } = extractDocumentTextWithMap(editor.state.doc);
      const result = analyzeStyle(text, projectLanguage, settings.styleConfig);
      onAnalysisChange(result);
      setReadabilityFlesch(result.readability.fleschScore);

      const tr = editor.state.tr
        .setMeta('addToHistory', false)
        .setMeta(styleDecorationsKey, { matches: result.matches, activeRange })
        .setMeta(entityDecorationsKey, database.entities);
      editor.view.dispatch(tr);
    },
    [editor, projectLanguage, settings.styleConfig, database.entities, onAnalysisChange, setReadabilityFlesch]
  );

  useEffect(() => {
    runAnalysisRef.current = runAnalysisAndDecorate;
  }, [runAnalysisAndDecorate]);

  useEffect(() => {
    if (!editor || !activeScene) return;
    if (analysisTimerRef.current) clearTimeout(analysisTimerRef.current);
    analysisTimerRef.current = setTimeout(() => {
      runAnalysisAndDecorate(null);
    }, 220);
    return () => {
      if (analysisTimerRef.current) clearTimeout(analysisTimerRef.current);
    };
  }, [editor, activeScene?.id, activeScene?.plainText, settings.styleConfig, database.entities, runAnalysisAndDecorate]);

  // Jump to match from style panel (execute each jump request at most once)
  useEffect(() => {
    if (!editor || !jumpTarget || lastHandledJumpSeqRef.current === jumpTarget.seq) return;
    lastHandledJumpSeqRef.current = jumpTarget.seq;
    clearJumpToMatch();

    const { spans } = extractDocumentTextWithMap(editor.state.doc);
    const mapped = mapPlainRangeToPm(spans, jumpTarget.from, jumpTarget.to, editor.state.doc.content.size);
    if (!mapped) return;

    editor.chain().focus().setTextSelection({ from: mapped.from, to: mapped.to }).scrollIntoView().run();
    runAnalysisRef.current({ from: jumpTarget.from, to: jumpTarget.to });
  }, [editor, jumpTarget, clearJumpToMatch]);

  // Register plain-text replacement callback (for LanguageTool suggestions)
  useEffect(() => {
    onRegisterReplacer((offset, length, replacement) => {
      if (!editor) return;
      const { spans } = extractDocumentTextWithMap(editor.state.doc);
      const mapped = mapPlainRangeToPm(spans, offset, offset + length, editor.state.doc.content.size);
      if (!mapped) return;
      editor.chain().focus().insertContentAt({ from: mapped.from, to: mapped.to }, replacement).run();
    });
  }, [editor, onRegisterReplacer]);

  // Register active single-word selection replacement callback (for offline thesaurus)
  useEffect(() => {
    if (!onRegisterSelectionReplacer) return;
    onRegisterSelectionReplacer((replacement) => {
      if (!editor || editor.isDestroyed) return false;
      const { from, to } = editor.state.selection;
      if (from >= to || to - from > 80) return false;
      const raw = editor.state.doc.textBetween(from, to, ' ');
      if (raw.length !== to - from || !extractSelectedSingleWord(raw)) return false;

      const leadLen = raw.match(/^[„“"«»'’.,;:!?()[\]{}–—…\-\s]*/)?.[0].length ?? 0;
      const trailLen = raw.match(/[„“"«»'’.,;:!?()[\]{}–—…\-\s]*$/)?.[0].length ?? 0;
      const insertFrom = from + leadLen;
      const insertTo = to - trailLen;
      if (insertFrom >= insertTo) return false;

      editor.chain().focus().insertContentAt({ from: insertFrom, to: insertTo }, replacement).run();
      return true;
    });
  }, [editor, onRegisterSelectionReplacer]);

  // Keyboard shortcut Ctrl+F for scene find/replace
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setShowFindBar(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Entity hover listener via event delegation inside editor container
  const handleEditorMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = (e.target as HTMLElement | null)?.closest('.entity-mention') as HTMLElement | null;
    if (target) {
      const entityId = target.getAttribute('data-entity-id');
      const entity = database.entities.find((ent) => ent.id === entityId);
      if (entity) {
        if (hoverCloseTimer.current) {
          clearTimeout(hoverCloseTimer.current);
          hoverCloseTimer.current = null;
        }
        const rect = target.getBoundingClientRect();
        setHoverInfo({ entity, x: rect.left, y: rect.bottom });
        return;
      }
    }
    if (hoverInfo && !hoverCloseTimer.current) {
      hoverCloseTimer.current = setTimeout(() => {
        setHoverInfo(null);
        hoverCloseTimer.current = null;
      }, 220);
    }
  };

  const handleAddComment = async () => {
    if (!editor || !activeScene) return;
    const { from, to } = editor.state.selection;
    const quote = from < to ? editor.state.doc.textBetween(from, to, ' ') : '';
    const text = await promptDialog(
      quote ? `Kommentar zu „${quote.slice(0, 60)}“:` : 'Kommentar zur Szene:',
      '',
      { title: 'Kommentar hinzufügen', confirmLabel: 'Speichern' }
    );
    if (!text?.trim()) return;
    const id = createId('cmt');
    if (from < to) {
      editor.chain().focus().setMark('comment', { commentId: id }).run();
    }
    updateSceneDraft({
      comments: [
        ...activeScene.comments,
        {
          id,
          text: text.trim(),
          author: project?.author || 'Autor',
          resolved: false,
          quote: quote ? quote.slice(0, 120) : undefined,
          createdAt: new Date().toISOString()
        }
      ]
    });
    pushToast('Kommentar hinzugefügt.', 'success');
  };

  const handleSplitScene = () => {
    if (!editor || !activeScene) return;
    const topLevelCount = editor.state.doc.childCount;
    if (topLevelCount < 2) {
      pushToast('Zum Teilen benötigt die Szene mindestens zwei Absätze.', 'info');
      return;
    }
    const { $from } = editor.state.selection;
    const blockIndex = $from.index(0);
    const isAtBlockStart =
      $from.depth >= 1 && $from.parentOffset === 0 && ($from.depth === 1 || $from.index(1) === 0);
    const splitAfterIndex = isAtBlockStart && blockIndex > 0 ? blockIndex - 1 : blockIndex;
    if (splitAfterIndex >= topLevelCount - 1) {
      pushToast(
        'Setze den Cursor vor den letzten Absatz oder an dessen Anfang, um die Szene hier zu teilen.',
        'info'
      );
      return;
    }
    void splitActiveSceneAtBlock(splitAfterIndex);
  };

  const handleFindNext = () => {
    if (!editor || !findQuery) return;
    const { text, spans } = extractDocumentTextWithMap(editor.state.doc);
    const lowerText = text.toLocaleLowerCase('de-DE');
    const lowerQ = findQuery.toLocaleLowerCase('de-DE');
    const idx = lowerText.indexOf(lowerQ);
    if (idx < 0) {
      pushToast(`„${findQuery}“ nicht gefunden.`, 'info');
      return;
    }
    const mapped = mapPlainRangeToPm(spans, idx, idx + findQuery.length, editor.state.doc.content.size);
    if (mapped) {
      editor.chain().focus().setTextSelection({ from: mapped.from, to: mapped.to }).scrollIntoView().run();
    }
  };

  const handleReplaceAll = () => {
    if (!editor || !findQuery) return;
    const { text, spans } = extractDocumentTextWithMap(editor.state.doc);
    const matches: { from: number; to: number }[] = [];
    const lowerText = text.toLocaleLowerCase('de-DE');
    const lowerQ = findQuery.toLocaleLowerCase('de-DE');
    let cursor = 0;
    while (cursor < lowerText.length) {
      const idx = lowerText.indexOf(lowerQ, cursor);
      if (idx < 0) break;
      matches.push({ from: idx, to: idx + findQuery.length });
      cursor = idx + findQuery.length;
    }
    if (matches.length === 0) {
      pushToast(`Keine Treffer für „${findQuery}“.`, 'info');
      return;
    }
    let tr = editor.state.tr;
    for (let i = matches.length - 1; i >= 0; i--) {
      const mapped = mapPlainRangeToPm(spans, matches[i].from, matches[i].to, editor.state.doc.content.size);
      if (mapped) {
        tr = tr.insertText(replaceQuery, mapped.from, mapped.to);
      }
    }
    editor.view.dispatch(tr);
    pushToast(`${matches.length} Ersetzung(en) vorgenommen.`, 'success');
  };

  const fontCss =
    settings.fontFamily === 'serif'
      ? 'var(--font-serif)'
      : settings.fontFamily === 'mono'
        ? 'var(--font-mono)'
        : 'var(--font-sans)';

  const estimatedPageCount = useMemo(() => {
    const chars = activeScene?.plainText.length ?? 0;
    return Math.max(0, Math.floor(chars / settings.normseiteCharsPerPage));
  }, [activeScene?.plainText.length, settings.normseiteCharsPerPage]);

  if (!project || !activeScene || !sceneMeta) {
    return (
      <div className="editor-column" style={{ alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
        Keine Szene ausgewählt. Lege im Navigator links eine neue Szene an.
      </div>
    );
  }

  const isPaper = settings.editorLayoutMode === 'paper';
  const modeClass = isPaper
    ? `editor-mode-paper format-${settings.paperFormat}`
    : 'editor-mode-flow';

  return (
    <div className={`editor-column ${modeClass}`}>
      <EditorToolbar
        editor={editor}
        showNavigator={showNavigator}
        showInspector={showInspector}
        showReferencePane={showReferencePane}
        showFindBar={showFindBar}
        typewriterMode={typewriterMode}
        smartQuotesEnabled={smartQuotesEnabled}
        smartQuoteStyle={smartQuoteStyle}
        onToggleNavigator={onToggleNavigator}
        onToggleInspector={onToggleInspector}
        onToggleReferencePane={onToggleReferencePane}
        onToggleFindBar={() => setShowFindBar((v) => !v)}
        onToggleTypewriter={() => setTypewriterMode((v) => !v)}
        onToggleSmartQuotes={() => setSmartQuotesEnabled((v) => !v)}
        onChangeSmartQuoteStyle={(style) => {
          setSmartQuoteStyle(style);
          setSmartQuotesEnabled(true);
        }}
        onAddComment={handleAddComment}
        onSplitScene={handleSplitScene}
      />

      {showFindBar && (
        <div className="find-bar">
          <input
            autoFocus
            className="input"
            style={{ width: 180, padding: '4px 8px' }}
            placeholder="Suchen …"
            value={findQuery}
            onChange={(e) => setFindQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleFindNext()}
          />
          <input
            className="input"
            style={{ width: 180, padding: '4px 8px' }}
            placeholder="Ersetzen durch …"
            value={replaceQuery}
            onChange={(e) => setReplaceQuery(e.target.value)}
          />
          <button className="btn btn-sm" onClick={handleFindNext}>
            Finden
          </button>
          <button className="btn btn-sm" onClick={handleReplaceAll}>
            Alle ersetzen
          </button>
          <div style={{ flex: 1 }} />
          <button className="icon-btn" style={{ height: 24, minWidth: 24 }} onClick={() => setShowFindBar(false)}>
            <X size={14} />
          </button>
        </div>
      )}

      <div
        ref={editorScrollRef}
        className="editor-scroll"
        onMouseMove={handleEditorMouseMove}
        onMouseDown={() => {
          isPointerDownRef.current = true;
        }}
      >
        <div
          className="editor-stage"
          style={typewriterMode ? { paddingBottom: '45vh' } : undefined}
        >
          <div
            className="editor-sheet"
            style={{
              fontFamily: isPaper && settings.paperFormat === 'normseite' ? 'var(--font-mono)' : fontCss,
              fontSize: `${settings.fontSize}px`,
              lineHeight: settings.lineHeight
            }}
          >
            {isPaper && settings.showPageBreakMarkers && estimatedPageCount > 0 && (
              <div className="paper-page-markers">
                {Array.from({ length: Math.min(12, estimatedPageCount) }).map((_, i) => (
                  <div
                    key={i}
                    className="paper-page-marker"
                    style={{ top: `${(i + 1) * 920}px` }}
                  >
                    <span>Normseite {i + 2}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="scene-header-inline">
              <div className="scene-chapter-kicker">{chapterMeta?.title}</div>
              <input
                className="scene-title-input"
                value={sceneMeta.title}
                onChange={(e) => updateSceneMeta(sceneMeta.id, { title: e.target.value })}
                placeholder="Szenentitel …"
              />
            </div>

            <EditorContent editor={editor} />
          </div>

          {isPaper && <KlemmbrettPanel mode="beside" />}
        </div>
      </div>

      {hoverInfo && project && (
        <EntityHoverCard
          entity={hoverInfo.entity}
          projectId={project.id}
          x={hoverInfo.x}
          y={hoverInfo.y}
          onMouseEnter={() => {
            if (hoverCloseTimer.current) {
              clearTimeout(hoverCloseTimer.current);
              hoverCloseTimer.current = null;
            }
          }}
          onMouseLeave={() => setHoverInfo(null)}
          onOpen={() => {
            const id = hoverInfo.entity.id;
            setHoverInfo(null);
            openEntity(id);
          }}
        />
      )}
    </div>
  );
}
