import {
  calculateNormseiten,
  formatNormseiten,
  SCENE_STATUS_LABELS,
  type ProjectDatabase,
  type ProjectMeta
} from '@kladde/shared';

const CSV_HEADERS = [
  'Kapitel',
  'Szene',
  'Zusammenfassung',
  'Status',
  'POV',
  'Ort',
  'Handlungsstrang',
  'Zeitpunkt',
  'Reihenfolge',
  'Wörter',
  'Normseiten'
];

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;
const CSV_NEEDS_QUOTE_RE = /[;"\r\n]/;

function neutralizeFormulaInjection(value: string): string {
  return FORMULA_PREFIX_RE.test(value) ? `'${value}` : value;
}

function escapeCsvCell(raw: string | number): string {
  const safe = neutralizeFormulaInjection(String(raw));
  if (CSV_NEEDS_QUOTE_RE.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function generateOrganizerCsv(
  project: ProjectMeta,
  database: ProjectDatabase,
  charsPerPage: 1500 | 1800 = 1500
): string {
  const entityNames = new Map(database.entities.map((e) => [e.id, e.name]));
  const plotlineNames = new Map(project.plotlines.map((p) => [p.id, p.name]));

  const rows: string[] = [CSV_HEADERS.map(escapeCsvCell).join(';')];

  for (const chapter of project.chapters) {
    for (const scene of chapter.scenes) {
      const pov = scene.povEntityId ? (entityNames.get(scene.povEntityId) ?? '') : '';
      const location = scene.locationEntityId ? (entityNames.get(scene.locationEntityId) ?? '') : '';
      const plotline = scene.plotlineId ? (plotlineNames.get(scene.plotlineId) ?? '') : '';
      const status = SCENE_STATUS_LABELS[scene.status] ?? scene.status;
      const normseiten = formatNormseiten(calculateNormseiten(scene.charCount, charsPerPage));

      const cells: (string | number)[] = [
        chapter.title,
        scene.title,
        scene.summary,
        status,
        pov,
        location,
        plotline,
        scene.timelineDate ?? '',
        scene.timelineOrder,
        scene.wordCount,
        normseiten
      ];

      rows.push(cells.map(escapeCsvCell).join(';'));
    }
  }

  return `\uFEFF${rows.join('\r\n')}`;
}
