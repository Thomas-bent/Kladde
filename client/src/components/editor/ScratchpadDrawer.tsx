import { useEffect, useMemo, useRef } from 'react';
import { Clock, Copy, NotebookPen, X } from 'lucide-react';
import { countChars, countWords } from '@kladde/shared';
import { useProjectStore } from '../../store/useProjectStore';
import { useAppStore } from '../../store/useAppStore';

const MAX_SCRATCHPAD_CHARS = 200000;

interface ScratchpadDrawerProps {
  onClose: () => void;
}

function formatTimestamp(date: Date): string {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `\n--- ${dd}.${mm}.${yyyy} ${hh}:${min} ---\n`;
}

export function ScratchpadDrawer({ onClose }: ScratchpadDrawerProps) {
  const project = useProjectStore((s) => s.project);
  const saveStatus = useProjectStore((s) => s.saveStatus);
  const updateProjectMeta = useProjectStore((s) => s.updateProjectMeta);
  const pushToast = useAppStore((s) => s.pushToast);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const text = project?.scratchpad ?? '';
  const wordCount = useMemo(() => countWords(text), [text]);
  const charCount = useMemo(() => countChars(text), [text]);
  const nearLimit = charCount >= MAX_SCRATCHPAD_CHARS - 10000;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  if (!project) return null;

  const handleChange = (value: string) => {
    updateProjectMeta({ scratchpad: value.slice(0, MAX_SCRATCHPAD_CHARS) });
  };

  const handleInsertTimestamp = () => {
    const stamp = formatTimestamp(new Date());
    const el = textareaRef.current;
    const start = el ? el.selectionStart : text.length;
    const end = el ? el.selectionEnd : text.length;
    const nextRaw = `${text.slice(0, start)}${stamp}${text.slice(end)}`;
    if (nextRaw.length > MAX_SCRATCHPAD_CHARS) {
      pushToast('Maximale Länge des Projekt-Notizbuchs erreicht.', 'error');
      return;
    }
    updateProjectMeta({ scratchpad: nextRaw });
    const caret = start + stamp.length;
    requestAnimationFrame(() => {
      const target = textareaRef.current;
      if (!target) return;
      target.focus();
      target.setSelectionRange(caret, caret);
    });
  };

  const handleCopy = async () => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      pushToast('Notizbuch in die Zwischenablage kopiert.', 'success');
    } catch {
      const el = textareaRef.current;
      if (el) {
        const prevStart = el.selectionStart;
        const prevEnd = el.selectionEnd;
        try {
          el.focus();
          el.select();
          const ok = document.execCommand('copy');
          el.setSelectionRange(prevStart, prevEnd);
          if (ok) {
            pushToast('Notizbuch in die Zwischenablage kopiert.', 'success');
            return;
          }
        } catch {
          // fall through to error toast
        }
      }
      pushToast('Kopieren in die Zwischenablage fehlgeschlagen.', 'error');
    }
  };

  const saveLabel =
    saveStatus === 'saving'
      ? 'Speichert …'
      : saveStatus === 'dirty'
        ? 'Ungespeichert'
        : saveStatus === 'error'
          ? 'Speicherfehler'
          : 'Gespeichert';

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="scratchpad-drawer-title"
      style={{ justifyContent: 'flex-end', alignItems: 'stretch', padding: 0 }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{
          width: 'min(520px, 94vw)',
          height: '100%',
          background: 'var(--bg-elevated)',
          borderLeft: '1px solid var(--border)',
          boxShadow: 'var(--shadow-lg)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden'
        }}
      >
        <div className="modal-header" style={{ gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
            <NotebookPen size={18} style={{ color: 'var(--accent)', flexShrink: 0 }} />
            <h2 id="scratchpad-drawer-title" style={{ whiteSpace: 'nowrap' }}>
              Projekt-Notizbuch
            </h2>
            <span
              className="badge"
              style={{
                fontVariantNumeric: 'tabular-nums',
                whiteSpace: 'nowrap',
                color: nearLimit ? 'var(--danger)' : undefined
              }}
              title={`Maximal ${MAX_SCRATCHPAD_CHARS.toLocaleString('de-DE')} Zeichen`}
            >
              {wordCount.toLocaleString('de-DE')} {wordCount === 1 ? 'Wort' : 'Wörter'} ·{' '}
              {charCount.toLocaleString('de-DE')} Zeichen
            </span>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Schließen"
            title="Schließen (Esc)"
            onClick={onClose}
          >
            <X size={16} />
          </button>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            padding: '8px 16px',
            borderBottom: '1px solid var(--border-subtle)',
            background: 'var(--bg-surface)',
            flexWrap: 'wrap'
          }}
        >
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Ideen, gestrichene Passagen, Zitate &amp; Erinnerungen für „{project.title}“
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button
              type="button"
              className="btn btn-sm"
              title="Aktuelles Datum und Uhrzeit einfügen"
              onClick={handleInsertTimestamp}
            >
              <Clock size={12} />
              Zeitstempel einfügen
            </button>
            <button
              type="button"
              className="btn btn-sm"
              disabled={!text}
              title="Gesamten Inhalt kopieren"
              onClick={() => void handleCopy()}
            >
              <Copy size={12} />
              In Zwischenablage kopieren
            </button>
          </div>
        </div>

        <div style={{ flex: 1, minHeight: 0, padding: 16, display: 'flex', flexDirection: 'column' }}>
          <textarea
            ref={textareaRef}
            autoFocus
            className="textarea"
            maxLength={MAX_SCRATCHPAD_CHARS}
            value={text}
            onChange={(e) => handleChange(e.target.value)}
            placeholder="Lose Ideen, Zitate, verworfene Sätze oder offene Fragen zum gesamten Buch …"
            style={{
              flex: 1,
              minHeight: 0,
              resize: 'none',
              lineHeight: 1.6,
              fontSize: 13.5,
              padding: '12px 14px',
              background: 'var(--bg-paper)',
              borderColor: 'var(--border)'
            }}
          />
        </div>

        <div
          className="modal-footer"
          style={{ justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}
        >
          <span
            style={{
              color:
                saveStatus === 'error'
                  ? 'var(--danger)'
                  : saveStatus === 'saved'
                    ? 'var(--success)'
                    : 'var(--text-muted)'
            }}
          >
            Auto-Speicherung: {saveLabel} · Kürzel: Strg+Umschalt+N
          </span>
          <button type="button" className="btn btn-sm" onClick={onClose}>
            Schließen
          </button>
        </div>
      </div>
    </div>
  );
}
