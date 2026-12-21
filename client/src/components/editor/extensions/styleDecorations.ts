import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import type { StyleMatch } from '@kladde/shared';
import { extractDocumentTextWithMap, mapPlainRangeToPm } from './pmTextMap';

export const styleDecorationsKey = new PluginKey<DecorationSet>('papyrusStyleDecorations');

export interface StyleDecorationsMeta {
  matches: StyleMatch[];
  activeRange?: { from: number; to: number } | null;
}

function buildDecorations(doc: Parameters<typeof extractDocumentTextWithMap>[0], meta: StyleDecorationsMeta): DecorationSet {
  if (!meta.matches || meta.matches.length === 0) {
    return DecorationSet.empty;
  }

  const { spans } = extractDocumentTextWithMap(doc);
  const docSize = doc.content.size;
  const decos: Decoration[] = [];

  for (const m of meta.matches) {
    const mapped = mapPlainRangeToPm(spans, m.from, m.to, docSize);
    if (!mapped) continue;
    const isActive =
      meta.activeRange && meta.activeRange.from === m.from && meta.activeRange.to === m.to;
    decos.push(
      Decoration.inline(mapped.from, mapped.to, {
        class: `style-hit${isActive ? ' style-hit-active' : ''}`,
        'data-style-cat': m.category,
        title: m.suggestion ? `${m.message} ${m.suggestion}` : m.message
      })
    );
  }

  return DecorationSet.create(doc, decos);
}

export const StyleDecorationsExtension = Extension.create({
  name: 'styleDecorations',

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: styleDecorationsKey,
        state: {
          init: () => DecorationSet.empty,
          apply: (tr, oldSet) => {
            const meta = tr.getMeta(styleDecorationsKey) as StyleDecorationsMeta | undefined;
            if (meta) {
              return buildDecorations(tr.doc, meta);
            }
            if (tr.docChanged) {
              return oldSet.map(tr.mapping, tr.doc);
            }
            return oldSet;
          }
        },
        props: {
          decorations(state) {
            return styleDecorationsKey.getState(state) ?? DecorationSet.empty;
          }
        }
      })
    ];
  }
});
