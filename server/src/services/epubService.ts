import JSZip from 'jszip';
import type { ProjectMeta, SceneDocument, TipTapNode } from '@kladde/shared';

export interface EpubExportOptions {
  includeTitlePage: boolean;
  includeSceneTitles: boolean;
  chapterIds?: string[];
}

const SAFE_HEX_COLOR_RE = /^#[0-9a-fA-F]{3,8}$/;
const ILLEGAL_XML_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g;

function escapeXml(value: string): string {
  return value
    .replace(ILLEGAL_XML_CHARS_RE, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function safeAccentColor(color: string | undefined): string {
  const trimmed = color?.trim() ?? '';
  return SAFE_HEX_COLOR_RE.test(trimmed) ? trimmed : '#8C5A3C';
}

function formatW3cUtc(isoString?: string): string {
  const date = isoString ? new Date(isoString) : new Date();
  const valid = Number.isNaN(date.getTime()) ? new Date() : date;
  return valid.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

function renderInlineNode(node: TipTapNode): string {
  if (node.type === 'text') {
    let html = escapeXml(node.text ?? '');
    const markTypes = new Set((node.marks ?? []).map((m) => m.type));
    if (markTypes.has('strike')) html = `<s>${html}</s>`;
    if (markTypes.has('underline')) html = `<u>${html}</u>`;
    if (markTypes.has('italic')) html = `<em>${html}</em>`;
    if (markTypes.has('bold')) html = `<strong>${html}</strong>`;
    return html;
  }

  if (node.type === 'hardBreak') {
    return '<br/>';
  }

  if (node.content && node.content.length > 0) {
    return node.content.map(renderInlineNode).join('');
  }

  return '';
}

function alignmentClass(node: TipTapNode): string {
  const align = node.attrs?.textAlign;
  if (align === 'center') return ' class="align-center"';
  if (align === 'right') return ' class="align-right"';
  if (align === 'justify') return ' class="align-justify"';
  if (align === 'left') return ' class="align-left"';
  return '';
}

function renderBlockNode(node: TipTapNode): string {
  switch (node.type) {
    case 'paragraph': {
      const inner = (node.content ?? []).map(renderInlineNode).join('');
      const cls = alignmentClass(node);
      return `<p${cls}>${inner || '&#160;'}</p>`;
    }
    case 'heading': {
      const rawLevel = Number(node.attrs?.level ?? 2);
      const level = Number.isFinite(rawLevel) ? Math.min(6, Math.max(2, Math.round(rawLevel))) : 2;
      const inner = (node.content ?? []).map(renderInlineNode).join('');
      const cls = alignmentClass(node);
      return `<h${level}${cls}>${inner}</h${level}>`;
    }
    case 'blockquote': {
      const inner = (node.content ?? []).map(renderBlockNode).join('\n');
      return `<blockquote>\n${inner}\n</blockquote>`;
    }
    case 'horizontalRule': {
      return '<p class="scene-break">* * *</p>';
    }
    case 'bulletList': {
      const items = (node.content ?? []).map(renderBlockNode).join('\n');
      return `<ul>\n${items}\n</ul>`;
    }
    case 'orderedList': {
      const items = (node.content ?? []).map(renderBlockNode).join('\n');
      return `<ol>\n${items}\n</ol>`;
    }
    case 'listItem': {
      const inner = (node.content ?? []).map(renderBlockNode).join('');
      return `<li>${inner}</li>`;
    }
    default: {
      if (node.content && node.content.length > 0) {
        return node.content.map(renderBlockNode).join('\n');
      }
      if (typeof node.text === 'string') {
        return `<p>${escapeXml(node.text)}</p>`;
      }
      return '';
    }
  }
}

function renderTipTapDoc(doc: TipTapNode | undefined): string {
  if (!doc?.content || doc.content.length === 0) {
    return '';
  }
  return doc.content
    .map(renderBlockNode)
    .filter((block) => block.length > 0)
    .join('\n');
}

function wrapXhtml(lang: string, title: string, bodyContent: string): string {
  const safeLang = escapeXml(lang || 'de');
  const safeTitle = escapeXml(title);
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${safeLang}" lang="${safeLang}">
<head>
  <meta charset="UTF-8"/>
  <title>${safeTitle}</title>
  <link rel="stylesheet" type="text/css" href="styles.css"/>
</head>
<body>
${bodyContent}
</body>
</html>
`;
}

function buildStylesCss(accentColor: string): string {
  return `@charset "UTF-8";

body {
  font-family: Georgia, "Times New Roman", serif;
  line-height: 1.65;
  margin: 1.2em;
  color: #1f1b18;
}

h1.chapter-title {
  text-align: center;
  font-size: 1.65em;
  font-weight: bold;
  margin: 2em 0 1.4em;
  page-break-after: avoid;
}

h2.scene-title {
  text-align: center;
  font-size: 1.15em;
  font-style: italic;
  font-weight: normal;
  margin: 1.2em 0 1em;
  color: #4a423c;
  page-break-after: avoid;
}

h2, h3, h4, h5, h6 {
  margin: 1.2em 0 0.5em;
  line-height: 1.3;
  page-break-after: avoid;
}

p {
  margin: 0 0 0.45em;
  text-align: justify;
  hyphens: auto;
}

p + p {
  text-indent: 1.4em;
}

p.align-center {
  text-align: center;
  text-indent: 0;
}

p.align-right {
  text-align: right;
  text-indent: 0;
}

p.align-left {
  text-align: left;
  text-indent: 0;
}

p.align-justify {
  text-align: justify;
}

p.scene-break {
  text-align: center;
  text-indent: 0;
  margin: 1.5em 0;
  letter-spacing: 0.25em;
  color: #5d534a;
}

blockquote {
  margin: 1em 1.8em;
  padding-left: 0.9em;
  border-left: 3px solid ${accentColor};
  font-style: italic;
  color: #3d352e;
}

blockquote p {
  text-indent: 0;
  margin-bottom: 0.5em;
}

ul, ol {
  margin: 0.8em 0 0.8em 1.6em;
  padding: 0;
}

li {
  margin-bottom: 0.35em;
}

li p {
  text-indent: 0;
  margin: 0;
}

.title-page {
  text-align: center;
  margin: 22% auto 0;
  max-width: 85%;
}

.cover-accent {
  width: 4.5em;
  height: 0.35em;
  background-color: ${accentColor};
  margin: 0 auto 2em;
}

.book-title {
  font-size: 2.2em;
  font-weight: bold;
  margin: 0 0 0.4em;
  line-height: 1.2;
}

.book-subtitle {
  font-size: 1.2em;
  font-style: italic;
  color: #574e47;
  margin: 0 0 1.8em;
  text-align: center;
  text-indent: 0;
}

.book-author {
  font-size: 1.1em;
  letter-spacing: 0.04em;
  margin: 0;
  text-align: center;
  text-indent: 0;
}

nav#toc ol {
  list-style-type: none;
  margin-left: 0;
  padding-left: 0;
}

nav#toc li {
  margin: 0.5em 0;
}

nav#toc a {
  text-decoration: none;
  color: #1f1b18;
}
`;
}

function buildContainerXml(): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>
`;
}

function buildTitlePageXhtml(project: ProjectMeta, lang: string): string {
  const parts: string[] = [
    '<section class="title-page" epub:type="titlepage">',
    '  <div class="cover-accent"/>',
    `  <h1 class="book-title">${escapeXml(project.title)}</h1>`
  ];
  if (project.subtitle?.trim()) {
    parts.push(`  <p class="book-subtitle">${escapeXml(project.subtitle.trim())}</p>`);
  }
  if (project.author?.trim()) {
    parts.push(`  <p class="book-author">${escapeXml(project.author.trim())}</p>`);
  }
  parts.push('</section>');
  return wrapXhtml(lang, project.title, parts.join('\n'));
}

interface EpubChapterItem {
  id: string;
  href: string;
  title: string;
  xhtml: string;
}

function buildNavXhtml(
  projectTitle: string,
  lang: string,
  hasTitlePage: boolean,
  chapters: EpubChapterItem[]
): string {
  const tocItems: string[] = [];
  if (hasTitlePage) {
    tocItems.push(`      <li><a href="title.xhtml">${escapeXml(projectTitle)}</a></li>`);
  }
  for (const ch of chapters) {
    tocItems.push(`      <li><a href="${escapeXml(ch.href)}">${escapeXml(ch.title)}</a></li>`);
  }

  const navHeading = lang.startsWith('en') ? 'Table of Contents' : 'Inhaltsverzeichnis';
  const body = `<nav epub:type="toc" id="toc">
  <h1>${navHeading}</h1>
  <ol>
${tocItems.join('\n')}
  </ol>
</nav>`;

  return wrapXhtml(lang, navHeading, body);
}

function buildTocNcx(
  uid: string,
  title: string,
  hasTitlePage: boolean,
  chapters: EpubChapterItem[]
): string {
  const navPoints: string[] = [];
  let playOrder = 1;

  if (hasTitlePage) {
    navPoints.push(`    <navPoint id="navPoint-${playOrder}" playOrder="${playOrder}">
      <navLabel><text>${escapeXml(title)}</text></navLabel>
      <content src="title.xhtml"/>
    </navPoint>`);
    playOrder += 1;
  }

  for (const ch of chapters) {
    navPoints.push(`    <navPoint id="navPoint-${playOrder}" playOrder="${playOrder}">
      <navLabel><text>${escapeXml(ch.title)}</text></navLabel>
      <content src="${escapeXml(ch.href)}"/>
    </navPoint>`);
    playOrder += 1;
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
  <head>
    <meta name="dtb:uid" content="${escapeXml(uid)}"/>
    <meta name="dtb:depth" content="1"/>
    <meta name="dtb:totalPageCount" content="0"/>
    <meta name="dtb:maxPageNumber" content="0"/>
  </head>
  <docTitle><text>${escapeXml(title)}</text></docTitle>
  <navMap>
${navPoints.join('\n')}
  </navMap>
</ncx>
`;
}

function buildContentOpf(
  project: ProjectMeta,
  uid: string,
  lang: string,
  modified: string,
  hasTitlePage: boolean,
  chapters: EpubChapterItem[]
): string {
  const manifestItems: string[] = [
    '    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>',
    '    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>',
    '    <item id="style" href="styles.css" media-type="text/css"/>'
  ];
  const spineItems: string[] = [];

  if (hasTitlePage) {
    manifestItems.push('    <item id="title" href="title.xhtml" media-type="application/xhtml+xml"/>');
    spineItems.push('    <itemref idref="title"/>');
  }

  for (const ch of chapters) {
    manifestItems.push(
      `    <item id="${escapeXml(ch.id)}" href="${escapeXml(ch.href)}" media-type="application/xhtml+xml"/>`
    );
    spineItems.push(`    <itemref idref="${escapeXml(ch.id)}"/>`);
  }

  const creatorLine = project.author?.trim()
    ? `\n    <dc:creator>${escapeXml(project.author.trim())}</dc:creator>`
    : '';

  return `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="bookid">${escapeXml(uid)}</dc:identifier>
    <dc:title>${escapeXml(project.title)}</dc:title>${creatorLine}
    <dc:language>${escapeXml(lang)}</dc:language>
    <meta property="dcterms:modified">${escapeXml(modified)}</meta>
  </metadata>
  <manifest>
${manifestItems.join('\n')}
  </manifest>
  <spine toc="ncx">
${spineItems.join('\n')}
  </spine>
</package>
`;
}

export async function generateEpubBuffer(
  project: ProjectMeta,
  scenesById: Record<string, SceneDocument>,
  options: EpubExportOptions
): Promise<Buffer> {
  const lang = project.language || 'de';
  const accentColor = safeAccentColor(project.coverColor);
  const uid = `urn:kladde:${project.id}`;
  const modified = formatW3cUtc(project.updatedAt);

  const selectedChapters =
    options.chapterIds && options.chapterIds.length > 0
      ? project.chapters.filter((ch) => options.chapterIds!.includes(ch.id))
      : project.chapters;

  const padLen = Math.max(2, String(selectedChapters.length || 1).length);
  const chapterItems: EpubChapterItem[] = selectedChapters.map((chapter, idx) => {
    const num = String(idx + 1).padStart(padLen, '0');
    const id = `chapter-${num}`;
    const href = `${id}.xhtml`;

    const bodyParts: string[] = [
      `<section epub:type="chapter">`,
      `<h1 class="chapter-title">${escapeXml(chapter.title)}</h1>`
    ];

    chapter.scenes.forEach((sceneMeta, scIdx) => {
      if (scIdx > 0) {
        bodyParts.push('<p class="scene-break">* * *</p>');
      }
      if (options.includeSceneTitles && sceneMeta.title?.trim()) {
        bodyParts.push(`<h2 class="scene-title">${escapeXml(sceneMeta.title.trim())}</h2>`);
      }
      const sceneDoc = scenesById[sceneMeta.id];
      const rendered = renderTipTapDoc(sceneDoc?.content);
      if (rendered) {
        bodyParts.push(rendered);
      }
    });

    bodyParts.push('</section>');
    return {
      id,
      href,
      title: chapter.title,
      xhtml: wrapXhtml(lang, chapter.title, bodyParts.join('\n'))
    };
  });

  if (chapterItems.length === 0 && !options.includeTitlePage) {
    chapterItems.push({
      id: 'chapter-01',
      href: 'chapter-01.xhtml',
      title: project.title,
      xhtml: wrapXhtml(
        lang,
        project.title,
        `<section epub:type="chapter"><h1 class="chapter-title">${escapeXml(project.title)}</h1></section>`
      )
    });
  }

  const zip = new JSZip();
  // EPUB 3 requires `mimetype` as the first entry, stored uncompressed.
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });
  zip.file('META-INF/container.xml', buildContainerXml());
  zip.file('OEBPS/styles.css', buildStylesCss(accentColor));

  if (options.includeTitlePage) {
    zip.file('OEBPS/title.xhtml', buildTitlePageXhtml(project, lang));
  }

  for (const ch of chapterItems) {
    zip.file(`OEBPS/${ch.href}`, ch.xhtml);
  }

  zip.file(
    'OEBPS/nav.xhtml',
    buildNavXhtml(project.title, lang, options.includeTitlePage, chapterItems)
  );
  zip.file(
    'OEBPS/toc.ncx',
    buildTocNcx(uid, project.title, options.includeTitlePage, chapterItems)
  );
  zip.file(
    'OEBPS/content.opf',
    buildContentOpf(project, uid, lang, modified, options.includeTitlePage, chapterItems)
  );

  const buffer = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 }
  });
  return Buffer.from(buffer);
}
