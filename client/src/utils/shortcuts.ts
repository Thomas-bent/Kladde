export interface ShortcutEntry {
  keys: string[];
  description: string;
}

export interface ShortcutGroup {
  title: string;
  items: ShortcutEntry[];
}

export const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    title: 'Navigation & Suche',
    items: [
      { keys: ['Strg', ','], description: 'Programmeinstellungen öffnen' },
      { keys: ['Strg', 'K'], description: 'Projektweite Suche öffnen' },
      { keys: ['Strg', 'F'], description: 'Suchen & Ersetzen im Editor' },
      { keys: ['Strg', 'Shift', 'N'], description: 'Projekt-Notizbuch öffnen' },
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
