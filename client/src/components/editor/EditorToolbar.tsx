import type { Editor } from '@tiptap/react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  Bold,
  FileText,
  Heading2,
  Heading3,
  Italic,
  List,
  ListOrdered,
  MessageSquarePlus,
  Minus,
  PanelLeft,
  PanelRight,
  Quote,
  Redo2,
  Search,
  Strikethrough,
  Underline,
  Undo2
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';

interface EditorToolbarProps {
  editor: Editor | null;
  showNavigator: boolean;
  showInspector: boolean;
  showFindBar: boolean;
  onToggleNavigator: () => void;
  onToggleInspector: () => void;
  onToggleFindBar: () => void;
  onAddComment: () => void;
}

export function EditorToolbar({
  editor,
  showNavigator,
  showInspector,
  showFindBar,
  onToggleNavigator,
  onToggleInspector,
  onToggleFindBar,
  onAddComment
}: EditorToolbarProps) {
  const { settings, updateSettings } = useAppStore();

  if (!editor) return null;

  const isPaper = settings.editorLayoutMode === 'paper';

  return (
    <div className="editor-toolbar">
      <button
        className={`icon-btn ${showNavigator ? 'active' : ''}`}
        title="Navigator ein-/ausblenden"
        onClick={onToggleNavigator}
      >
        <PanelLeft size={15} />
      </button>
      <div className="toolbar-sep" />

      <button
        className="icon-btn"
        title="Rückgängig (Strg+Z)"
        onClick={() => editor.chain().focus().undo().run()}
        disabled={!editor.can().undo()}
      >
        <Undo2 size={14} />
      </button>
      <button
        className="icon-btn"
        title="Wiederholen (Strg+Y)"
        onClick={() => editor.chain().focus().redo().run()}
        disabled={!editor.can().redo()}
      >
        <Redo2 size={14} />
      </button>
      <div className="toolbar-sep" />

      <button
        className={`icon-btn ${editor.isActive('heading', { level: 2 }) ? 'active' : ''}`}
        title="Zwischenüberschrift H2"
        onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
      >
        <Heading2 size={15} />
      </button>
      <button
        className={`icon-btn ${editor.isActive('heading', { level: 3 }) ? 'active' : ''}`}
        title="Unterüberschrift H3"
        onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
      >
        <Heading3 size={15} />
      </button>
      <div className="toolbar-sep" />

      <button
        className={`icon-btn ${editor.isActive('bold') ? 'active' : ''}`}
        title="Fett (Strg+B)"
        onClick={() => editor.chain().focus().toggleBold().run()}
      >
        <Bold size={14} />
      </button>
      <button
        className={`icon-btn ${editor.isActive('italic') ? 'active' : ''}`}
        title="Kursiv (Strg+I)"
        onClick={() => editor.chain().focus().toggleItalic().run()}
      >
        <Italic size={14} />
      </button>
      <button
        className={`icon-btn ${editor.isActive('underline') ? 'active' : ''}`}
        title="Unterstrichen (Strg+U)"
        onClick={() => editor.chain().focus().toggleUnderline().run()}
      >
        <Underline size={14} />
      </button>
      <button
        className={`icon-btn ${editor.isActive('strike') ? 'active' : ''}`}
        title="Durchgestrichen"
        onClick={() => editor.chain().focus().toggleStrike().run()}
      >
        <Strikethrough size={14} />
      </button>
      <div className="toolbar-sep" />

      <button
        className={`icon-btn ${editor.isActive('blockquote') ? 'active' : ''}`}
        title="Zitat"
        onClick={() => editor.chain().focus().toggleBlockquote().run()}
      >
        <Quote size={14} />
      </button>
      <button
        className={`icon-btn ${editor.isActive('bulletList') ? 'active' : ''}`}
        title="Aufzählung"
        onClick={() => editor.chain().focus().toggleBulletList().run()}
      >
        <List size={14} />
      </button>
      <button
        className={`icon-btn ${editor.isActive('orderedList') ? 'active' : ''}`}
        title="Nummerierte Liste"
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
      >
        <ListOrdered size={14} />
      </button>
      <button
        className="icon-btn"
        title="Szenentrenner (* * *) einfügen"
        onClick={() => editor.chain().focus().setHorizontalRule().run()}
      >
        <Minus size={14} />
      </button>
      <div className="toolbar-sep" />

      <button
        className={`icon-btn ${editor.isActive({ textAlign: 'left' }) ? 'active' : ''}`}
        title="Linksbündig"
        onClick={() => editor.chain().focus().setTextAlign('left').run()}
      >
        <AlignLeft size={14} />
      </button>
      <button
        className={`icon-btn ${editor.isActive({ textAlign: 'center' }) ? 'active' : ''}`}
        title="Zentriert"
        onClick={() => editor.chain().focus().setTextAlign('center').run()}
      >
        <AlignCenter size={14} />
      </button>
      <button
        className={`icon-btn ${editor.isActive({ textAlign: 'justify' }) ? 'active' : ''}`}
        title="Blocksatz"
        onClick={() => editor.chain().focus().setTextAlign('justify').run()}
      >
        <AlignJustify size={14} />
      </button>
      <div className="toolbar-sep" />

      <button className="icon-btn" title="Inline-Kommentar zur Auswahl hinzufügen" onClick={onAddComment}>
        <MessageSquarePlus size={14} />
      </button>
      <button
        className={`icon-btn ${showFindBar ? 'active' : ''}`}
        title="Suchen & Ersetzen in der Szene (Strg+F)"
        onClick={onToggleFindBar}
      >
        <Search size={14} />
      </button>

      <div style={{ flex: 1 }} />

      {isPaper && (
        <button
          className={`icon-btn ${settings.paperFormat === 'normseite' ? 'active' : ''}`}
          title="Zwischen Buchseite und Normseite 30×60 umschalten"
          onClick={() =>
            void updateSettings({
              paperFormat: settings.paperFormat === 'normseite' ? 'book' : 'normseite'
            })
          }
        >
          <FileText size={14} />
          <span style={{ fontSize: 11.5 }}>
            {settings.paperFormat === 'normseite' ? 'Normseite' : 'Buchseite'}
          </span>
        </button>
      )}
      <button
        className={`icon-btn ${showInspector ? 'active' : ''}`}
        title="Analyse & Metadaten ein-/ausblenden"
        onClick={onToggleInspector}
      >
        <PanelRight size={15} />
      </button>
    </div>
  );
}
