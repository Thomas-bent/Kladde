import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  Packer,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType
} from 'docx';
import {
  calculateNormseiten,
  formatNormseiten,
  slugify,
  type ChapterMeta,
  type Plotline,
  type ProjectMeta,
  type SceneMeta,
  type WorldEntity
} from '@kladde/shared';
import { loadSettings } from './settingsService.js';
import { getDatabase, getProject } from './storageService.js';

export interface ExposeExportOptions {
  pitch?: string;
  targetAudience?: string;
  includeCharacters: boolean;
  includePlotlines: boolean;
  includeSceneSummaries: boolean;
}

interface CharacterHighlight {
  entity: WorldEntity;
  shortDescription: string;
  fields: { label: string; value: string }[];
}

interface SceneExposeEntry {
  scene: SceneMeta;
  povName?: string;
  locationName?: string;
  plotlineName?: string;
  summary: string;
}

interface ChapterExposeEntry {
  chapter: ChapterMeta;
  summary: string;
  scenes: SceneExposeEntry[];
}

interface ExposeData {
  project: ProjectMeta;
  slug: string;
  languageLabel: string;
  normseiteCharsPerPage: 1500 | 1800;
  totalWords: number;
  totalChars: number;
  chapterCount: number;
  sceneCount: number;
  normseiten: number;
  normseitenFormatted: string;
  wordGoalProgress: number | null;
  pitch: string;
  targetAudience: string;
  plotlines: Plotline[];
  characters: CharacterHighlight[];
  chapters: ChapterExposeEntry[];
  exportedDate: string;
}

const CHARACTER_FIELD_ORDER = ['Rolle', 'Motivation', 'Konflikt'] as const;

const ACCENT_HEX = '8C5A3C';
const TEXT_HEX = '1E1B18';
const MUTED_HEX = '5F5852';
const BORDER_HEX = 'DDD5CA';
const LABEL_BG_HEX = 'F6F2EC';
const QUOTE_BG_HEX = 'FAF7F3';

function findFieldValue(fields: Record<string, string> | undefined, targetKey: string): string {
  if (!fields) return '';
  const targetLower = targetKey.toLowerCase();
  for (const [key, value] of Object.entries(fields)) {
    if (key.trim().toLowerCase() === targetLower && typeof value === 'string') {
      return value.trim();
    }
  }
  return '';
}

function splitParagraphs(text: string): string[] {
  return text
    .split(/\r?\n\s*\r?\n/)
    .map((block) => block.replace(/\r?\n/g, ' ').trim())
    .filter(Boolean);
}

function formatSceneMetaLine(entry: SceneExposeEntry): string {
  const parts: string[] = [`${entry.scene.wordCount.toLocaleString('de-DE')} Wörter`];
  if (entry.povName) parts.push(`POV: ${entry.povName}`);
  if (entry.locationName) parts.push(`Ort: ${entry.locationName}`);
  if (entry.plotlineName) parts.push(`Strang: ${entry.plotlineName}`);
  return parts.join(' · ');
}

async function loadExposeData(projectId: string, options: ExposeExportOptions): Promise<ExposeData> {
  const [project, database, settings] = await Promise.all([
    getProject(projectId),
    getDatabase(projectId),
    loadSettings()
  ]);

  let totalWords = 0;
  let totalChars = 0;
  let sceneCount = 0;
  for (const ch of project.chapters) {
    for (const sc of ch.scenes) {
      totalWords += sc.wordCount;
      totalChars += sc.charCount;
      sceneCount += 1;
    }
  }

  const normseiteCharsPerPage = settings.normseiteCharsPerPage;
  const normseiten = calculateNormseiten(totalChars, normseiteCharsPerPage);
  const normseitenFormatted = formatNormseiten(normseiten);
  const wordGoalProgress =
    project.wordGoal > 0 ? Math.round((totalWords / project.wordGoal) * 100) : null;

  const entityById = new Map<string, WorldEntity>(database.entities.map((e) => [e.id, e]));
  const plotlineById = new Map<string, Plotline>(project.plotlines.map((p) => [p.id, p]));

  const characters: CharacterHighlight[] = options.includeCharacters
    ? database.entities
        .filter((e) => e.type === 'character')
        .sort((a, b) => a.name.localeCompare(b.name, 'de-DE'))
        .map((entity) => {
          const fields: { label: string; value: string }[] = [];
          for (const label of CHARACTER_FIELD_ORDER) {
            const value = findFieldValue(entity.fields, label);
            if (value) {
              fields.push({ label, value });
            }
          }
          return {
            entity,
            shortDescription: entity.shortDescription?.trim() ?? '',
            fields
          };
        })
    : [];

  const chapters: ChapterExposeEntry[] = project.chapters.map((chapter) => ({
    chapter,
    summary: chapter.summary?.trim() ?? '',
    scenes: chapter.scenes.map((scene) => ({
      scene,
      povName: scene.povEntityId ? entityById.get(scene.povEntityId)?.name : undefined,
      locationName: scene.locationEntityId ? entityById.get(scene.locationEntityId)?.name : undefined,
      plotlineName: scene.plotlineId ? plotlineById.get(scene.plotlineId)?.name : undefined,
      summary: scene.summary?.trim() ?? ''
    }))
  }));

  return {
    project,
    slug: slugify(project.title),
    languageLabel: project.language === 'en' ? 'Englisch' : 'Deutsch',
    normseiteCharsPerPage,
    totalWords,
    totalChars,
    chapterCount: project.chapters.length,
    sceneCount,
    normseiten,
    normseitenFormatted,
    wordGoalProgress,
    pitch: options.pitch?.trim() ?? '',
    targetAudience: options.targetAudience?.trim() ?? '',
    plotlines: options.includePlotlines ? project.plotlines : [],
    characters,
    chapters,
    exportedDate: new Date().toLocaleDateString('de-DE')
  };
}

function buildMetadataRows(data: ExposeData): { label: string; value: string }[] {
  const { project } = data;
  const rows: { label: string; value: string }[] = [
    { label: 'Titel', value: project.title }
  ];

  if (project.subtitle?.trim()) {
    rows.push({ label: 'Untertitel', value: project.subtitle.trim() });
  }
  if (project.author?.trim()) {
    rows.push({ label: 'Autor', value: project.author.trim() });
  }
  if (project.genre?.trim()) {
    rows.push({ label: 'Genre', value: project.genre.trim() });
  }
  rows.push({ label: 'Sprache', value: data.languageLabel });
  rows.push({
    label: 'Umfang',
    value: `${data.totalWords.toLocaleString('de-DE')} Wörter · ${data.normseitenFormatted} Normseiten (à ${data.normseiteCharsPerPage.toLocaleString('de-DE')} Zeichen)`
  });
  rows.push({
    label: 'Struktur',
    value: `${data.chapterCount} Kapitel · ${data.sceneCount} Szenen`
  });
  if (data.wordGoalProgress !== null) {
    rows.push({
      label: 'Wortziel-Fortschritt',
      value: `${data.wordGoalProgress} % (${data.totalWords.toLocaleString('de-DE')} / ${project.wordGoal.toLocaleString('de-DE')} Wörter)`
    });
  }
  rows.push({ label: 'Stand', value: data.exportedDate });
  return rows;
}

export async function generateExposeMarkdown(
  projectId: string,
  options: ExposeExportOptions
): Promise<{ filename: string; markdown: string }> {
  const data = await loadExposeData(projectId, options);
  const { project } = data;
  const lines: string[] = [];

  lines.push(`# Exposé: ${project.title}`);
  if (project.subtitle?.trim()) {
    lines.push('');
    lines.push(`> *${project.subtitle.trim()}*`);
  }

  lines.push('');
  lines.push('## Eckdaten');
  lines.push('');
  for (const row of buildMetadataRows(data)) {
    lines.push(`- **${row.label}:** ${row.value}`);
  }

  if (data.pitch) {
    lines.push('');
    lines.push('## Klappentext / Pitch');
    lines.push('');
    lines.push(data.pitch);
  }

  if (data.targetAudience) {
    lines.push('');
    lines.push('## Zielgruppe');
    lines.push('');
    lines.push(data.targetAudience);
  }

  if (options.includePlotlines && data.plotlines.length > 0) {
    lines.push('');
    lines.push('## Handlungsstränge');
    lines.push('');
    for (const pl of data.plotlines) {
      const desc = pl.description?.trim();
      lines.push(desc ? `- **${pl.name}:** ${desc.replace(/\r?\n/g, ' ')}` : `- **${pl.name}**`);
    }
  }

  if (options.includeCharacters) {
    lines.push('');
    lines.push('## Hauptfiguren');
    lines.push('');
    if (data.characters.length === 0) {
      lines.push('*Keine Figuren angelegt.*');
    } else {
      for (const ch of data.characters) {
        lines.push(`### ${ch.entity.name}`);
        lines.push('');
        if (ch.shortDescription) {
          lines.push(ch.shortDescription);
          lines.push('');
        }
        for (const field of ch.fields) {
          lines.push(`- **${field.label}:** ${field.value.replace(/\r?\n/g, ' ')}`);
        }
        if (ch.fields.length > 0) {
          lines.push('');
        }
      }
    }
  }

  lines.push('');
  lines.push('## Handlungsübersicht (Kapitel & Szenen)');
  lines.push('');
  if (data.chapters.length === 0) {
    lines.push('*Keine Kapitel vorhanden.*');
  } else {
    for (const chEntry of data.chapters) {
      lines.push(`### ${chEntry.chapter.title}`);
      lines.push('');
      if (chEntry.summary) {
        lines.push(chEntry.summary);
        lines.push('');
      }
      if (options.includeSceneSummaries && chEntry.scenes.length > 0) {
        for (const scEntry of chEntry.scenes) {
          lines.push(`- **${scEntry.scene.title}** (${formatSceneMetaLine(scEntry)})`);
          if (scEntry.summary) {
            lines.push(`  ${scEntry.summary.replace(/\r?\n/g, ' ')}`);
          }
        }
        lines.push('');
      }
    }
  }

  const filename = `${data.slug}-expose.md`;
  const markdown = lines.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
  return { filename, markdown };
}

function sectionHeading(text: string): Paragraph {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    spacing: { before: 340, after: 140 },
    border: {
      bottom: { style: BorderStyle.SINGLE, size: 6, color: BORDER_HEX, space: 4 }
    },
    children: [
      new TextRun({
        text,
        font: 'Georgia',
        size: 28,
        bold: true,
        color: ACCENT_HEX
      })
    ]
  });
}

function bodyParagraph(text: string, opts?: { italic?: boolean; after?: number; color?: string }): Paragraph {
  return new Paragraph({
    spacing: { before: 0, after: opts?.after ?? 110, line: 276 },
    children: [
      new TextRun({
        text,
        font: 'Calibri',
        size: 21,
        italics: opts?.italic,
        color: opts?.color ?? TEXT_HEX
      })
    ]
  });
}

function buildMetadataTable(rows: { label: string; value: string }[]): Table {
  const tableBorder = { style: BorderStyle.SINGLE, size: 4, color: BORDER_HEX };
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: tableBorder,
      bottom: tableBorder,
      left: tableBorder,
      right: tableBorder,
      insideHorizontal: tableBorder,
      insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }
    },
    rows: rows.map(
      (row) =>
        new TableRow({
          children: [
            new TableCell({
              width: { size: 30, type: WidthType.PERCENTAGE },
              shading: { type: ShadingType.CLEAR, fill: LABEL_BG_HEX, color: 'auto' },
              margins: { top: 80, bottom: 80, left: 130, right: 120 },
              children: [
                new Paragraph({
                  spacing: { before: 0, after: 0 },
                  children: [
                    new TextRun({
                      text: row.label,
                      font: 'Calibri',
                      size: 20,
                      bold: true,
                      color: TEXT_HEX
                    })
                  ]
                })
              ]
            }),
            new TableCell({
              width: { size: 70, type: WidthType.PERCENTAGE },
              margins: { top: 80, bottom: 80, left: 130, right: 120 },
              children: [
                new Paragraph({
                  spacing: { before: 0, after: 0 },
                  children: [
                    new TextRun({
                      text: row.value,
                      font: 'Calibri',
                      size: 20,
                      color: TEXT_HEX
                    })
                  ]
                })
              ]
            })
          ]
        })
    )
  });
}

export async function generateExposeDocxBuffer(
  projectId: string,
  options: ExposeExportOptions
): Promise<{ filename: string; buffer: Buffer }> {
  const data = await loadExposeData(projectId, options);
  const { project } = data;
  const children: (Paragraph | Table)[] = [];

  // Title header block
  children.push(
    new Paragraph({
      spacing: { before: 0, after: 60 },
      children: [
        new TextRun({
          text: 'LITERARISCHES EXPOSÉ',
          font: 'Calibri',
          size: 18,
          bold: true,
          characterSpacing: 60,
          color: ACCENT_HEX
        })
      ]
    }),
    new Paragraph({
      spacing: { before: 0, after: project.subtitle?.trim() ? 80 : 120 },
      children: [
        new TextRun({
          text: project.title,
          font: 'Georgia',
          size: 46,
          bold: true,
          color: TEXT_HEX
        })
      ]
    })
  );

  if (project.subtitle?.trim()) {
    children.push(
      new Paragraph({
        spacing: { before: 0, after: 120 },
        children: [
          new TextRun({
            text: project.subtitle.trim(),
            font: 'Georgia',
            size: 26,
            italics: true,
            color: MUTED_HEX
          })
        ]
      })
    );
  }

  const bylineParts: string[] = [];
  if (project.author?.trim()) bylineParts.push(project.author.trim());
  if (project.genre?.trim()) bylineParts.push(project.genre.trim());
  bylineParts.push(`${data.totalWords.toLocaleString('de-DE')} Wörter`);
  bylineParts.push(`${data.normseitenFormatted} Normseiten`);

  children.push(
    new Paragraph({
      spacing: { before: 0, after: 260 },
      border: {
        bottom: { style: BorderStyle.SINGLE, size: 12, color: ACCENT_HEX, space: 10 }
      },
      children: [
        new TextRun({
          text: bylineParts.join('  ·  '),
          font: 'Calibri',
          size: 20,
          color: MUTED_HEX
        })
      ]
    })
  );

  // Eckdaten
  children.push(sectionHeading('Eckdaten'));
  children.push(buildMetadataTable(buildMetadataRows(data)));

  // Pitch / Klappentext
  if (data.pitch) {
    children.push(sectionHeading('Klappentext / Pitch'));
    for (const para of splitParagraphs(data.pitch)) {
      children.push(
        new Paragraph({
          spacing: { before: 40, after: 100, line: 300 },
          indent: { left: 260, right: 160 },
          shading: { type: ShadingType.CLEAR, fill: QUOTE_BG_HEX, color: 'auto' },
          border: {
            left: { style: BorderStyle.SINGLE, size: 18, color: ACCENT_HEX, space: 12 }
          },
          children: [
            new TextRun({
              text: para,
              font: 'Georgia',
              size: 22,
              italics: true,
              color: TEXT_HEX
            })
          ]
        })
      );
    }
  }

  // Zielgruppe
  if (data.targetAudience) {
    children.push(sectionHeading('Zielgruppe'));
    for (const para of splitParagraphs(data.targetAudience)) {
      children.push(bodyParagraph(para));
    }
  }

  // Handlungsstränge
  if (options.includePlotlines && data.plotlines.length > 0) {
    children.push(sectionHeading('Handlungsstränge'));
    for (const pl of data.plotlines) {
      const desc = pl.description?.trim().replace(/\r?\n/g, ' ');
      children.push(
        new Paragraph({
          bullet: { level: 0 },
          spacing: { before: 30, after: 80, line: 276 },
          children: [
            new TextRun({ text: pl.name, font: 'Calibri', size: 21, bold: true, color: TEXT_HEX }),
            ...(desc
              ? [new TextRun({ text: `: ${desc}`, font: 'Calibri', size: 21, color: TEXT_HEX })]
              : [])
          ]
        })
      );
    }
  }

  // Hauptfiguren
  if (options.includeCharacters) {
    children.push(sectionHeading('Hauptfiguren'));
    if (data.characters.length === 0) {
      children.push(bodyParagraph('Keine Figuren angelegt.', { italic: true, color: MUTED_HEX }));
    } else {
      for (const ch of data.characters) {
        children.push(
          new Paragraph({
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 160, after: 60 },
            children: [
              new TextRun({
                text: ch.entity.name,
                font: 'Georgia',
                size: 23,
                bold: true,
                color: TEXT_HEX
              })
            ]
          })
        );
        if (ch.shortDescription) {
          for (const para of splitParagraphs(ch.shortDescription)) {
            children.push(bodyParagraph(para, { after: 70 }));
          }
        }
        for (const field of ch.fields) {
          children.push(
            new Paragraph({
              bullet: { level: 0 },
              spacing: { before: 20, after: 45, line: 264 },
              children: [
                new TextRun({
                  text: `${field.label}: `,
                  font: 'Calibri',
                  size: 20,
                  bold: true,
                  color: TEXT_HEX
                }),
                new TextRun({
                  text: field.value.replace(/\r?\n/g, ' '),
                  font: 'Calibri',
                  size: 20,
                  color: TEXT_HEX
                })
              ]
            })
          );
        }
      }
    }
  }

  // Handlungsübersicht (Kapitel & Szenen)
  children.push(sectionHeading('Handlungsübersicht (Kapitel & Szenen)'));
  if (data.chapters.length === 0) {
    children.push(bodyParagraph('Keine Kapitel vorhanden.', { italic: true, color: MUTED_HEX }));
  } else {
    for (const chEntry of data.chapters) {
      children.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_2,
          spacing: { before: 200, after: 60 },
          children: [
            new TextRun({
              text: chEntry.chapter.title,
              font: 'Georgia',
              size: 24,
              bold: true,
              color: TEXT_HEX
            })
          ]
        })
      );
      if (chEntry.summary) {
        for (const para of splitParagraphs(chEntry.summary)) {
          children.push(bodyParagraph(para, { after: 80 }));
        }
      }

      if (options.includeSceneSummaries && chEntry.scenes.length > 0) {
        for (const scEntry of chEntry.scenes) {
          children.push(
            new Paragraph({
              bullet: { level: 0 },
              spacing: { before: 30, after: scEntry.summary ? 20 : 60, line: 264 },
              children: [
                new TextRun({
                  text: scEntry.scene.title,
                  font: 'Calibri',
                  size: 20,
                  bold: true,
                  color: TEXT_HEX
                }),
                new TextRun({
                  text: `  (${formatSceneMetaLine(scEntry)})`,
                  font: 'Calibri',
                  size: 19,
                  italics: true,
                  color: MUTED_HEX
                })
              ]
            })
          );
          if (scEntry.summary) {
            children.push(
              new Paragraph({
                indent: { left: 720 },
                spacing: { before: 0, after: 70, line: 264 },
                children: [
                  new TextRun({
                    text: scEntry.summary.replace(/\r?\n/g, ' '),
                    font: 'Calibri',
                    size: 20,
                    color: TEXT_HEX
                  })
                ]
              })
            );
          }
        }
      }
    }
  }

  const runningHeaderText = `${project.author?.trim() ? `${project.author.trim()} – ` : ''}${project.title}  |  Exposé`;

  const doc = new Document({
    title: `Exposé: ${project.title}`,
    creator: project.author?.trim() || 'Kladde',
    description: `Literarisches Exposé zu ${project.title}`,
    sections: [
      {
        properties: {
          titlePage: true,
          page: {
            margin: { top: 1260, right: 1260, bottom: 1260, left: 1260 }
          }
        },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: runningHeaderText,
                    font: 'Calibri',
                    size: 17,
                    color: MUTED_HEX
                  })
                ]
              })
            ]
          }),
          first: new Header({ children: [] })
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({ text: 'Seite ', font: 'Calibri', size: 18, color: MUTED_HEX }),
                  new TextRun({ children: [PageNumber.CURRENT], font: 'Calibri', size: 18, color: MUTED_HEX }),
                  new TextRun({ text: ' von ', font: 'Calibri', size: 18, color: MUTED_HEX }),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES], font: 'Calibri', size: 18, color: MUTED_HEX })
                ]
              })
            ]
          }),
          first: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({ text: 'Seite ', font: 'Calibri', size: 18, color: MUTED_HEX }),
                  new TextRun({ children: [PageNumber.CURRENT], font: 'Calibri', size: 18, color: MUTED_HEX }),
                  new TextRun({ text: ' von ', font: 'Calibri', size: 18, color: MUTED_HEX }),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES], font: 'Calibri', size: 18, color: MUTED_HEX })
                ]
              })
            ]
          })
        },
        children
      }
    ]
  });

  const buffer = Buffer.from(await Packer.toBuffer(doc));
  return { filename: `${data.slug}-expose.docx`, buffer };
}
