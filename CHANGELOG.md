# Changelog

Alle wesentlichen Änderungen an **Kladde** werden in dieser Datei dokumentiert.

Das Format basiert auf [Keep a Changelog](https://keepachangelog.com/de/1.1.0/),
und dieses Projekt folgt [Semantic Versioning](https://semver.org/lang/de/).

## [Unreleased]

## [2.2.2] - 2027-01-01

### Behoben

- **Eingabefelder nach Löschen/Bestätigen in der Desktop-App nicht mehr bearbeitbar**: Alle nativen `window.confirm()`- und `window.prompt()`-Dialoge (21 Stellen u. a. in Datenbank, Navigator, Organizer, Denkbrett, Papierkorb, Snapshots und Kommentaren) wurden durch ein eigenes, Theme-kompatibles React-Dialog-Modal (`DialogModal` / `useDialogStore`) ersetzt. Damit bleibt der Eingabefokus unter Windows/Electron nach Lösch- und Bestätigungsdialogen stabil, und auch Kommentar- sowie Denkbrett-Eingabedialoge funktionieren in der Desktop-App zuverlässig.

## [2.2.1] - 2027-01-01

### Hinzugefügt

- **Linux Desktop-Pakete (`.AppImage` & `.deb`)**: `desktop/electron-builder.yml`, `desktop/scripts/stage-app.mjs`, `npm run dist:linux` und der GitHub-Release-Workflow erzeugen nun automatisch native Linux-Pakete (`Kladde-*-x64.AppImage` & `Kladde-*-x64.deb`) zusätzlich zu den Windows-Installern.

## [2.2.0] - 2027-01-01

### Hinzugefügt

- **Neues Einstellungsmenü im Antigravity-Stil**: Zweispaltiges Layout mit gruppierter Seitenleiste (*Voreinstellungen*, *Schreibwerkzeuge*, *System & Daten*), Live-Suche über alle Optionen, Auswahlkarten für Editor-Layout & Farbschema (Hell, Sepia, Dunkelmodus inkl. Farbvorschau), Segmented-Controls, Pill-Switches, Live-Schriftvorschau, integrierter Tastenkürzel-Übersicht, Standardwerte-Reset (ohne den Projektordner zu ändern) sowie Öffnen per `Strg+,` und Schließen per `Esc`.
- **Responsive Modul-Navigation**: Schmale Fenster schalten die Modul-Tabs (*Schreiben*, *Organizer*, *Zeitstrahl*, *Denkbrett*, *Datenbank*, *Statistik*, *Export & Backups*) automatisch auf ein Dropdown-Menü um, sodass *Minimieren*, *Maximieren* und *Schließen* in der Desktop-App jederzeit sichtbar bleiben.

### Geändert

- **Theme-Umschalter verschoben**: Die Auswahl zwischen *Hell*, *Sepia* und *Dunkelmodus* liegt nun übersichtlich unter *Einstellungen → Darstellung* statt in der Haupt-Menüleiste; die Electron-Hintergrundfarbe wird dabei zentral synchronisiert.
- **Tastenkürzel-Übersicht & Projektordner-Sync**: `SHORTCUT_GROUPS` wurde zentralisiert und um `Strg+,` sowie `Strg+Shift+N` ergänzt; der Projektordner-Entwurf in den Einstellungen aktualisiert sich nun beim erneuten Öffnen zuverlässig.

## [2.1.0] - 2027-01-01

### Hinzugefügt

- **Kapitel-Wortziele & Projekt-Notizbuch**: Optionale Wortziele pro Kapitel mit Mini-Fortschrittsbalken im Navigator sowie ein globales Projekt-Notizbuch (`Strg+Shift+N`) mit Zeitstempel und Zwischenablage-Export.
- **Offline-Typografie- & Tippfehlerprüfung**: 100 % lokale Prüfung auf doppelte Wörter, doppelte Leerzeichen, Leerzeichen vor/nach Satzzeichen, alte Rechtschreibung (`daß` → `dass`), ungeschlossene Anführungszeichen/Klammern und gemischte Anführungszeichen inkl. Ein-Klick- und Sammel-Korrektur in der Stilanalyse.
- **Desktop-Feinschliff**: Persistente Fenstergröße/-position mit Multi-Monitor-Schutz (`windowState.ts`), Theme-synchronisierte Start-Hintergrundfarbe ohne helles Aufblitzen, polierter Schreibfokus-Button im rahmenlosen Fenster und „Über Kladde“-Infozeile in den Einstellungen.

### Behoben

- **CI-Teststabilität bei Auto-Snapshots**: Laufende Hintergrund-Auto-Snapshots werden nun nachverfolgt und beim Bereinigen abgewartet, wodurch die sporadische `ENOTEMPTY`-Race-Condition in den Server-Tests behoben wurde.

## [2.0.1] - 2026-12-31

### Geändert

- Rahmenlose Desktop-App ohne schwarze Windows-Titelleiste und ohne zusätzliche Menüleiste; die bestehende Kladde-Leiste dient nun als ziehbare Titelleiste mit integrierten Buttons für **Minimieren**, **Maximieren / Wiederherstellen** und **Schließen** (an alle 3 Themes angepasst).

## [2.0.0] - 2026-12-31

### Hinzugefügt

- **Eigenständige Desktop-App & Windows-Installer (`@kladde/desktop`)**: Electron-Desktop-App mit deutschem Menü, nativem Windows-Ordner-Auswahldialog, eigenem Icon, Single-Instance-Lock, schreibschutz-sicherer Projekt-Ablage (`Dokumente\Kladde` & `userData`) und automatischem GitHub-Actions-Release-Job für `Kladde-Setup-2.0.0.exe` (NSIS-Installer) und `Kladde-Portable-2.0.0.exe`.
- **Korkwand-Ansicht & 5 Buch-Vorlagen**: Taktile Indexkarten-Ansicht (Korkwand) mit Drag-&-Drop im Organizer sowie 5 fertige Roman-/Sachbuch-Vorlagen (*Leeres Buch*, *Drei-Akt-Struktur*, *Heldenreise*, *Krimi*, *Sachbuch*) im Projekt-Hub.
- **Szenen-Versionen, Projekt-Wörterbuch & Bundle-Optimierung**: Individuelle Szenen-Versionen mit Inline-Diff & sicherer Wiederherstellung im neuen Inspector-Tab *Versionen*, automatischer Schutz aller Datenbank-Namen/Aliase in der Stilanalyse sowie Vite-Code-Splitting ohne Chunk-Größenwarnung.

## [1.6.0] - 2026-12-31

### Hinzugefügt

- **EPUB-3-E-Book-Export & Word-Import (`.docx`)**: Standardkonformer EPUB-3-Export (unkomprimierter `mimetype`, `nav.xhtml`/`toc.ncx`, Buch-CSS, Kapitel-XHTML) sowie `.docx`-Import-Assistent mit Kapitel-/Szenen-Vorschau.
- **Projekt-Papierkorb (Soft-Delete & Wiederherstellung)**: Gelöschte Szenen werden inklusive Text, Klemmbrett-Notizen und Kommentaren in `trash.json` gesichert und lassen sich über den Papierkorb im Navigator wiederherstellen oder endgültig löschen.
- **Geteilte Ansicht (Referenz-Pane im Editor)**: Einblendbare Seitenansicht neben dem Manuskript-Editor für beliebige Referenz-Szenen (inkl. Klemmbrett-Notizen) oder Datenbank-Steckbriefe (Figuren, Orte, Gegenstände, Recherche).

## [1.5.0] - 2026-12-31

### Hinzugefügt

- **Projekt-Archiv Export & Import (`.kladde.zip`)**: Packt komplette Buchprojekte (Manuskript, Klemmbrett-Notizen, Kommentare, Datenbank, Zeitstrahl, Denkbretter und Bild-Assets) in ein portables ZIP-Archiv und importiert sie mit Zip-Slip-/Zip-Bomb-Schutz und Schema-Validierung.
- **Lesemodus & Pacing-/POV-Analyse**: Durchgehender, ablenkungsfreier Buch-Lesemodus (mit Kapitelauswahl, Schriftgröße und „Szene bearbeiten“-Direktsprung) sowie Szenen-Rhythmus-/Dialog-Anteil-Chart und Perspektiv-Verteilung (POV-Balance) im Statistik-Dashboard.
- **Zeitstrahl-Filter, Spur-Drag-&-Drop & Projektweites Ersetzen**: Figuren-/Status-Filter, Inline-Bearbeitung von Handlungssträngen und Drag-&-Drop zwischen Spuren im Zeitstrahl; mark-erhaltendes Suchen & Ersetzen im gesamten Buch (`Strg+K`) mit Treffervorschau und automatischem Sicherheits-Snapshot.

## [1.4.0] - 2026-12-31

### Hinzugefügt

- **Exposé- & Pitch-Generator (DOCX & Markdown)**: Erzeugt verlagsfertige Exposés mit Eckdaten (Wörter, Normseiten, Genre), optionalem Klappentext/Pitch & Zielgruppe, Hauptfiguren, Handlungssträngen und Kapitel-/Szenen-Handlungsübersicht.
- **Offline-Thesaurus & Wortfrequenz („Wortschatz“-Tab)**: 100 % lokales deutsches Synonym-Wörterbuch (47 Bedeutungsfelder / über 800 Wörter inkl. Beugungserkennung und Ein-Klick-Ersetzen im Editor) sowie Top-15-Wortfrequenz-Analyse pro Szene.
- **Organizer- & Denkbrett-Upgrades**: Spalten-Sortierung, Mehrfachauswahl mit Sammel-Aktionen (Status & Handlungsstrang) und Excel-kompatibler CSV-Export im Organizer; Umbenennen und Vektor-SVG-Export für Denkbretter.

## [1.3.0] - 2026-12-31

### Behoben

- **Mehrfach-Erzeugung von Beispielprojekten**: Im Hauptmenü können durch schnelles Mehrfachklicken oder parallele Anfragen keine doppelten Beispielprojekte mehr entstehen (synchroner Server-Mutex + Duplikatschutz + Frontend-In-Flight-Sperre sowie Umschalten auf *„Beispielprojekt öffnen“*, sobald eines vorhanden ist).
- **Leerer PDF-/Druckexport**: Die Druckvorschau wird nun über ein React-Portal direkt in `document.body` außerhalb von `.app-shell` gerendert, ergänzt um korrigierte `@media print`-Regeln für vollständige, nicht leere Ausdrucke.
- **Kapitelauswahl & Blob-Download im Export**: Veraltete Kapitelauswahl nach einem Projektwechsel wird nun sauber synchronisiert, und Blob-URLs werden erst verzögert freigegeben (`URL.revokeObjectURL`), damit Downloads zuverlässig abgeschlossen werden.

### Hinzugefügt

- **Nativer serverseitiger PDF-Export**: Direkter PDF-Download über `pdfkit` für die Formate *DIN A4*, *Taschenbuch A5* und *Normseite 30×60*.
- **Schreib-Sprint-Timer**: Neues Widget in der Statusleiste mit Voreinstellungen (15 / 25 / 45 Min) oder freier Dauer, optionalem Wortziel und Fortschrittsanzeige.
- **Tastenkürzel-Übersicht**: Ein neues Modal mit allen wichtigen Tastenkürzeln, aufrufbar über `Shift+?` (außerhalb von Eingabefeldern und Editor).
- **Suche & Sortierung im Projekt-Hub**: Projekte im Hauptmenü lassen sich nun durchsuchen und sortieren.

## [1.2.0] - 2026-12-31

### Hinzugefügt

- **Szenen-Werkzeuge (Teilen, Duplizieren & Zusammenführen)**: Szenen lassen sich nun direkt an der Cursor-Position im Editor teilen, im Navigator duplizieren sowie mit der nächsten Szene im selben Kapitel zusammenführen (inklusive Erhalt und Deduplizierung von Klemmbrett-Notizen und Inline-Kommentaren).
- **Visueller Snapshot-Vergleich**: Neuer Endpunkt `GET /api/projects/:id/snapshots/:snapId/diff` und ein integriertes Diff-Modal in der Export/Backup-Ansicht mit Gesamt-Wort-Delta, Übersicht über geänderte, neue und gelöschte Szenen, zeilenweisem Vergleich sowie direkter Wiederherstellung aus dem Modal heraus.
- **Manuskript-Konsistenzprüfer & Serienbibel-Export**: Neuer Tab *„Prüfbericht“* in der Datenbank zur automatischen Prüfung auf Strukturfehler (leere Kapitel, Szenen ohne Text/Zusammenfassung/POV/Handlungsstrang, defekte Referenzen), Zeitstrahl-Datumsfehler, verwaiste Einträge, doppelte Aliase und offene Kommentare — jeweils mit Direkt-Sprung zur betroffenen Szene oder zum Eintrag. Ergänzt durch den Export der gesamten Serienbibel als Markdown-Datei (`.md`).

## [1.1.0] - 2026-12-31

### Hinzugefügt

- **Schreibstatistik-Dashboard**: Neue Ansicht *„Statistik“* mit Kennzahlen zu Gesamtwörtern, Ziel-Fortschritt, Normseiten, geschätzter Lesezeit, aktueller und längster Schreibserie (Streaks) sowie heutigem Tagesziel. Interaktives 14-Tage-Balkendiagramm mit Tagesziel-Linie und Tooltips, Kapitel- und Status-Auswertung, Top-Figuren/Orte mit Direktnavigation sowie direkter Anpassung von Gesamt- und Tageswortziel.
- **Deutsche Typografie im Editor**: Automatische typografische Anführungszeichen (`„…“` oder umschaltbar `»…«`), Gedankenstrich (`--` → `–`) und Auslassungspunkte (`...` → `…`) während des Tippens, ohne Rückgängig (`Strg+Z`) oder die Textauswahl zu beeinträchtigen.
- **Schreibmaschinen-Modus**: Umschaltbare *„Schreibmaschine“*-Funktion in der Werkzeugleiste, die die aktive Cursorzeile sanft vertikal im Editor zentriert.
- **Stilanalyse v2**: Neue Prüfung auf wiederholte Satzanfänge in aufeinanderfolgenden Sätzen (`Wiederholter Satzanfang`) unter der Kategorie *Wiederholungen*. Im Stilanalyse-Panel wurden zudem ein *„Alle ein / Alle aus“*-Schalter für Kategorien sowie eine Ein-Klick-Schaltfläche *„Wort ignorieren“* bei Füllwort- und Wiederholungsfunden ergänzt.
- **CI/CD & Release-Automatisierung**: GitHub Actions Workflows für kontinuierliche Tests/Builds (Linux & Windows) und automatisierte GitHub Releases samt Archiv-Paketierung bei Versions-Tags, Dependabot-Updates sowie deutsche PR-Vorlage.

## [1.0.0] - 2026-12-21

### Hinzugefügt

- **Manuskript-Editor & Klemmbrett**: Kapitel- und Szenen-Navigator mit Drag-&-Drop, Wortzielen, Inline-Kommentaren, Suchen & Ersetzen (`Strg+F`), projektweiter Suche (`Strg+K`), Schreibfokus (`F11`) sowie umschaltbarer Papierblatt-Ansicht (Buchseite / Normseite 30×60) und Fließtext-Modus.
- **Offline-Stilanalyse & Lesbarkeit (DE/EN)**: Echtzeit-Prüfung auf Füllwörter, gebeugte Wortwiederholungen (mit Stoppwort-Filter und Stemmer), Passiv, überlange Sätze, Adjektive, Nominalstil, Klischees und Dialog-Anteil; Lesbarkeitsindizes nach Flesch-Amstad und Wiener Sachtextformel (WSTF 1); eigene Wortlisten und optionale Anbindung an einen lokalen LanguageTool-Server.
- **Datenbank für Figuren, Orte, Gegenstände & Recherche**: Steckbriefe mit benutzerdefinierten Feldern, lokal gespeicherten Bildern, Aliasen/Spitznamen, automatischer Namenserkennung mit Hover-Steckbrief im Text, Szenen-Auftrittsliste und interaktivem SVG-Beziehungsgraph.
- **Organizer**: Tabellenansicht der Kapitel- und Szenenstruktur mit Inline-Bearbeitung, Filtern, Wort-/Normseiten-Summen und kapitelübergreifender Sortierung.
- **Zeitstrahl**: Mehrspur-Ansicht mit frei anlegbaren Handlungssträngen, automatischer Szenen-Synchronisation und freien Hintergrund-Ereignissen.
- **Denkbrett**: Pinnwände pro Buchprojekt mit Pan-&-Zoom-Canvas, Raster, farbigen Karten, Gruppen, beschrifteten Pfeilverbindungen und Direktlinks zu Szenen oder Datenbank-Einträgen.
- **Export, Import & Backups**: Export als Word-Datei (`.docx`, Buchformat oder Normseite 30×60 nach VG Wort), Satz-/Druckvorschau für PDF-Ausgabe und Markdown (`.md`); Import von `.md`- und `.txt`-Manuskripten; atomares Speichern sowie automatische und manuelle Snapshot-Backups.
- **Darstellung & Beispielprojekt**: Drei Farbschemata (*Hell / Warmes Papier*, *Sepia*, *Dunkelmodus*) sowie das automatisch erstellte deutsche Beispielprojekt *„Schatten über dem Nebelhafen“*.

### Behoben

- Auswahl springt beim Tippen im Manuskript-Editor nicht mehr auf eine alte Stilanalyse-Fundstelle zurück.

[Unreleased]: https://github.com/Thomas-bent/Kladde/compare/v2.2.2...HEAD
[2.2.2]: https://github.com/Thomas-bent/Kladde/compare/v2.2.1...v2.2.2
[2.2.1]: https://github.com/Thomas-bent/Kladde/compare/v2.2.0...v2.2.1
[2.2.0]: https://github.com/Thomas-bent/Kladde/compare/v2.1.0...v2.2.0
[2.1.0]: https://github.com/Thomas-bent/Kladde/compare/v2.0.1...v2.1.0
[2.0.1]: https://github.com/Thomas-bent/Kladde/compare/v2.0.0...v2.0.1
[2.0.0]: https://github.com/Thomas-bent/Kladde/compare/v1.6.0...v2.0.0
[1.6.0]: https://github.com/Thomas-bent/Kladde/compare/v1.5.0...v1.6.0
[1.5.0]: https://github.com/Thomas-bent/Kladde/compare/v1.4.0...v1.5.0
[1.4.0]: https://github.com/Thomas-bent/Kladde/compare/v1.3.0...v1.4.0
[1.3.0]: https://github.com/Thomas-bent/Kladde/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/Thomas-bent/Kladde/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/Thomas-bent/Kladde/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/Thomas-bent/Kladde/releases/tag/v1.0.0
