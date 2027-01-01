import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Download,
  ExternalLink,
  FolderPlus,
  GripVertical,
  LayoutGrid,
  Plus,
  Table2,
  Trash2,
  X
} from 'lucide-react';
import { confirmDialog } from '../../store/useDialogStore';
import {
  calculateNormseiten,
  formatNormseiten,
  SCENE_STATUS_COLORS,
  SCENE_STATUS_LABELS,
  slugify,
  type ChapterMeta,
  type SceneMeta,
  type SceneStatus
} from '@kladde/shared';
import { useAppStore } from '../../store/useAppStore';
import { useProjectStore } from '../../store/useProjectStore';
import { generateOrganizerCsv } from '../../utils/organizerCsv';
import { triggerBlobDownload } from '../export/PrintPreview';
import { CorkboardGrid } from './CorkboardGrid';

type SortKey = 'title' | 'status' | 'timelineDate' | 'wordCount';
type SortDirection = 'asc' | 'desc';

const STATUS_ORDER: Record<SceneStatus, number> = {
  entwurf: 0,
  rohfassung: 1,
  ueberarbeitet: 2,
  fertig: 3
};

function compareScenes(a: SceneMeta, b: SceneMeta, key: SortKey, dir: SortDirection): number {
  let cmp = 0;
  if (key === 'title') {
    cmp = a.title.localeCompare(b.title, 'de-DE', { numeric: true, sensitivity: 'base' });
  } else if (key === 'status') {
    cmp = STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
  } else if (key === 'timelineDate') {
    const da = (a.timelineDate ?? '').trim();
    const db = (b.timelineDate ?? '').trim();
    if (!da && !db) cmp = 0;
    else if (!da) return 1;
    else if (!db) return -1;
    else cmp = da.localeCompare(db, 'de-DE', { numeric: true, sensitivity: 'base' });
  } else if (key === 'wordCount') {
    cmp = a.wordCount - b.wordCount;
  }
  return dir === 'asc' ? cmp : -cmp;
}

function SortableHeader({
  label,
  sortKey,
  activeKey,
  direction,
  onToggle,
  align = 'left'
}: {
  label: string;
  sortKey: SortKey;
  activeKey: SortKey | null;
  direction: SortDirection;
  onToggle: (key: SortKey) => void;
  align?: 'left' | 'right';
}) {
  const isActive = activeKey === sortKey;
  const Icon = !isActive ? ArrowUpDown : direction === 'asc' ? ArrowUp : ArrowDown;
  return (
    <th style={{ textAlign: align }}>
      <button
        type="button"
        onClick={() => onToggle(sortKey)}
        title={`Nach ${label} sortieren`}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 4,
          border: 'none',
          background: 'transparent',
          padding: 0,
          font: 'inherit',
          fontWeight: isActive ? 700 : 600,
          color: isActive ? 'var(--accent)' : 'inherit',
          cursor: 'pointer'
        }}
      >
        <span>{label}</span>
        <Icon size={12} style={{ opacity: isActive ? 1 : 0.45 }} />
      </button>
    </th>
  );
}

function OrganizerRow({
  scene,
  characters,
  locations,
  plotlines,
  charsPerPage,
  selected,
  dragDisabled,
  onToggleSelect,
  onOpen,
  onUpdate,
  onDelete
}: {
  scene: SceneMeta;
  characters: { id: string; name: string }[];
  locations: { id: string; name: string }[];
  plotlines: { id: string; name: string; color: string }[];
  charsPerPage: 1500 | 1800;
  selected: boolean;
  dragDisabled: boolean;
  onToggleSelect: () => void;
  onOpen: () => void;
  onUpdate: (patch: Partial<SceneMeta>) => void;
  onDelete: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: scene.id,
    disabled: dragDisabled
  });
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    background: selected ? 'var(--accent-soft)' : undefined
  };
  const norm = calculateNormseiten(scene.charCount, charsPerPage);

  return (
    <tr ref={setNodeRef} style={style}>
      <td style={{ width: 54, whiteSpace: 'nowrap' }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <input
            type="checkbox"
            checked={selected}
            onChange={onToggleSelect}
            aria-label={`Szene „${scene.title}“ auswählen`}
            style={{ cursor: 'pointer', margin: 0 }}
          />
          <span
            className="drag-handle"
            {...attributes}
            {...listeners}
            title={dragDisabled ? 'Sortierung aufheben zum Umsortieren' : 'Per Ziehen umsortieren'}
            style={dragDisabled ? { opacity: 0.25, cursor: 'not-allowed' } : undefined}
          >
            <GripVertical size={14} />
          </span>
        </div>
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
  const { settings, pushToast } = useAppStore();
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
  const [sortKey, setSortKey] = useState<SortKey | null>(null);
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const [viewMode, setViewMode] = useState<'table' | 'corkboard'>('table');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const selectAllRef = useRef<HTMLInputElement | null>(null);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const characters = useMemo(
    () => database.entities.filter((e) => e.type === 'character'),
    [database.entities]
  );
  const locations = useMemo(
    () => database.entities.filter((e) => e.type === 'location'),
    [database.entities]
  );

  const allSceneIds = useMemo(
    () => project?.chapters.flatMap((c) => c.scenes.map((s) => s.id)) ?? [],
    [project?.chapters]
  );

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

  const chapterRows = (project?.chapters ?? []).map((chapter) => {
    const filtered = chapter.scenes.filter(filterScene);
    const visibleScenes = sortKey
      ? filtered
          .map((scene, index) => ({ scene, index }))
          .sort((a, b) => compareScenes(a.scene, b.scene, sortKey, sortDirection) || a.index - b.index)
          .map((entry) => entry.scene)
      : filtered;
    return { chapter, visibleScenes };
  });

  const visibleSceneIds = chapterRows.flatMap((r) => r.visibleScenes.map((s) => s.id));
  const validIdSet = new Set(allSceneIds);
  const activeSelectedIds = new Set([...selectedIds].filter((id) => validIdSet.has(id)));
  const selectedCount = activeSelectedIds.size;
  const visibleSelectedCount = visibleSceneIds.filter((id) => activeSelectedIds.has(id)).length;
  const allVisibleSelected = visibleSceneIds.length > 0 && visibleSelectedCount === visibleSceneIds.length;
  const someVisibleSelected = visibleSelectedCount > 0 && !allVisibleSelected;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someVisibleSelected;
    }
  }, [someVisibleSelected]);

  if (!project) return null;

  const toggleSort = (key: SortKey) => {
    if (sortKey !== key) {
      setSortKey(key);
      setSortDirection('asc');
    } else if (sortDirection === 'asc') {
      setSortDirection('desc');
    } else {
      setSortKey(null);
      setSortDirection('asc');
    }
  };

  const toggleSelectAllVisible = () => {
    setSelectedIds((prev) => {
      const next = new Set([...prev].filter((id) => validIdSet.has(id)));
      if (allVisibleSelected) {
        for (const id of visibleSceneIds) next.delete(id);
      } else {
        for (const id of visibleSceneIds) next.add(id);
      }
      return next;
    });
  };

  const toggleSelectScene = (sceneId: string) => {
    setSelectedIds((prev) => {
      const next = new Set([...prev].filter((id) => validIdSet.has(id)));
      if (next.has(sceneId)) next.delete(sceneId);
      else next.add(sceneId);
      return next;
    });
  };

  const applyBulkPatch = (patch: Partial<SceneMeta>, description: string) => {
    if (activeSelectedIds.size === 0) return;
    const count = activeSelectedIds.size;
    const nextChapters: ChapterMeta[] = project.chapters.map((ch) => ({
      ...ch,
      scenes: ch.scenes.map((sc) => (activeSelectedIds.has(sc.id) ? { ...sc, ...patch } : sc))
    }));
    void replaceChapters(nextChapters);
    pushToast(`${description} für ${count} ${count === 1 ? 'Szene' : 'Szenen'} übernommen.`, 'success');
  };

  const handleExportCsv = () => {
    const csv = generateOrganizerCsv(project, database, settings.normseiteCharsPerPage);
    const filename = `${slugify(project.title)}-organizer.csv`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    triggerBlobDownload(blob, filename);
    pushToast(`Organizer als „${filename}“ exportiert.`, 'success');
  };

  const handleDragEnd = (event: DragEndEvent) => {
    if (sortKey !== null) return;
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
          <div
            role="group"
            aria-label="Ansicht wechseln"
            style={{
              display: 'inline-flex',
              border: '1px solid var(--border)',
              borderRadius: 6,
              overflow: 'hidden',
              background: 'var(--bg-elevated)'
            }}
          >
            <button
              type="button"
              className="btn btn-sm"
              aria-pressed={viewMode === 'table'}
              title="Tabellenansicht"
              onClick={() => setViewMode('table')}
              style={{
                border: 'none',
                borderRadius: 0,
                background: viewMode === 'table' ? 'var(--accent-soft)' : 'transparent',
                color: viewMode === 'table' ? 'var(--accent)' : 'var(--text-secondary)',
                fontWeight: viewMode === 'table' ? 600 : 400
              }}
            >
              <Table2 size={13} /> Tabelle
            </button>
            <button
              type="button"
              className="btn btn-sm"
              aria-pressed={viewMode === 'corkboard'}
              title="Korkwand (Karteikarten)"
              onClick={() => setViewMode('corkboard')}
              style={{
                border: 'none',
                borderLeft: '1px solid var(--border)',
                borderRadius: 0,
                background: viewMode === 'corkboard' ? 'var(--accent-soft)' : 'transparent',
                color: viewMode === 'corkboard' ? 'var(--accent)' : 'var(--text-secondary)',
                fontWeight: viewMode === 'corkboard' ? 600 : 400
              }}
            >
              <LayoutGrid size={13} /> Korkwand
            </button>
          </div>
          <span className="badge">{totalWords.toLocaleString('de-DE')} Wörter</span>
          <button className="btn btn-sm" onClick={handleExportCsv} title="Tabelle als CSV exportieren">
            <Download size={13} /> CSV exportieren
          </button>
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

      {selectedCount > 0 && (
        <div
          className="module-toolbar"
          style={{
            background: 'var(--accent-soft)',
            borderBottom: '1px solid var(--border)',
            padding: '8px 16px'
          }}
        >
          <div className="module-toolbar-group">
            <span className="badge" style={{ fontWeight: 600 }}>
              {selectedCount} {selectedCount === 1 ? 'Szene' : 'Szenen'} ausgewählt
            </span>
            <select
              className="select"
              style={{ width: 175, height: 30, fontSize: 12.5 }}
              value=""
              aria-label="Status für ausgewählte Szenen ändern"
              onChange={(e) => {
                const value = e.target.value as SceneStatus | '';
                if (!value) return;
                applyBulkPatch({ status: value }, `Status „${SCENE_STATUS_LABELS[value]}“`);
              }}
            >
              <option value="">Status ändern …</option>
              {(Object.keys(SCENE_STATUS_LABELS) as SceneStatus[]).map((st) => (
                <option key={st} value={st}>
                  {SCENE_STATUS_LABELS[st]}
                </option>
              ))}
            </select>
            <select
              className="select"
              style={{ width: 205, height: 30, fontSize: 12.5 }}
              value=""
              aria-label="Handlungsstrang für ausgewählte Szenen ändern"
              onChange={(e) => {
                const value = e.target.value;
                if (!value) return;
                if (value === '__none__') {
                  applyBulkPatch({ plotlineId: undefined }, 'Handlungsstrang entfernt');
                } else {
                  const pl = project.plotlines.find((p) => p.id === value);
                  applyBulkPatch(
                    { plotlineId: value },
                    `Handlungsstrang „${pl?.name ?? value}“`
                  );
                }
              }}
            >
              <option value="">Handlungsstrang ändern …</option>
              <option value="__none__">— Keiner (entfernen) —</option>
              {project.plotlines.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <button
            className="btn btn-sm"
            onClick={() => setSelectedIds(new Set())}
          >
            <X size={13} /> Auswahl aufheben
          </button>
        </div>
      )}

      {viewMode === 'corkboard' ? (
        <CorkboardGrid
          chapterRows={chapterRows}
          allChapters={project.chapters}
          characters={characters}
          locations={locations}
          plotlines={project.plotlines}
          charsPerPage={settings.normseiteCharsPerPage}
          selectedIds={activeSelectedIds}
          dragDisabled={sortKey !== null}
          onToggleSelect={toggleSelectScene}
          onOpenScene={(sceneId) => void openScene(sceneId, true)}
          onUpdateScene={(sceneId, patch) => updateSceneMeta(sceneId, patch)}
          onUpdateChapter={(chapterId, patch) => updateChapterMeta(chapterId, patch)}
          onAddScene={(chapterId) => void addScene(chapterId)}
          onDeleteScene={(sc) => {
            void (async () => {
              const confirmed = await confirmDialog(`Szene „${sc.title}“ wirklich löschen?`, {
                title: 'Szene löschen',
                confirmLabel: 'Löschen',
                danger: true
              });
              if (confirmed) {
                setSelectedIds((prev) => {
                  const next = new Set(prev);
                  next.delete(sc.id);
                  return next;
                });
                void deleteScene(sc.id);
              }
            })();
          }}
          onReplaceChapters={(nextChapters) => void replaceChapters(nextChapters)}
        />
      ) : (
        <div className="organizer-scroll">
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={allSceneIds} strategy={verticalListSortingStrategy}>
              <table className="organizer-table">
                <thead>
                  <tr>
                    <th style={{ width: 54 }}>
                      <input
                        ref={selectAllRef}
                        type="checkbox"
                        checked={allVisibleSelected}
                        disabled={visibleSceneIds.length === 0}
                        onChange={toggleSelectAllVisible}
                        title="Alle sichtbaren Szenen auswählen"
                        aria-label="Alle sichtbaren Szenen auswählen"
                        style={{ cursor: visibleSceneIds.length === 0 ? 'default' : 'pointer', margin: 0 }}
                      />
                    </th>
                    <SortableHeader
                      label="Szene"
                      sortKey="title"
                      activeKey={sortKey}
                      direction={sortDirection}
                      onToggle={toggleSort}
                    />
                    <th>Zusammenfassung</th>
                    <SortableHeader
                      label="Status"
                      sortKey="status"
                      activeKey={sortKey}
                      direction={sortDirection}
                      onToggle={toggleSort}
                    />
                    <th>POV</th>
                    <th>Ort</th>
                    <th>Handlungsstrang</th>
                    <SortableHeader
                      label="Zeitpunkt"
                      sortKey="timelineDate"
                      activeKey={sortKey}
                      direction={sortDirection}
                      onToggle={toggleSort}
                    />
                    <SortableHeader
                      label="Wörter"
                      sortKey="wordCount"
                      activeKey={sortKey}
                      direction={sortDirection}
                      onToggle={toggleSort}
                      align="right"
                    />
                    <th style={{ textAlign: 'right' }}>NS</th>
                    <th>Aktionen</th>
                  </tr>
                </thead>
                <tbody>
                  {chapterRows.map(({ chapter, visibleScenes }) => {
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
                            selected={activeSelectedIds.has(sc.id)}
                            dragDisabled={sortKey !== null}
                            onToggleSelect={() => toggleSelectScene(sc.id)}
                            onOpen={() => void openScene(sc.id, true)}
                            onUpdate={(patch) => updateSceneMeta(sc.id, patch)}
                            onDelete={() => {
                              void (async () => {
                                const confirmed = await confirmDialog(
                                  `Szene „${sc.title}“ wirklich löschen?`,
                                  { title: 'Szene löschen', confirmLabel: 'Löschen', danger: true }
                                );
                                if (confirmed) {
                                  setSelectedIds((prev) => {
                                    const next = new Set(prev);
                                    next.delete(sc.id);
                                    return next;
                                  });
                                  void deleteScene(sc.id);
                                }
                              })();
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
      )}
    </div>
  );
}
