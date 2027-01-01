import { useRef, useState } from 'react';
import {
  Download,
  Link2,
  Maximize2,
  Pencil,
  Plus,
  SquareDashedBottom,
  Trash2,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import {
  createId,
  slugify,
  type Pinboard,
  type PinboardCard,
  type PinboardEdge,
  type PinboardGroup
} from '@kladde/shared';
import { useAppStore } from '../../store/useAppStore';
import { confirmDialog, promptDialog } from '../../store/useDialogStore';
import { createEmptyBoard, useProjectStore } from '../../store/useProjectStore';
import { generatePinboardSvg } from '../../utils/pinboardSvgExport';
import { triggerBlobDownload } from '../export/PrintPreview';
import { PinboardCardView } from './PinboardCard';
import { PinboardEdges } from './PinboardEdges';

type DragState =
  | { kind: 'pan'; startX: number; startY: number; origX: number; origY: number }
  | { kind: 'card'; cardId: string; startX: number; startY: number; origX: number; origY: number }
  | { kind: 'resize'; cardId: string; startX: number; startY: number; origW: number; origH: number }
  | { kind: 'group'; groupId: string; startX: number; startY: number; origX: number; origY: number };

export function PinboardView() {
  const { pushToast } = useAppStore();
  const { project, database, boards, upsertBoard, removeBoard, openScene, openEntity } = useProjectStore();
  const [activeBoardId, setActiveBoardId] = useState<string>(boards[0]?.id ?? '');
  const [connectMode, setConnectMode] = useState(false);
  const [connectSourceId, setConnectSourceId] = useState<string | null>(null);
  const [snapGrid, setSnapGrid] = useState(true);
  const dragRef = useRef<DragState | null>(null);

  const board: Pinboard | undefined = boards.find((b) => b.id === activeBoardId) ?? boards[0];
  const allScenes = project?.chapters.flatMap((c) => c.scenes) ?? [];

  const createNewBoard = async () => {
    const name = await promptDialog('Name für das neue Denkbrett:', `Denkbrett ${boards.length + 1}`, {
      title: 'Neues Denkbrett',
      confirmLabel: 'Erstellen'
    });
    if (!name?.trim()) return;
    const next = createEmptyBoard(name.trim());
    upsertBoard(next, true);
    setActiveBoardId(next.id);
    pushToast(`Denkbrett „${next.name}“ erstellt.`, 'success');
  };

  if (!board) {
    return (
      <div className="module-view" style={{ alignItems: 'center', justifyContent: 'center', gap: 12 }}>
        <p style={{ color: 'var(--text-secondary)' }}>Noch kein Denkbrett vorhanden.</p>
        <button className="btn btn-primary" onClick={() => void createNewBoard()}>
          <Plus size={15} /> Erstes Denkbrett anlegen
        </button>
      </div>
    );
  }

  const updateBoard = (patch: Partial<Pinboard>) => {
    upsertBoard({ ...board, ...patch });
  };

  const renameBoard = async () => {
    const nextName = await promptDialog('Neuer Name für das Denkbrett:', board.name, {
      title: 'Denkbrett umbenennen',
      confirmLabel: 'Umbenennen'
    });
    const trimmed = nextName?.trim();
    if (!trimmed || trimmed === board.name) return;
    upsertBoard({ ...board, name: trimmed }, true);
    pushToast(`Denkbrett in „${trimmed}“ umbenannt.`, 'success');
  };

  const exportBoardSvg = () => {
    const svg = generatePinboardSvg(board);
    const filename = `${slugify(board.name)}.svg`;
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    triggerBlobDownload(blob, filename);
    pushToast(`Denkbrett als „${filename}“ exportiert.`, 'success');
  };

  const snap = (v: number) => (snapGrid ? Math.round(v / 16) * 16 : v);

  const addCard = () => {
    const zoom = board.viewport.zoom || 1;
    const x = snap((-board.viewport.x + 180) / zoom + Math.random() * 40);
    const y = snap((-board.viewport.y + 120) / zoom + Math.random() * 40);
    const card: PinboardCard = {
      id: createId('crd'),
      x,
      y,
      width: 240,
      height: 155,
      title: 'Neue Karte',
      text: '',
      color: 'yellow'
    };
    updateBoard({ cards: [...board.cards, card] });
  };

  const addGroup = () => {
    const zoom = board.viewport.zoom || 1;
    const grp: PinboardGroup = {
      id: createId('grp'),
      x: snap((-board.viewport.x + 100) / zoom),
      y: snap((-board.viewport.y + 80) / zoom),
      width: 360,
      height: 280,
      title: 'Neue Gruppe',
      color: '#8C5A3C'
    };
    updateBoard({ groups: [...board.groups, grp] });
  };

  const handleCardClick = async (cardId: string, e: React.MouseEvent) => {
    if (!connectMode) return;
    e.stopPropagation();
    if (!connectSourceId) {
      setConnectSourceId(cardId);
      pushToast('Jetzt Zielkarte anklicken, um eine Verbindung zu ziehen.', 'info');
      return;
    }
    if (connectSourceId === cardId) {
      setConnectSourceId(null);
      return;
    }
    const entered = await promptDialog('Beschriftung der Verbindung (optional):', '', {
      title: 'Verbindung erstellen',
      confirmLabel: 'Verbinden'
    });
    if (entered === null) {
      setConnectSourceId(null);
      setConnectMode(false);
      return;
    }
    const edge: PinboardEdge = {
      id: createId('edg'),
      fromCardId: connectSourceId,
      toCardId: cardId,
      label: entered.trim(),
      color: '#8C5A3C',
      directed: true
    };
    updateBoard({ edges: [...board.edges, edge] });
    setConnectSourceId(null);
    setConnectMode(false);
  };

  const handleEditEdge = async (edge: PinboardEdge) => {
    const nextLabel = await promptDialog(
      'Verbindung beschriften (leer lassen für unbeschriftet, "LÖSCHEN" eingeben zum Entfernen):',
      edge.label,
      { title: 'Verbindung bearbeiten', confirmLabel: 'Speichern' }
    );
    if (nextLabel === null) return;
    if (nextLabel.trim().toUpperCase() === 'LÖSCHEN') {
      updateBoard({ edges: board.edges.filter((x) => x.id !== edge.id) });
      return;
    }
    updateBoard({
      edges: board.edges.map((x) => (x.id === edge.id ? { ...x, label: nextLabel.trim() } : x))
    });
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    const zoom = board.viewport.zoom || 1;

    if (d.kind === 'pan') {
      updateBoard({ viewport: { ...board.viewport, x: d.origX + dx, y: d.origY + dy } });
    } else if (d.kind === 'card') {
      updateBoard({
        cards: board.cards.map((c) =>
          c.id === d.cardId ? { ...c, x: snap(d.origX + dx / zoom), y: snap(d.origY + dy / zoom) } : c
        )
      });
    } else if (d.kind === 'resize') {
      updateBoard({
        cards: board.cards.map((c) =>
          c.id === d.cardId
            ? {
                ...c,
                width: Math.max(160, Math.round(d.origW + dx / zoom)),
                height: Math.max(110, Math.round(d.origH + dy / zoom))
              }
            : c
        )
      });
    } else if (d.kind === 'group') {
      updateBoard({
        groups: board.groups.map((g) =>
          g.id === d.groupId ? { ...g, x: snap(d.origX + dx / zoom), y: snap(d.origY + dy / zoom) } : g
        )
      });
    }
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const setZoom = (nextZoom: number) => {
    const clamped = Math.max(0.35, Math.min(2, Math.round(nextZoom * 100) / 100));
    updateBoard({ viewport: { ...board.viewport, zoom: clamped } });
  };

  return (
    <div className="module-view">
      <div className="module-toolbar">
        <div className="pinboard-tabs">
          {boards.map((b) => (
            <button
              key={b.id}
              className={`btn btn-sm ${b.id === board.id ? 'btn-primary' : ''}`}
              onClick={() => {
                setActiveBoardId(b.id);
                setConnectSourceId(null);
              }}
            >
              {b.name}
            </button>
          ))}
          <button className="btn btn-sm" title="Neues Denkbrett erstellen" onClick={createNewBoard}>
            <Plus size={13} /> Board
          </button>
          <button
            className="icon-btn"
            style={{ height: 28, minWidth: 28 }}
            title="Aktuelles Denkbrett umbenennen"
            onClick={() => void renameBoard()}
          >
            <Pencil size={13} />
          </button>
          {boards.length > 1 && (
            <button
              className="icon-btn"
              style={{ height: 28, minWidth: 28, color: 'var(--danger)' }}
              title="Aktuelles Denkbrett löschen"
              onClick={() => {
                void (async () => {
                  const confirmed = await confirmDialog(
                    `Denkbrett „${board.name}“ wirklich löschen?`,
                    { title: 'Denkbrett löschen', confirmLabel: 'Löschen', danger: true }
                  );
                  if (confirmed) {
                    void removeBoard(board.id);
                  }
                })();
              }}
            >
              <Trash2 size={13} />
            </button>
          )}
        </div>

        <div className="module-toolbar-group">
          <button className="btn btn-sm btn-primary" onClick={addCard}>
            <Plus size={13} /> Karte
          </button>
          <button className="btn btn-sm" onClick={addGroup}>
            <SquareDashedBottom size={13} /> Gruppe
          </button>
          <button
            className={`btn btn-sm ${connectMode ? 'btn-primary' : ''}`}
            onClick={() => {
              setConnectMode((v) => !v);
              setConnectSourceId(null);
            }}
          >
            <Link2 size={13} /> {connectMode ? 'Abbrechen' : 'Verbinden'}
          </button>
          <button className="btn btn-sm" title="Denkbrett als SVG exportieren" onClick={exportBoardSvg}>
            <Download size={13} /> SVG
          </button>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, cursor: 'pointer' }}>
            <input type="checkbox" checked={snapGrid} onChange={(e) => setSnapGrid(e.target.checked)} />
            Raster
          </label>
          <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <button className="icon-btn" style={{ height: 28, minWidth: 28 }} onClick={() => setZoom(board.viewport.zoom - 0.1)}>
              <ZoomOut size={14} />
            </button>
            <span style={{ fontSize: 11.5, width: 40, textAlign: 'center' }}>
              {Math.round(board.viewport.zoom * 100)}%
            </span>
            <button className="icon-btn" style={{ height: 28, minWidth: 28 }} onClick={() => setZoom(board.viewport.zoom + 0.1)}>
              <ZoomIn size={14} />
            </button>
            <button
              className="icon-btn"
              style={{ height: 28, minWidth: 28 }}
              title="Ansicht zurücksetzen"
              onClick={() => updateBoard({ viewport: { x: 20, y: 20, zoom: 1 } })}
            >
              <Maximize2 size={13} />
            </button>
          </div>
        </div>
      </div>

      <div
        className={`pinboard-canvas-wrap ${connectMode ? 'connect-mode' : ''}`}
        onPointerDown={(e) => {
          if (e.target === e.currentTarget || (e.target as HTMLElement).classList.contains('pinboard-world')) {
            dragRef.current = {
              kind: 'pan',
              startX: e.clientX,
              startY: e.clientY,
              origX: board.viewport.x,
              origY: board.viewport.y
            };
          }
        }}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        onWheel={(e) => {
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            setZoom(board.viewport.zoom + (e.deltaY < 0 ? 0.08 : -0.08));
          }
        }}
      >
        <div
          className="pinboard-world"
          style={{
            transform: `translate(${board.viewport.x}px, ${board.viewport.y}px) scale(${board.viewport.zoom})`
          }}
        >
          {board.groups.map((grp) => (
            <div
              key={grp.id}
              className="pinboard-group"
              style={{
                left: grp.x,
                top: grp.y,
                width: grp.width,
                height: grp.height,
                borderColor: grp.color,
                background: `${grp.color}14`
              }}
              onPointerDown={(e) => {
                e.stopPropagation();
                dragRef.current = {
                  kind: 'group',
                  groupId: grp.id,
                  startX: e.clientX,
                  startY: e.clientY,
                  origX: grp.x,
                  origY: grp.y
                };
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <input
                  className="pinboard-group-title"
                  style={{ color: grp.color }}
                  value={grp.title}
                  onPointerDown={(e) => e.stopPropagation()}
                  onChange={(e) =>
                    updateBoard({
                      groups: board.groups.map((g) => (g.id === grp.id ? { ...g, title: e.target.value } : g))
                    })
                  }
                />
                <button
                  className="icon-btn"
                  style={{ height: 20, minWidth: 20, padding: 0, opacity: 0.6 }}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => updateBoard({ groups: board.groups.filter((g) => g.id !== grp.id) })}
                >
                  <Trash2 size={12} />
                </button>
              </div>
            </div>
          ))}

          <PinboardEdges cards={board.cards} edges={board.edges} onEditEdge={handleEditEdge} />

          {board.cards.map((card) => (
            <PinboardCardView
              key={card.id}
              card={card}
              selected={connectSourceId === card.id}
              scenes={allScenes}
              entities={database.entities}
              onClickCard={(e) => handleCardClick(card.id, e)}
              onPointerDownMove={(e) => {
                if (connectMode) return;
                e.stopPropagation();
                dragRef.current = {
                  kind: 'card',
                  cardId: card.id,
                  startX: e.clientX,
                  startY: e.clientY,
                  origX: card.x,
                  origY: card.y
                };
              }}
              onPointerDownResize={(e) => {
                e.stopPropagation();
                dragRef.current = {
                  kind: 'resize',
                  cardId: card.id,
                  startX: e.clientX,
                  startY: e.clientY,
                  origW: card.width,
                  origH: card.height
                };
              }}
              onChange={(patch) =>
                updateBoard({
                  cards: board.cards.map((c) => (c.id === card.id ? { ...c, ...patch } : c))
                })
              }
              onDelete={() =>
                updateBoard({
                  cards: board.cards.filter((c) => c.id !== card.id),
                  edges: board.edges.filter((ed) => ed.fromCardId !== card.id && ed.toCardId !== card.id)
                })
              }
              onOpenScene={(id) => void openScene(id, true)}
              onOpenEntity={(id) => openEntity(id)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
