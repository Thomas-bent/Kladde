import PDFDocument from 'pdfkit';
import type { ProjectMeta, SceneDocument, TipTapNode } from '@kladde/shared';

export type PdfPreset = 'a4' | 'a5' | 'normseite';

export interface PdfExportOptions {
  preset: PdfPreset;
  includeTitlePage: boolean;
  includeSceneTitles: boolean;
  chapterIds?: string[];
}

interface PresetConfig {
  size: [number, number];
  margins: { top: number; bottom: number; left: number; right: number };
  fontFamily: 'Times' | 'Courier';
  fontSize: number;
  lineGap: number;
  chapterTitleSize: number;
  sceneTitleSize: number;
  paragraphGap: number;
  firstLineIndent: number;
  isNormseite: boolean;
}

const PRESET_CONFIGS: Record<PdfPreset, PresetConfig> = {
  a4: {
    size: [595.28, 841.89],
    margins: { top: 65, bottom: 65, left: 65, right: 65 },
    fontFamily: 'Times',
    fontSize: 11.5,
    lineGap: 4.5,
    chapterTitleSize: 20,
    sceneTitleSize: 13,
    paragraphGap: 5,
    firstLineIndent: 16,
    isNormseite: false
  },
  a5: {
    size: [419.53, 595.28],
    margins: { top: 48, bottom: 52, left: 48, right: 48 },
    fontFamily: 'Times',
    fontSize: 10,
    lineGap: 3.5,
    chapterTitleSize: 16,
    sceneTitleSize: 11.5,
    paragraphGap: 3.5,
    firstLineIndent: 13,
    isNormseite: false
  },
  normseite: {
    size: [595.28, 841.89],
    margins: { top: 72, bottom: 72, left: 85, right: 85 },
    fontFamily: 'Courier',
    fontSize: 12,
    lineGap: 10,
    chapterTitleSize: 13,
    sceneTitleSize: 12,
    paragraphGap: 0,
    firstLineIndent: 0,
    isNormseite: true
  }
};

// Unicode code points above 0xFF that exist in Windows-1252 (WinAnsiEncoding).
const WINANSI_EXTENDED = new Set<number>([
  0x20ac, // €
  0x201a, // ‚
  0x0192, // ƒ
  0x201e, // „
  0x2026, // …
  0x2020, // †
  0x2021, // ‡
  0x02c6, // ˆ
  0x2030, // ‰
  0x0160, // Š
  0x2039, // ‹
  0x0152, // Œ
  0x017d, // Ž
  0x2018, // ‘
  0x2019, // ’
  0x201c, // “
  0x201d, // ”
  0x2022, // •
  0x2013, // –
  0x2014, // —
  0x02dc, // ˜
  0x2122, // ™
  0x0161, // š
  0x203a, // ›
  0x0153, // œ
  0x017e, // ž
  0x0178  // Ÿ
]);

const UNICODE_REPLACEMENTS: Record<string, string> = {
  '\u00a0': ' ',
  '\u00ad': '',
  '\u2002': ' ',
  '\u2003': ' ',
  '\u2004': ' ',
  '\u2005': ' ',
  '\u2006': ' ',
  '\u2007': ' ',
  '\u2008': ' ',
  '\u2009': ' ',
  '\u200a': ' ',
  '\u200b': '',
  '\u200c': '',
  '\u200d': '',
  '\u202f': ' ',
  '\u205f': ' ',
  '\u3000': ' ',
  '\ufeff': '',
  '\u2010': '-',
  '\u2011': '-',
  '\u2012': '-',
  '\u2015': '—',
  '\u2212': '-',
  '\u2190': '<-',
  '\u2192': '->',
  '\u2194': '<->',
  '\u21d2': '=>',
  '\u2044': '/',
  '\u2264': '<=',
  '\u2265': '>=',
  '\u2260': '!=',
  '\u2713': '[x]',
  '\u2714': '[x]',
  '\u2605': '*',
  '\u2606': '*'
};

/**
 * Ensures text uses only characters representable in PDF Type1 WinAnsiEncoding (CP1252).
 * German umlauts (äöüÄÖÜß), typographic quotes („“”‚‘’»«), dashes (–—), ellipsis (…), and €
 * are preserved verbatim; unsupported Unicode symbols (e.g. emojis, thin spaces, arrows) are
 * replaced with safe fallbacks so PDFKit never emits garbled multi-byte sequences.
 */
export function sanitizeWinAnsi(text: string): string {
  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\t/g, '  ');
  let out = '';

  for (const ch of normalized) {
    const mapped = UNICODE_REPLACEMENTS[ch];
    if (mapped !== undefined) {
      out += mapped;
      continue;
    }

    const code = ch.codePointAt(0) ?? 0;
    if (code === 0x0a || (code >= 0x20 && code <= 0x7e)) {
      out += ch;
    } else if (code >= 0xa0 && code <= 0xff) {
      out += ch;
    } else if (WINANSI_EXTENDED.has(code)) {
      out += ch;
    } else if (code > 0xffff) {
      // Surrogate pair (e.g. emoji) — omit cleanly instead of emitting broken bytes
      continue;
    } else if (code >= 0x2000 && code <= 0x206f) {
      // Unknown general punctuation
      continue;
    } else {
      out += '?';
    }
  }

  return out;
}

interface StyledRun {
  text: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
}

function resolveFontName(
  family: 'Times' | 'Courier',
  bold: boolean,
  italic: boolean
): string {
  if (family === 'Courier') {
    if (bold && italic) return 'Courier-BoldOblique';
    if (bold) return 'Courier-Bold';
    if (italic) return 'Courier-Oblique';
    return 'Courier';
  }
  if (bold && italic) return 'Times-BoldItalic';
  if (bold) return 'Times-Bold';
  if (italic) return 'Times-Italic';
  return 'Times-Roman';
}

function collectRuns(node: TipTapNode, inherited?: Partial<Omit<StyledRun, 'text'>>): StyledRun[] {
  const base = {
    bold: inherited?.bold ?? false,
    italic: inherited?.italic ?? false,
    underline: inherited?.underline ?? false,
    strike: inherited?.strike ?? false
  };

  if (node.type === 'text') {
    const marks = node.marks ?? [];
    const text = sanitizeWinAnsi(node.text ?? '');
    if (!text) return [];
    return [
      {
        text,
        bold: base.bold || marks.some((m) => m.type === 'bold'),
        italic: base.italic || marks.some((m) => m.type === 'italic'),
        underline: base.underline || marks.some((m) => m.type === 'underline'),
        strike: base.strike || marks.some((m) => m.type === 'strike')
      }
    ];
  }

  if (node.type === 'hardBreak') {
    return [{ text: '\n', ...base }];
  }

  const runs: StyledRun[] = [];
  for (const child of node.content ?? []) {
    runs.push(...collectRuns(child, base));
  }
  return runs;
}

function getAlignment(
  node: TipTapNode,
  fallback: 'left' | 'center' | 'right' | 'justify'
): 'left' | 'center' | 'right' | 'justify' {
  const align = node.attrs?.textAlign;
  if (align === 'left' || align === 'center' || align === 'right' || align === 'justify') {
    return align;
  }
  return fallback;
}

function renderRuns(
  doc: PDFKit.PDFDocument,
  runs: StyledRun[],
  cfg: PresetConfig,
  options: {
    fontSize?: number;
    align?: 'left' | 'center' | 'right' | 'justify';
    indent?: number;
    x?: number;
    width?: number;
    paragraphGap?: number;
    lineGap?: number;
  }
): void {
  const cleaned = runs.filter((r) => r.text.length > 0);
  if (cleaned.length === 0) return;

  const fontSize = options.fontSize ?? cfg.fontSize;
  const align = options.align ?? (cfg.isNormseite ? 'left' : 'justify');
  const lineGap = options.lineGap ?? cfg.lineGap;
  const paragraphGap = options.paragraphGap ?? cfg.paragraphGap;

  if (cleaned.length === 1) {
    const r = cleaned[0];
    doc
      .font(resolveFontName(cfg.fontFamily, r.bold, r.italic))
      .fontSize(fontSize)
      .fillColor('#1a1815');
    const textOpts: PDFKit.Mixins.TextOptions = {
      align,
      lineGap,
      paragraphGap,
      indent: options.indent ?? 0,
      underline: r.underline,
      strike: r.strike,
      ...(options.width !== undefined ? { width: options.width } : {})
    };
    if (options.x !== undefined) {
      doc.text(r.text, options.x, doc.y, textOpts);
    } else {
      doc.text(r.text, textOpts);
    }
    return;
  }

  cleaned.forEach((r, idx) => {
    const isFirst = idx === 0;
    const isLast = idx === cleaned.length - 1;
    doc
      .font(resolveFontName(cfg.fontFamily, r.bold, r.italic))
      .fontSize(fontSize)
      .fillColor('#1a1815');

    const textOpts: PDFKit.Mixins.TextOptions = {
      continued: !isLast,
      underline: r.underline,
      strike: r.strike,
      lineGap,
      ...(isFirst
        ? {
            align,
            indent: options.indent ?? 0,
            ...(options.width !== undefined ? { width: options.width } : {})
          }
        : {}),
      ...(isLast ? { paragraphGap } : {})
    };

    if (isFirst && options.x !== undefined) {
      doc.text(r.text, options.x, doc.y, textOpts);
    } else {
      doc.text(r.text, textOpts);
    }
  });
}

function renderTipTapDoc(
  doc: PDFKit.PDFDocument,
  tipTapDoc: TipTapNode,
  cfg: PresetConfig
): void {
  const contentWidth = doc.page.width - cfg.margins.left - cfg.margins.right;
  const blocks = tipTapDoc.content ?? [];
  let prevWasParagraph = false;

  for (const node of blocks) {
    if (node.type === 'paragraph') {
      const runs = collectRuns(node);
      const hasVisibleText = runs.some((r) => r.text.trim().length > 0);
      if (!hasVisibleText) {
        doc.moveDown(cfg.isNormseite ? 0.8 : 0.45);
        prevWasParagraph = false;
        continue;
      }

      const align = getAlignment(node, cfg.isNormseite ? 'left' : 'justify');
      const shouldIndent = prevWasParagraph && cfg.firstLineIndent > 0 && align === 'justify';
      renderRuns(doc, runs, cfg, {
        align,
        indent: shouldIndent ? cfg.firstLineIndent : 0,
        x: cfg.margins.left,
        width: contentWidth
      });
      prevWasParagraph = true;
      continue;
    }

    prevWasParagraph = false;

    if (node.type === 'heading') {
      const level = Number(node.attrs?.level ?? 2);
      const runs = collectRuns(node, { bold: true });
      if (runs.length === 0) continue;
      doc.moveDown(cfg.isNormseite ? 0.6 : 0.8);
      const size = cfg.isNormseite ? cfg.fontSize : level <= 2 ? cfg.sceneTitleSize + 1 : cfg.sceneTitleSize;
      renderRuns(doc, runs, cfg, {
        fontSize: size,
        align: getAlignment(node, 'left'),
        x: cfg.margins.left,
        width: contentWidth,
        paragraphGap: cfg.isNormseite ? 4 : 6
      });
      continue;
    }

    if (node.type === 'blockquote') {
      const quoteIndent = cfg.isNormseite ? 28 : 24;
      const quoteRight = cfg.isNormseite ? 14 : 18;
      doc.moveDown(0.3);
      for (const child of node.content ?? []) {
        const runs = collectRuns(child, { italic: !cfg.isNormseite });
        if (runs.length === 0) continue;
        renderRuns(doc, runs, cfg, {
          align: getAlignment(child, cfg.isNormseite ? 'left' : 'justify'),
          x: cfg.margins.left + quoteIndent,
          width: contentWidth - quoteIndent - quoteRight,
          paragraphGap: cfg.isNormseite ? 2 : 4
        });
      }
      doc.moveDown(0.3);
      continue;
    }

    if (node.type === 'horizontalRule') {
      doc.moveDown(0.5);
      doc
        .font(resolveFontName(cfg.fontFamily, false, false))
        .fontSize(cfg.fontSize)
        .fillColor('#555555')
        .text('* * *', cfg.margins.left, doc.y, {
          width: contentWidth,
          align: 'center',
          lineGap: cfg.lineGap
        });
      doc.fillColor('#1a1815');
      doc.moveDown(0.5);
      continue;
    }

    if (node.type === 'bulletList' || node.type === 'orderedList') {
      const items = node.content ?? [];
      const listIndent = 18;
      doc.moveDown(0.2);
      items.forEach((item, idx) => {
        const prefix = node.type === 'orderedList' ? `${idx + 1}. ` : '- ';
        const innerRuns: StyledRun[] = [];
        for (const child of item.content ?? []) {
          if (innerRuns.length > 0) innerRuns.push({ text: ' ', bold: false, italic: false, underline: false, strike: false });
          innerRuns.push(...collectRuns(child));
        }
        const runs: StyledRun[] = [
          { text: prefix, bold: false, italic: false, underline: false, strike: false },
          ...innerRuns
        ];
        renderRuns(doc, runs, cfg, {
          align: 'left',
          x: cfg.margins.left + listIndent,
          width: contentWidth - listIndent,
          paragraphGap: cfg.isNormseite ? 1 : 3
        });
      });
      doc.moveDown(0.25);
    }
  }
}

export async function generatePdfBuffer(
  project: ProjectMeta,
  scenesById: Record<string, SceneDocument>,
  options: PdfExportOptions
): Promise<Buffer> {
  const cfg = PRESET_CONFIGS[options.preset] ?? PRESET_CONFIGS.a4;

  const selectedChapters =
    options.chapterIds && options.chapterIds.length > 0
      ? project.chapters.filter((ch) => options.chapterIds!.includes(ch.id))
      : project.chapters;

  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: cfg.size,
      margins: { ...cfg.margins },
      bufferPages: true,
      autoFirstPage: true,
      info: {
        Title: sanitizeWinAnsi(project.title),
        Author: sanitizeWinAnsi(project.author || ''),
        Subject: sanitizeWinAnsi(project.subtitle || project.genre || '')
      }
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const contentWidth = doc.page.width - cfg.margins.left - cfg.margins.right;
    let hasContentPage = false;

    if (options.includeTitlePage) {
      hasContentPage = true;
      const topOffset = doc.page.height * 0.28;
      doc.y = topOffset;

      doc
        .font(resolveFontName(cfg.fontFamily, true, false))
        .fontSize(cfg.isNormseite ? 16 : cfg.size[0] < 500 ? 20 : 26)
        .fillColor('#1a1815')
        .text(sanitizeWinAnsi(project.title), cfg.margins.left, doc.y, {
          width: contentWidth,
          align: 'center',
          lineGap: 6
        });

      if (project.subtitle) {
        doc.moveDown(0.8);
        doc
          .font(resolveFontName(cfg.fontFamily, false, true))
          .fontSize(cfg.isNormseite ? 12 : cfg.size[0] < 500 ? 12 : 15)
          .fillColor('#333333')
          .text(sanitizeWinAnsi(project.subtitle), cfg.margins.left, doc.y, {
            width: contentWidth,
            align: 'center',
            lineGap: 4
          });
      }

      if (project.author) {
        doc.moveDown(2);
        doc
          .font(resolveFontName(cfg.fontFamily, false, false))
          .fontSize(cfg.isNormseite ? 12 : 13)
          .fillColor('#1a1815')
          .text(sanitizeWinAnsi(project.author), cfg.margins.left, doc.y, {
            width: contentWidth,
            align: 'center'
          });
      }

      if (cfg.isNormseite) {
        doc.moveDown(3);
        doc
          .font(resolveFontName(cfg.fontFamily, false, false))
          .fontSize(10.5)
          .fillColor('#555555')
          .text('Normseite (30 Zeilen × 60 Zeichen)', cfg.margins.left, doc.y, {
            width: contentWidth,
            align: 'center'
          });
      }
      doc.fillColor('#1a1815');
    }

    selectedChapters.forEach((chapter, chIdx) => {
      if (hasContentPage || chIdx > 0) {
        doc.addPage();
      }
      hasContentPage = true;

      if (!cfg.isNormseite) {
        doc.moveDown(1.8);
      }

      doc
        .font(resolveFontName(cfg.fontFamily, true, false))
        .fontSize(cfg.chapterTitleSize)
        .fillColor('#1a1815')
        .text(sanitizeWinAnsi(chapter.title), cfg.margins.left, doc.y, {
          width: contentWidth,
          align: cfg.isNormseite ? 'left' : 'center',
          lineGap: 4
        });

      doc.moveDown(cfg.isNormseite ? 1.0 : 1.4);

      chapter.scenes.forEach((sceneMeta, scIdx) => {
        if (scIdx > 0) {
          doc.moveDown(cfg.isNormseite ? 0.6 : 0.7);
          doc
            .font(resolveFontName(cfg.fontFamily, false, false))
            .fontSize(cfg.fontSize)
            .fillColor('#555555')
            .text('* * *', cfg.margins.left, doc.y, {
              width: contentWidth,
              align: 'center',
              lineGap: cfg.lineGap
            });
          doc.fillColor('#1a1815');
          doc.moveDown(cfg.isNormseite ? 0.6 : 0.7);
        }

        if (options.includeSceneTitles) {
          doc
            .font(resolveFontName(cfg.fontFamily, cfg.isNormseite, !cfg.isNormseite))
            .fontSize(cfg.sceneTitleSize)
            .fillColor('#1a1815')
            .text(sanitizeWinAnsi(sceneMeta.title), cfg.margins.left, doc.y, {
              width: contentWidth,
              align: 'left',
              lineGap: cfg.lineGap
            });
          doc.moveDown(0.5);
        }

        const sceneDoc = scenesById[sceneMeta.id];
        if (sceneDoc?.content) {
          renderTipTapDoc(doc, sceneDoc.content, cfg);
        }
      });
    });

    // Add headers (normseite) or footers (a4/a5) using buffered pages.
    // Disable margins temporarily so header/footer placement never triggers extra blank pages.
    const range = doc.bufferedPageRange();
    const headerPrefix = sanitizeWinAnsi(
      `${project.author ? `${project.author} – ` : ''}${project.title}`
    );

    for (let i = 0; i < range.count; i++) {
      if (options.includeTitlePage && i === 0) continue;

      const displayPageNum = options.includeTitlePage ? i : i + 1;
      doc.switchToPage(range.start + i);

      const savedTop = doc.page.margins.top;
      const savedBottom = doc.page.margins.bottom;
      doc.page.margins.top = 0;
      doc.page.margins.bottom = 0;

      if (cfg.isNormseite) {
        doc
          .font('Courier')
          .fontSize(10)
          .fillColor('#444444')
          .text(
            `${headerPrefix} | Seite ${displayPageNum}`,
            cfg.margins.left,
            Math.max(24, savedTop - 36),
            {
              width: contentWidth,
              align: 'right',
              lineBreak: false
            }
          );
      } else {
        doc
          .font('Times-Roman')
          .fontSize(9.5)
          .fillColor('#555555')
          .text(
            String(displayPageNum),
            cfg.margins.left,
            doc.page.height - Math.max(24, savedBottom * 0.62),
            {
              width: contentWidth,
              align: 'center',
              lineBreak: false
            }
          );
      }

      doc.page.margins.top = savedTop;
      doc.page.margins.bottom = savedBottom;
    }

    doc.end();
  });
}
