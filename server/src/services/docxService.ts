import {
  AlignmentType,
  Document,
  Footer,
  Header,
  HeadingLevel,
  Packer,
  PageBreak,
  PageNumber,
  Paragraph,
  TextRun,
  UnderlineType
} from 'docx';
import type { ProjectMeta, SceneDocument, TipTapNode } from '@kladde/shared';

export interface DocxExportOptions {
  format: 'book' | 'normseite';
  includeTitlePage: boolean;
  includeSceneTitles: boolean;
  chapterIds?: string[];
}

function nodeToTextRuns(node: TipTapNode, font: string, sizeHalfPt: number): TextRun[] {
  const runs: TextRun[] = [];

  if (node.type === 'text') {
    const marks = node.marks ?? [];
    const bold = marks.some((m) => m.type === 'bold');
    const italics = marks.some((m) => m.type === 'italic');
    const underline = marks.some((m) => m.type === 'underline');
    const strike = marks.some((m) => m.type === 'strike');

    runs.push(
      new TextRun({
        text: node.text ?? '',
        font,
        size: sizeHalfPt,
        bold,
        italics,
        strike,
        underline: underline ? { type: UnderlineType.SINGLE } : undefined
      })
    );
    return runs;
  }

  if (node.type === 'hardBreak') {
    runs.push(new TextRun({ break: 1, font, size: sizeHalfPt }));
    return runs;
  }

  if (node.content) {
    for (const child of node.content) {
      runs.push(...nodeToTextRuns(child, font, sizeHalfPt));
    }
  }
  return runs;
}

function getAlignment(node: TipTapNode): (typeof AlignmentType)[keyof typeof AlignmentType] | undefined {
  const align = node.attrs?.textAlign;
  if (align === 'center') return AlignmentType.CENTER;
  if (align === 'right') return AlignmentType.RIGHT;
  if (align === 'justify') return AlignmentType.JUSTIFIED;
  return undefined;
}

function tipTapDocToParagraphs(
  doc: TipTapNode,
  options: DocxExportOptions,
  font: string,
  sizeHalfPt: number
): Paragraph[] {
  const isNormseite = options.format === 'normseite';
  const lineSpacing = isNormseite ? 480 : 336; // 2x for Normseite, 1.4x for book
  const firstLineIndent = isNormseite ? 0 : 360;
  const paragraphs: Paragraph[] = [];

  const blocks = doc.content ?? [];
  let prevWasParagraph = false;

  for (const node of blocks) {
    if (node.type === 'paragraph') {
      const runs = nodeToTextRuns(node, font, sizeHalfPt);
      paragraphs.push(
        new Paragraph({
          children: runs.length > 0 ? runs : [new TextRun({ text: '', font, size: sizeHalfPt })],
          alignment: getAlignment(node) ?? (isNormseite ? AlignmentType.LEFT : AlignmentType.JUSTIFIED),
          spacing: { line: lineSpacing, after: isNormseite ? 0 : 120 },
          indent: prevWasParagraph && firstLineIndent > 0 ? { firstLine: firstLineIndent } : undefined
        })
      );
      prevWasParagraph = true;
      continue;
    }

    prevWasParagraph = false;

    if (node.type === 'heading') {
      const level = Number(node.attrs?.level ?? 2);
      paragraphs.push(
        new Paragraph({
          children: nodeToTextRuns(node, font, isNormseite ? sizeHalfPt : level <= 2 ? 28 : 24),
          heading: level <= 2 ? HeadingLevel.HEADING_2 : HeadingLevel.HEADING_3,
          spacing: { before: 240, after: 120, line: lineSpacing }
        })
      );
      continue;
    }

    if (node.type === 'blockquote') {
      for (const child of node.content ?? []) {
        paragraphs.push(
          new Paragraph({
            children: nodeToTextRuns(child, font, sizeHalfPt),
            indent: { left: 720, right: 360 },
            spacing: { line: lineSpacing, after: 120 }
          })
        );
      }
      continue;
    }

    if (node.type === 'horizontalRule') {
      paragraphs.push(
        new Paragraph({
          children: [new TextRun({ text: '* * *', font, size: sizeHalfPt })],
          alignment: AlignmentType.CENTER,
          spacing: { before: 240, after: 240, line: lineSpacing }
        })
      );
      continue;
    }

    if (node.type === 'bulletList' || node.type === 'orderedList') {
      const items = node.content ?? [];
      items.forEach((item, idx) => {
        const prefix = node.type === 'orderedList' ? `${idx + 1}. ` : '• ';
        const inner = item.content?.[0];
        const runs = [
          new TextRun({ text: prefix, font, size: sizeHalfPt }),
          ...(inner ? nodeToTextRuns(inner, font, sizeHalfPt) : [])
        ];
        paragraphs.push(
          new Paragraph({
            children: runs,
            indent: { left: 540 },
            spacing: { line: lineSpacing, after: 60 }
          })
        );
      });
    }
  }

  return paragraphs;
}

export async function generateDocxBuffer(
  project: ProjectMeta,
  scenesById: Record<string, SceneDocument>,
  options: DocxExportOptions
): Promise<Buffer> {
  const isNormseite = options.format === 'normseite';
  const font = isNormseite ? 'Courier New' : 'Georgia';
  const bodySize = isNormseite ? 24 : 22; // half-points: 12pt vs 11pt

  const selectedChapters =
    options.chapterIds && options.chapterIds.length > 0
      ? project.chapters.filter((ch) => options.chapterIds!.includes(ch.id))
      : project.chapters;

  const children: Paragraph[] = [];

  if (options.includeTitlePage) {
    children.push(
      new Paragraph({ text: '', spacing: { before: 2400 } }),
      new Paragraph({
        children: [new TextRun({ text: project.title, font, size: isNormseite ? 32 : 48, bold: true })],
        alignment: AlignmentType.CENTER,
        spacing: { after: 240 }
      })
    );
    if (project.subtitle) {
      children.push(
        new Paragraph({
          children: [new TextRun({ text: project.subtitle, font, size: isNormseite ? 24 : 28, italics: true })],
          alignment: AlignmentType.CENTER,
          spacing: { after: 480 }
        })
      );
    }
    if (project.author) {
      children.push(
        new Paragraph({
          children: [new TextRun({ text: project.author, font, size: 26 })],
          alignment: AlignmentType.CENTER,
          spacing: { after: 240 }
        })
      );
    }
    if (isNormseite) {
      children.push(
        new Paragraph({
          children: [new TextRun({ text: 'Normseite (30 Zeilen × 60 Zeichen)', font, size: 20 })],
          alignment: AlignmentType.CENTER,
          spacing: { before: 480 }
        })
      );
    }
    children.push(new Paragraph({ children: [new PageBreak()] }));
  }

  selectedChapters.forEach((chapter, chIdx) => {
    if (chIdx > 0) {
      children.push(new Paragraph({ children: [new PageBreak()] }));
    }

    children.push(
      new Paragraph({
        children: [new TextRun({ text: chapter.title, font, size: isNormseite ? 26 : 34, bold: true })],
        heading: HeadingLevel.HEADING_1,
        alignment: isNormseite ? AlignmentType.LEFT : AlignmentType.CENTER,
        spacing: { before: isNormseite ? 240 : 600, after: 360 }
      })
    );

    chapter.scenes.forEach((sceneMeta, scIdx) => {
      if (scIdx > 0) {
        children.push(
          new Paragraph({
            children: [new TextRun({ text: '* * *', font, size: bodySize })],
            alignment: AlignmentType.CENTER,
            spacing: { before: 240, after: 240 }
          })
        );
      }

      if (options.includeSceneTitles) {
        children.push(
          new Paragraph({
            children: [new TextRun({ text: sceneMeta.title, font, size: isNormseite ? 24 : 24, italics: true, bold: isNormseite })],
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 120, after: 180 }
          })
        );
      }

      const sceneDoc = scenesById[sceneMeta.id];
      if (sceneDoc) {
        children.push(...tipTapDocToParagraphs(sceneDoc.content, options, font, bodySize));
      }
    });
  });

  const headerText = `${project.author ? `${project.author} – ` : ''}${project.title}`;

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: isNormseite
              ? { top: 1440, right: 1701, bottom: 1440, left: 1701 } // ~2.5cm top/bottom, 3cm left/right
              : { top: 1440, right: 1440, bottom: 1440, left: 1440 }
          }
        },
        headers: isNormseite
          ? {
              default: new Header({
                children: [
                  new Paragraph({
                    alignment: AlignmentType.RIGHT,
                    children: [
                      new TextRun({ text: `${headerText}  |  Seite `, font, size: 20 }),
                      new TextRun({ children: [PageNumber.CURRENT], font, size: 20 })
                    ]
                  })
                ]
              })
            }
          : undefined,
        footers: !isNormseite
          ? {
              default: new Footer({
                children: [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    children: [new TextRun({ children: [PageNumber.CURRENT], font, size: 20 })]
                  })
                ]
              })
            }
          : undefined,
        children
      }
    ]
  });

  const buffer = await Packer.toBuffer(doc);
  return Buffer.from(buffer);
}
