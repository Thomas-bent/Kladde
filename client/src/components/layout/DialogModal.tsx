import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useDialogStore } from '../../store/useDialogStore';

export function DialogModal() {
  const active = useDialogStore((state) => state.queue[0] ?? null);
  const resolveCurrent = useDialogStore((state) => state.resolveCurrent);
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);
  const confirmBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!active) return;
    if (active.kind === 'prompt') {
      setDraft(active.defaultValue);
    }
    const frame = window.requestAnimationFrame(() => {
      if (active.kind === 'prompt' && inputRef.current) {
        inputRef.current.focus();
        inputRef.current.select();
      } else if (confirmBtnRef.current) {
        confirmBtnRef.current.focus();
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [active?.id]);

  useEffect(() => {
    if (!active) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        resolveCurrent(active.kind === 'confirm' ? false : null);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [active, resolveCurrent]);

  if (!active) return null;

  const cancel = () => {
    resolveCurrent(active.kind === 'confirm' ? false : null);
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (active.kind === 'confirm') {
      resolveCurrent(true);
    } else {
      resolveCurrent(draft);
    }
  };

  return (
    <div className="modal-backdrop" style={{ zIndex: 180 }} onClick={cancel}>
      <form
        className="modal-panel"
        style={{ maxWidth: 440 }}
        role={active.kind === 'confirm' ? 'alertdialog' : 'dialog'}
        aria-modal="true"
        aria-label={active.title}
        onClick={(event) => event.stopPropagation()}
        onSubmit={handleSubmit}
      >
        <div className="modal-header">
          <h2>{active.title}</h2>
          <button
            type="button"
            className="icon-btn"
            aria-label="Schließen"
            onClick={cancel}
          >
            <X size={16} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ fontSize: 13.5, lineHeight: 1.5, whiteSpace: 'pre-line', color: 'var(--text-primary)' }}>
            {active.message}
          </div>
          {active.kind === 'prompt' && (
            <input
              ref={inputRef}
              type="text"
              className="input"
              placeholder={active.placeholder}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
            />
          )}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn" onClick={cancel}>
            {active.cancelLabel}
          </button>
          <button
            ref={confirmBtnRef}
            type="submit"
            className={`btn ${active.kind === 'confirm' && active.danger ? 'btn-danger' : 'btn-primary'}`}
          >
            {active.confirmLabel}
          </button>
        </div>
      </form>
    </div>
  );
}
