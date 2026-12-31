import { describe, expect, it } from 'vitest';
import {
  extractPlainTextFromTipTap,
  mergeSceneDocuments,
  splitTipTapDocAtBlock,
  type SceneComment,
  type SceneDocument,
  type StickyNote,
  type TipTapNode
} from '../index.js';

function p(text?: string): TipTapNode {
  if (!text) return { type: 'paragraph' };
  return { type: 'paragraph', content: [{ type: 'text', text }] };
}

function makeSceneDoc(overrides: Partial<SceneDocument> = {}): SceneDocument {
  const content = overrides.content ?? { type: 'doc', content: [p('Absatz eins')] };
  return {
    id: overrides.id ?? 'sc_1',
    content,
    plainText: overrides.plainText ?? extractPlainTextFromTipTap(content),
    stickyNotes: overrides.stickyNotes ?? [],
    comments: overrides.comments ?? [],
    updatedAt: overrides.updatedAt ?? '2026-01-01T00:00:00.000Z'
  };
}

describe('extractPlainTextFromTipTap', () => {
  it('separates top-level blocks with double newlines and converts hardBreak to single newline', () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Erste Zeile' },
            { type: 'hardBreak' },
            { type: 'text', text: 'Zweite Zeile' }
          ]
        },
        {
          type: 'heading',
          attrs: { level: 2 },
          content: [{ type: 'text', text: 'Zwischenüberschrift' }]
        },
        p(),
        p('Letzter Absatz')
      ]
    };

    expect(extractPlainTextFromTipTap(doc)).toBe(
      'Erste Zeile\nZweite Zeile\n\nZwischenüberschrift\n\nLetzter Absatz'
    );
  });

  it('extracts text from blockquotes, bullet lists, and ordered lists without losing structure', () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        {
          type: 'blockquote',
          content: [p('Ein Zitat.')]
        },
        {
          type: 'bulletList',
          content: [
            { type: 'listItem', content: [p('Punkt A')] },
            { type: 'listItem', content: [p('Punkt B')] }
          ]
        },
        {
          type: 'orderedList',
          content: [
            { type: 'listItem', content: [p('Erstens')] },
            { type: 'listItem', content: [p('Zweitens')] }
          ]
        },
        { type: 'horizontalRule' },
        p('Nach dem Trenner')
      ]
    };

    expect(extractPlainTextFromTipTap(doc)).toBe(
      'Ein Zitat.\n\nPunkt A\n\nPunkt B\n\nErstens\n\nZweitens\n\nNach dem Trenner'
    );
  });

  it('handles empty or contentless docs gracefully', () => {
    expect(extractPlainTextFromTipTap({ type: 'doc', content: [] })).toBe('');
    expect(extractPlainTextFromTipTap({ type: 'doc', content: [p()] })).toBe('');
    expect(extractPlainTextFromTipTap({ type: 'doc' })).toBe('');
  });
});

describe('splitTipTapDocAtBlock', () => {
  it('splits at the start (after block 0) and in the middle', () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [p('Eins'), p('Zwei'), p('Drei'), p('Vier')]
    };

    const atStart = splitTipTapDocAtBlock(doc, 0);
    expect(atStart).not.toBeNull();
    expect(atStart!.first.content).toHaveLength(1);
    expect(atStart!.second.content).toHaveLength(3);
    expect(atStart!.firstPlainText).toBe('Eins');
    expect(atStart!.secondPlainText).toBe('Zwei\n\nDrei\n\nVier');

    const atMiddle = splitTipTapDocAtBlock(doc, 1);
    expect(atMiddle).not.toBeNull();
    expect(atMiddle!.first.content).toHaveLength(2);
    expect(atMiddle!.second.content).toHaveLength(2);
    expect(atMiddle!.firstPlainText).toBe('Eins\n\nZwei');
    expect(atMiddle!.secondPlainText).toBe('Drei\n\nVier');

    const atEnd = splitTipTapDocAtBlock(doc, 2);
    expect(atEnd).not.toBeNull();
    expect(atEnd!.first.content).toHaveLength(3);
    expect(atEnd!.second.content).toHaveLength(1);
    expect(atEnd!.secondPlainText).toBe('Vier');
  });

  it('returns null when doc has fewer than 2 blocks or index is invalid', () => {
    expect(splitTipTapDocAtBlock({ type: 'doc', content: [] }, 0)).toBeNull();
    expect(splitTipTapDocAtBlock({ type: 'doc', content: [p('Solo')] }, 0)).toBeNull();

    const doc: TipTapNode = { type: 'doc', content: [p('Eins'), p('Zwei')] };
    expect(splitTipTapDocAtBlock(doc, -1)).toBeNull();
    expect(splitTipTapDocAtBlock(doc, 1)).toBeNull();
    expect(splitTipTapDocAtBlock(doc, 2)).toBeNull();
    expect(splitTipTapDocAtBlock(doc, 0.5)).toBeNull();
    expect(splitTipTapDocAtBlock(doc, Number.NaN)).toBeNull();
  });

  it('preserves inline marks, lists, and blockquotes and deep-clones nodes', () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          attrs: { textAlign: 'justify' },
          content: [
            { type: 'text', text: 'Fett', marks: [{ type: 'bold' }] },
            { type: 'text', text: ' und ' },
            { type: 'text', text: 'kursiv', marks: [{ type: 'italic' }] }
          ]
        },
        {
          type: 'blockquote',
          content: [p('Flüstern im Dunkeln.')]
        },
        {
          type: 'bulletList',
          content: [
            { type: 'listItem', content: [p('Hinweis 1')] },
            { type: 'listItem', content: [p('Hinweis 2')] }
          ]
        }
      ]
    };

    const result = splitTipTapDocAtBlock(doc, 1);
    expect(result).not.toBeNull();
    expect(result!.first.content![0]).toEqual(doc.content![0]);
    expect(result!.first.content![1]).toEqual(doc.content![1]);
    expect(result!.second.content![0]).toEqual(doc.content![2]);
    expect(result!.firstPlainText).toBe('Fett und kursiv\n\nFlüstern im Dunkeln.');
    expect(result!.secondPlainText).toBe('Hinweis 1\n\nHinweis 2');

    // Verify mutation isolation (deep clone)
    result!.first.content![0].content![0].text = 'Geändert';
    expect(doc.content![0].content![0].text).toBe('Fett');
  });
});

describe('mergeSceneDocuments', () => {
  it('concatenates blocks and drops trailing/leading empty paragraphs when both have content', () => {
    const first = makeSceneDoc({
      id: 'sc_1',
      content: { type: 'doc', content: [p('Absatz A'), p(''), p('   ')] }
    });
    const second = makeSceneDoc({
      id: 'sc_2',
      content: { type: 'doc', content: [p(''), p('Absatz B'), p('Absatz C')] }
    });

    const merged = mergeSceneDocuments(first, second);
    expect(merged.content.type).toBe('doc');
    expect(merged.content.content).toHaveLength(3);
    expect(merged.plainText).toBe('Absatz A\n\nAbsatz B\n\nAbsatz C');
  });

  it('preserves empty paragraphs when one or both documents have no real content and never returns empty content', () => {
    const empty1 = makeSceneDoc({ id: 'sc_1', content: { type: 'doc', content: [] } });
    const empty2 = makeSceneDoc({ id: 'sc_2', content: { type: 'doc', content: [] } });
    const mergedBothEmpty = mergeSceneDocuments(empty1, empty2);
    expect(mergedBothEmpty.content.content).toEqual([{ type: 'paragraph' }]);
    expect(mergedBothEmpty.plainText).toBe('');

    const filled = makeSceneDoc({ id: 'sc_1', content: { type: 'doc', content: [p('Inhalt'), p('')] } });
    const onlyEmpty = makeSceneDoc({ id: 'sc_2', content: { type: 'doc', content: [p('')] } });
    const mergedOneEmpty = mergeSceneDocuments(filled, onlyEmpty);
    expect(mergedOneEmpty.content.content).toHaveLength(3);
    expect(mergedOneEmpty.plainText).toBe('Inhalt');
  });

  it('merges stickyNotes and comments preserving order and deduplicating by ID', () => {
    const note1: StickyNote = {
      id: 'st_1',
      title: 'Erste',
      text: 'Notiz eins',
      color: 'yellow',
      createdAt: '2026-01-01T00:00:00.000Z'
    };
    const note2: StickyNote = {
      id: 'st_2',
      title: 'Zweite',
      text: 'Notiz zwei',
      color: 'blue',
      createdAt: '2026-01-02T00:00:00.000Z'
    };
    const note1Dup: StickyNote = {
      ...note1,
      text: 'Abweichendes Duplikat'
    };
    const note3: StickyNote = {
      id: 'st_3',
      title: 'Dritte',
      text: 'Notiz drei',
      color: 'green',
      createdAt: '2026-01-03T00:00:00.000Z'
    };

    const cmt1: SceneComment = {
      id: 'cmt_1',
      text: 'Kommentar eins',
      author: 'Autor',
      resolved: false,
      createdAt: '2026-01-01T00:00:00.000Z'
    };
    const cmt2: SceneComment = {
      id: 'cmt_2',
      text: 'Kommentar zwei',
      author: 'Lektorat',
      resolved: true,
      createdAt: '2026-01-02T00:00:00.000Z'
    };
    const cmt1Dup: SceneComment = {
      ...cmt1,
      text: 'Duplikat'
    };

    const first = makeSceneDoc({
      id: 'sc_1',
      stickyNotes: [note1, note2],
      comments: [cmt1]
    });
    const second = makeSceneDoc({
      id: 'sc_2',
      stickyNotes: [note1Dup, note3],
      comments: [cmt1Dup, cmt2]
    });

    const merged = mergeSceneDocuments(first, second);
    expect(merged.stickyNotes.map((n) => n.id)).toEqual(['st_1', 'st_2', 'st_3']);
    expect(merged.stickyNotes[0].text).toBe('Notiz eins');
    expect(merged.comments.map((c) => c.id)).toEqual(['cmt_1', 'cmt_2']);
    expect(merged.comments[0].text).toBe('Kommentar eins');
  });
});
