import { useCallback, useRef, useState } from 'react';
import { Minimize2 } from 'lucide-react';
import type { StyleAnalysisResult } from '@kladde/shared';
import { useAppStore } from '../../store/useAppStore';
import { useProjectStore } from '../../store/useProjectStore';
import { ManuscriptNavigator } from './ManuscriptNavigator';
import { ManuscriptEditor } from './ManuscriptEditor';
import { ReferenceSplitPane } from './ReferenceSplitPane';
import { StyleAnalysisPanel } from './StyleAnalysisPanel';
import { SceneMetaPanel } from './SceneMetaPanel';
import { KlemmbrettPanel } from './KlemmbrettPanel';
import { ThesaurusPanel } from './ThesaurusPanel';
import { SceneRevisionsPanel } from './SceneRevisionsPanel';

type InspectorTab = 'style' | 'meta' | 'notes' | 'thesaurus' | 'revisions';

const EMPTY_ANALYSIS: StyleAnalysisResult = {
  matches: [],
  counts: {
    filler: 0,
    repetition: 0,
    passive: 0,
    longSentence: 0,
    adjective: 0,
    nominal: 0,
    cliche: 0,
    dialogue: 0
  },
  readability: {
    fleschScore: 0,
    fleschLabel: 'Noch kein Text',
    wstfScore: 0,
    avgSentenceLength: 0,
    avgSyllablesPerWord: 0,
    wordCount: 0,
    sentenceCount: 0,
    dialoguePercent: 0,
    sentenceLengthBuckets: { short: 0, medium: 0, long: 0, veryLong: 0 }
  }
};

export function WritingWorkspace() {
  const { settings, focusMode, setFocusMode } = useAppStore();
  const { jumpToMatch, requestJumpToMatch } = useProjectStore();
  const [showNavigator, setShowNavigator] = useState(true);
  const [showInspector, setShowInspector] = useState(true);
  const [showReferencePane, setShowReferencePane] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('style');
  const [analysis, setAnalysis] = useState<StyleAnalysisResult>(EMPTY_ANALYSIS);
  const [selectedWord, setSelectedWord] = useState('');
  const replacerRef = useRef<((offset: number, length: number, replacement: string) => void) | null>(null);
  const selectionReplacerRef = useRef<((word: string) => boolean) | null>(null);

  const registerReplacer = useCallback(
    (fn: (offset: number, length: number, replacement: string) => void) => {
      replacerRef.current = fn;
    },
    []
  );

  const registerSelectionReplacer = useCallback((fn: (word: string) => boolean) => {
    selectionReplacerRef.current = fn;
  }, []);

  const isFlow = settings.editorLayoutMode === 'flow';

  return (
    <div className="workspace">
      {focusMode && (
        <button className="btn focus-exit-fab" onClick={() => setFocusMode(false)}>
          <Minimize2 size={14} /> Schreibfokus beenden
        </button>
      )}

      {showNavigator && <ManuscriptNavigator />}

      <ManuscriptEditor
        showNavigator={showNavigator}
        showInspector={showInspector}
        showReferencePane={showReferencePane && !focusMode}
        onToggleNavigator={() => setShowNavigator((v) => !v)}
        onToggleInspector={() => setShowInspector((v) => !v)}
        onToggleReferencePane={() => setShowReferencePane((v) => !v)}
        onAnalysisChange={setAnalysis}
        jumpTarget={jumpToMatch}
        onRegisterReplacer={registerReplacer}
        onSelectionWordChange={setSelectedWord}
        onRegisterSelectionReplacer={registerSelectionReplacer}
      />

      {showReferencePane && !focusMode && (
        <ReferenceSplitPane onClose={() => setShowReferencePane(false)} />
      )}

      {showInspector && (
        <aside className="inspector-pane">
          <div className="inspector-tabs">
            <button
              className={`inspector-tab ${inspectorTab === 'style' ? 'active' : ''}`}
              style={{ fontSize: 10, padding: '9px 2px', whiteSpace: 'nowrap' }}
              title="Stilanalyse"
              onClick={() => setInspectorTab('style')}
            >
              Stil
            </button>
            <button
              className={`inspector-tab ${inspectorTab === 'meta' ? 'active' : ''}`}
              style={{ fontSize: 10, padding: '9px 2px', whiteSpace: 'nowrap' }}
              title="Metadaten"
              onClick={() => setInspectorTab('meta')}
            >
              Meta
            </button>
            <button
              className={`inspector-tab ${inspectorTab === 'notes' ? 'active' : ''}`}
              style={{ fontSize: 10, padding: '9px 2px', whiteSpace: 'nowrap' }}
              title={isFlow ? 'Klemmbrett' : 'Kommentare'}
              onClick={() => setInspectorTab('notes')}
            >
              {isFlow ? 'Notizen' : 'Komm.'}
            </button>
            <button
              className={`inspector-tab ${inspectorTab === 'thesaurus' ? 'active' : ''}`}
              style={{ fontSize: 10, padding: '9px 2px', whiteSpace: 'nowrap' }}
              title="Wortschatz & Synonyme"
              onClick={() => setInspectorTab('thesaurus')}
            >
              Wortschatz
            </button>
            <button
              className={`inspector-tab ${inspectorTab === 'revisions' ? 'active' : ''}`}
              style={{ fontSize: 10, padding: '9px 2px', whiteSpace: 'nowrap' }}
              title="Szenenversionen & Diff"
              onClick={() => setInspectorTab('revisions')}
            >
              Versionen
            </button>
          </div>
          <div className="inspector-body">
            {inspectorTab === 'style' && (
              <StyleAnalysisPanel
                analysis={analysis}
                onJumpToRange={requestJumpToMatch}
                onApplyReplacement={(o, l, r) => replacerRef.current?.(o, l, r)}
              />
            )}
            {inspectorTab === 'meta' && <SceneMetaPanel />}
            {inspectorTab === 'notes' && <KlemmbrettPanel mode="sidebar" />}
            {inspectorTab === 'thesaurus' && (
              <ThesaurusPanel
                selectedWord={selectedWord}
                onReplaceSelection={(word) => selectionReplacerRef.current?.(word) ?? false}
              />
            )}
            {inspectorTab === 'revisions' && <SceneRevisionsPanel />}
          </div>
        </aside>
      )}
    </div>
  );
}
