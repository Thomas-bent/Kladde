import React, { useMemo, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCenter,
  pointerWithin,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  useSortable
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ExternalLink, GripVertical, MapPin, Plus, Trash2, User } from 'lucide-react';
import {
  calculateNormseiten,
  formatNormseiten,
  SCENE_STATUS_COLORS,
  SCENE_STATUS_LABELS,
  type ChapterMeta,
  type SceneMeta,
  type SceneStatus
} from '@kladde/shared';

const CHAPTER_DROP_PREFIX = 'chapter:';

interface CorkboardGridProps {
  chapterRows: { chapter: ChapterMeta; visibleScenes: SceneMeta[] }[];
  allChapters: ChapterMeta[];
  characters: { id: string; name: string }[];
  locations: { id: string; name: string }[];
  plotlines: { id: string; name: string; color: string }[];
  charsPerPage: 1500 | 1800;
  selectedIds: Set<string>;
  dragDisabled: boolean;
  onToggleSelect: (sceneId: string) => void;
  onOpenScene: (sceneId: string) => void;
  onUpdateScene: (sceneId: string, patch: Partial<SceneMeta>) => void;
  onUpdateChapter: (chapterId: string, patch: Partial<ChapterMeta>) => void;
  onAddScene: (chapterId: string) => void;
  onDeleteScene: (scene: SceneMeta) => void;
  onReplaceChapters: (nextChapters: ChapterMeta[]) => void;
}

const corkboardCollisionDetection: CollisionDetection = (args) => {
  const pointerCollisions = pointerWithin(args);
  if (pointerCollisions.length > 0) {
    // Prefer scene card targets over enclosing chapter container droppables
    const cardHit = pointerCollisions.find((c) => !String(c.id).startsWith(CHAPTER_DROP_PREFIX));
    if (cardHit) return [cardHit];
    return pointerCollisions;
  }
  return closestCenter(args);
};

interface CardContentProps {
  scene: SceneMeta;
  povName?: string;
  locationName?: string;
  plotline?: { id: string; name: string; color: string };
  charsPerPage: 1500 | 1800;
  selected: boolean;
  dragDisabled: boolean;
  isOverlay?: boolean;
  dragHandleProps?: React.HTMLAttributes<HTMLSpanElement>;
  onToggleSelect?: () => void;
  onOpen?: () => void;
  onUpdate?: (patch: Partial<SceneMeta>) => void;
  onDelete?: () => void;
}

function IndexCardInner({
  scene,
  povName,
  locationName,
  plotline,
  charsPerPage,
  selected,
  dragDisabled,
  isOverlay,
  dragHandleProps,
  onToggleSelect,
  onOpen,
  onUpdate,
  onDelete
}: CardContentProps) {
  const statusColor = SCENE_STATUS_COLORS[scene.status];
  const norm = calculateNormseiten(scene.charCount, charsPerPage);

  return (
    <article
      style={{
        display: 'flex',
        flexDirection: 'column',
        background: selected ? 'var(--accent-soft)' : 'var(--bg-paper)',
        border: selected ? '1.5px solid var(--accent)' : '1px solid var(--border)',
        borderRadius: 9,
        overflow: 'hidden',
        boxShadow: isOverlay ? 'var(--shadow-lg)' : 'var(--shadow-sm)',
        transform: isOverlay ? 'rotate(1.5deg) scale(1.02)' : undefined,
        minHeight: 205,
        transition: isOverlay ? undefined : 'box-shadow 0.14s, border-color 0.14s'
      }}
    >
      {/* Top status bar */}
      <div
        style={{
          height: 5,
          background: statusColor,
          flexShrink: 0
        }}
      />

      {/* Card header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          padding: '9px 10px 6px',
          borderBottom: '1px solid var(--border-subtle)'
        }}
      >
        <input
          type="checkbox"
          checked={selected}
          onChange={() => onToggleSelect?.()}
          disabled={isOverlay}
          aria-label={`Szene „${scene.title}“ auswählen`}
          style={{ cursor: isOverlay ? 'default' : 'pointer', margin: 0, flexShrink: 0 }}
        />
        <span
          className="drag-handle"
          {...dragHandleProps}
          title={dragDisabled ? 'Sortierung aufheben zum Umsortieren' : 'Karte per Ziehen verschieben'}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            color: 'var(--text-muted)',
            cursor: dragDisabled ? 'not-allowed' : isOverlay ? 'grabbing' : 'grab',
            opacity: dragDisabled ? 0.3 : 0.85,
            flexShrink: 0
          }}
        >
          <GripVertical size={14} />
        </span>
        <input
          className="organizer-cell-input"
          style={{
            fontWeight: 600,
            fontSize: 13,
            fontFamily: 'var(--font-serif)',
            flex: 1,
            minWidth: 0
          }}
          value={scene.title}
          readOnly={isOverlay}
          aria-label="Szenentitel"
          onChange={(e) => onUpdate?.({ title: e.target.value })}
        />
        {!isOverlay && (
          <button
            type="button"
            className="icon-btn"
            style={{ width: 24, height: 24, padding: 0, color: 'var(--danger)', flexShrink: 0 }}
            title="Szene löschen"
            onClick={onDelete}
          >
            <Trash2 size={13} />
          </button>
        )}
      </div>

      {/* Status dropdown row */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          padding: '5px 10px 0'
        }}
      >
        <span className="status-dot" style={{ background: statusColor, flexShrink: 0 }} />
        <select
          className="organizer-cell-input"
          style={{ fontSize: 11.5, color: 'var(--text-secondary)', width: 'auto', padding: '2px 4px' }}
          value={scene.status}
          disabled={isOverlay}
          aria-label="Szenenstatus"
          onChange={(e) => onUpdate?.({ status: e.target.value as SceneStatus })}
        >
          {(Object.keys(SCENE_STATUS_LABELS) as SceneStatus[]).map((st) => (
            <option key={st} value={st}>
              {SCENE_STATUS_LABELS[st]}
            </option>
          ))}
        </select>
      </div>

      {/* Summary textarea (tactile index card body) */}
      <div style={{ padding: '6px 10px 8px', flex: 1, display: 'flex' }}>
        <textarea
          value={scene.summary}
          readOnly={isOverlay}
          placeholder="Kurzinhalt der Szene …"
          aria-label="Kurzinhalt"
          rows={3}
          onChange={(e) => onUpdate?.({ summary: e.target.value })}
          style={{
            width: '100%',
            resize: 'vertical',
            minHeight: 64,
            border: '1px solid transparent',
            borderRadius: 5,
            background: 'transparent',
            padding: '4px 5px',
            fontSize: 12.2,
            lineHeight: 1.5,
            color: 'var(--text-secondary)',
            outline: 'none'
          }}
          onFocus={(e) => {
            e.currentTarget.style.background = 'var(--bg-input)';
            e.currentTarget.style.borderColor = 'var(--border)';
          }}
          onBlur={(e) => {
            e.currentTarget.style.background = 'transparent';
            e.currentTarget.style.borderColor = 'transparent';
          }}
        />
      </div>

      {/* Metadata badges */}
      {(povName || locationName || plotline) && (
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 5,
            padding: '0 10px 8px'
          }}
        >
          {plotline && (
            <span
              title={`Handlungsstrang: ${plotline.name}`}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                fontSize: 11,
                padding: '2px 7px',
                borderRadius: 999,
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-primary)',
                maxWidth: '100%'
              }}
            >
              <span
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: '50%',
                  background: plotline.color,
                  flexShrink: 0
                }}
              />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {plotline.name}
              </span>
            </span>
          )}
          {povName && (
            <span
              title={`POV: ${povName}`}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                fontSize: 11,
                padding: '2px 7px',
                borderRadius: 999,
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-secondary)',
                maxWidth: '100%'
              }}
            >
              <User size={10} style={{ flexShrink: 0 }} />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {povName}
              </span>
            </span>
          )}
          {locationName && (
            <span
              title={`Ort: ${locationName}`}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                fontSize: 11,
                padding: '2px 7px',
                borderRadius: 999,
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-secondary)',
                maxWidth: '100%'
              }}
            >
              <MapPin size={10} style={{ flexShrink: 0 }} />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {locationName}
              </span>
            </span>
          )}
        </div>
      )}

      {/* Card footer */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          padding: '7px 10px',
          background: 'var(--bg-surface)',
          borderTop: '1px solid var(--border-subtle)',
          fontSize: 11.5,
          color: 'var(--text-muted)',
          fontVariantNumeric: 'tabular-nums'
        }}
      >
        <span>
          <strong style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>
            {scene.wordCount.toLocaleString('de-DE')}
          </strong>{' '}
          W. · {formatNormseiten(norm)} NS
        </span>
        {!isOverlay && (
          <button
            type="button"
            className="btn btn-sm"
            style={{ height: 24, padding: '0 8px', fontSize: 11.5 }}
            onClick={onOpen}
            title="Szene im Editor öffnen"
          >
            <ExternalLink size={11} /> Öffnen
          </button>
        )}
      </div>
    </article>
  );
}

function SortableIndexCard({
  scene,
  povName,
  locationName,
  plotline,
  charsPerPage,
  selected,
  dragDisabled,
  onToggleSelect,
  onOpen,
  onUpdate,
  onDelete
}: Omit<CardContentProps, 'isOverlay' | 'dragHandleProps'>) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: scene.id,
    disabled: dragDisabled
  });

  const wrapperStyle: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.35 : 1
  };

  return (
    <div ref={setNodeRef} style={wrapperStyle}>
      <IndexCardInner
        scene={scene}
        povName={povName}
        locationName={locationName}
        plotline={plotline}
        charsPerPage={charsPerPage}
        selected={selected}
        dragDisabled={dragDisabled}
        dragHandleProps={{ ...attributes, ...listeners }}
        onToggleSelect={onToggleSelect}
        onOpen={onOpen}
        onUpdate={onUpdate}
        onDelete={onDelete}
      />
    </div>
  );
}

function ChapterCorkSection({
  chapter,
  visibleScenes,
  charactersById,
  locationsById,
  plotlinesById,
  charsPerPage,
  selectedIds,
  dragDisabled,
  onToggleSelect,
  onOpenScene,
  onUpdateScene,
  onUpdateChapter,
  onAddScene,
  onDeleteScene
}: {
  chapter: ChapterMeta;
  visibleScenes: SceneMeta[];
  charactersById: Map<string, string>;
  locationsById: Map<string, string>;
  plotlinesById: Map<string, { id: string; name: string; color: string }>;
  charsPerPage: 1500 | 1800;
  selectedIds: Set<string>;
  dragDisabled: boolean;
  onToggleSelect: (sceneId: string) => void;
  onOpenScene: (sceneId: string) => void;
  onUpdateScene: (sceneId: string, patch: Partial<SceneMeta>) => void;
  onUpdateChapter: (chapterId: string, patch: Partial<ChapterMeta>) => void;
  onAddScene: (chapterId: string) => void;
  onDeleteScene: (scene: SceneMeta) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: `${CHAPTER_DROP_PREFIX}${chapter.id}`,
    disabled: dragDisabled
  });

  const chWords = chapter.scenes.reduce((acc, s) => acc + s.wordCount, 0);
  const chNorm = calculateNormseiten(
    chapter.scenes.reduce((acc, s) => acc + s.charCount, 0),
    charsPerPage
  );

  return (
    <section
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 10
      }}
    >
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          padding: '8px 12px',
          background: 'var(--bg-surface)',
          border: '1px solid var(--border)',
          borderRadius: 9,
          boxShadow: 'var(--shadow-sm)',
          flexWrap: 'wrap'
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: '1 1 260px', minWidth: 0 }}>
          <input
            className="organizer-cell-input"
            style={{
              fontWeight: 700,
              fontFamily: 'var(--font-serif)',
              fontSize: 15,
              padding: '2px 4px'
            }}
            value={chapter.title}
            aria-label="Kapiteltitel"
            onChange={(e) => onUpdateChapter(chapter.id, { title: e.target.value })}
          />
          <input
            className="organizer-cell-input"
            style={{
              fontSize: 12,
              color: 'var(--text-muted)',
              padding: '1px 4px'
            }}
            value={chapter.summary}
            placeholder="Kapitelnotiz …"
            aria-label="Kapitelnotiz"
            onChange={(e) => onUpdateChapter(chapter.id, { summary: e.target.value })}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          <span className="badge" style={{ fontVariantNumeric: 'tabular-nums' }}>
            {chapter.scenes.length} {chapter.scenes.length === 1 ? 'Szene' : 'Szenen'} ·{' '}
            {chWords.toLocaleString('de-DE')} W. · {formatNormseiten(chNorm)} NS
          </span>
          <button
            type="button"
            className="btn btn-sm"
            style={{ height: 26, fontSize: 11.5 }}
            onClick={() => onAddScene(chapter.id)}
          >
            <Plus size={12} /> Szene
          </button>
        </div>
      </header>

      <SortableContext items={visibleScenes.map((s) => s.id)} strategy={rectSortingStrategy}>
        <div
          ref={setNodeRef}
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
            gap: 14,
            padding: isOver ? 8 : 2,
            borderRadius: 10,
            background: isOver ? 'var(--accent-soft)' : 'transparent',
            border: isOver ? '1.5px dashed var(--accent)' : '1.5px solid transparent',
            transition: 'background 0.14s, border-color 0.14s, padding 0.14s',
            minHeight: 160
          }}
        >
          {visibleScenes.map((sc) => (
            <SortableIndexCard
              key={sc.id}
              scene={sc}
              povName={sc.povEntityId ? charactersById.get(sc.povEntityId) : undefined}
              locationName={sc.locationEntityId ? locationsById.get(sc.locationEntityId) : undefined}
              plotline={sc.plotlineId ? plotlinesById.get(sc.plotlineId) : undefined}
              charsPerPage={charsPerPage}
              selected={selectedIds.has(sc.id)}
              dragDisabled={dragDisabled}
              onToggleSelect={() => onToggleSelect(sc.id)}
              onOpen={() => onOpenScene(sc.id)}
              onUpdate={(patch) => onUpdateScene(sc.id, patch)}
              onDelete={() => onDeleteScene(sc)}
            />
          ))}

          {/* Tactile "+ Szene" card */}
          <button
            type="button"
            onClick={() => onAddScene(chapter.id)}
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              minHeight: 205,
              borderRadius: 9,
              border: '1.5px dashed var(--border-strong)',
              background: 'transparent',
              color: 'var(--text-muted)',
              fontSize: 13,
              fontWeight: 500,
              transition: 'border-color 0.14s, color 0.14s, background 0.14s'
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = 'var(--accent)';
              e.currentTarget.style.color = 'var(--accent)';
              e.currentTarget.style.background = 'var(--accent-soft)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = 'var(--border-strong)';
              e.currentTarget.style.color = 'var(--text-muted)';
              e.currentTarget.style.background = 'transparent';
            }}
          >
            <Plus size={20} />
            <span>Szene hinzufügen</span>
          </button>
        </div>
      </SortableContext>
    </section>
  );
}

export function CorkboardGrid({
  chapterRows,
  allChapters,
  characters,
  locations,
  plotlines,
  charsPerPage,
  selectedIds,
  dragDisabled,
  onToggleSelect,
  onOpenScene,
  onUpdateScene,
  onUpdateChapter,
  onAddScene,
  onDeleteScene,
  onReplaceChapters
}: CorkboardGridProps) {
  const [activeSceneId, setActiveSceneId] = useState<string | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const charactersById = useMemo(
    () => new Map(characters.map((c) => [c.id, c.name])),
    [characters]
  );
  const locationsById = useMemo(
    () => new Map(locations.map((l) => [l.id, l.name])),
    [locations]
  );
  const plotlinesById = useMemo(
    () => new Map(plotlines.map((p) => [p.id, p])),
    [plotlines]
  );

  const activeScene = useMemo(() => {
    if (!activeSceneId) return null;
    for (const ch of allChapters) {
      const found = ch.scenes.find((s) => s.id === activeSceneId);
      if (found) return found;
    }
    return null;
  }, [activeSceneId, allChapters]);

  const handleDragStart = (event: DragStartEvent) => {
    if (dragDisabled) return;
    setActiveSceneId(String(event.active.id));
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveSceneId(null);
    if (dragDisabled) return;
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const activeId = String(active.id);
    const overId = String(over.id);

    const nextChapters: ChapterMeta[] = allChapters.map((c) => ({ ...c, scenes: [...c.scenes] }));
    let srcCh = -1;
    let srcSc = -1;
    nextChapters.forEach((ch, ci) => {
      const si = ch.scenes.findIndex((s) => s.id === activeId);
      if (si >= 0) {
        srcCh = ci;
        srcSc = si;
      }
    });
    if (srcCh < 0) return;

    if (overId.startsWith(CHAPTER_DROP_PREFIX)) {
      const targetChapterId = overId.slice(CHAPTER_DROP_PREFIX.length);
      const dstCh = nextChapters.findIndex((c) => c.id === targetChapterId);
      if (dstCh < 0 || dstCh === srcCh) return;
      const [moved] = nextChapters[srcCh].scenes.splice(srcSc, 1);
      nextChapters[dstCh].scenes.push(moved);
      onReplaceChapters(nextChapters);
      return;
    }

    let dstCh = -1;
    let dstSc = -1;
    nextChapters.forEach((ch, ci) => {
      const di = ch.scenes.findIndex((s) => s.id === overId);
      if (di >= 0) {
        dstCh = ci;
        dstSc = di;
      }
    });
    if (dstCh < 0) return;

    if (srcCh === dstCh) {
      nextChapters[srcCh].scenes = arrayMove(nextChapters[srcCh].scenes, srcSc, dstSc);
    } else {
      const [moved] = nextChapters[srcCh].scenes.splice(srcSc, 1);
      nextChapters[dstCh].scenes.splice(dstSc, 0, moved);
    }

    onReplaceChapters(nextChapters);
  };

  return (
    <div
      style={{
        flex: 1,
        overflow: 'auto',
        padding: '18px 20px 32px',
        backgroundColor: 'var(--bg-canvas)',
        backgroundImage: 'radial-gradient(var(--bg-canvas-dot) 1px, transparent 1px)',
        backgroundSize: '18px 18px'
      }}
    >
      {dragDisabled && (
        <div
          style={{
            marginBottom: 14,
            padding: '7px 12px',
            borderRadius: 7,
            background: 'var(--bg-surface)',
            border: '1px solid var(--border)',
            fontSize: 12,
            color: 'var(--text-secondary)'
          }}
        >
          Hinweis: Drag &amp; Drop ist pausiert, solange eine Spaltensortierung aktiv ist.
        </div>
      )}

      <DndContext
        sensors={sensors}
        collisionDetection={corkboardCollisionDetection}
        onDragStart={handleDragStart}
        onDragCancel={() => setActiveSceneId(null)}
        onDragEnd={handleDragEnd}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 26, maxWidth: 1600, margin: '0 auto' }}>
          {chapterRows.map(({ chapter, visibleScenes }) => (
            <ChapterCorkSection
              key={chapter.id}
              chapter={chapter}
              visibleScenes={visibleScenes}
              charactersById={charactersById}
              locationsById={locationsById}
              plotlinesById={plotlinesById}
              charsPerPage={charsPerPage}
              selectedIds={selectedIds}
              dragDisabled={dragDisabled}
              onToggleSelect={onToggleSelect}
              onOpenScene={onOpenScene}
              onUpdateScene={onUpdateScene}
              onUpdateChapter={onUpdateChapter}
              onAddScene={onAddScene}
              onDeleteScene={onDeleteScene}
            />
          ))}
        </div>

        <DragOverlay dropAnimation={null}>
          {activeScene ? (
            <div style={{ width: 280 }}>
              <IndexCardInner
                scene={activeScene}
                povName={activeScene.povEntityId ? charactersById.get(activeScene.povEntityId) : undefined}
                locationName={
                  activeScene.locationEntityId ? locationsById.get(activeScene.locationEntityId) : undefined
                }
                plotline={activeScene.plotlineId ? plotlinesById.get(activeScene.plotlineId) : undefined}
                charsPerPage={charsPerPage}
                selected={selectedIds.has(activeScene.id)}
                dragDisabled={false}
                isOverlay
              />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
    </div>
  );
}
