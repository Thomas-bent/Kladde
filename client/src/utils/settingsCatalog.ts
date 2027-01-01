export type SettingsSectionId =
  | 'general'
  | 'appearance'
  | 'shortcuts'
  | 'style'
  | 'languagetool'
  | 'storage'
  | 'about';

export type SettingsSectionGroup = 'VOREINSTELLUNGEN' | 'SCHREIBWERKZEUGE' | 'SYSTEM & DATEN';

export interface SettingsSearchEntry {
  id: string;
  section: SettingsSectionId;
  sectionLabel: string;
  title: string;
  description: string;
  keywords: string[];
}

export const SETTINGS_SEARCH_ENTRIES: SettingsSearchEntry[] = [
  {
    id: 'editor-layout-mode',
    section: 'general',
    sectionLabel: 'Allgemein',
    title: 'Editor-Layout',
    description: 'Zwischen Papierblatt-Ansicht mit seitlichem Klemmbrett und modernem Fließtext wechseln.',
    keywords: ['layout', 'editor', 'papierblatt', 'fließtext', 'fliesstext', 'klemmbrett', 'modus']
  },
  {
    id: 'paper-format',
    section: 'general',
    sectionLabel: 'Allgemein',
    title: 'Papierformat',
    description: 'Buchseite oder Normseite (30×60 VG Wort) für die Papierblatt-Ansicht.',
    keywords: ['papier', 'format', 'buchseite', 'normseite', 'vg wort', 'seitenlayout']
  },
  {
    id: 'normseite-chars',
    section: 'general',
    sectionLabel: 'Allgemein',
    title: 'Normseite-Berechnung',
    description: 'Zeichen pro Normseite (1.500 effektiv oder 1.800 brutto).',
    keywords: ['normseite', 'zeichen', 'berechnung', '1500', '1800', 'vg wort', 'umfang']
  },
  {
    id: 'page-break-markers',
    section: 'general',
    sectionLabel: 'Allgemein',
    title: 'Seitenumbruch-Marker',
    description: 'Optionale Markierungen für Seitenumbrüche in der Papierblatt-Ansicht ein- oder ausblenden.',
    keywords: ['seitenumbruch', 'marker', 'papierblatt', 'seite']
  },
  {
    id: 'theme-mode',
    section: 'appearance',
    sectionLabel: 'Darstellung',
    title: 'Farbschema / Theme',
    description: 'Zwischen Hell (Warmes Papier), Sepia (Buchdruck) und Dunkelmodus wechseln.',
    keywords: ['theme', 'farbschema', 'design', 'hell', 'light', 'sepia', 'dunkel', 'dark', 'dunkelmodus', 'nachtmodus', 'farben']
  },
  {
    id: 'font-family',
    section: 'appearance',
    sectionLabel: 'Darstellung',
    title: 'Schriftart',
    description: 'Literata / Serif (Buchdruck), Inter / Sans (Modern) oder Courier Prime / Mono.',
    keywords: ['schrift', 'schriftart', 'font', 'serif', 'literata', 'sans', 'inter', 'mono', 'courier']
  },
  {
    id: 'font-size',
    section: 'appearance',
    sectionLabel: 'Darstellung',
    title: 'Schriftgröße',
    description: 'Schriftgröße im Editor zwischen 13 px und 24 px anpassen.',
    keywords: ['schriftgröße', 'schriftgroesse', 'größe', 'groesse', 'px', 'textgröße', 'font size']
  },
  {
    id: 'line-height',
    section: 'appearance',
    sectionLabel: 'Darstellung',
    title: 'Zeilenabstand',
    description: 'Abstand zwischen Zeilen im Editor (1,3 bis 2,2).',
    keywords: ['zeilenabstand', 'abstand', 'line height', 'typografie', 'editor']
  },
  {
    id: 'shortcuts-overview',
    section: 'shortcuts',
    sectionLabel: 'Tastenkombinationen',
    title: 'Tastenkürzel-Übersicht',
    description: 'Alle Kurzbefehle für Navigation, Suche, Formatierung und deutsche Typografie.',
    keywords: ['tastenkürzel', 'tastenkombinationen', 'shortcuts', 'hotkeys', 'strg', 'f11', 'escape']
  },
  {
    id: 'style-enabled',
    section: 'style',
    sectionLabel: 'Stilanalyse',
    title: 'Live-Stilanalyse',
    description: 'Offline-Stilprüfungen im Manuskript-Editor ein- oder ausschalten.',
    keywords: ['stilanalyse', 'stil', 'prüfung', 'offline', 'aktivieren']
  },
  {
    id: 'style-thresholds',
    section: 'style',
    sectionLabel: 'Stilanalyse',
    title: 'Schwellenwerte (Satzlänge, Wiederholung, Nominalstil)',
    description: 'Maximale Satzlänge, Wiederholungs-Abstand und Nominalstil-Schwelle pro Satz konfigurieren.',
    keywords: ['satzlänge', 'satzlaenge', 'wiederholung', 'abstand', 'nominalstil', 'schwelle', 'wörter']
  },
  {
    id: 'custom-fillers',
    section: 'style',
    sectionLabel: 'Stilanalyse',
    title: 'Eigene Füllwörter',
    description: 'Persönliche Liste zusätzlicher Füllwörter für die Stilanalyse verwalten.',
    keywords: ['füllwörter', 'fuellwoerter', 'wortliste', 'stil', 'liste']
  },
  {
    id: 'ignored-words',
    section: 'style',
    sectionLabel: 'Stilanalyse',
    title: 'Ignorierte Wörter (Whitelist)',
    description: 'Figuren-, Orts- oder Fachbegriffe dauerhaft von der Stilanalyse ausnehmen.',
    keywords: ['ignorierte', 'whitelist', 'ausnahmen', 'wörterbuch', 'namen', 'stil']
  },
  {
    id: 'languagetool-config',
    section: 'languagetool',
    sectionLabel: 'LanguageTool',
    title: 'LanguageTool-Anbindung (optional)',
    description: 'Optionalen lokalen LanguageTool-Server oder eigene API-URL für Grammatikprüfungen verbinden.',
    keywords: ['languagetool', 'grammatik', 'rechtschreibung', 'proxy', 'server', 'api', 'docker', 'sprachcode']
  },
  {
    id: 'projects-root-dir',
    section: 'storage',
    sectionLabel: 'Speicherort & Backups',
    title: 'Projektordner',
    description: 'Lokalen Basisordner für alle Buchprojekte festlegen oder im Explorer öffnen.',
    keywords: ['ordner', 'speicherort', 'pfad', 'verzeichnis', 'explorer', 'projekte', 'festplatte']
  },
  {
    id: 'backup-settings',
    section: 'storage',
    sectionLabel: 'Speicherort & Backups',
    title: 'Automatische Backups & Snapshots',
    description: 'Auto-Backup-Intervall in Minuten und maximale Anzahl gespeicherter Snapshots pro Buch.',
    keywords: ['backup', 'snapshots', 'sicherung', 'intervall', 'auto-backup', 'wiederherstellen']
  },
  {
    id: 'reset-defaults',
    section: 'storage',
    sectionLabel: 'Speicherort & Backups',
    title: 'Standardwerte wiederherstellen',
    description: 'Alle Darstellungs-, Editor-, Stil- und LanguageTool-Optionen zurücksetzen (Projektordner bleibt erhalten).',
    keywords: ['zurücksetzen', 'zuruecksetzen', 'reset', 'standardwerte', 'standard']
  },
  {
    id: 'about-kladde',
    section: 'about',
    sectionLabel: 'Über Kladde',
    title: 'Version & Informationen',
    description: 'Installierte Kladde-Version, Betriebsmodus (Desktop-/Web-App) und Link zu den Releases.',
    keywords: ['über', 'ueber', 'version', 'about', 'info', 'releases', 'offline', 'ki-frei']
  }
];

function normalize(value: string): string {
  return value.toLocaleLowerCase('de-DE').trim();
}

export function searchSettingsCatalog(query: string): SettingsSearchEntry[] {
  const normalizedQuery = normalize(query);
  if (!normalizedQuery) return [];

  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];

  return SETTINGS_SEARCH_ENTRIES.filter((entry) => {
    const haystack = [
      entry.title,
      entry.description,
      entry.sectionLabel,
      ...entry.keywords
    ]
      .join(' ')
      .toLocaleLowerCase('de-DE');

    return tokens.every((token) => haystack.includes(token));
  });
}
