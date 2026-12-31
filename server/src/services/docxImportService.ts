import JSZip from 'jszip';
import { parseImportedText, type ParsedImportBook } from '@kladde/shared';

export const MAX_DOCX_XML_BYTES = 25 * 1024 * 1024; // 25 MB

function httpError(status: number, message: string): Error & { status: number } {
  return Object.assign(new Error(message), { status });
}

function decodeXmlEntities(input: string): string {
  return input.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (match, entity: string) => {
    switch (entity) {
      case 'amp':
        return '&';
      case 'lt':
        return '<';
      case 'gt':
        return '>';
      case 'quot':
        return '"';
      case 'apos':
        return "'";
      default: {
        if (entity.startsWith('#x')) {
          const code = Number.parseInt(entity.slice(2), 16);
          if (Number.isInteger(code) && code >= 0 && code <= 0x10ffff) {
            return String.fromCodePoint(code);
          }
          return match;
        }
        if (entity.startsWith('#')) {
          const code = Number.parseInt(entity.slice(1), 10);
          if (Number.isInteger(code) && code >= 0 && code <= 0x10ffff) {
            return String.fromCodePoint(code);
          }
          return match;
        }
        return match;
      }
    }
  });
}

function readZipEntryWithLimit(
  entry: JSZip.JSZipObject,
  entryName: string,
  maxBytes: number
): Promise<Buffer> {
  const reportedSize = (entry as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize;
  if (typeof reportedSize === 'number' && reportedSize > maxBytes) {
    return Promise.reject(
      httpError(400, `Die XML-Daten in ${entryName} überschreiten das Limit von 25 MB.`)
    );
  }

  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    let settled = false;

    const stream = entry.nodeStream('nodebuffer');
    stream.on('data', (chunk: Buffer) => {
      if (settled) return;
      totalBytes += chunk.length;
      if (totalBytes > maxBytes) {
        settled = true;
        const destroyable = stream as NodeJS.ReadableStream & { destroy?: () => void };
        destroyable.destroy?.();
        reject(httpError(400, `Die XML-Daten in ${entryName} überschreiten das Limit von 25 MB.`));
        return;
      }
      chunks.push(chunk);
    });
    stream.on('error', () => {
      if (settled) return;
      settled = true;
      reject(httpError(400, `DOCX-Eintrag konnte nicht gelesen werden: ${entryName}`));
    });
    stream.on('end', () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks));
    });
  });
}

function getAttrValue(attrString: string, attrName: string): string | undefined {
  const escaped = attrName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(?:^|\\s)${escaped}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`);
  const match = attrString.match(re);
  if (!match) return undefined;
  return decodeXmlEntities(match[1] ?? match[2] ?? '');
}

function classifyHeadingStyle(styleVal: string | undefined): 'title' | 1 | 2 | null {
  if (!styleVal) return null;
  const normalized = styleVal.trim().toLowerCase().replace(/[^a-z0-9äöüß]+/g, '');
  if (normalized === 'title' || normalized === 'titel') {
    return 'title';
  }
  if (
    normalized === 'heading1' ||
    normalized === 'berschrift1' ||
    normalized === 'überschrift1'
  ) {
    return 1;
  }
  if (
    normalized === 'heading2' ||
    normalized === 'berschrift2' ||
    normalized === 'überschrift2'
  ) {
    return 2;
  }
  return null;
}

interface ParsedParagraph {
  styleVal?: string;
  text: string;
}

function extractDocxParagraphs(xml: string): ParsedParagraph[] {
  const paragraphs: ParsedParagraph[] = [];
  const tokenRe = /<(\/?)([a-zA-Z0-9_:-]+)((?:\s+[^<>]*?)?)(\/?)>/g;

  const stack: Array<{ styleVal?: string; parts: string[] }> = [];
  let inTextDepth = 0;
  let inDeletedDepth = 0;
  let inInstrDepth = 0;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRe.exec(xml)) !== null) {
    if (match.index > lastIndex && inTextDepth > 0 && inDeletedDepth === 0 && inInstrDepth === 0 && stack.length > 0) {
      const chunk = decodeXmlEntities(xml.slice(lastIndex, match.index));
      stack[stack.length - 1].parts.push(chunk);
    }
    lastIndex = tokenRe.lastIndex;

    const isClosing = match[1] === '/';
    const tagName = match[2];
    const attrs = match[3] ?? '';
    const isSelfClosing = match[4] === '/';

    if (tagName === 'w:p') {
      if (isSelfClosing) {
        paragraphs.push({ text: '' });
      } else if (!isClosing) {
        stack.push({ parts: [] });
      } else if (stack.length > 0) {
        const finished = stack.pop()!;
        paragraphs.push({
          styleVal: finished.styleVal,
          text: finished.parts.join('')
        });
      }
      continue;
    }

    if (tagName === 'w:pStyle' && !isClosing && stack.length > 0) {
      const val = getAttrValue(attrs, 'w:val');
      if (val && !stack[stack.length - 1].styleVal) {
        stack[stack.length - 1].styleVal = val;
      }
      continue;
    }

    if (tagName === 'w:t') {
      if (!isSelfClosing) {
        if (!isClosing) inTextDepth += 1;
        else if (inTextDepth > 0) inTextDepth -= 1;
      }
      continue;
    }

    if (tagName === 'w:delText') {
      if (!isSelfClosing) {
        if (!isClosing) inDeletedDepth += 1;
        else if (inDeletedDepth > 0) inDeletedDepth -= 1;
      }
      continue;
    }

    if (tagName === 'w:instrText') {
      if (!isSelfClosing) {
        if (!isClosing) inInstrDepth += 1;
        else if (inInstrDepth > 0) inInstrDepth -= 1;
      }
      continue;
    }

    if (stack.length > 0 && inDeletedDepth === 0 && inInstrDepth === 0 && !isClosing) {
      if (tagName === 'w:br' || tagName === 'w:cr') {
        stack[stack.length - 1].parts.push('\n');
      } else if (tagName === 'w:tab') {
        stack[stack.length - 1].parts.push('\t');
      }
    }
  }

  return paragraphs;
}

export async function parseDocxBuffer(buffer: Buffer, filename: string): Promise<ParsedImportBook> {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw httpError(400, 'Die hochgeladene DOCX-Datei ist leer.');
  }

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch {
    throw httpError(400, 'Die Datei ist kein gültiges DOCX-Dokument.');
  }

  const documentEntry = zip.file('word/document.xml');
  if (!documentEntry || documentEntry.dir) {
    throw httpError(400, 'Im DOCX-Archiv fehlt die Datei word/document.xml.');
  }

  const xmlBuffer = await readZipEntryWithLimit(
    documentEntry,
    'word/document.xml',
    MAX_DOCX_XML_BYTES
  );
  const xmlText = xmlBuffer.toString('utf-8');
  const paragraphs = extractDocxParagraphs(xmlText);

  const structuredEntries: Array<{ kind: 'title' | 1 | 2 | 'body'; text: string }> = [];
  for (const para of paragraphs) {
    const headingKind = classifyHeadingStyle(para.styleVal);
    const cleaned = para.text
      .replace(/\r\n?/g, '\n')
      .split('\n')
      .map((line) => line.replace(/[ \t]+/g, ' ').trim())
      .filter((line) => line.length > 0)
      .join(' ');

    if (!cleaned) continue;

    if (headingKind === 'title' || headingKind === 1) {
      structuredEntries.push({ kind: headingKind, text: `# ${cleaned}` });
    } else if (headingKind === 2) {
      structuredEntries.push({ kind: 2, text: `## ${cleaned}` });
    } else {
      // Preserve explicit line breaks inside body paragraphs
      const lines = para.text
        .replace(/\r\n?/g, '\n')
        .split('\n')
        .map((line) => line.replace(/[ \t]+/g, ' ').trim())
        .filter((line) => line.length > 0);
      structuredEntries.push({ kind: 'body', text: lines.join('\n') });
    }
  }

  const structuredBlocks = structuredEntries.map((entry) => entry.text);
  // Prevent parseImportedText from treating the first Heading 1 chapter as the book title
  // when there is no explicit DOCX Title paragraph and it is followed by another heading.
  if (
    structuredEntries.length >= 2 &&
    structuredEntries[0].kind === 1 &&
    structuredBlocks.slice(1).some((b) => /^#\s+/.test(b)) &&
    (/^(?:#\s+|##\s+|Kapitel\s+)/i.test(structuredBlocks[1]))
  ) {
    const fallbackTitle =
      filename.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Importiertes Manuskript';
    structuredBlocks.unshift(`# ${fallbackTitle}`);
  }

  const structuredText = structuredBlocks.join('\n\n').trim();
  if (!structuredText) {
    throw httpError(400, 'Die DOCX-Datei enthält keinen lesbaren Text.');
  }

  return parseImportedText(structuredText, filename);
}
