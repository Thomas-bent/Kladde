# AGENTS.md — Kladde

Diese Datei beschreibt die verbindlichen Arbeitsregeln für Coding-Agenten in diesem Repository (**Kladde**, `Thomas-bent/Kladde`).

## 1. Projekt-Leitlinien

- **Zweck:** 100 % lokales, offline-fähiges deutsches Schreibprogramm für Romane, längere Texte und Buchprojekte (inspiriert von Papyrus Autor).
- **Keine KI im Produkt:** Keine LLM-Integrationen, keine Cloud-Abhängigkeit, keine Telemetrie. Der optionale lokale LanguageTool-Proxy bleibt standardmäßig deaktiviert.
- **Sprache:**
  - Oberfläche, Dokumentation, Nutzertexte, Fehlermeldungen und diese Datei: **Deutsch**.
  - Code-Bezeichner, Typen, API-Routen und Commit-Messages: **Englisch** (Conventional Commits).
- **Datenhaltung:** Projekte liegen als lesbare Ordner mit atomar geschriebenen JSON-Dateien auf der Festplatte (`projects/`). Bestehende Projektdateien müssen abwärtskompatibel bleiben.

## 2. Monorepo-Struktur

Kladde ist ein npm-Workspace-Monorepo:

- `packages/shared` (`@kladde/shared`) — Kanonische Typen, Zod-Schemas (`schemas.ts`), Offline-Stil-/Lesbarkeits-Engine (Flesch-Amstad, WSTF 1), deutscher Thesaurus, Wortfrequenz, Offline-Orthografieprüfung, Entitäten-Matcher sowie Pacing-, Statistik-, Sprint-, Template-, Szenen- und Import-Logik. **Muss vor `typecheck` und `test` gebaut werden (`npm run build:shared`).**
- `server` (`@kladde/server`) — Express-4-Backend mit atomarer JSON-Speicherung, Snapshots & Diff, Projekt-Papierkorb, Szenen-Revisionen, Exporten (DOCX, PDF via `pdfkit`, EPUB3, Markdown, Exposé, Story-Bible), Importen (`.md`, `.txt`, `.docx`, `.kladde.zip`), Konsistenzprüfung und optionalem LanguageTool-Proxy.
- `client` (`@kladde/client`) — React-18-Oberfläche mit Vite 6, TipTap/ProseMirror und Zustand. Drei Farbschemata (Hell, Sepia, Dunkel), umschaltbar zwischen Papierblatt- und Fließtext-Editor, Klemmbrett, Split-Referenz, Organizer/Corkboard, Zeitstrahl, Denkbrett, Datenbank inkl. Beziehungsgraph, Statistik und Lesemodus.
- `desktop` (`@kladde/desktop`) — Rahmenlose Electron-33-Windows-App (`frame: false`, `thickFrame: true`, Fenstersteuerung in `TopBar`), lokales Backend auf freiem Port, NSIS-Installer und portable `.exe` (`desktop/electron-builder.yml`).

## 3. Build-, Test- & Verifikationsbefehle

### Pflichtprüfung vor jedem PR

```powershell
npm run build:shared
npm run typecheck
npm test
npm run build
```

In **Windows PowerShell 5.1** kein `&&` oder `||` verwenden, sondern Befehle mit `;` trennen und `$LASTEXITCODE` prüfen:

```powershell
npm run build:shared; if ($LASTEXITCODE -eq 0) { npm run typecheck }; if ($LASTEXITCODE -eq 0) { npm test }; if ($LASTEXITCODE -eq 0) { npm run build }
```

### Zusätzliche Befehle bei `desktop/`-Änderungen

- `npm run build:desktop` — kompiliert den Electron-Main-/Preload-Prozess
- `node desktop/scripts/stage-app.mjs` — prüft das gepackte Runtime-Bundle
- `npm run dist:win` — baut Windows-Installer (`Kladde-Setup-*.exe`) und Portable-Version in `desktop/release/`

### Bekannte Fallstricke

- **Server-Tests:** Immer isolierte Temp-Ordner nutzen, `autoBackupIntervalMinutes: 0` setzen und vor `fs.rm` auf offene Auto-Snapshots warten (`waitForPendingAutoSnapshots()`), sonst drohen `ENOTEMPTY`-Race-Conditions auf Linux/Windows.
- **TipTap/ProseMirror:** Programmgesteuerte Dekorationen und Selektionen immer mit `.setMeta('addToHistory', false)` versehen. Sprungmarken (`jumpToMatch`) nach einmaligem Ausführen sofort zurücksetzen, damit kein Text dauerhaft markiert bleibt.
- **Bundle-Größe:** Den Client-Build sauber halten; keine neuen Vite-Chunk-Warnungen (`> 500 kB`) einführen.
- **Git in PowerShell:** `git push` schreibt Fortschritt auf `stderr` — daher nicht mit `2>&1` umleiten.

## 4. Git-, Branch-, PR- & Release-Workflow

- **Kein direktes Pushen auf `main`:** Jede Änderung (Features, Bugfixes, Chore, Doku) läuft über einen kurzen Branch und einen Pull Request gegen `main`.
- **Branch-Benennung:** `feat/<thema>`, `fix/<thema>`, `chore/<thema>`.
- **Conventional Commits:** `feat:`, `fix:`, `chore:`, `docs:`, `refactor:`, `test:` (optional mit Scope, z. B. `fix(server): ...`).
- **PR-Pflicht & CI:** Ein PR wird erst gemergt, wenn die GitHub-CI (`Build & Test` auf `ubuntu-latest` und `windows-latest`, Node 22) grün ist.
- **Squash-Merge & Aufräumen:**
  - Auf GitHub ist `delete_branch_on_merge` aktiv — Remote-Branches verschwinden automatisch beim Merge.
  - Standard-Merge: `gh pr merge <nr> --squash --delete-branch`.
  - Nach jedem Merge lokal aufräumen: `git checkout main`, `git pull --ff-only`, `git fetch --prune`, lokalen Branch mit `git branch -d <branch>` löschen (meldet Git nach einem Squash-Merge „not fully merged“, nach bestätigtem `git pull --ff-only` mit `git branch -D <branch>` entfernen).
- **GitHub-CLI:** `gh` und `git` nicht in derselben Shell-Zeile mischen; keine Tokens ausgeben oder loggen.
- **Releases:**
  1. Version in `package.json` erhöhen und `CHANGELOG.md` aktualisieren (per PR auf `main`).
  2. Nach dem Merge SemVer-Tag `vX.Y.Z` auf `main` setzen und pushen.
  3. `.github/workflows/release.yml` erstellt automatisch das GitHub Release inkl. Archiv und Windows-Installern.

## 5. Swarm- & Parallel-Regeln

- **Selbstständige Entscheidung (kein erneutes `/swarm` nötig):**
  - Sobald in einer Konversation ein Swarm aktiv ist, entscheidet der Agent **selbstständig**, ob eine Aufgabe parallelisiert wird — der Nutzer muss nicht jedes Mal extra dazu auffordern.
  - **Wann parallelisieren:** Nur bei größeren, klar trennbaren Arbeitspaketen (z. B. Feature-Runden mit mehreren unabhängigen Bereichen über `shared`/`server`/`client`/`desktop` oder paralleler Umsetzung + Verifikation).
  - **Wann nicht parallelisieren:** Kleine Bugfixes, Doku-/Konfigurationsänderungen oder fokussierte Einzel-Tasks immer direkt erledigen — keine Worker für Kleinkram anlegen.
  - *(In brandneuen Konversationen ohne aktiven Swarm darf ein neuer Swarm plattformseitig erst nach einmaligem `/swarm` gestartet werden; bis dahin bei Bedarf sparsam normale Subagents via `invoke_subagent` nutzen.)*
- **Kleiner fester Rollen-Pool statt Wegwerf-Worker (max. 2–3 aktive Rollen):**
  - **Niemals** pro Runde 4–5 neue Einmal-Worker erstellen und wieder beenden (`retired`-Flut vermeiden).
  - Vor jedem `add` zuerst `swarm(action: "status")` prüfen und vorhandene `waiting`- oder `stopped`-Worker per `@<name>` auf dem Board wiederverwenden — schlafende `waiting`-Worker verbrauchen keine Tokens.
  - Maximal **2–3 feste Arbeitsrollen** anlegen und dauerhaft weiterverwenden (plus ggf. ein vorhandener `monitor`), z. B.:
    - `core` (`packages/shared`, `server`, `desktop`)
    - `ui` (`client`)
    - `verifier` (Read-only Review, Tests, QA — `workspace: "inherit"`)
  - **Kein `kill` als Pause:** Feste Rollen-Worker nach Rundenende einfach in `waiting` ruhen lassen, statt sie zu killen und in der nächsten Runde neu zu erstellen. Nur echte Einmal-Helfer oder defekte Worker dauerhaft beenden (und erst nach Integration ihrer Änderungen).
  - **Sauberer Start bei Wiederverwendung:** Wird ein bestehender `share`-Worker für eine neue Runde aufgeweckt, synchronisiert er seinen Arbeitsstand zuerst sauber auf das aktuelle `main`, bevor er neue Änderungen beginnt.
- **Strikte Dateizuständigkeit:** Zwei parallele Worker bearbeiten niemals gleichzeitig dieselbe Datei.
- **Keine Remote-Swarm-Branches:** Temporäre `swarm-*`-Branches bleiben rein lokal, werden **nie** auf `origin` gepusht und nach der Integration lokal gelöscht.
- **Gebündelte Integration:** Eine Swarm-Runde landet als **ein** geprüfter Integrations-PR gegen `main` (grüne Tests, Typecheck, Build und CI).

## 6. Graphify Labs (Code- & Impact-Analyse)

Dieses Repository ist an **Graphify Labs** angebunden (`Thomas-bent/Kladde`, Workspace `thomas-s-workspace-338edb`).

- **Wann nutzen:** Vor Architekturfragen, Refactorings, Symbolsuche, Aufrufer-Analysen und Change-Impact zuerst die Graphify-MCP-Tools abfragen:
  - `query_graph` — Code- und Architekturfragen
  - `graphify_find` / `graphify_node` — Symbole finden und inspizieren
  - `graphify_callers` / `graphify_trace` — Aufrufer und Aufrufpfade prüfen
  - `graphify_file_neighbors` / `graphify_imports_exports` — Datei-Abhängigkeiten
  - `graphify_impact` — Auswirkungsanalyse vor Änderungen
  - `graphify_tests_for` — zugehörige Tests finden
  - `recall` — gespeicherte Repository-Entscheidungen abrufen
- **Verbindliche Prüfpunkte:**
  - `repository_id` nie erfinden — immer aus `list_repositories` beziehen (oder `Thomas-bent/Kladde` übergeben).
  - Bei `graphify_node` das Feld `resolved` prüfen: `resolved: semantic` ist nur ein Vorschlag und muss vor Aussagen oder Edits in den lokalen Dateien verifiziert werden.
  - Eine leere Caller-Liste bedeutet nur, dass im Index keine passenden Aufrufer stehen — sie beweist nicht, dass ein Symbol unbenutzt ist.
  - Der Graph beschreibt den zuletzt indexierten Stand; vor Edits immer die aktuellen lokalen Dateien lesen.
  - `remember` nur auf ausdrücklichen Wunsch des Nutzers aufrufen; `set_workspace` nie ohne Zustimmung ändern.

## 7. Schutzregeln & Tabus

- **`Pruefung/` niemals anfassen:** Der ungetrackte Ordner `Pruefung/` im Repo-Root darf weder gelesen, verändert, gestagt, committet noch gelöscht werden.
- **Kein blindes Staging:** Niemals `git add -A` oder `git add .` verwenden — Dateien immer explizit angeben.
- **Keine Benutzerdaten oder Build-Artefakte committen:** `projects/`, `app-settings.json`, `desktop/release/` und `desktop/app/` bleiben in `.gitignore`.
- **Keine ungeprüften Major-Updates:** `.github/dependabot.yml` gruppiert nur Minor- und Patch-Updates und ignoriert Major-Bumps. Größere Upgrades (z. B. TipTap v3, Zod v4, Vite v8, TypeScript v7) erfolgen nur bewusst in einem eigenen Migrations-PR.
- **Schreibaktionen nach außen:** PR-Merges, Schließen von PRs, Löschen von Remote-Branches oder Releases nur im Rahmen der ausdrücklich gewünschten Aufgabe ausführen und entstandene URLs berichten.
