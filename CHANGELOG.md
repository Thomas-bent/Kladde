# Changelog

Alle wesentlichen Änderungen an **Kladde** werden in dieser Datei dokumentiert.

Das Format basiert auf [Keep a Changelog](https://keepachangelog.com/de/1.1.0/),
und dieses Projekt folgt [Semantic Versioning](https://semver.org/lang/de/).

## [Unreleased]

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

[Unreleased]: https://github.com/Thomas-bent/Kladde/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/Thomas-bent/Kladde/releases/tag/v1.0.0
