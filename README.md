# Kladde

Lokales Schreibprogramm für längere Texte, Romane und Buchprojekte — komplett offline, ohne KI-Funktionen. Jedes Projekt wird als normaler, lesbarer Ordner mit JSON-Dateien auf der Festplatte abgelegt.

## Funktionen

- **Manuskript-Editor & Klemmbrett**  
  Kapitel- und Szenen-Navigator mit Drag-&-Drop, Wortzielen, Inline-Kommentaren, Suchen & Ersetzen (`Strg+F`), projektweiter Suche (`Strg+K`) und Schreibfokus (`F11`). In den Einstellungen umschaltbar zwischen **Papierblatt-Ansicht** (Buchseite oder Normseite 30×60 mit seitlichem Klemmbrett) und **Fließtext-Modus**.
- **Stilanalyse & Lesbarkeit (offline)**  
  Prüft in Echtzeit auf Deutsch und Englisch: Füllwörter, gebeugte Wortwiederholungen (mit Stoppwort-Filter und Stemmer), Passiv, überlange Sätze, Adjektive, Nominalstil, Klischees und Dialog-Anteil. Berechnet Flesch-Amstad und Wiener Sachtextformel (WSTF 1). Eigene Wortlisten lassen sich in den Einstellungen pflegen. Optional kann ein lokaler LanguageTool-Server angebunden werden (standardmäßig deaktiviert).
- **Figuren-, Orts-, Gegenstände- & Recherche-Datenbank**  
  Steckbriefe mit eigenen Feldern, lokal gespeicherten Bildern, Aliasen/Spitznamen, automatischer Namenserkennung mit Hover-Steckbrief im Text, Szenen-Auftrittsliste und interaktivem SVG-Beziehungsgraph.
- **Organizer**  
  Tabellenansicht derselben Kapitel- und Szenenstruktur mit Inline-Bearbeitung, Filtern, Wort-/Normseiten-Summen und kapitelübergreifender Sortierung.
- **Zeitstrahl**  
  Mehrspur-Ansicht mit frei anlegbaren Handlungssträngen. Szenen werden automatisch synchronisiert; zusätzlich lassen sich freie Hintergrund-Ereignisse anlegen (sortierbar nach Reihenfolge oder Datum).
- **Denkbrett**  
  Mehrere Pinnwände pro Buchprojekt mit Pan-&-Zoom-Canvas, Raster, farbigen Karten, Gruppen, beschrifteten Pfeilverbindungen und Direktlinks zu Szenen oder Datenbank-Einträgen.
- **Export, Import & Backups**  
  Export als Word-Datei (`.docx`, Buchformat oder Normseite 30×60 nach VG Wort), Satz-/Druckvorschau für PDF-Ausgabe (A4, Taschenbuch A5, Normseite) und Markdown (`.md`). Import von `.md`- und `.txt`-Manuskripten mit Kapitel-/Szenen-Vorschau. Atomares Speichern sowie automatische und manuelle Snapshot-Backups (inkl. Sicherung vor jeder Wiederherstellung).
- **Darstellung**  
  Drei Farbschemata: *Hell (Warmes Papier)*, *Sepia* und *Dunkelmodus*.

## Starten

Voraussetzung: Node.js (getestet mit v24).

```bash
npm install
npm run dev
```

Danach im Browser **http://localhost:5173** öffnen (das lokale Backend läuft auf `http://127.0.0.1:3001`).

Beim ersten Start legt Kladde automatisch das deutsche Beispielprojekt *„Schatten über dem Nebelhafen“* im Ordner `projects/` an. Der Projektordner lässt sich in den Programmeinstellungen ändern.

## Desktop-App (Windows)

Kladde lässt sich als eigenständige Electron-Desktop-App mit lokal integriertem Backend und nativem Windows-Ordnerdialog starten oder als Installer bauen:

- `npm run dev:desktop` — Baut alle Workspaces und startet Kladde als Desktop-App
- `npm run dist:win` — Erzeugt Windows-Installer (`Kladde-Setup-*.exe`) und portable Version (`Kladde-Portable-*.exe`) in `desktop/release/`

Fertige Windows-Installer (`Kladde-Setup-*.exe` & `Kladde-Portable-*.exe`) werden bei jedem Release-Tag automatisch an die [GitHub Releases](https://github.com/Thomas-bent/Kladde/releases) angehängt.

## Weitere Skripte

- `npm run typecheck` — TypeScript-Prüfung über alle Workspaces
- `npm test` — Unit- und API-Integrationstests (Vitest)
- `npm run build` — Produktions-Build (`shared`, `server`, `client`)

## Projektstruktur

- `packages/shared` — Gemeinsame Typen, Zod-Schemas, Stilanalyse, Entitäten-Matcher, Normseiten- und Import-Logik
- `server` — Lokales Node.js-/Express-Backend (Dateispeicherung, Snapshots, DOCX-/Markdown-Export, Bild-Uploads, optionaler LanguageTool-Proxy)
- `client` — React-/TypeScript-Oberfläche (Vite, TipTap/ProseMirror, Zustand)
