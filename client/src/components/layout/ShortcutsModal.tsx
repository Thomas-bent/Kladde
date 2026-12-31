import { Keyboard, X } from 'lucide-react';

interface ShortcutEntry {
  keys: string[];
  description: string;
}

interface ShortcutGroup {
  title: string;
  items: ShortcutEntry[];
}

const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    title: 'Navigation & Suche',
    items: [
      { keys: ['Strg', 'K'], description: 'Projektweite Suche öffnen' },
      { keys: ['Strg', 'F'], description: 'Suchen & Ersetzen im Editor' },
      { keys: ['F11'], description: 'Schreibfokus umschalten' },
      { keys: ['Esc'], description: 'Fokus oder Modal schließen' },
      { keys: ['Shift', '?'], description: 'Tastenkürzel-Übersicht anzeigen' }
    ]
  },
  {
    title: 'Formatierung',
    items: [
      { keys: ['Strg', 'B'], description: 'Fett' },
      { keys: ['Strg', 'I'], description: 'Kursiv' },
      { keys: ['Strg', 'U'], description: 'Unterstrichen' },
      { keys: ['Strg', 'Z'], description: 'Rückgängig' },
      { keys: ['Strg', 'Y'], description: 'Wiederherstellen' }
    ]
  },
  {
    title: 'Typografie',
    items: [
      { keys: ['"'], description: 'Typografische Anführungszeichen („…“ / »…«)' },
      { keys: ['--'], description: 'Gedankenstrich (–)' },
      { keys: ['...'], description: 'Auslassungspunkte (…)' }
    ]
  }
];

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-panel"
        style={{ maxWidth: 560 }}
        role="dialog"
        aria-modal="true"
        aria-label="Tastenkürzel"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2 style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <Keyboard size={18} style={{ color: 'var(--accent)' }} />
            Tastenkürzel
          </h2>
          <button type="button" className="icon-btn" aria-label="Schließen" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {SHORTCUT_GROUPS.map((group) => (
            <section key={group.title}>
              <h3
                style={{
                  margin: '0 0 8px',
                  fontSize: 12,
                  fontWeight: 600,
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                  color: 'var(--text-muted)'
                }}
              >
                {group.title}
              </h3>
              <div
                style={{
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 8,
                  background: 'var(--bg-surface)',
                  overflow: 'hidden'
                }}
              >
                {group.items.map((item, idx) => (
                  <div
                    key={item.description}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      padding: '9px 12px',
                      borderTop: idx > 0 ? '1px solid var(--border-subtle)' : undefined,
                      fontSize: 13
                    }}
                  >
                    <span style={{ color: 'var(--text-primary)' }}>{item.description}</span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                      {item.keys.map((key, keyIdx) => (
                        <span key={`${key}_${keyIdx}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          {keyIdx > 0 && (
                            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>+</span>
                          )}
                          <kbd
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              minWidth: 24,
                              padding: '2px 7px',
                              borderRadius: 5,
                              border: '1px solid var(--border-strong)',
                              borderBottomWidth: 2,
                              background: 'var(--bg-elevated)',
                              color: 'var(--text-primary)',
                              fontFamily: 'var(--font-mono)',
                              fontSize: 11.5,
                              fontWeight: 600,
                              lineHeight: 1.3
                            }}
                          >
                            {key}
                          </kbd>
                        </span>
                      ))}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          ))}

          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
            Hinweis: Auf macOS entspricht <strong>Strg</strong> in der Regel der Befehlstaste (⌘).
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Fertig
          </button>
        </div>
      </div>
    </div>
  );
}
