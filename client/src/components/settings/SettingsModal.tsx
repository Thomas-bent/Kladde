import { useState } from 'react';
import { ExternalLink, FolderOpen, X } from 'lucide-react';
import type { EditorLayoutMode, FontFamilyMode, PaperFormat, ThemeMode } from '@kladde/shared';
import { useAppStore } from '../../store/useAppStore';

interface KladdeDesktopBridge {
  isDesktop: boolean;
  version: string;
  selectDirectory: () => Promise<string | null>;
  openFolder: (dirPath: string) => Promise<void>;
  setThemeBackground?: (theme: ThemeMode) => Promise<void>;
}

declare global {
  interface Window {
    kladdeDesktop?: KladdeDesktopBridge;
  }
}

type SettingsTab = 'appearance' | 'storage' | 'style' | 'languagetool';

export function SettingsModal() {
  const { settings, settingsOpen, setSettingsOpen, updateSettings, pushToast } = useAppStore();
  const [tab, setTab] = useState<SettingsTab>('appearance');
  const [newFiller, setNewFiller] = useState('');
  const [newIgnored, setNewIgnored] = useState('');
  const [rootDirDraft, setRootDirDraft] = useState(settings.projectsRootDir);

  if (!settingsOpen) return null;

  const addCustomFiller = () => {
    const word = newFiller.trim().toLocaleLowerCase('de-DE');
    if (!word) return;
    if (!settings.styleConfig.customFillerWords.includes(word)) {
      void updateSettings({
        styleConfig: {
          ...settings.styleConfig,
          customFillerWords: [...settings.styleConfig.customFillerWords, word]
        }
      });
    }
    setNewFiller('');
  };

  const addIgnoredWord = () => {
    const word = newIgnored.trim().toLocaleLowerCase('de-DE');
    if (!word) return;
    if (!settings.styleConfig.ignoredWords.includes(word)) {
      void updateSettings({
        styleConfig: {
          ...settings.styleConfig,
          ignoredWords: [...settings.styleConfig.ignoredWords, word]
        }
      });
    }
    setNewIgnored('');
  };

  return (
    <div className="modal-backdrop" onClick={() => setSettingsOpen(false)}>
      <div className="modal-panel" style={{ maxWidth: 740 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Programmeinstellungen</h2>
          <button className="icon-btn" onClick={() => setSettingsOpen(false)}>
            <X size={16} />
          </button>
        </div>

        <div className="inspector-tabs" style={{ flexShrink: 0 }}>
          {(
            [
              ['appearance', 'Darstellung & Editor'],
              ['storage', 'Speicherort & Backups'],
              ['style', 'Stilanalyse & Wortlisten'],
              ['languagetool', 'LanguageTool (optional)']
            ] as [SettingsTab, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              className={`inspector-tab ${tab === id ? 'active' : ''}`}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {tab === 'appearance' && (
            <>
              <div>
                <label className="field-label">Editor-Modus (jederzeit umschaltbar)</label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  {(
                    [
                      ['paper', 'Papierblatt-Ansicht', 'Zentriertes Blatt mit Schatten & seitlichem Klemmbrett direkt daneben.'],
                      ['flow', 'Moderner Fließtext', 'Minimalistischer, randloser Schreibbereich; Klemmbrett im rechten Tab.']
                    ] as [EditorLayoutMode, string, string][]
                  ).map(([mode, title, desc]) => (
                    <button
                      key={mode}
                      type="button"
                      className="style-hit-item"
                      style={{
                        textAlign: 'left',
                        padding: 12,
                        borderColor: settings.editorLayoutMode === mode ? 'var(--accent)' : undefined,
                        background: settings.editorLayoutMode === mode ? 'var(--accent-soft)' : undefined
                      }}
                      onClick={() => void updateSettings({ editorLayoutMode: mode })}
                    >
                      <strong style={{ fontSize: 13 }}>{title}</strong>
                      <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>{desc}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
                <div>
                  <label className="field-label">Farbschema / Theme</label>
                  <select
                    className="select"
                    value={settings.theme}
                    onChange={(e) => {
                      const nextTheme = e.target.value as ThemeMode;
                      void updateSettings({ theme: nextTheme });
                      void window.kladdeDesktop?.setThemeBackground?.(nextTheme);
                    }}
                  >
                    <option value="light">Hell (Warmes Papier)</option>
                    <option value="sepia">Sepia (Buchdruck)</option>
                    <option value="dark">Dunkelmodus</option>
                  </select>
                </div>
                <div>
                  <label className="field-label">Papierformat (im Blatt-Modus)</label>
                  <select
                    className="select"
                    value={settings.paperFormat}
                    onChange={(e) => void updateSettings({ paperFormat: e.target.value as PaperFormat })}
                  >
                    <option value="book">Buchseite</option>
                    <option value="normseite">Normseite (30×60 VG Wort)</option>
                  </select>
                </div>
                <div>
                  <label className="field-label">Normseite-Berechnung</label>
                  <select
                    className="select"
                    value={settings.normseiteCharsPerPage}
                    onChange={(e) =>
                      void updateSettings({ normseiteCharsPerPage: Number(e.target.value) as 1500 | 1800 })
                    }
                  >
                    <option value={1500}>1.500 Zeichen / Seite (effektiv)</option>
                    <option value={1800}>1.800 Zeichen / Seite (brutto)</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
                <div>
                  <label className="field-label">Schriftart</label>
                  <select
                    className="select"
                    value={settings.fontFamily}
                    onChange={(e) => void updateSettings({ fontFamily: e.target.value as FontFamilyMode })}
                  >
                    <option value="serif">Literata / Serif (Buchdruck)</option>
                    <option value="sans">Inter / Sans (Modern)</option>
                    <option value="mono">Courier Prime / Mono</option>
                  </select>
                </div>
                <div>
                  <label className="field-label">Schriftgröße ({settings.fontSize} px)</label>
                  <input
                    type="range"
                    min={13}
                    max={24}
                    value={settings.fontSize}
                    onChange={(e) => void updateSettings({ fontSize: Number(e.target.value) })}
                    style={{ width: '100%' }}
                  />
                </div>
                <div>
                  <label className="field-label">Zeilenabstand ({settings.lineHeight.toFixed(1)})</label>
                  <input
                    type="range"
                    min={1.3}
                    max={2.2}
                    step={0.1}
                    value={settings.lineHeight}
                    onChange={(e) => void updateSettings({ lineHeight: Number(e.target.value) })}
                    style={{ width: '100%' }}
                  />
                </div>
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 13 }}>
                <input
                  type="checkbox"
                  checked={settings.showPageBreakMarkers}
                  onChange={(e) => void updateSettings({ showPageBreakMarkers: e.target.checked })}
                />
                Optionale Seitenumbruch-Marker in der Papierblatt-Ansicht anzeigen
              </label>
            </>
          )}

          {tab === 'storage' && (
            <>
              <div>
                <label className="field-label">Lokaler Basisordner für Buchprojekte</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    className="input"
                    value={rootDirDraft}
                    onChange={(e) => setRootDirDraft(e.target.value)}
                  />
                  <button
                    className="btn btn-primary"
                    onClick={() => {
                      void updateSettings({ projectsRootDir: rootDirDraft });
                      pushToast('Projektordner aktualisiert.', 'success');
                    }}
                  >
                    Übernehmen
                  </button>
                </div>
                {window.kladdeDesktop?.isDesktop && (
                  <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => {
                        void (async () => {
                          try {
                            const selected = await window.kladdeDesktop?.selectDirectory();
                            if (!selected) return;
                            setRootDirDraft(selected);
                            await updateSettings({ projectsRootDir: selected });
                            pushToast('Projektordner aktualisiert.', 'success');
                          } catch (err) {
                            pushToast(
                              err instanceof Error ? err.message : 'Ordner konnte nicht ausgewählt werden.',
                              'error'
                            );
                          }
                        })();
                      }}
                    >
                      <FolderOpen size={14} />
                      Ordner wählen…
                    </button>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => {
                        void (async () => {
                          try {
                            await window.kladdeDesktop?.openFolder(settings.projectsRootDir);
                          } catch (err) {
                            pushToast(
                              err instanceof Error ? err.message : 'Ordner konnte nicht geöffnet werden.',
                              'error'
                            );
                          }
                        })();
                      }}
                    >
                      <ExternalLink size={14} />
                      Im Explorer öffnen
                    </button>
                  </div>
                )}
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 4 }}>
                  Jedes Buchprojekt wird als eigener, Git-freundlicher Ordner mit lesbaren JSON-Dateien gespeichert.
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label className="field-label">Auto-Backup-Intervall (Minuten, 0 = aus)</label>
                  <input
                    type="number"
                    min={0}
                    max={240}
                    className="input"
                    value={settings.autoBackupIntervalMinutes}
                    onChange={(e) =>
                      void updateSettings({ autoBackupIntervalMinutes: Math.max(0, Number(e.target.value)) })
                    }
                  />
                </div>
                <div>
                  <label className="field-label">Maximale automatische Snapshots pro Buch</label>
                  <input
                    type="number"
                    min={3}
                    max={200}
                    className="input"
                    value={settings.maxSnapshots}
                    onChange={(e) =>
                      void updateSettings({ maxSnapshots: Math.max(3, Number(e.target.value)) })
                    }
                  />
                </div>
              </div>
            </>
          )}

          {tab === 'style' && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
                <div>
                  <label className="field-label">Max. Satzlänge (Wörter)</label>
                  <input
                    type="number"
                    min={10}
                    max={60}
                    className="input"
                    value={settings.styleConfig.maxSentenceWords}
                    onChange={(e) =>
                      void updateSettings({
                        styleConfig: { ...settings.styleConfig, maxSentenceWords: Number(e.target.value) || 25 }
                      })
                    }
                  />
                </div>
                <div>
                  <label className="field-label">Wiederholungs-Abstand (Wörter)</label>
                  <input
                    type="number"
                    min={5}
                    max={80}
                    className="input"
                    value={settings.styleConfig.repetitionDistance}
                    onChange={(e) =>
                      void updateSettings({
                        styleConfig: { ...settings.styleConfig, repetitionDistance: Number(e.target.value) || 25 }
                      })
                    }
                  />
                </div>
                <div>
                  <label className="field-label">Nominalstil-Schwelle pro Satz</label>
                  <input
                    type="number"
                    min={2}
                    max={8}
                    className="input"
                    value={settings.styleConfig.nominalDensityThreshold}
                    onChange={(e) =>
                      void updateSettings({
                        styleConfig: { ...settings.styleConfig, nominalDensityThreshold: Number(e.target.value) || 3 }
                      })
                    }
                  />
                </div>
              </div>

              <div>
                <label className="field-label">Eigene Füllwörter</label>
                <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                  <input
                    className="input"
                    placeholder="Wort hinzufügen …"
                    value={newFiller}
                    onChange={(e) => setNewFiller(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addCustomFiller())}
                  />
                  <button className="btn" onClick={addCustomFiller}>
                    Hinzufügen
                  </button>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {settings.styleConfig.customFillerWords.map((w) => (
                    <span key={w} className="alias-chip">
                      {w}
                      <button
                        type="button"
                        style={{ border: 'none', background: 'transparent', padding: 0, cursor: 'pointer' }}
                        onClick={() =>
                          void updateSettings({
                            styleConfig: {
                              ...settings.styleConfig,
                              customFillerWords: settings.styleConfig.customFillerWords.filter((x) => x !== w)
                            }
                          })
                        }
                      >
                        ×
                      </button>
                    </span>
                  ))}
                  {settings.styleConfig.customFillerWords.length === 0 && (
                    <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Keine eigenen Füllwörter hinterlegt.</span>
                  )}
                </div>
              </div>

              <div>
                <label className="field-label">Ignorierte Wörter (Whitelist für Stilanalyse)</label>
                <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                  <input
                    className="input"
                    placeholder="z. B. Figuren- oder Ortsnamen …"
                    value={newIgnored}
                    onChange={(e) => setNewIgnored(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addIgnoredWord())}
                  />
                  <button className="btn" onClick={addIgnoredWord}>
                    Hinzufügen
                  </button>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {settings.styleConfig.ignoredWords.map((w) => (
                    <span key={w} className="alias-chip">
                      {w}
                      <button
                        type="button"
                        style={{ border: 'none', background: 'transparent', padding: 0, cursor: 'pointer' }}
                        onClick={() =>
                          void updateSettings({
                            styleConfig: {
                              ...settings.styleConfig,
                              ignoredWords: settings.styleConfig.ignoredWords.filter((x) => x !== w)
                            }
                          })
                        }
                      >
                        ×
                      </button>
                    </span>
                  ))}
                  {settings.styleConfig.ignoredWords.length === 0 && (
                    <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Keine ignorierten Wörter hinterlegt.</span>
                  )}
                </div>
              </div>
            </>
          )}

          {tab === 'languagetool' && (
            <>
              <div className="readability-card">
                <div style={{ fontSize: 13 }}>
                  <strong>Browser-Rechtschreibung & 100 % Offline-Stilanalyse</strong> sind immer aktiv.
                  Optional kannst du zusätzlich einen lokalen LanguageTool-Server (z. B. Docker/Desktop) oder
                  eine eigene API-URL für erweiterte Grammatikprüfungen einbinden.
                </div>
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 13.5, fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={settings.languageTool.enabled}
                  onChange={(e) =>
                    void updateSettings({
                      languageTool: { ...settings.languageTool, enabled: e.target.checked }
                    })
                  }
                />
                LanguageTool-Anbindung aktivieren (Standard: Aus)
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 12, opacity: settings.languageTool.enabled ? 1 : 0.6 }}>
                <div>
                  <label className="field-label">Server- / API-URL</label>
                  <input
                    className="input"
                    value={settings.languageTool.apiUrl}
                    placeholder="http://localhost:8081/v2/check"
                    onChange={(e) =>
                      void updateSettings({
                        languageTool: { ...settings.languageTool, apiUrl: e.target.value }
                      })
                    }
                  />
                </div>
                <div>
                  <label className="field-label">Sprachcode</label>
                  <select
                    className="select"
                    value={settings.languageTool.language}
                    onChange={(e) =>
                      void updateSettings({
                        languageTool: { ...settings.languageTool, language: e.target.value }
                      })
                    }
                  >
                    <option value="de-DE">Deutsch (DE)</option>
                    <option value="de-AT">Deutsch (AT)</option>
                    <option value="de-CH">Deutsch (CH)</option>
                    <option value="en-US">Englisch (US)</option>
                  </select>
                </div>
              </div>
            </>
          )}
        </div>

        <div
          className="modal-footer"
          style={{
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            flexWrap: 'wrap'
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '6px 10px',
              fontSize: 12,
              color: 'var(--text-secondary)'
            }}
            aria-label="Über Kladde"
          >
            <strong style={{ color: 'var(--text-primary)', fontWeight: 600 }}>Über Kladde</strong>
            <span>
              {window.kladdeDesktop?.version
                ? window.kladdeDesktop.version.startsWith('v')
                  ? window.kladdeDesktop.version
                  : `v${window.kladdeDesktop.version}`
                : 'v2.1'}
            </span>
            <span className="badge">
              {window.kladdeDesktop?.isDesktop ? 'Desktop-App' : 'Web-App'}
            </span>
            <span>100 % lokal &amp; KI-frei</span>
            <a
              href="https://github.com/Thomas-bent/Kladde/releases"
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                color: 'var(--text-muted)',
                textDecoration: 'none'
              }}
            >
              Releases
              <ExternalLink size={11} />
            </a>
          </div>
          <button className="btn btn-primary" onClick={() => setSettingsOpen(false)}>
            Fertig
          </button>
        </div>
      </div>
    </div>
  );
}
