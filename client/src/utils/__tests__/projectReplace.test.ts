import { describe, expect, it } from 'vitest';
import type { TipTapNode } from '@kladde/shared';
import { countTextMatches, replaceTextInTipTapDoc } from '../projectReplace';

describe('countTextMatches', () => {
  it('returns 0 for empty query or empty text', () => {
    expect(countTextMatches('Hallo Welt', '', false)).toBe(0);
    expect(countTextMatches('Hallo Welt', '', true)).toBe(0);
    expect(countTextMatches('', 'Hallo', false)).toBe(0);
  });

  it('supports case-insensitive and case-sensitive matching', () => {
    const text = 'Elena sah elena und ELENA am Kai.';
    expect(countTextMatches(text, 'Elena', false)).toBe(3);
    expect(countTextMatches(text, 'Elena', true)).toBe(1);
    expect(countTextMatches(text, 'ELENA', true)).toBe(1);
  });

  it('escapes regex special characters and counts non-overlapping matches', () => {
    expect(countTextMatches('Dr. Müller traf Dr. Müller (a+b) [x].', 'Dr. Müller', true)).toBe(2);
    expect(countTextMatches('Wert a+b vs axb', 'a+b', false)).toBe(1);
    expect(countTextMatches('aaa', 'aa', true)).toBe(1);
  });

  it('matches German umlauts case-insensitively', () => {
    expect(countTextMatches('Über die Brücke, über den Fluss, ÜBER den Berg.', 'über', false)).toBe(3);
    expect(countTextMatches('Über die Brücke, über den Fluss.', 'über', true)).toBe(1);
  });
});

describe('replaceTextInTipTapDoc', () => {
  it('returns the original doc reference untouched when query is empty or has no matches', () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'Ein ruhiger Morgen in Kiel.' }]
        }
      ]
    };

    const emptyRes = replaceTextInTipTapDoc(doc, '', 'Hamburg', false);
    expect(emptyRes.content).toBe(doc);
    expect(emptyRes.replacements).toBe(0);
    expect(emptyRes.plainText).toBe('Ein ruhiger Morgen in Kiel.');

    const noMatchRes = replaceTextInTipTapDoc(doc, 'Lübeck', 'Hamburg', false);
    expect(noMatchRes.content).toBe(doc);
    expect(noMatchRes.replacements).toBe(0);
    expect(noMatchRes.plainText).toBe('Ein ruhiger Morgen in Kiel.');
  });

  it('performs case-insensitive and case-sensitive replacements across multiple paragraphs', () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'Klaus rief klaus durch den Flur.' }]
        },
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'KLAUS antwortete sofort.' }]
        }
      ]
    };

    const insensitive = replaceTextInTipTapDoc(doc, 'Klaus', 'Lukas', false);
    expect(insensitive.replacements).toBe(3);
    expect(insensitive.plainText).toBe('Lukas rief Lukas durch den Flur.\n\nLukas antwortete sofort.');

    const sensitive = replaceTextInTipTapDoc(doc, 'Klaus', 'Lukas', true);
    expect(sensitive.replacements).toBe(1);
    expect(sensitive.plainText).toBe('Lukas rief klaus durch den Flur.\n\nKLAUS antwortete sofort.');

    // Original doc must remain unmodified
    expect(doc.content?.[0].content?.[0].text).toBe('Klaus rief klaus durch den Flur.');
  });

  it('preserves bold, italic, underline, strike, and comment marks on replaced text nodes', () => {
    const commentMark = {
      type: 'comment',
      attrs: { id: 'cmt_1', author: 'Lektor', note: 'Namen prüfen' }
    };
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Mira', marks: [{ type: 'bold' }] },
            { type: 'text', text: ' sprach mit ' },
            { type: 'text', text: 'Mira und noch einmal mira', marks: [{ type: 'italic' }, commentMark] },
            { type: 'text', text: ' (Mira)', marks: [{ type: 'underline' }, { type: 'strike' }] }
          ]
        }
      ]
    };

    const result = replaceTextInTipTapDoc(doc, 'Mira', 'Nora', false);
    expect(result.replacements).toBe(4);
    expect(result.plainText).toBe('Nora sprach mit Nora und noch einmal Nora (Nora)');

    const inlineNodes = result.content.content?.[0].content ?? [];
    expect(inlineNodes[0]).toEqual({ type: 'text', text: 'Nora', marks: [{ type: 'bold' }] });
    expect(inlineNodes[1]).toEqual({ type: 'text', text: ' sprach mit ' });
    expect(inlineNodes[2]).toEqual({
      type: 'text',
      text: 'Nora und noch einmal Nora',
      marks: [{ type: 'italic' }, commentMark]
    });
    expect(inlineNodes[3]).toEqual({
      type: 'text',
      text: ' (Nora)',
      marks: [{ type: 'underline' }, { type: 'strike' }]
    });

    // Marks should be cloned so mutating result does not mutate input
    inlineNodes[2].marks?.[1].attrs && (inlineNodes[2].marks[1].attrs.note = 'changed');
    expect(doc.content?.[0].content?.[2].marks?.[1].attrs?.note).toBe('Namen prüfen');
  });

  it('preserves nested block structure, attrs, and hardBreak newlines while skipping non-text attrs', () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 2, id: 'Hafen-heading' },
          content: [{ type: 'text', text: 'Am Hafen' }]
        },
        {
          type: 'blockquote',
          content: [
            {
              type: 'paragraph',
              content: [
                { type: 'text', text: 'Der Hafen schläft.' },
                { type: 'hardBreak' },
                { type: 'text', text: 'Still am Hafen.' }
              ]
            }
          ]
        },
        {
          type: 'bulletList',
          content: [
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [{ type: 'text', text: 'Hafen-Notiz' }]
                }
              ]
            }
          ]
        }
      ]
    };

    const result = replaceTextInTipTapDoc(doc, 'Hafen', 'Kai', true);
    expect(result.replacements).toBe(4);
    expect(result.content.content?.[0].attrs).toEqual({ level: 2, id: 'Hafen-heading' });
    expect(result.content.content?.[1].type).toBe('blockquote');
    expect(result.content.content?.[2].type).toBe('bulletList');
    expect(result.plainText).toBe('Am Kai\n\nDer Kai schläft.\nStill am Kai.\n\nKai-Notiz');
  });

  it('treats replacement strings containing dollar signs literally', () => {
    const doc: TipTapNode = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'Preis: X Euro' }]
        }
      ]
    };

    const result = replaceTextInTipTapDoc(doc, 'X', '$& $$ $1', true);
    expect(result.replacements).toBe(1);
    expect(result.plainText).toBe('Preis: $& $$ $1 Euro');
  });
});
