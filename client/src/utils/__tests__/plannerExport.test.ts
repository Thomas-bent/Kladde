import { describe, expect, it } from 'vitest';
import type { Pinboard, ProjectDatabase, ProjectMeta } from '@kladde/shared';
import { generateOrganizerCsv } from '../organizerCsv';
import { generatePinboardSvg } from '../pinboardSvgExport';

const sampleProject: ProjectMeta = {
  id: 'proj_test',
  title: 'Der Nebel über Kiel',
  subtitle: '',
  author: 'Anna Autorin',
  language: 'de',
  genre: 'Krimi',
  coverColor: '#8C5A3C',
  wordGoal: 50000,
  dailyWordGoal: 1000,
  writingLog: {},
  plotlines: [
    { id: 'pl_main', name: 'Hauptfall', color: '#8C5A3C', description: '' },
    { id: 'pl_sub', name: 'Privat; Nebenstrang', color: '#3E6F64', description: '' }
  ],
  chapters: [
    {
      id: 'ch_1',
      title: 'Kapitel 1: Der Fund',
      summary: '',
      scenes: [
        {
          id: 'sc_1',
          title: 'Am Pier',
          summary: 'Erste Zeile;\nZweite "Zeile" mit Zitat',
          status: 'ueberarbeitet',
          povEntityId: 'ent_anna',
          locationEntityId: 'ent_pier',
          plotlineId: 'pl_main',
          timelineDate: 'Tag 1',
          timelineOrder: 1,
          wordCount: 842,
          charCount: 3000
        },
        {
          id: 'sc_2',
          title: '=SUM(A1)',
          summary: '+HYPERLINK("http://evil")',
          status: 'entwurf',
          povEntityId: 'ent_missing',
          locationEntityId: undefined,
          plotlineId: 'pl_sub',
          timelineDate: '-Tag 2',
          timelineOrder: 2,
          wordCount: 250,
          charCount: 900
        },
        {
          id: 'sc_3',
          title: '@mention',
          summary: '\tTabStart',
          status: 'fertig',
          timelineDate: '\rCrStart',
          timelineOrder: 3,
          wordCount: 100,
          charCount: 0
        }
      ]
    }
  ],
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-02T00:00:00.000Z'
};

const sampleDatabase: ProjectDatabase = {
  entities: [
    {
      id: 'ent_anna',
      type: 'character',
      name: 'Kommissarin Anna',
      aliases: [],
      shortDescription: '',
      color: '#8C5A3C',
      fields: {},
      notes: '',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z'
    },
    {
      id: 'ent_pier',
      type: 'location',
      name: 'Alter Fähranleger',
      aliases: [],
      shortDescription: '',
      color: '#3E6F64',
      fields: {},
      notes: '',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z'
    }
  ],
  relationships: []
};

describe('generateOrganizerCsv', () => {
  it('starts with UTF-8 BOM and exact German column headers', () => {
    const csv = generateOrganizerCsv(sampleProject, sampleDatabase, 1500);
    expect(csv.startsWith('\uFEFF')).toBe(true);

    const withoutBom = csv.slice(1);
    const headerLine = withoutBom.split('\r\n')[0];
    expect(headerLine).toBe(
      'Kapitel;Szene;Zusammenfassung;Status;POV;Ort;Handlungsstrang;Zeitpunkt;Reihenfolge;Wörter;Normseiten'
    );
  });

  it('resolves entity/plotline names, status labels, and escapes semicolons, quotes, and newlines', () => {
    const csv = generateOrganizerCsv(sampleProject, sampleDatabase, 1500);
    expect(csv).toContain(
      'Kapitel 1: Der Fund;Am Pier;"Erste Zeile;\nZweite ""Zeile"" mit Zitat";Überarbeitet;Kommissarin Anna;Alter Fähranleger;Hauptfall;Tag 1;1;842;2'
    );
    expect(csv).toContain('"Privat; Nebenstrang"');
  });

  it('calculates Normseiten based on charsPerPage (1800 vs 1500)', () => {
    const csv1500 = generateOrganizerCsv(sampleProject, sampleDatabase, 1500);
    const csv1800 = generateOrganizerCsv(sampleProject, sampleDatabase, 1800);
    expect(csv1500).toContain(';842;2');
    expect(csv1800).toContain(';842;1,7');
    expect(csv1500).toContain(';100;0');
  });

  it('neutralizes CSV formula injection prefixes', () => {
    const csv = generateOrganizerCsv(sampleProject, sampleDatabase, 1500);
    expect(csv).toContain(";'=SUM(A1);");
    expect(csv).toContain(`"'+HYPERLINK(""http://evil"")"`);
    expect(csv).toContain(";'-Tag 2;");
    expect(csv).toContain(";'@mention;");
    expect(csv).toContain(";'\tTabStart;");
    expect(csv).toContain(`;"'\rCrStart";`);
  });

  it('handles missing entity references gracefully with empty fields', () => {
    const csv = generateOrganizerCsv(sampleProject, sampleDatabase, 1500);
    // sc_2 has povEntityId: 'ent_missing' and no locationEntityId
    expect(csv).toContain(';Entwurf;;;"Privat; Nebenstrang";');
  });
});

describe('generatePinboardSvg', () => {
  it('generates a valid standalone SVG with groups, edges, markers, and wrapped cards', () => {
    const board: Pinboard = {
      id: 'pb_1',
      name: 'Akt 1 Planung',
      viewport: { x: 0, y: 0, zoom: 1 },
      updatedAt: '2026-01-01T00:00:00.000Z',
      groups: [
        {
          id: 'grp_1',
          x: 40,
          y: 40,
          width: 620,
          height: 300,
          title: 'Auftakt',
          color: '#8C5A3C'
        }
      ],
      cards: [
        {
          id: 'crd_1',
          x: 80,
          y: 100,
          width: 220,
          height: 160,
          title: 'Erster Hinweis',
          text: 'Ein sehr langer Hinweis mit mehreren Wörtern, der sauber innerhalb der Karte umbrochen werden soll.',
          color: 'yellow'
        },
        {
          id: 'crd_2',
          x: 400,
          y: 100,
          width: 220,
          height: 160,
          title: 'Verdächtiger',
          text: 'Hat kein Alibi.',
          color: 'blue'
        }
      ],
      edges: [
        {
          id: 'edg_1',
          fromCardId: 'crd_1',
          toCardId: 'crd_2',
          label: 'führt zu',
          color: '#8C5A3C',
          directed: true
        },
        {
          id: 'edg_orphan',
          fromCardId: 'crd_1',
          toCardId: 'missing',
          label: 'ignoriert',
          color: '#8C5A3C',
          directed: true
        }
      ]
    };

    const svg = generatePinboardSvg(board);
    expect(svg).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(svg).toContain('<svg xmlns="http://www.w3.org/2000/svg"');
    expect(svg).toContain('</svg>');
    expect(svg).toContain('stroke-dasharray="8 5"');
    expect(svg).toContain('AUFTAKT');
    expect(svg).toContain('<marker id="pb-arrow-0"');
    expect(svg).toContain('marker-end="url(#pb-arrow-0)"');
    expect(svg).toContain('führt zu');
    expect(svg).not.toContain('ignoriert');
    expect(svg).toContain('fill="#fdf2c6"');
    expect(svg).toContain('fill="#dceaf7"');
    // Wrapped text produces multiple tspan lines
    const tspanMatches = svg.match(/<tspan /g) ?? [];
    expect(tspanMatches.length).toBeGreaterThan(4);
  });

  it('escapes XML special characters (<script>, &, ", \') in all text fields', () => {
    const board: Pinboard = {
      id: 'pb_xss',
      name: 'Board <script> & "Test"',
      viewport: { x: 0, y: 0, zoom: 1 },
      updatedAt: '2026-01-01T00:00:00.000Z',
      groups: [
        {
          id: 'grp_x',
          x: 0,
          y: 0,
          width: 400,
          height: 300,
          title: 'A & B <tag>',
          color: '#3E6F64'
        }
      ],
      cards: [
        {
          id: 'crd_x1',
          x: 20,
          y: 40,
          width: 240,
          height: 150,
          title: '<script>alert("x")</script>',
          text: 'Tom & Jerry\'s "Plan" <1>',
          color: 'rose'
        },
        {
          id: 'crd_x2',
          x: 320,
          y: 40,
          width: 240,
          height: 150,
          title: 'Ziel',
          text: 'A'.repeat(60),
          color: 'green'
        }
      ],
      edges: [
        {
          id: 'edg_x',
          fromCardId: 'crd_x1',
          toCardId: 'crd_x2',
          label: 'x < y & "z"',
          color: '#3E6F64',
          directed: false
        }
      ]
    };

    const svg = generatePinboardSvg(board);
    expect(svg).not.toContain('<script>');
    expect(svg).toContain('&lt;script&gt;');
    expect(svg).toContain('A &amp; B &lt;TAG&gt;');
    expect(svg).toContain('&quot;Plan&quot;');
    expect(svg).toContain('&apos;s');
    expect(svg).toContain('x &lt; y &amp; &quot;z&quot;');
    expect(svg).not.toContain('marker-end=');
  });

  it('returns a graceful standalone SVG for an empty board', () => {
    const emptyBoard: Pinboard = {
      id: 'pb_empty',
      name: 'Leeres Board',
      viewport: { x: 0, y: 0, zoom: 1 },
      updatedAt: '2026-01-01T00:00:00.000Z',
      groups: [],
      cards: [],
      edges: []
    };

    const svg = generatePinboardSvg(emptyBoard);
    expect(svg).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(svg).toContain('<svg xmlns="http://www.w3.org/2000/svg"');
    expect(svg).toContain('Leeres Board');
    expect(svg).toContain('</svg>');
  });
});
