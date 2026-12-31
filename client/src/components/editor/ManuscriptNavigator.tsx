import { useCallback, useEffect, useState } from 'react';
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent
} from '@dnd-kit/core';
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  ChevronDown,
  ChevronRight,
  Copy,
  FolderPlus,
  GripVertical,
  Merge,
  Plus,
  Trash2
} from 'lucide-react';
import { SCENE_STATUS_COLORS, todayIsoDate, type ChapterMeta, type SceneMeta } from '@kladde/shared';
import { useProjectStore } from '../../store/useProjectStore';
import { TrashModal } from './TrashModal';

function SortableSceneItem({
  scene,
  nextSceneTitle,
  active,
  onOpen,
  onDuplicate,
  onMergeNext,
  onDelete
}: {
  scene: SceneMeta;
  nextSceneTitle?: string;
  active: boolean;
  onOpen: () => void;
  onDuplicate: () => void;
  onMergeNext?: () => void;
  onDelete: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: scene.id
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.55 : 1
  };

  return (
    <div ref={setNodeRef} style={style} className={`nav-scene-row ${active ? 'active' : ''}`} onClick={onOpen}>
      <span className="drag-handle" {...attributes} {...listeners} onClick={(e) => e.stopPropagation()}>
        <GripVertical size={12} />
      </span>
      <span
        className="status-dot"
        style={{ background: SCENE_STATUS_COLORS[scene.status] }}
        title={`Status: ${scene.status}`}
      />
      <span className="nav-scene-title" title={scene.title}>
        {scene.title}
      </span>
      <span className="nav-word-count">{scene.wordCount}</span>
      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 1, flexShrink: 0 }}>
        <button
          type="button"
          className="icon-btn"
          style={{ height: 18, minWidth: 18, padding: 0, opacity: 0.45 }}
          title="Szene duplizieren"
          aria-label="Szene duplizieren"
          onClick={(e) => {
            e.stopPropagation();
            onDuplicate();
          }}
        >
          <Copy size={11} />
        </button>
        {onMergeNext && nextSceneTitle && (
          <button
            type="button"
            className="icon-btn"
            style={{ height: 18, minWidth: 18, padding: 0, opacity: 0.45 }}
            title="Mit nächster Szene zusammenführen"
            aria-label="Mit nächster Szene zusammenführen"
            onClick={(e) => {
              e.stopPropagation();
              if (
                window.confirm(
                  `Szene „${scene.title}“ mit der nächsten Szene „${nextSceneTitle}“ zusammenführen?`
                )
              ) {
                onMergeNext();
              }
            }}
          >
            <Merge size={11} />
          </button>
        )}
        <button
          type="button"
          className="icon-btn"
          style={{ height: 18, minWidth: 18, padding: 0, opacity: 0.45 }}
          title="Szene löschen"
          aria-label="Szene löschen"
          onClick={(e) => {
            e.stopPropagation();
            if (window.confirm(`Szene „${scene.title}“ wirklich löschen?`)) onDelete();
          }}
        >
          <Trash2 size={11} />
        </button>
      </div>
    </div>
  );
}

export function ManuscriptNavigator() {
  const {
    project,
    activeSceneId,
    openScene,
    addChapter,
    addScene,
    duplicateScene,
    mergeSceneWithNext,
    deleteScene,
    deleteChapter,
    replaceChapters,
    updateChapterMeta
  } = useProjectStore();
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [editingChapterId, setEditingChapterId] = useState<string | null>(null);
  const [trashOpen, setTrashOpen] = useState(false);
  const [trashCount, setTrashCount] = useState(0);

  const projectId = project?.id ?? null;
  const totalSceneCount = project
    ? project.chapters.reduce((sum, ch) => sum + ch.scenes.length, 0)
    : 0;

  const refreshTrashCount = useCallback(async () => {
    if (!projectId) {
      setTrashCount(0);
      return;
    }
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/trash`);
      if (!res.ok) return;
      const data = (await res.json()) as { items?: unknown[] };
      setTrashCount(Array.isArray(data.items) ? data.items.length : 0);
    } catch {
      // ignore transient network failure for subtle badge
    }
  }, [projectId]);

  useEffect(() => {
    void refreshTrashCount();
  }, [refreshTrashCount, totalSceneCount]);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  if (!project) return null;

  const totalWords = project.chapters.flatMap((c) => c.scenes).reduce((acc, s) => acc + s.wordCount, 0);
  const todayWords = project.writingLog[todayIsoDate()] ?? 0;
  const totalPct = project.wordGoal > 0 ? Math.min(100, Math.round((totalWords / project.wordGoal) * 100)) : 0;
  const dailyPct = project.dailyWordGoal > 0 ? Math.min(100, Math.round((todayWords / project.dailyWordGoal) * 100)) : 0;

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const activeId = String(active.id);
    const overId = String(over.id);

    const chapters: ChapterMeta[] = project.chapters.map((c) => ({ ...c, scenes: [...c.scenes] }));
    let srcChIdx = -1;
    let srcScIdx = -1;
    let dstChIdx = -1;
    let dstScIdx = -1;

    chapters.forEach((ch, ci) => {
      const si = ch.scenes.findIndex((s) => s.id === activeId);
      if (si >= 0) {
        srcChIdx = ci;
        srcScIdx = si;
      }
      const di = ch.scenes.findIndex((s) => s.id === overId);
      if (di >= 0) {
        dstChIdx = ci;
        dstScIdx = di;
      }
    });

    if (srcChIdx < 0 || dstChIdx < 0) return;

    if (srcChIdx === dstChIdx) {
      chapters[srcChIdx].scenes = arrayMove(chapters[srcChIdx].scenes, srcScIdx, dstScIdx);
    } else {
      const [moved] = chapters[srcChIdx].scenes.splice(srcScIdx, 1);
      chapters[dstChIdx].scenes.splice(dstScIdx, 0, moved);
    }

    void replaceChapters(chapters);
  };

  return (
    <aside className="navigator-pane">
      <div className="pane-header">
        <span>Manuskript</span>
        <div style={{ display: 'flex', gap: 2 }}>
          <button
            className="icon-btn"
            style={{ height: 24, minWidth: 24, padding: 0 }}
            title="Neues Kapitel anlegen"
            onClick={() => void addChapter()}
          >
            <FolderPlus size={14} />
          </button>
        </div>
      </div>

      <div className="nav-goals">
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
            <span>Projektziel</span>
            <strong>
              {totalWords.toLocaleString('de-DE')} / {project.wordGoal.toLocaleString('de-DE')}
            </strong>
          </div>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${totalPct}%` }} />
          </div>
        </div>
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
            <span>Heute</span>
            <strong>
              {todayWords.toLocaleString('de-DE')} / {project.dailyWordGoal.toLocaleString('de-DE')}
            </strong>
          </div>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${dailyPct}%`, background: 'var(--accent-teal)' }} />
          </div>
        </div>
      </div>

      <div className="nav-tree">
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          {project.chapters.map((chapter) => {
            const isCollapsed = collapsed[chapter.id];
            const chWords = chapter.scenes.reduce((a, s) => a + s.wordCount, 0);
            return (
              <div key={chapter.id} className="nav-chapter">
                <div className="nav-chapter-row">
                  <button
                    className="icon-btn"
                    style={{ height: 20, minWidth: 20, padding: 0 }}
                    onClick={() => setCollapsed((s) => ({ ...s, [chapter.id]: !s[chapter.id] }))}
                  >
                    {isCollapsed ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
                  </button>
                  {editingChapterId === chapter.id ? (
                    <input
                      autoFocus
                      className="input"
                      style={{ padding: '2px 5px', fontSize: 12 }}
                      value={chapter.title}
                      onChange={(e) => updateChapterMeta(chapter.id, { title: e.target.value })}
                      onBlur={() => setEditingChapterId(null)}
                      onKeyDown={(e) => e.key === 'Enter' && setEditingChapterId(null)}
                    />
                  ) : (
                    <span
                      className="nav-chapter-title"
                      title="Doppelklick zum Umbenennen"
                      onDoubleClick={() => setEditingChapterId(chapter.id)}
                    >
                      {chapter.title}
                    </span>
                  )}
                  <span className="nav-word-count">{chWords}</span>
                  <button
                    className="icon-btn"
                    style={{ height: 20, minWidth: 20, padding: 0 }}
                    title="Neue Szene hinzufügen"
                    onClick={async () => {
                      const created = await addScene(chapter.id);
                      if (created) await openScene(created.id, false);
                    }}
                  >
                    <Plus size={12} />
                  </button>
                  {project.chapters.length > 1 && (
                    <button
                      className="icon-btn"
                      style={{ height: 20, minWidth: 20, padding: 0, opacity: 0.45 }}
                      title="Kapitel entfernen"
                      onClick={() => {
                        if (window.confirm(`Kapitel „${chapter.title}“ inkl. Zuordnung entfernen?`)) {
                          void deleteChapter(chapter.id);
                        }
                      }}
                    >
                      <Trash2 size={11} />
                    </button>
                  )}
                </div>

                {!isCollapsed && (
                  <SortableContext
                    items={chapter.scenes.map((s) => s.id)}
                    strategy={verticalListSortingStrategy}
                  >
                    <div className="nav-scenes">
                      {chapter.scenes.map((sc, idx) => {
                        const nextScene = chapter.scenes[idx + 1];
                        return (
                          <SortableSceneItem
                            key={sc.id}
                            scene={sc}
                            nextSceneTitle={nextScene?.title}
                            active={sc.id === activeSceneId}
                            onOpen={() => void openScene(sc.id, false)}
                            onDuplicate={() => void duplicateScene(sc.id)}
                            onMergeNext={
                              nextScene ? () => void mergeSceneWithNext(sc.id) : undefined
                            }
                            onDelete={() => {
                              void deleteScene(sc.id).then(() => refreshTrashCount());
                            }}
                          />
                        );
                      })}
                    </div>
                  </SortableContext>
                )}
              </div>
            );
          })}
        </DndContext>
      </div>

      <div
        style={{
          flexShrink: 0,
          borderTop: '1px solid var(--border)',
          background: 'var(--bg-surface)',
          padding: '6px 10px'
        }}
      >
        <button
          type="button"
          className="icon-btn"
          style={{
            width: '100%',
            justifyContent: 'space-between',
            height: 30,
            padding: '0 8px',
            fontSize: 12.5
          }}
          title="Gelöschte Szenen anzeigen und wiederherstellen"
          onClick={() => setTrashOpen(true)}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Trash2 size={13} />
            Papierkorb
          </span>
          <span
            className="badge"
            style={{
              padding: '1px 7px',
              fontSize: 11,
              background: trashCount > 0 ? 'var(--accent-soft)' : 'var(--bg-sidebar)',
              color: trashCount > 0 ? 'var(--accent)' : 'var(--text-muted)'
            }}
          >
            {trashCount}
          </span>
        </button>
      </div>

      {trashOpen && (
        <TrashModal
          projectId={project.id}
          onClose={() => {
            setTrashOpen(false);
            void refreshTrashCount();
          }}
          onChanged={(count) => setTrashCount(count)}
        />
      )}
    </aside>
  );
}
