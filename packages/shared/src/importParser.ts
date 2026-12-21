import type { ParsedImportBook, ParsedImportChapter, ParsedImportScene, TipTapNode } from './types.js';
import { countWords } from './normseite.js';

function paragraphsToTipTap(paragraphs: string[]): TipTapNode {
  const nodes: TipTapNode[] = paragraphs.map((p) => {
    const trimmed = p.trim();
    if (!trimmed) {
      return { type: 'paragraph' };
    }
    return {
      type: 'paragraph',
      content: [{ type: 'text', text: trimmed }]
    };
  });

  if (nodes.length === 0) {
    nodes.push({ type: 'paragraph' });
  }

  return { type: 'doc', content: nodes };
}

function finalizeScene(title: string, rawParagraphs: string[]): ParsedImportScene {
  const paragraphs = rawParagraphs.map((p) => p.trim()).filter((p) => p.length > 0);
  const plainText = paragraphs.join('\n\n');
  return {
    title: title.trim() || 'Szene',
    paragraphs,
    content: paragraphsToTipTap(paragraphs),
    plainText,
    wordCount: countWords(plainText)
  };
}

const CHAPTER_REGEX = /^(?:#\s+(.+)|((?:Kapitel|Chapter|Teil|Akt)\s+(?:\d+|[IVXLC]+|Ein[es]?|Zwei|Drei|Vier|Fünf|Sechs|Sieben|Acht|Neun|Zehn)(?:\s*[:.\-–—]\s*.*)?))$/i;
const SCENE_HEADING_REGEX = /^##\s+(.+)$/;
const SCENE_DIVIDER_REGEX = /^(?:\*{3,}|-{3,}|#{3,}|\*\s+\*\s+\*)$/;

export function parseImportedText(rawText: string, filename: string): ParsedImportBook {
  const normalized = rawText.replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n');

  const baseName = filename.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
  let suggestedTitle = baseName || 'Importiertes Manuskript';

  const chapters: ParsedImportChapter[] = [];
  let currentChapter: ParsedImportChapter | null = null;
  let currentSceneTitle = 'Szene 1';
  let currentParagraphLines: string[] = [];
  let currentSceneParagraphs: string[] = [];
  let titleTakenFromFirstH1 = false;

  const flushParagraph = () => {
    if (currentParagraphLines.length > 0) {
      const joined = currentParagraphLines.join(' ').replace(/\s+/g, ' ').trim();
      if (joined) {
        currentSceneParagraphs.push(joined);
      }
      currentParagraphLines = [];
    }
  };

  const flushScene = () => {
    flushParagraph();
    if (currentSceneParagraphs.length === 0) return;
    if (!currentChapter) {
      currentChapter = { title: 'Kapitel 1', scenes: [] };
      chapters.push(currentChapter);
    }
    const idx = currentChapter.scenes.length + 1;
    const title = currentSceneTitle || `Szene ${idx}`;
    currentChapter.scenes.push(finalizeScene(title, currentSceneParagraphs));
    currentSceneParagraphs = [];
    currentSceneTitle = `Szene ${currentChapter.scenes.length + 1}`;
  };

  const startChapter = (title: string) => {
    flushScene();
    currentChapter = { title: title.trim(), scenes: [] };
    chapters.push(currentChapter);
    currentSceneTitle = 'Szene 1';
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();

    if (!line) {
      flushParagraph();
      continue;
    }

    // Scene divider
    if (SCENE_DIVIDER_REGEX.test(line)) {
      flushScene();
      continue;
    }

    // Scene heading (##)
    const sceneMatch = line.match(SCENE_HEADING_REGEX);
    if (sceneMatch) {
      flushScene();
      currentSceneTitle = sceneMatch[1].trim();
      continue;
    }

    // Chapter heading (# or "Kapitel ...")
    const chapMatch = line.match(CHAPTER_REGEX);
    if (chapMatch) {
      const headingText = (chapMatch[1] || chapMatch[2]).trim();
      // If first line is # Title and followed by another # heading later, use it as book title if there is no text yet
      if (
        !titleTakenFromFirstH1 &&
        chapMatch[1] &&
        chapters.length === 0 &&
        currentSceneParagraphs.length === 0 &&
        currentParagraphLines.length === 0
      ) {
        const hasMoreH1 = lines.slice(i + 1).some((l) => /^#\s+/.test(l.trim()));
        const nextNonEmpty = lines.slice(i + 1).find((l) => l.trim().length > 0)?.trim() ?? '';
        if (hasMoreH1 && (/^#\s+/.test(nextNonEmpty) || /^##\s+/.test(nextNonEmpty) || /^Kapitel\s+/i.test(nextNonEmpty))) {
          suggestedTitle = headingText;
          titleTakenFromFirstH1 = true;
          continue;
        }
      }
      startChapter(headingText);
      continue;
    }

    currentParagraphLines.push(line);
  }

  flushScene();

  // Remove empty chapters
  const nonEmptyChapters = chapters.filter((ch) => ch.scenes.length > 0);

  if (nonEmptyChapters.length === 0) {
    nonEmptyChapters.push({
      title: 'Kapitel 1',
      scenes: [finalizeScene('Szene 1', [])]
    });
  }

  let totalWords = 0;
  let totalScenes = 0;
  for (const ch of nonEmptyChapters) {
    for (const sc of ch.scenes) {
      totalWords += sc.wordCount;
      totalScenes += 1;
    }
  }

  return {
    suggestedTitle,
    chapters: nonEmptyChapters,
    totalWords,
    totalScenes
  };
}
