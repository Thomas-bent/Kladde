import { useEffect, useState } from 'react';
import {
  AlignLeft,
  BookOpen,
  Check,
  ExternalLink,
  FileText,
  FolderOpen,
  HardDrive,
  Info,
  Keyboard,
  Languages,
  Palette,
  RotateCcw,
  Search,
  Settings,
  Sparkles,
  X
} from 'lucide-react';
import {
  DEFAULT_APP_SETTINGS,
  type EditorLayoutMode,
  type FontFamilyMode,
  type PaperFormat,
  type ThemeMode
} from '@kladde/shared';
import { useAppStore } from '../../store/useAppStore';
import { SHORTCUT_GROUPS } from '../../utils/shortcuts';
import {
  searchSettingsCatalog,
  type SettingsSectionGroup,
  type SettingsSectionId
} from '../../utils/settingsCatalog';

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

interface SidebarNavItem {
  id: SettingsSectionId;
  label: string;
  icon: typeof Settings;
}

const SIDEBAR_GROUPS: { label: SettingsSectionGroup; items: SidebarNavItem[] }[] = [
  {
    label: 'VOREINSTELLUNGEN',
    items: [
      { id: 'general', label: 'Allgemein', icon: Settings },
      { id: 'appearance', label: 'Darstellung', icon: Palette },
      { id: 'shortcuts', label: 'Tastenkombinationen', icon: Keyboard }
    ]
  },
  {
    label: 'SCHREIBWERKZEUGE',
    items: [
      { id: 'style', label: 'Stilanalyse', icon: Sparkles },
      { id: 'languagetool', label: 'LanguageTool', icon: Languages }
    ]
  },
  {
    label: 'SYSTEM & DATEN',
    items: [
      { id: 'storage', label: 'Speicherort & Backups', icon: HardDrive },
      { id: 'about', label: 'Über Kladde', icon: Info }
    ]
  }
];

const THEME_OPTIONS: {
  id: ThemeMode;
  title: string;
  desc: string;
  appBg: string;
  sideBg: string;
  paperBg: string;
  lineColor: string;
  accent: string;
}[] = [
  {
    id: 'light',
    title: 'Hell (Warmes Papier)',
    desc: 'Helle Tagesansicht mit warmem Papierton.',
    appBg: '#f3efe6',
    sideBg: '#e5dfd1',
    paperBg: '#fffdf9',
    lineColor: '#84786a',
    accent: '#8c5a3c'
  },
  {
    id: 'sepia',
    title: 'Sepia (Buchdruck)',
    desc: 'Augenschonend im warmen Buchdruck-Ton.',
    appBg: '#e7dcc4',
    sideBg: '#d8c9a9',
    paperBg: '#f6eedc',
    lineColor: '#7f6a54',
    accent: '#78492a'
  },
  {
    id: 'dark',
    title: 'Dunkelmodus',
    desc: 'Ruhige, kontrastarme Ansicht für abends.',
    appBg: '#191816',
    sideBg: '#282622',
    paperBg: '#22201d',
    lineColor: '#b7ae9f',
    accent: '#d0965c'
  }
];

const FONT_FAMILY_CSS: Record<FontFamilyMode, string> = {
  serif: 'var(--font-serif)',
  sans: 'var(--font-sans)',
  mono: 'var(--font-mono)'
};

function ToggleSwitch({
  checked,
  label,
  onChange
}: {
  checked: boolean;
  label: string;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`settings-switch ${checked ? 'checked' : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span className="settings-switch-thumb" />
    </button>
  );
}

export function SettingsModal() {
  const { settings, settingsOpen, setSettingsOpen, updateSettings, pushToast } = useAppStore();
  const [section, setSection] = useState<SettingsSectionId>('general');
  const [searchQuery, setSearchQuery] = useState('');
  const [newFiller, setNewFiller] = useState('');
  const [newIgnored, setNewIgnored] = useState('');
  const [rootDirDraft, setRootDirDraft] = useState(settings.projectsRootDir);

  useEffect(() => {
    if (settingsOpen) {
      setRootDirDraft(settings.projectsRootDir);
    } else {
      setSearchQuery('');
    }
  }, [settingsOpen, settings.projectsRootDir]);

  if (!settingsOpen) return null;

  const isSearching = searchQuery.trim().length > 0;
  const searchResults = isSearching ? searchSettingsCatalog(searchQuery) : [];

  const versionLabel = window.kladdeDesktop?.version
    ? window.kladdeDesktop.version.startsWith('v')
      ? window.kladdeDesktop.version
      : `v${window.kladdeDesktop.version}`
    : 'v2.2.0';

  const modeLabel = window.kladdeDesktop?.isDesktop ? 'Desktop-App' : 'Web-App';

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

  const resetDefaults = () => {
    void updateSettings({
      theme: DEFAULT_APP_SETTINGS.theme,
      editorLayoutMode: DEFAULT_APP_SETTINGS.editorLayoutMode,
      paperFormat: DEFAULT_APP_SETTINGS.paperFormat,
      showPageBreakMarkers: DEFAULT_APP_SETTINGS.showPageBreakMarkers,
      fontFamily: DEFAULT_APP_SETTINGS.fontFamily,
      fontSize: DEFAULT_APP_SETTINGS.fontSize,
      lineHeight: DEFAULT_APP_SETTINGS.lineHeight,
      normseiteCharsPerPage: DEFAULT_APP_SETTINGS.normseiteCharsPerPage,
      autoBackupIntervalMinutes: DEFAULT_APP_SETTINGS.autoBackupIntervalMinutes,
      maxSnapshots: DEFAULT_APP_SETTINGS.maxSnapshots,
      styleConfig: DEFAULT_APP_SETTINGS.styleConfig,
      languageTool: DEFAULT_APP_SETTINGS.languageTool
    });
    pushToast('Einstellungen auf Standardwerte zurückgesetzt (Projektordner unverändert).', 'success');
  };

  return (
    <div className="modal-backdrop" onClick={() => setSettingsOpen(false)}>
      <div
        className="settings-modal-panel"
        role="dialog"
        aria-modal="true"
        aria-label="Programmeinstellungen"
        onClick={(e) => e.stopPropagation()}
      >
        <aside className="settings-sidebar" aria-label="Einstellungskategorien">
          <div className="settings-search-box">
            <Search size={14} />
            <input
              type="text"
              className="settings-search-input"
              placeholder="Einstellungen durchsuchen"
              aria-label="Einstellungen durchsuchen"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button
                type="button"
                className="settings-search-clear"
                aria-label="Suche leeren"
                onClick={() => setSearchQuery('')}
              >
                <X size={13} />
              </button>
            )}
          </div>

          <nav className="settings-nav">
            {SIDEBAR_GROUPS.map((group) => (
              <div key={group.label} className="settings-nav-group">
                <div className="settings-nav-group-label">{group.label}</div>
                {group.items.map(({ id, label, icon: Icon }) => {
                  const isActive = !isSearching && section === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      className={`settings-nav-item ${isActive ? 'active' : ''}`}
                      onClick={() => {
                        setSection(id);
                        setSearchQuery('');
                      }}
                    >
                      <Icon size={15} />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>

          <div className="settings-sidebar-footer">
            <div className="settings-brand-badge">
              <BookOpen size={16} />
            </div>
            <div className="settings-brand-meta">
              <span className="settings-brand-name">Kladde</span>
              <span className="settings-brand-sub">
                {versionLabel} · Offline &amp; KI-frei
              </span>
            </div>
          </div>
        </aside>

        <div className="settings-content-pane">
          <button
            type="button"
            className="icon-btn settings-close-btn"
            aria-label="Einstellungen schließen"
            title="Schließen (Esc)"
            onClick={() => setSettingsOpen(false)}
          >
            <X size={17} />
          </button>

          <div className="settings-content-scroll">
            {isSearching && (
              <>
                <h2 className="settings-page-title">Suchergebnisse</h2>
                <p className="settings-page-subtitle">
                  {searchResults.length === 0
                    ? `Keine Einträge für „${searchQuery.trim()}“ gefunden.`
                    : `${searchResults.length} ${
                        searchResults.length === 1 ? 'Treffer' : 'Treffer'
                      } für „${searchQuery.trim()}“.`}
                </p>

                {searchResults.length > 0 ? (
                  <div className="settings-search-results">
                    {searchResults.map((entry) => (
                      <button
                        key={entry.id}
                        type="button"
                        className="settings-search-result"
                        onClick={() => {
                          setSection(entry.section);
                          setSearchQuery('');
                        }}
                      >
                        <div className="settings-row-copy">
                          <div className="settings-row-title">{entry.title}</div>
                          <div className="settings-row-desc">{entry.description}</div>
                        </div>
                        <span className="badge">{entry.sectionLabel}</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="settings-empty-state">
                    Versuche es mit Begriffen wie <strong>Dark</strong>, <strong>Papierblatt</strong>,{' '}
                    <strong>Füllwörter</strong>, <strong>Backup</strong> oder <strong>Ordner</strong>.
                  </div>
                )}
              </>
            )}

            {!isSearching && section === 'general' && (
              <>
                <h2 className="settings-page-title">Allgemein</h2>
                <p className="settings-page-subtitle">
                  Konfiguriere das Editor-Layout, das Papierformat und die Normseiten-Berechnung für
                  dein Manuskript.
                </p>

                <h3 className="settings-section-heading">Layout des Editors</h3>
                <div className="settings-choice-grid-2">
                  {(
                    [
                      {
                        mode: 'paper' as EditorLayoutMode,
                        title: 'Papierblatt-Ansicht',
                        desc: 'Zentriertes Blatt mit Schatten und seitlichem Klemmbrett direkt daneben.',
                        icon: FileText
                      },
                      {
                        mode: 'flow' as EditorLayoutMode,
                        title: 'Moderner Fließtext',
                        desc: 'Minimalistischer, randloser Schreibbereich; Klemmbrett im rechten Tab.',
                        icon: AlignLeft
                      }
                    ] as const
                  ).map(({ mode, title, desc, icon: Icon }) => {
                    const active = settings.editorLayoutMode === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        className={`settings-choice-card ${active ? 'active' : ''}`}
                        onClick={() => void updateSettings({ editorLayoutMode: mode })}
                      >
                        <div className="settings-choice-card-head">
                          <Icon size={18} />
                          {active && <Check size={15} />}
                        </div>
                        <span className="settings-choice-card-title">{title}</span>
                        <span className="settings-choice-card-desc">{desc}</span>
                      </button>
                    );
                  })}
                </div>

                <h3 className="settings-section-heading">Seiten &amp; Normseite</h3>
                <div className="settings-group-card">
                  <div className="settings-row">
                    <div className="settings-row-copy">
                      <div className="settings-row-title">Papierformat</div>
                      <div className="settings-row-desc">
                        Darstellung im Blatt-Modus — klassische Buchseite oder Normseite nach VG Wort.
                      </div>
                    </div>
                    <div className="settings-row-control">
                      <div className="settings-segmented" role="group" aria-label="Papierformat">
                        {(
                          [
                            ['book', 'Buchseite'],
                            ['normseite', 'Normseite (30×60)']
                          ] as [PaperFormat, string][]
                        ).map(([value, label]) => (
                          <button
                            key={value}
                            type="button"
                            className={`settings-segmented-btn ${settings.paperFormat === value ? 'active' : ''}`}
                            onClick={() => void updateSettings({ paperFormat: value })}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="settings-row">
                    <div className="settings-row-copy">
                      <div className="settings-row-title">Normseite-Berechnung</div>
                      <div className="settings-row-desc">
                        Grundlage für alle Wort- und Seitenstatistiken sowie Normseiten-Summen.
                      </div>
                    </div>
                    <div className="settings-row-control">
                      <div className="settings-segmented" role="group" aria-label="Normseite-Berechnung">
                        {(
                          [
                            [1500, '1.500 Z. (effektiv)'],
                            [1800, '1.800 Z. (brutto)']
                          ] as [1500 | 1800, string][]
                        ).map(([value, label]) => (
                          <button
                            key={value}
                            type="button"
                            className={`settings-segmented-btn ${settings.normseiteCharsPerPage === value ? 'active' : ''}`}
                            onClick={() => void updateSettings({ normseiteCharsPerPage: value })}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="settings-row">
                    <div className="settings-row-copy">
                      <div className="settings-row-title">Seitenumbruch-Marker anzeigen</div>
                      <div className="settings-row-desc">
                        Zeigt optionale Orientierungslinien für Seitenumbrüche in der Papierblatt-Ansicht.
                      </div>
                    </div>
                    <div className="settings-row-control">
                      <ToggleSwitch
                        checked={settings.showPageBreakMarkers}
                        label="Seitenumbruch-Marker anzeigen"
                        onChange={(checked) => void updateSettings({ showPageBreakMarkers: checked })}
                      />
                    </div>
                  </div>
                </div>
              </>
            )}

            {!isSearching && section === 'appearance' && (
              <>
                <h2 className="settings-page-title">Darstellung</h2>
                <p className="settings-page-subtitle">
                  Wähle dein Farbschema sowie Schriftart, Schriftgröße und Zeilenabstand für ein
                  angenehmes Schreibgefühl.
                </p>

                <h3 className="settings-section-heading">Farbschema</h3>
                <div className="settings-choice-grid-3">
                  {THEME_OPTIONS.map((option) => {
                    const active = settings.theme === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        className={`settings-choice-card ${active ? 'active' : ''}`}
                        onClick={() => void updateSettings({ theme: option.id })}
                      >
                        <div
                          className="settings-theme-preview"
                          style={{ background: option.appBg }}
                          aria-hidden="true"
                        >
                          <div
                            className="settings-theme-preview-side"
                            style={{ background: option.sideBg }}
                          />
                          <div
                            className="settings-theme-preview-paper"
                            style={{ background: option.paperBg }}
                          >
                            <div
                              className="settings-theme-preview-line"
                              style={{ width: '58%', background: option.accent, opacity: 1 }}
                            />
                            <div
                              className="settings-theme-preview-line"
                              style={{ width: '92%', background: option.lineColor }}
                            />
                            <div
                              className="settings-theme-preview-line"
                              style={{ width: '76%', background: option.lineColor }}
                            />
                          </div>
                        </div>
                        <div className="settings-choice-card-head">
                          <span className="settings-choice-card-title">{option.title}</span>
                          {active && <Check size={15} />}
                        </div>
                        <span className="settings-choice-card-desc">{option.desc}</span>
                      </button>
                    );
                  })}
                </div>

                <h3 className="settings-section-heading">Typografie im Editor</h3>
                <div className="settings-group-card">
                  <div className="settings-row">
                    <div className="settings-row-copy">
                      <div className="settings-row-title">Schriftart</div>
                      <div className="settings-row-desc">
                        Wähle zwischen klassischer Buchdruck-Serife, moderner Sans-Schrift oder Monospace.
                      </div>
                    </div>
                    <div className="settings-row-control">
                      <div className="settings-segmented" role="group" aria-label="Schriftart">
                        {(
                          [
                            ['serif', 'Serif'],
                            ['sans', 'Sans'],
                            ['mono', 'Mono']
                          ] as [FontFamilyMode, string][]
                        ).map(([value, label]) => (
                          <button
                            key={value}
                            type="button"
                            className={`settings-segmented-btn ${settings.fontFamily === value ? 'active' : ''}`}
                            onClick={() => void updateSettings({ fontFamily: value })}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="settings-row">
                    <div className="settings-row-copy">
                      <div className="settings-row-title">Schriftgröße</div>
                      <div className="settings-row-desc">Textgröße im Manuskript-Editor (13–24 px).</div>
                    </div>
                    <div className="settings-row-control settings-range-control">
                      <input
                        type="range"
                        min={13}
                        max={24}
                        aria-label="Schriftgröße"
                        value={settings.fontSize}
                        onChange={(e) => void updateSettings({ fontSize: Number(e.target.value) })}
                      />
                      <span className="settings-range-value">{settings.fontSize} px</span>
                    </div>
                  </div>

                  <div className="settings-row">
                    <div className="settings-row-copy">
                      <div className="settings-row-title">Zeilenabstand</div>
                      <div className="settings-row-desc">Vertikaler Abstand zwischen Textzeilen (1,3–2,2).</div>
                    </div>
                    <div className="settings-row-control settings-range-control">
                      <input
                        type="range"
                        min={1.3}
                        max={2.2}
                        step={0.1}
                        aria-label="Zeilenabstand"
                        value={settings.lineHeight}
                        onChange={(e) => void updateSettings({ lineHeight: Number(e.target.value) })}
                      />
                      <span className="settings-range-value">{settings.lineHeight.toFixed(1)}</span>
                    </div>
                  </div>
                </div>

                <h3 className="settings-section-heading">Vorschau</h3>
                <div
                  className="settings-font-preview"
                  style={{
                    fontFamily: FONT_FAMILY_CSS[settings.fontFamily],
                    fontSize: settings.fontSize,
                    lineHeight: settings.lineHeight
                  }}
                >
                  Die letzte Fähre schob sich träge durch das graue Wasser der Bucht, und über dem
                  Nebelhafen hing der salzige Geruch von Regen und altem Holz.
                </div>
              </>
            )}

            {!isSearching && section === 'shortcuts' && (
              <>
                <h2 className="settings-page-title">Tastenkombinationen</h2>
                <p className="settings-page-subtitle">
                  Alle wichtigen Kurzbefehle für schnelles Navigieren, Formatieren und tippsichere
                  deutsche Typografie.
                </p>

                {SHORTCUT_GROUPS.map((group) => (
                  <section key={group.title}>
                    <h3 className="settings-section-heading">{group.title}</h3>
                    <div className="settings-group-card">
                      {group.items.map((item) => (
                        <div key={item.description} className="settings-shortcut-row">
                          <span style={{ color: 'var(--text-primary)' }}>{item.description}</span>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                            {item.keys.map((key, keyIdx) => (
                              <span
                                key={`${key}_${keyIdx}`}
                                style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                              >
                                {keyIdx > 0 && (
                                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>+</span>
                                )}
                                <kbd className="settings-kbd">{key}</kbd>
                              </span>
                            ))}
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>
                ))}

                <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 14 }}>
                  Hinweis: Auf macOS entspricht <strong>Strg</strong> in der Regel der Befehlstaste (⌘).
                </p>
              </>
            )}

            {!isSearching && section === 'style' && (
              <>
                <h2 className="settings-page-title">Stilanalyse</h2>
                <p className="settings-page-subtitle">
                  100 % lokale Prüfung für deutschen und englischen Schreibstil — inklusive eigener
                  Füllwort- und Ausnahmelisten.
                </p>

                <h3 className="settings-section-heading">Analyse &amp; Schwellenwerte</h3>
                <div className="settings-group-card">
                  <div className="settings-row">
                    <div className="settings-row-copy">
                      <div className="settings-row-title">Live-Stilanalyse aktiv</div>
                      <div className="settings-row-desc">
                        Markiert Füllwörter, Wiederholungen, Passiv, lange Sätze und Nominalstil direkt im Text.
                      </div>
                    </div>
                    <div className="settings-row-control">
                      <ToggleSwitch
                        checked={settings.styleConfig.enabled}
                        label="Live-Stilanalyse aktiv"
                        onChange={(checked) =>
                          void updateSettings({
                            styleConfig: { ...settings.styleConfig, enabled: checked }
                          })
                        }
                      />
                    </div>
                  </div>

                  <div className="settings-row">
                    <div className="settings-row-copy">
                      <div className="settings-row-title">Max. Satzlänge (Wörter)</div>
                      <div className="settings-row-desc">
                        Ab dieser Wortzahl wird ein Satz als überlang markiert (10–60).
                      </div>
                    </div>
                    <div className="settings-row-control">
                      <input
                        type="number"
                        min={10}
                        max={60}
                        className="input settings-number-input"
                        value={settings.styleConfig.maxSentenceWords}
                        onChange={(e) =>
                          void updateSettings({
                            styleConfig: {
                              ...settings.styleConfig,
                              maxSentenceWords: Number(e.target.value) || 25
                            }
                          })
                        }
                      />
                    </div>
                  </div>

                  <div className="settings-row">
                    <div className="settings-row-copy">
                      <div className="settings-row-title">Wiederholungs-Abstand (Wörter)</div>
                      <div className="settings-row-desc">
                        Fenstergröße für die Erkennung gebeugter Wortwiederholungen (5–80).
                      </div>
                    </div>
                    <div className="settings-row-control">
                      <input
                        type="number"
                        min={5}
                        max={80}
                        className="input settings-number-input"
                        value={settings.styleConfig.repetitionDistance}
                        onChange={(e) =>
                          void updateSettings({
                            styleConfig: {
                              ...settings.styleConfig,
                              repetitionDistance: Number(e.target.value) || 25
                            }
                          })
                        }
                      />
                    </div>
                  </div>

                  <div className="settings-row">
                    <div className="settings-row-copy">
                      <div className="settings-row-title">Nominalstil-Schwelle pro Satz</div>
                      <div className="settings-row-desc">
                        Anzahl von Substantivierungen pro Satz bis zum Hinweis (2–8).
                      </div>
                    </div>
                    <div className="settings-row-control">
                      <input
                        type="number"
                        min={2}
                        max={8}
                        className="input settings-number-input"
                        value={settings.styleConfig.nominalDensityThreshold}
                        onChange={(e) =>
                          void updateSettings({
                            styleConfig: {
                              ...settings.styleConfig,
                              nominalDensityThreshold: Number(e.target.value) || 3
                            }
                          })
                        }
                      />
                    </div>
                  </div>
                </div>

                <h3 className="settings-section-heading">Wortlisten</h3>
                <div className="settings-group-card">
                  <div className="settings-row-stack">
                    <div>
                      <div className="settings-row-title">Eigene Füllwörter</div>
                      <div className="settings-row-desc">
                        Ergänze Wörter, die in deinen Texten zusätzlich hervorgehoben werden sollen.
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <input
                        className="input"
                        placeholder="Wort hinzufügen …"
                        value={newFiller}
                        onChange={(e) => setNewFiller(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addCustomFiller())}
                      />
                      <button type="button" className="btn" onClick={addCustomFiller}>
                        Hinzufügen
                      </button>
                    </div>
                    <div className="settings-chips">
                      {settings.styleConfig.customFillerWords.map((w) => (
                        <span key={w} className="alias-chip">
                          {w}
                          <button
                            type="button"
                            className="settings-chip-remove"
                            aria-label={`${w} entfernen`}
                            onClick={() =>
                              void updateSettings({
                                styleConfig: {
                                  ...settings.styleConfig,
                                  customFillerWords: settings.styleConfig.customFillerWords.filter(
                                    (x) => x !== w
                                  )
                                }
                              })
                            }
                          >
                            ×
                          </button>
                        </span>
                      ))}
                      {settings.styleConfig.customFillerWords.length === 0 && (
                        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          Keine eigenen Füllwörter hinterlegt.
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="settings-row-stack">
                    <div>
                      <div className="settings-row-title">Ignorierte Wörter (Whitelist)</div>
                      <div className="settings-row-desc">
                        Figuren-, Orts- oder Fachbegriffe dauerhaft von Stilwarnungen ausnehmen.
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <input
                        className="input"
                        placeholder="z. B. Figuren- oder Ortsnamen …"
                        value={newIgnored}
                        onChange={(e) => setNewIgnored(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addIgnoredWord())}
                      />
                      <button type="button" className="btn" onClick={addIgnoredWord}>
                        Hinzufügen
                      </button>
                    </div>
                    <div className="settings-chips">
                      {settings.styleConfig.ignoredWords.map((w) => (
                        <span key={w} className="alias-chip">
                          {w}
                          <button
                            type="button"
                            className="settings-chip-remove"
                            aria-label={`${w} entfernen`}
                            onClick={() =>
                              void updateSettings({
                                styleConfig: {
                                  ...settings.styleConfig,
                                  ignoredWords: settings.styleConfig.ignoredWords.filter(
                                    (x) => x !== w
                                  )
                                }
                              })
                            }
                          >
                            ×
                          </button>
                        </span>
                      ))}
                      {settings.styleConfig.ignoredWords.length === 0 && (
                        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          Keine ignorierten Wörter hinterlegt.
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </>
            )}

            {!isSearching && section === 'languagetool' && (
              <>
                <h2 className="settings-page-title">LanguageTool (optional)</h2>
                <p className="settings-page-subtitle">
                  Die Browser-Rechtschreibung und die Offline-Stilanalyse sind immer aktiv. Optional
                  lässt sich ein lokaler LanguageTool-Server anbinden.
                </p>

                <div className="settings-group-card">
                  <div className="settings-row">
                    <div className="settings-row-copy">
                      <div className="settings-row-title">LanguageTool-Anbindung aktivieren</div>
                      <div className="settings-row-desc">
                        Standardmäßig deaktiviert — Kladde sendet ohne deine Aktivierung keine Daten.
                      </div>
                    </div>
                    <div className="settings-row-control">
                      <ToggleSwitch
                        checked={settings.languageTool.enabled}
                        label="LanguageTool-Anbindung aktivieren"
                        onChange={(checked) =>
                          void updateSettings({
                            languageTool: { ...settings.languageTool, enabled: checked }
                          })
                        }
                      />
                    </div>
                  </div>

                  <div
                    className="settings-row-stack"
                    style={{ opacity: settings.languageTool.enabled ? 1 : 0.6 }}
                  >
                    <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 12 }}>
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
                  </div>
                </div>
              </>
            )}

            {!isSearching && section === 'storage' && (
              <>
                <h2 className="settings-page-title">Speicherort &amp; Backups</h2>
                <p className="settings-page-subtitle">
                  Alle Buchprojekte liegen als lesbare, atomar gespeicherte JSON-Ordner direkt auf
                  deinem Rechner.
                </p>

                <h3 className="settings-section-heading">Projektordner</h3>
                <div className="settings-group-card">
                  <div className="settings-row-stack">
                    <div>
                      <div className="settings-row-title">Lokaler Basisordner</div>
                      <div className="settings-row-desc">
                        Jedes Buchprojekt erhält innerhalb dieses Verzeichnisses einen eigenen Ordner.
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <input
                        className="input"
                        value={rootDirDraft}
                        onChange={(e) => setRootDirDraft(e.target.value)}
                      />
                      <button
                        type="button"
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
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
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
                                  err instanceof Error
                                    ? err.message
                                    : 'Ordner konnte nicht ausgewählt werden.',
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
                                  err instanceof Error
                                    ? err.message
                                    : 'Ordner konnte nicht geöffnet werden.',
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
                  </div>
                </div>

                <h3 className="settings-section-heading">Automatische Snapshots</h3>
                <div className="settings-group-card">
                  <div className="settings-row">
                    <div className="settings-row-copy">
                      <div className="settings-row-title">Auto-Backup-Intervall (Minuten)</div>
                      <div className="settings-row-desc">
                        Zeitabstand zwischen automatischen Sicherungen (0 deaktiviert Auto-Backups).
                      </div>
                    </div>
                    <div className="settings-row-control">
                      <input
                        type="number"
                        min={0}
                        max={240}
                        className="input settings-number-input"
                        value={settings.autoBackupIntervalMinutes}
                        onChange={(e) =>
                          void updateSettings({
                            autoBackupIntervalMinutes: Math.max(0, Number(e.target.value))
                          })
                        }
                      />
                    </div>
                  </div>

                  <div className="settings-row">
                    <div className="settings-row-copy">
                      <div className="settings-row-title">Maximale Snapshots pro Buch</div>
                      <div className="settings-row-desc">
                        Ältere automatische Snapshots werden darüber hinaus automatisch rotiert (3–200).
                      </div>
                    </div>
                    <div className="settings-row-control">
                      <input
                        type="number"
                        min={3}
                        max={200}
                        className="input settings-number-input"
                        value={settings.maxSnapshots}
                        onChange={(e) =>
                          void updateSettings({ maxSnapshots: Math.max(3, Number(e.target.value)) })
                        }
                      />
                    </div>
                  </div>
                </div>

                <h3 className="settings-section-heading">Zurücksetzen</h3>
                <div className="settings-group-card">
                  <div className="settings-row">
                    <div className="settings-row-copy">
                      <div className="settings-row-title">Standardwerte wiederherstellen</div>
                      <div className="settings-row-desc">
                        Setzt Darstellung, Editor, Stilanalyse, Backups und LanguageTool zurück. Dein
                        Projektordner und deine Buchprojekte bleiben unangetastet.
                      </div>
                    </div>
                    <div className="settings-row-control">
                      <button type="button" className="btn" onClick={resetDefaults}>
                        <RotateCcw size={14} />
                        Zurücksetzen
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}

            {!isSearching && section === 'about' && (
              <>
                <h2 className="settings-page-title">Über Kladde</h2>
                <p className="settings-page-subtitle">
                  Lokales Schreibprogramm für Romane, längere Texte und Buchprojekte — 100 % offline
                  und bewusst ohne KI.
                </p>

                <div className="settings-group-card">
                  <div className="settings-row">
                    <div className="settings-row-copy">
                      <div className="settings-row-title">Version</div>
                      <div className="settings-row-desc">Aktuell laufende Kladde-Version.</div>
                    </div>
                    <div className="settings-row-control">
                      <span className="badge">{versionLabel}</span>
                    </div>
                  </div>

                  <div className="settings-row">
                    <div className="settings-row-copy">
                      <div className="settings-row-title">Betriebsmodus</div>
                      <div className="settings-row-desc">
                        Alle Daten bleiben lokal auf deinem Rechner — kein Konto, keine Cloud, keine
                        Telemetrie.
                      </div>
                    </div>
                    <div className="settings-row-control">
                      <span className="badge">{modeLabel}</span>
                    </div>
                  </div>

                  <div className="settings-row">
                    <div className="settings-row-copy">
                      <div className="settings-row-title">Releases &amp; Downloads</div>
                      <div className="settings-row-desc">
                        Changelog und fertige Windows-Installer auf GitHub ansehen.
                      </div>
                    </div>
                    <div className="settings-row-control">
                      <a
                        className="btn btn-sm"
                        href="https://github.com/Thomas-bent/Kladde/releases"
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ textDecoration: 'none' }}
                      >
                        Releases öffnen
                        <ExternalLink size={12} />
                      </a>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
