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
import { useProjectStore } from '../../store/useProjectStore';
import { EditorToolbar } from './EditorToolbar';
import { KlemmbrettPanel } from './KlemmbrettPanel';
import { EntityHoverCard } from './EntityHoverCard';
import { CommentMark } from './extensions/commentMark';
import { StyleDecorationsExtension, styleDecorationsKey } from './extensions/styleDecorations';
import { EntityDecorationsExtension, entityDecorationsKey } from './extensions/entityDecorations';
import { extractDocumentTextWithMap, mapPlainRangeToPm } from './extensions/pmTextMap';

interface ManuscriptEditorProps {
  showNavigator: boolean;
  showInspector: boolean;
  onToggleNavigator: () => void;
  onToggleInspector: () => void;
  onAnalysisChange: (result: StyleAnalysisResult) => void;
  jumpTarget: { from: number; to: number; seq: number } | null;
  onRegisterReplacer: (fn: (offset: number, length: number, replacement: string) => void) => void;
}

export function ManuscriptEditor({
  showNavigator,
  showInspector,
  onToggleNavigator,
  onToggleInspector,
  onAnalysisChange,
  jumpTarget,
  onRegisterReplacer
}: ManuscriptEditorProps) {
  const { settings, pushToast } = useAppStore();
  const {
    project,
    activeSceneId,
    activeScene,
    database,
    updateSceneDraft,
    updateSceneMeta,
    openEntity,
    setReadabilityFlesch,
    clearJumpToMatch
  } = useProjectStore();

  const [showFindBar, setShowFindBar] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [replaceQuery, setReplaceQuery] = useState('');
  const [hoverInfo, setHoverInfo] = useState<{ entity: WorldEntity; x: number; y: number } | null>(null);
  const hoverCloseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loadedSceneIdRef = useRef<string | null>(null);
  const analysisTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastHandledJumpSeqRef = useRef<number | null>(null);
  const runAnalysisRef = useRef<(activeRange?: { from: number; to: number } | null) => void>(() => {});
  const projectLanguage = project?.language ?? 'de';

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
    }
  });

  // Load new scene content when switching scenes
  useEffect(() => {
    if (!editor || !activeScene) return;
    if (loadedSceneIdRef.current !== activeScene.id) {
      loadedSceneIdRef.current = activeScene.id;
      lastHandledJumpSeqRef.current = null;
      editor.commands.setContent(activeScene.content ?? { type: 'doc', content: [{ type: 'paragraph' }] }, false);
    }
  }, [editor, activeScene]);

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

  const handleAddComment = () => {
    if (!editor || !activeScene) return;
    const { from, to } = editor.state.selection;
    const quote = from < to ? editor.state.doc.textBetween(from, to, ' ') : '';
    const text = window.prompt(quote ? `Kommentar zu „${quote.slice(0, 60)}“:` : 'Kommentar zur Szene:');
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
        showFindBar={showFindBar}
        onToggleNavigator={onToggleNavigator}
        onToggleInspector={onToggleInspector}
        onToggleFindBar={() => setShowFindBar((v) => !v)}
        onAddComment={handleAddComment}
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

      <div className="editor-scroll" onMouseMove={handleEditorMouseMove}>
        <div className="editor-stage">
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
