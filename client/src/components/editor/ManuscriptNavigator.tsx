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
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  FolderPlus,
  GripVertical,
  Merge,
  NotebookPen,
  Plus,
  Target,
  Trash2,
  X
} from 'lucide-react';
import { confirmDialog } from '../../store/useDialogStore';
import { SCENE_STATUS_COLORS, todayIsoDate, type ChapterMeta, type SceneMeta } from '@kladde/shared';
import { useAppStore } from '../../store/useAppStore';
import { useProjectStore } from '../../store/useProjectStore';
import { ScratchpadDrawer } from './ScratchpadDrawer';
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
              void (async () => {
                const confirmed = await confirmDialog(
                  `Szene „${scene.title}“ mit der nächsten Szene „${nextSceneTitle}“ zusammenführen?`,
                  { title: 'Szenen zusammenführen', confirmLabel: 'Zusammenführen' }
                );
                if (confirmed) onMergeNext();
              })();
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
            void (async () => {
              const confirmed = await confirmDialog(`Szene „${scene.title}“ wirklich löschen?`, {
                title: 'Szene löschen',
                confirmLabel: 'Löschen',
                danger: true
              });
              if (confirmed) onDelete();
            })();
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
    updateChapterMeta,
    updateProjectMeta
  } = useProjectStore();
  const pushToast = useAppStore((s) => s.pushToast);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [editingChapterId, setEditingChapterId] = useState<string | null>(null);
  const [editingGoalChapterId, setEditingGoalChapterId] = useState<string | null>(null);
  const [goalDraft, setGoalDraft] = useState('');
  const [scratchpadOpen, setScratchpadOpen] = useState(false);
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

  useEffect(() => {
    if (!projectId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setScratchpadOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [projectId]);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  if (!project) return null;

  const hasScratchpad = Boolean(project.scratchpad?.trim());
  const totalWords = project.chapters.flatMap((c) => c.scenes).reduce((acc, s) => acc + s.wordCount, 0);
  const todayWords = project.writingLog[todayIsoDate()] ?? 0;
  const totalPct = project.wordGoal > 0 ? Math.min(100, Math.round((totalWords / project.wordGoal) * 100)) : 0;
  const dailyPct = project.dailyWordGoal > 0 ? Math.min(100, Math.round((todayWords / project.dailyWordGoal) * 100)) : 0;

  const saveChapterGoal = (chapterId: string, raw: string) => {
    const trimmed = raw.trim();
    let nextGoal: number | undefined;
    if (trimmed !== '') {
      const parsed = Number.parseInt(trimmed, 10);
      if (!/^\d+$/.test(trimmed) || !Number.isFinite(parsed) || parsed < 0 || parsed > 500000) {
        pushToast('Bitte ein Wortziel zwischen 0 und 500.000 eingeben.', 'error');
        return;
      }
      nextGoal = parsed > 0 ? parsed : undefined;
    }
    const latest = useProjectStore.getState().project;
    if (!latest) return;
    const nextChapters = latest.chapters.map((ch) => {
      if (ch.id !== chapterId) return ch;
      if (nextGoal === undefined) {
        const { wordGoal: _removed, ...rest } = ch;
        return rest;
      }
      return { ...ch, wordGoal: nextGoal };
    });
    updateProjectMeta({ chapters: nextChapters });
    setEditingGoalChapterId(null);
    setGoalDraft('');
  };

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
      <div className="pane-header" style={{ padding: '8px 10px', gap: 6 }}>
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          Manuskript
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
          <button
            type="button"
            className="icon-btn"
            style={{
              height: 24,
              minWidth: 24,
              padding: '0 6px',
              fontSize: 11,
              fontWeight: 600,
              letterSpacing: 0,
              textTransform: 'none',
              gap: 4,
              position: 'relative',
              borderColor: scratchpadOpen ? 'var(--accent)' : 'var(--border-subtle)',
              background: scratchpadOpen ? 'var(--accent-soft)' : 'var(--bg-surface)',
              color: scratchpadOpen ? 'var(--accent)' : 'var(--text-secondary)'
            }}
            title="Projekt-Notizbuch öffnen (Strg+Umschalt+N)"
            aria-label="Projekt-Notizbuch öffnen"
            onClick={() => setScratchpadOpen(true)}
          >
            <NotebookPen size={12} />
            <span>Notizbuch</span>
            {hasScratchpad && (
              <span
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  top: 2,
                  right: 2,
                  width: 6,
                  height: 6,
                  borderRadius: '50%',
                  background: 'var(--accent)'
                }}
              />
            )}
          </button>
          <button
            type="button"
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
            const chGoal = chapter.wordGoal && chapter.wordGoal > 0 ? chapter.wordGoal : 0;
            const chPct = chGoal > 0 ? Math.min(100, Math.round((chWords / chGoal) * 100)) : 0;
            const chGoalReached = chGoal > 0 && chWords >= chGoal;
            const isEditingGoal = editingGoalChapterId === chapter.id;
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
                    type="button"
                    className="icon-btn"
                    style={{
                      height: 20,
                      minWidth: 20,
                      padding: 0,
                      opacity: chGoal > 0 || isEditingGoal ? 0.95 : 0.45,
                      color: chGoalReached
                        ? 'var(--success)'
                        : chGoal > 0 || isEditingGoal
                          ? 'var(--accent)'
                          : undefined
                    }}
                    title="Kapitel-Wortziel festlegen"
                    aria-label="Kapitel-Wortziel festlegen"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (isEditingGoal) {
                        setEditingGoalChapterId(null);
                        setGoalDraft('');
                      } else {
                        setEditingGoalChapterId(chapter.id);
                        setGoalDraft(chGoal > 0 ? String(chGoal) : '');
                      }
                    }}
                  >
                    <Target size={12} />
                  </button>
                  <button
                    type="button"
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
                      type="button"
                      className="icon-btn"
                      style={{ height: 20, minWidth: 20, padding: 0, opacity: 0.45 }}
                      title="Kapitel entfernen"
                      onClick={() => {
                        void (async () => {
                          const confirmed = await confirmDialog(
                            `Kapitel „${chapter.title}“ inkl. Zuordnung entfernen?`,
                            { title: 'Kapitel entfernen', confirmLabel: 'Entfernen', danger: true }
                          );
                          if (confirmed) {
                            void deleteChapter(chapter.id);
                          }
                        })();
                      }}
                    >
                      <Trash2 size={11} />
                    </button>
                  )}
                </div>

                {isEditingGoal && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 4,
                      padding: '4px 6px 4px 24px'
                    }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input
                      autoFocus
                      type="number"
                      min={0}
                      max={500000}
                      step={100}
                      className="input"
                      style={{ padding: '2px 6px', fontSize: 11.5, height: 24 }}
                      placeholder="Wortziel (0 = aus)"
                      aria-label={`Wortziel für ${chapter.title}`}
                      value={goalDraft}
                      onChange={(e) => setGoalDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          saveChapterGoal(chapter.id, goalDraft);
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          setEditingGoalChapterId(null);
                          setGoalDraft('');
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ height: 22, minWidth: 22, padding: 0, color: 'var(--success)' }}
                      title="Wortziel speichern"
                      aria-label="Wortziel speichern"
                      onClick={() => saveChapterGoal(chapter.id, goalDraft)}
                    >
                      <Check size={12} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ height: 22, minWidth: 22, padding: 0, color: 'var(--text-muted)' }}
                      title={chGoal > 0 ? 'Kapitel-Wortziel entfernen' : 'Abbrechen'}
                      aria-label={chGoal > 0 ? 'Kapitel-Wortziel entfernen' : 'Abbrechen'}
                      onClick={() => {
                        if (chGoal > 0 && goalDraft.trim() !== '') {
                          saveChapterGoal(chapter.id, '');
                        } else {
                          setEditingGoalChapterId(null);
                          setGoalDraft('');
                        }
                      }}
                    >
                      <X size={12} />
                    </button>
                  </div>
                )}

                {chGoal > 0 && !isEditingGoal && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '1px 8px 4px 26px',
                      cursor: 'pointer'
                    }}
                    title={`Kapitelziel: ${chWords.toLocaleString('de-DE')} / ${chGoal.toLocaleString('de-DE')} Wörter (${chPct} %)${chGoalReached ? ' – Ziel erreicht!' : ''}`}
                    onClick={() => {
                      setEditingGoalChapterId(chapter.id);
                      setGoalDraft(String(chGoal));
                    }}
                  >
                    <div
                      style={{
                        flex: 1,
                        height: 3,
                        borderRadius: 999,
                        background: 'var(--bg-active)',
                        overflow: 'hidden'
                      }}
                    >
                      <div
                        style={{
                          width: `${chPct}%`,
                          height: '100%',
                          borderRadius: 999,
                          background: chGoalReached ? 'var(--success)' : 'var(--accent)',
                          transition: 'width 0.25s ease, background 0.2s ease'
                        }}
                      />
                    </div>
                    <span
                      style={{
                        fontSize: 10,
                        lineHeight: 1,
                        fontVariantNumeric: 'tabular-nums',
                        whiteSpace: 'nowrap',
                        color: chGoalReached ? 'var(--success)' : 'var(--text-muted)',
                        fontWeight: chGoalReached ? 600 : 500
                      }}
                    >
                      {chWords.toLocaleString('de-DE')} / {chGoal.toLocaleString('de-DE')}
                    </span>
                  </div>
                )}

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

      {scratchpadOpen && (
        <ScratchpadDrawer onClose={() => setScratchpadOpen(false)} />
      )}

      {trashOpen && (
        <TrashModal
          projectId={project.id}
          onClose={() => {
            setTrashOpen(false);
            void refreshTrashCount();
          }}
          onChanged={setTrashCount}
        />
      )}
    </aside>
  );
}
