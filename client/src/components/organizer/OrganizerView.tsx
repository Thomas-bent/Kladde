import React, { useMemo, useState } from 'react';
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
import { ExternalLink, FolderPlus, GripVertical, Plus, Trash2 } from 'lucide-react';
import {
  calculateNormseiten,
  formatNormseiten,
  SCENE_STATUS_COLORS,
  SCENE_STATUS_LABELS,
  type ChapterMeta,
  type SceneMeta,
  type SceneStatus
} from '@kladde/shared';
import { useAppStore } from '../../store/useAppStore';
import { useProjectStore } from '../../store/useProjectStore';

function OrganizerRow({
  scene,
  characters,
  locations,
  plotlines,
  charsPerPage,
  onOpen,
  onUpdate,
  onDelete
}: {
  scene: SceneMeta;
  characters: { id: string; name: string }[];
  locations: { id: string; name: string }[];
  plotlines: { id: string; name: string; color: string }[];
  charsPerPage: 1500 | 1800;
  onOpen: () => void;
  onUpdate: (patch: Partial<SceneMeta>) => void;
  onDelete: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: scene.id });
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1
  };
  const norm = calculateNormseiten(scene.charCount, charsPerPage);

  return (
    <tr ref={setNodeRef} style={style}>
      <td style={{ width: 32 }}>
        <span className="drag-handle" {...attributes} {...listeners}>
          <GripVertical size={14} />
        </span>
      </td>
      <td style={{ minWidth: 170 }}>
        <input
          className="organizer-cell-input"
          style={{ fontWeight: 600 }}
          value={scene.title}
          onChange={(e) => onUpdate({ title: e.target.value })}
        />
      </td>
      <td style={{ minWidth: 230 }}>
        <input
          className="organizer-cell-input"
          value={scene.summary}
          placeholder="Kurzinhalt …"
          onChange={(e) => onUpdate({ summary: e.target.value })}
        />
      </td>
      <td style={{ width: 130 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <span className="status-dot" style={{ background: SCENE_STATUS_COLORS[scene.status] }} />
          <select
            className="organizer-cell-input"
            value={scene.status}
            onChange={(e) => onUpdate({ status: e.target.value as SceneStatus })}
          >
            {(Object.keys(SCENE_STATUS_LABELS) as SceneStatus[]).map((st) => (
              <option key={st} value={st}>
                {SCENE_STATUS_LABELS[st]}
              </option>
            ))}
          </select>
        </div>
      </td>
      <td style={{ width: 150 }}>
        <select
          className="organizer-cell-input"
          value={scene.povEntityId ?? ''}
          onChange={(e) => onUpdate({ povEntityId: e.target.value || undefined })}
        >
          <option value="">—</option>
          {characters.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </td>
      <td style={{ width: 150 }}>
        <select
          className="organizer-cell-input"
          value={scene.locationEntityId ?? ''}
          onChange={(e) => onUpdate({ locationEntityId: e.target.value || undefined })}
        >
          <option value="">—</option>
          {locations.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
      </td>
      <td style={{ width: 150 }}>
        <select
          className="organizer-cell-input"
          value={scene.plotlineId ?? ''}
          onChange={(e) => onUpdate({ plotlineId: e.target.value || undefined })}
        >
          <option value="">—</option>
          {plotlines.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </td>
      <td style={{ width: 135 }}>
        <input
          className="organizer-cell-input"
          placeholder="Datum / Tag"
          value={scene.timelineDate ?? ''}
          onChange={(e) => onUpdate({ timelineDate: e.target.value || undefined })}
        />
      </td>
      <td style={{ textAlign: 'right', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
        {scene.wordCount.toLocaleString('de-DE')}
      </td>
      <td style={{ textAlign: 'right', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums', color: 'var(--text-muted)' }}>
        {formatNormseiten(norm)}
      </td>
      <td style={{ whiteSpace: 'nowrap' }}>
        <button className="icon-btn" style={{ height: 26, minWidth: 26, padding: 0 }} title="Im Editor öffnen" onClick={onOpen}>
          <ExternalLink size={13} />
        </button>
        <button
          className="icon-btn"
          style={{ height: 26, minWidth: 26, padding: 0, color: 'var(--danger)' }}
          title="Szene löschen"
          onClick={onDelete}
        >
          <Trash2 size={13} />
        </button>
      </td>
    </tr>
  );
}

export function OrganizerView() {
  const { settings } = useAppStore();
  const {
    project,
    database,
    openScene,
    updateSceneMeta,
    updateChapterMeta,
    replaceChapters,
    addChapter,
    addScene,
    deleteScene
  } = useProjectStore();

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [povFilter, setPovFilter] = useState<string>('all');
  const [plotFilter, setPlotFilter] = useState<string>('all');

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const characters = useMemo(
    () => database.entities.filter((e) => e.type === 'character'),
    [database.entities]
  );
  const locations = useMemo(
    () => database.entities.filter((e) => e.type === 'location'),
    [database.entities]
  );

  if (!project) return null;

  const allSceneIds = project.chapters.flatMap((c) => c.scenes.map((s) => s.id));

  const filterScene = (s: SceneMeta) => {
    if (statusFilter !== 'all' && s.status !== statusFilter) return false;
    if (povFilter !== 'all' && s.povEntityId !== povFilter) return false;
    if (plotFilter !== 'all' && s.plotlineId !== plotFilter) return false;
    if (query.trim()) {
      const q = query.trim().toLocaleLowerCase('de-DE');
      if (!`${s.title} ${s.summary} ${s.timelineDate ?? ''}`.toLocaleLowerCase('de-DE').includes(q)) {
        return false;
      }
    }
    return true;
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const activeId = String(active.id);
    const overId = String(over.id);

    const nextChapters: ChapterMeta[] = project.chapters.map((c) => ({ ...c, scenes: [...c.scenes] }));
    let srcCh = -1;
    let srcSc = -1;
    let dstCh = -1;
    let dstSc = -1;

    nextChapters.forEach((ch, ci) => {
      const si = ch.scenes.findIndex((s) => s.id === activeId);
      if (si >= 0) {
        srcCh = ci;
        srcSc = si;
      }
      const di = ch.scenes.findIndex((s) => s.id === overId);
      if (di >= 0) {
        dstCh = ci;
        dstSc = di;
      }
    });

    if (srcCh < 0 || dstCh < 0) return;

    if (srcCh === dstCh) {
      nextChapters[srcCh].scenes = arrayMove(nextChapters[srcCh].scenes, srcSc, dstSc);
    } else {
      const [moved] = nextChapters[srcCh].scenes.splice(srcSc, 1);
      nextChapters[dstCh].scenes.splice(dstSc, 0, moved);
    }

    void replaceChapters(nextChapters);
  };

  const totalWords = project.chapters.flatMap((c) => c.scenes).reduce((a, s) => a + s.wordCount, 0);

  return (
    <div className="module-view">
      <div className="module-toolbar">
        <div className="module-toolbar-group">
          <input
            className="input"
            style={{ width: 220 }}
            placeholder="Szenen filtern …"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select className="select" style={{ width: 145 }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="all">Alle Status</option>
            {(Object.keys(SCENE_STATUS_LABELS) as SceneStatus[]).map((st) => (
              <option key={st} value={st}>
                {SCENE_STATUS_LABELS[st]}
              </option>
            ))}
          </select>
          <select className="select" style={{ width: 160 }} value={povFilter} onChange={(e) => setPovFilter(e.target.value)}>
            <option value="all">Alle POV-Figuren</option>
            {characters.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select className="select" style={{ width: 165 }} value={plotFilter} onChange={(e) => setPlotFilter(e.target.value)}>
            <option value="all">Alle Handlungsstränge</option>
            {project.plotlines.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        <div className="module-toolbar-group">
          <span className="badge">{totalWords.toLocaleString('de-DE')} Wörter</span>
          <button className="btn btn-sm" onClick={() => void addChapter()}>
            <FolderPlus size={13} /> Kapitel
          </button>
          <button
            className="btn btn-sm btn-primary"
            onClick={async () => {
              const target = project.chapters[project.chapters.length - 1];
              if (target) await addScene(target.id);
            }}
          >
            <Plus size={13} /> Neue Szene
          </button>
        </div>
      </div>

      <div className="organizer-scroll">
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={allSceneIds} strategy={verticalListSortingStrategy}>
            <table className="organizer-table">
              <thead>
                <tr>
                  <th />
                  <th>Szene</th>
                  <th>Zusammenfassung</th>
                  <th>Status</th>
                  <th>POV</th>
                  <th>Ort</th>
                  <th>Handlungsstrang</th>
                  <th>Zeitpunkt</th>
                  <th style={{ textAlign: 'right' }}>Wörter</th>
                  <th style={{ textAlign: 'right' }}>NS</th>
                  <th>Aktionen</th>
                </tr>
              </thead>
              <tbody>
                {project.chapters.map((chapter) => {
                  const visibleScenes = chapter.scenes.filter(filterScene);
                  const chWords = chapter.scenes.reduce((a, s) => a + s.wordCount, 0);
                  return (
                    <React.Fragment key={chapter.id}>
                      <tr className="organizer-chapter-row">
                        <td colSpan={8}>
                          <input
                            className="organizer-cell-input"
                            style={{ fontWeight: 700, fontFamily: 'var(--font-serif)', fontSize: 13.5 }}
                            value={chapter.title}
                            onChange={(e) => updateChapterMeta(chapter.id, { title: e.target.value })}
                          />
                        </td>
                        <td style={{ textAlign: 'right', fontSize: 12 }}>
                          {chWords.toLocaleString('de-DE')}
                        </td>
                        <td style={{ textAlign: 'right', fontSize: 12, color: 'var(--text-muted)' }}>
                          {formatNormseiten(
                            calculateNormseiten(
                              chapter.scenes.reduce((a, s) => a + s.charCount, 0),
                              settings.normseiteCharsPerPage
                            )
                          )}
                        </td>
                        <td>
                          <button
                            className="btn btn-sm"
                            style={{ height: 24, fontSize: 11 }}
                            onClick={() => void addScene(chapter.id)}
                          >
                            <Plus size={11} /> Szene
                          </button>
                        </td>
                      </tr>
                      {visibleScenes.map((sc) => (
                        <OrganizerRow
                          key={sc.id}
                          scene={sc}
                          characters={characters}
                          locations={locations}
                          plotlines={project.plotlines}
                          charsPerPage={settings.normseiteCharsPerPage}
                          onOpen={() => void openScene(sc.id, true)}
                          onUpdate={(patch) => updateSceneMeta(sc.id, patch)}
                          onDelete={() => {
                            if (window.confirm(`Szene „${sc.title}“ wirklich löschen?`)) {
                              void deleteScene(sc.id);
                            }
                          }}
                        />
                      ))}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </SortableContext>
        </DndContext>
      </div>
    </div>
  );
}
