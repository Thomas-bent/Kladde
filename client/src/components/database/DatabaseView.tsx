import { useMemo, useState } from 'react';
import { BookMarked, Download, MapPin, Network, Package, Plus, ShieldCheck, Users } from 'lucide-react';
import {
  createId,
  DEFAULT_ENTITY_FIELDS,
  ENTITY_TYPE_COLORS,
  ENTITY_TYPE_LABELS,
  type EntityType,
  type WorldEntity
} from '@kladde/shared';
import { useAppStore } from '../../store/useAppStore';
import { confirmDialog } from '../../store/useDialogStore';
import { useProjectStore } from '../../store/useProjectStore';
import { ConsistencyPanel } from './ConsistencyPanel';
import { EntityEditor } from './EntityEditor';
import { RelationshipGraph } from './RelationshipGraph';

const TABS: { id: EntityType | 'graph'; label: string; icon: typeof Users }[] = [
  { id: 'character', label: 'Figuren', icon: Users },
  { id: 'location', label: 'Orte', icon: MapPin },
  { id: 'item', label: 'Gegenstände & Begriffe', icon: Package },
  { id: 'research', label: 'Recherche', icon: BookMarked },
  { id: 'graph', label: 'Beziehungsgraph', icon: Network }
];

export function DatabaseView() {
  const { selectedEntityId, selectedDbTab, setSelectedEntity, pushToast } = useAppStore();
  const { project, database, updateDatabase, openEntity } = useProjectStore();
  const [search, setSearch] = useState('');
  const [showConsistency, setShowConsistency] = useState(false);
  const [downloadingBible, setDownloadingBible] = useState(false);

  const filtered = useMemo(() => {
    if (selectedDbTab === 'graph') return [];
    const q = search.trim().toLocaleLowerCase('de-DE');
    return database.entities.filter((e) => {
      if (e.type !== selectedDbTab) return false;
      if (!q) return true;
      return `${e.name} ${e.aliases.join(' ')} ${e.shortDescription}`.toLocaleLowerCase('de-DE').includes(q);
    });
  }, [database.entities, selectedDbTab, search]);

  if (!project) return null;

  const activeEntity = database.entities.find((e) => e.id === selectedEntityId) ?? filtered[0] ?? null;

  const createEntity = () => {
    const type: EntityType = selectedDbTab === 'graph' ? 'character' : selectedDbTab;
    const fields: Record<string, string> = {};
    for (const key of DEFAULT_ENTITY_FIELDS[type]) {
      fields[key] = '';
    }
    const now = new Date().toISOString();
    const next: WorldEntity = {
      id: createId('ent'),
      type,
      name: `Neuer Eintrag (${ENTITY_TYPE_LABELS[type]})`,
      aliases: [],
      shortDescription: '',
      color: ENTITY_TYPE_COLORS[type],
      fields,
      notes: '',
      createdAt: now,
      updatedAt: now
    };
    updateDatabase({ ...database, entities: [...database.entities, next] });
    setSelectedEntity(next.id, type);
    pushToast(`${ENTITY_TYPE_LABELS[type]} angelegt.`, 'success');
  };

  const updateEntity = (id: string, patch: Partial<WorldEntity>) => {
    updateDatabase({
      ...database,
      entities: database.entities.map((e) =>
        e.id === id ? { ...e, ...patch, updatedAt: new Date().toISOString() } : e
      )
    });
  };

  const deleteEntity = async (id: string, name: string) => {
    const confirmed = await confirmDialog(`„${name}“ wirklich löschen?`, {
      title: 'Eintrag löschen',
      confirmLabel: 'Löschen',
      danger: true
    });
    if (!confirmed) return;
    updateDatabase({
      entities: database.entities.filter((e) => e.id !== id),
      relationships: database.relationships.filter((r) => r.sourceId !== id && r.targetId !== id)
    });
    setSelectedEntity(null);
  };

  const downloadStoryBible = async () => {
    setDownloadingBible(true);
    try {
      const res = await fetch(`/api/projects/${project.id}/bible/markdown`);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const blob = await res.blob();
      const disp = res.headers.get('Content-Disposition') ?? '';
      const match = disp.match(/filename="([^"]+)"/);
      const filename = match?.[1] ?? `${project.id}-serienbibel.md`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      pushToast(`Serienbibel „${filename}“ heruntergeladen.`, 'success');
    } catch (err) {
      pushToast(
        `Serienbibel-Export fehlgeschlagen: ${err instanceof Error ? err.message : ''}`,
        'error'
      );
    } finally {
      setDownloadingBible(false);
    }
  };

  return (
    <div className="module-view">
      <div className="module-toolbar">
        <div className="module-toolbar-group">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              className={`btn btn-sm ${!showConsistency && selectedDbTab === id ? 'btn-primary' : ''}`}
              onClick={() => {
                setShowConsistency(false);
                setSelectedEntity(null, id);
              }}
            >
              <Icon size={13} /> {label}
              {id !== 'graph' && (
                <span style={{ opacity: 0.75 }}>
                  ({database.entities.filter((e) => e.type === id).length})
                </span>
              )}
            </button>
          ))}
          <button
            className={`btn btn-sm ${showConsistency ? 'btn-primary' : ''}`}
            onClick={() => setShowConsistency(true)}
          >
            <ShieldCheck size={13} /> Prüfbericht
          </button>
        </div>
        <div className="module-toolbar-group">
          <button
            className="btn btn-sm"
            disabled={downloadingBible}
            onClick={() => void downloadStoryBible()}
          >
            <Download size={13} /> {downloadingBible ? 'Exportiert …' : 'Serienbibel (.md)'}
          </button>
          {!showConsistency && selectedDbTab !== 'graph' && (
            <button className="btn btn-sm btn-primary" onClick={createEntity}>
              <Plus size={13} /> Neu anlegen
            </button>
          )}
        </div>
      </div>

      {showConsistency ? (
        <ConsistencyPanel
          onSelectEntity={(id) => {
            setShowConsistency(false);
            openEntity(id);
          }}
        />
      ) : selectedDbTab === 'graph' ? (
        <RelationshipGraph
          onSelectEntity={(id) => {
            const ent = database.entities.find((e) => e.id === id);
            setSelectedEntity(id, ent?.type ?? 'character');
          }}
        />
      ) : (
        <div className="db-layout">
          <aside className="db-list-pane">
            <div style={{ padding: 8, borderBottom: '1px solid var(--border-subtle)' }}>
              <input
                className="input"
                placeholder="Suchen …"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="db-list-items">
              {filtered.map((ent) => {
                const initials = ent.name
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((w) => w[0]?.toUpperCase() ?? '')
                  .join('');
                return (
                  <div
                    key={ent.id}
                    className={`db-item ${activeEntity?.id === ent.id ? 'active' : ''}`}
                    onClick={() => setSelectedEntity(ent.id, ent.type)}
                  >
                    {ent.imageAsset ? (
                      <img
                        src={`/api/projects/${project.id}/assets/${ent.imageAsset}`}
                        alt={ent.name}
                        className="entity-avatar"
                        style={{ width: 34, height: 34 }}
                      />
                    ) : (
                      <div
                        className="entity-avatar"
                        style={{ width: 34, height: 34, fontSize: 12, background: ent.color || ENTITY_TYPE_COLORS[ent.type] }}
                      >
                        {initials}
                      </div>
                    )}
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontWeight: 600, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {ent.name}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {ent.aliases.length > 0 ? ent.aliases.join(', ') : ent.shortDescription || ENTITY_TYPE_LABELS[ent.type]}
                      </div>
                    </div>
                  </div>
                );
              })}
              {filtered.length === 0 && (
                <div style={{ padding: 16, textAlign: 'center', fontSize: 12, color: 'var(--text-muted)' }}>
                  Keine Einträge gefunden.
                </div>
              )}
            </div>
          </aside>

          <main className="db-detail-pane">
            {activeEntity ? (
              <EntityEditor
                key={activeEntity.id}
                entity={activeEntity}
                onUpdate={(patch) => updateEntity(activeEntity.id, patch)}
                onDelete={() => void deleteEntity(activeEntity.id, activeEntity.name)}
              />
            ) : (
              <div style={{ textAlign: 'center', padding: 48, color: 'var(--text-muted)' }}>
                Wähle links einen Eintrag aus oder lege einen neuen an.
              </div>
            )}
          </main>
        </div>
      )}
    </div>
  );
}
