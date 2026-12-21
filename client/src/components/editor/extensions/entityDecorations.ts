import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { findEntityMatches, type WorldEntity } from '@kladde/shared';
import { extractDocumentTextWithMap, mapPlainRangeToPm } from './pmTextMap';

export const entityDecorationsKey = new PluginKey<DecorationSet>('papyrusEntityDecorations');

function buildEntityDecorations(
  doc: Parameters<typeof extractDocumentTextWithMap>[0],
  entities: WorldEntity[]
): DecorationSet {
  if (!entities || entities.length === 0) {
    return DecorationSet.empty;
  }
  const { text, spans } = extractDocumentTextWithMap(doc);
  const matches = findEntityMatches(text, entities);
  const docSize = doc.content.size;
  const decos: Decoration[] = [];

  for (const m of matches) {
    const mapped = mapPlainRangeToPm(spans, m.from, m.to, docSize);
    if (!mapped) continue;
    decos.push(
      Decoration.inline(mapped.from, mapped.to, {
        class: `entity-mention entity-type-${m.entityType}`,
        'data-entity-id': m.entityId
      })
    );
  }

  return DecorationSet.create(doc, decos);
}

export const EntityDecorationsExtension = Extension.create({
  name: 'entityDecorations',

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: entityDecorationsKey,
        state: {
          init: () => DecorationSet.empty,
          apply: (tr, oldSet) => {
            const entities = tr.getMeta(entityDecorationsKey) as WorldEntity[] | undefined;
            if (entities !== undefined) {
              return buildEntityDecorations(tr.doc, entities);
            }
            if (tr.docChanged) {
              return oldSet.map(tr.mapping, tr.doc);
            }
            return oldSet;
          }
        },
        props: {
          decorations(state) {
            return entityDecorationsKey.getState(state) ?? DecorationSet.empty;
          }
        }
      })
    ];
  }
});
