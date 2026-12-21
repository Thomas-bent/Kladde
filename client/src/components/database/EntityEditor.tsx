import { useMemo, useRef, useState } from 'react';
import { ExternalLink, Plus, Trash2, Upload } from 'lucide-react';
import {
  createId,
  ENTITY_TYPE_COLORS,
  ENTITY_TYPE_LABELS,
  findEntityAppearancesAcrossScenes,
  type EntityRelationship,
  type WorldEntity
} from '@kladde/shared';
import { useProjectStore } from '../../store/useProjectStore';

interface EntityEditorProps {
  entity: WorldEntity;
  onUpdate: (patch: Partial<WorldEntity>) => void;
  onDelete: () => void;
}

export function EntityEditor({ entity, onUpdate, onDelete }: EntityEditorProps) {
  const { project, database, sceneTextIndex, updateDatabase, uploadAssetFile, openScene } = useProjectStore();
  const [aliasDraft, setAliasDraft] = useState('');
  const [newFieldKey, setNewFieldKey] = useState('');
  const [relTargetId, setRelTargetId] = useState('');
  const [relLabel, setRelLabel] = useState('');
  const [relDirected, setRelDirected] = useState(true);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const appearances = useMemo(() => {
    if (!project) return [];
    return findEntityAppearancesAcrossScenes(entity, project, sceneTextIndex);
  }, [entity, project, sceneTextIndex]);

  const related = useMemo(() => {
    return database.relationships.filter((r) => r.sourceId === entity.id || r.targetId === entity.id);
  }, [database.relationships, entity.id]);

  const otherEntities = database.entities.filter((e) => e.id !== entity.id);

  const addAlias = () => {
    const trimmed = aliasDraft.trim();
    if (!trimmed || entity.aliases.includes(trimmed)) return;
    onUpdate({ aliases: [...entity.aliases, trimmed] });
    setAliasDraft('');
  };

  const addField = () => {
    const key = newFieldKey.trim();
    if (!key || key in entity.fields) return;
    onUpdate({ fields: { ...entity.fields, [key]: '' } });
    setNewFieldKey('');
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const filename = await uploadAssetFile(file);
    if (filename) onUpdate({ imageAsset: filename });
    e.target.value = '';
  };

  const addRelationship = () => {
    if (!relTargetId) return;
    const next: EntityRelationship = {
      id: createId('rel'),
      sourceId: entity.id,
      targetId: relTargetId,
      label: relLabel.trim() || 'verbunden mit',
      directed: relDirected,
      color: entity.color
    };
    updateDatabase({ ...database, relationships: [...database.relationships, next] });
    setRelTargetId('');
    setRelLabel('');
  };

  const removeRelationship = (id: string) => {
    updateDatabase({ ...database, relationships: database.relationships.filter((r) => r.id !== id) });
  };

  const initials = entity.name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <div className="db-detail-card">
      <div style={{ display: 'flex', gap: 18, alignItems: 'center', flexWrap: 'wrap' }}>
        <div style={{ position: 'relative' }}>
          {entity.imageAsset && project ? (
            <img
              src={`/api/projects/${project.id}/assets/${entity.imageAsset}`}
              alt={entity.name}
              style={{ width: 84, height: 84, borderRadius: '50%', objectFit: 'cover', border: `3px solid ${entity.color}` }}
            />
          ) : (
            <div
              style={{
                width: 84,
                height: 84,
                borderRadius: '50%',
                background: entity.color || ENTITY_TYPE_COLORS[entity.type],
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 26,
                fontWeight: 700,
                fontFamily: 'var(--font-serif)'
              }}
            >
              {initials}
            </div>
          )}
          <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => void handleImageUpload(e)} />
          <button
            className="btn btn-sm"
            style={{ position: 'absolute', bottom: -4, right: -8, height: 24, padding: '0 6px', fontSize: 10.5 }}
            onClick={() => fileRef.current?.click()}
            title="Bild lokal im Projektordner hochladen"
          >
            <Upload size={11} /> Bild
          </button>
        </div>

        <div style={{ flex: 1, minWidth: 220, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="badge" style={{ color: ENTITY_TYPE_COLORS[entity.type], borderColor: ENTITY_TYPE_COLORS[entity.type] }}>
              {ENTITY_TYPE_LABELS[entity.type]}
            </span>
            <input
              type="color"
              value={entity.color}
              onChange={(e) => onUpdate({ color: e.target.value })}
              style={{ width: 26, height: 22, border: 'none', background: 'transparent', cursor: 'pointer' }}
              title="Kennfarbe ändern"
            />
            <div style={{ flex: 1 }} />
            <button className="btn btn-sm btn-danger" onClick={onDelete}>
              <Trash2 size={13} /> Löschen
            </button>
          </div>
          <input
            className="input"
            style={{ fontSize: 22, fontWeight: 700, fontFamily: 'var(--font-serif)', padding: '5px 10px' }}
            value={entity.name}
            onChange={(e) => onUpdate({ name: e.target.value })}
          />
          <input
            className="input"
            value={entity.shortDescription}
            placeholder="Kurzbeschreibung (erscheint im Hover-Steckbrief im Text) …"
            onChange={(e) => onUpdate({ shortDescription: e.target.value })}
          />
        </div>
      </div>

      <div>
        <label className="field-label">Aliase / Spitznamen (für automatische Texterkennung)</label>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
          {entity.aliases.map((alias) => (
            <span key={alias} className="alias-chip">
              {alias}
              <button
                type="button"
                style={{ border: 'none', background: 'transparent', padding: 0, cursor: 'pointer' }}
                onClick={() => onUpdate({ aliases: entity.aliases.filter((a) => a !== alias) })}
              >
                ×
              </button>
            </span>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <input
            className="input"
            style={{ maxWidth: 280 }}
            placeholder="Neuer Alias (z. B. Spitzname, Titel) …"
            value={aliasDraft}
            onChange={(e) => setAliasDraft(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addAlias())}
          />
          <button className="btn btn-sm" onClick={addAlias}>
            <Plus size={13} /> Hinzufügen
          </button>
        </div>
      </div>

      <div>
        <label className="field-label">Steckbrief-Felder</label>
        <div className="db-fields-grid">
          {Object.entries(entity.fields).map(([key, value]) => (
            <div key={key}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label className="field-label">{key}</label>
                <button
                  type="button"
                  style={{ border: 'none', background: 'transparent', fontSize: 11, color: 'var(--text-muted)', cursor: 'pointer' }}
                  onClick={() => {
                    const next = { ...entity.fields };
                    delete next[key];
                    onUpdate({ fields: next });
                  }}
                >
                  ×
                </button>
              </div>
              <input
                className="input"
                value={value}
                onChange={(e) => onUpdate({ fields: { ...entity.fields, [key]: e.target.value } })}
              />
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
          <input
            className="input"
            style={{ maxWidth: 240 }}
            placeholder="Eigenes Feld (z. B. Beruf) …"
            value={newFieldKey}
            onChange={(e) => setNewFieldKey(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addField())}
          />
          <button className="btn btn-sm" onClick={addField}>
            <Plus size={13} /> Feld anlegen
          </button>
        </div>
      </div>

      <div>
        <label className="field-label">Ausführliche Notizen</label>
        <textarea
          className="textarea"
          style={{ minHeight: 110 }}
          value={entity.notes}
          onChange={(e) => onUpdate({ notes: e.target.value })}
          placeholder="Hintergrundgeschichte, Quellen, Ideen …"
        />
      </div>

      <div>
        <label className="field-label">Beziehungen ({related.length})</label>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginBottom: 8 }}>
          {related.map((rel) => {
            const otherId = rel.sourceId === entity.id ? rel.targetId : rel.sourceId;
            const other = database.entities.find((e) => e.id === otherId);
            const arrow = rel.directed ? (rel.sourceId === entity.id ? '→' : '←') : '↔';
            return (
              <div key={rel.id} className="style-cat-row" style={{ cursor: 'default' }}>
                <span style={{ fontSize: 12.5 }}>
                  <strong>{entity.name}</strong> {arrow} <em>{rel.label}</em> {arrow}{' '}
                  <strong>{other?.name ?? otherId}</strong>
                </span>
                <button
                  className="icon-btn"
                  style={{ height: 22, minWidth: 22, padding: 0, color: 'var(--danger)' }}
                  onClick={() => removeRelationship(rel.id)}
                >
                  <Trash2 size={12} />
                </button>
              </div>
            );
          })}
        </div>
        {otherEntities.length > 0 && (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <select
              className="select"
              style={{ width: 190 }}
              value={relTargetId}
              onChange={(e) => setRelTargetId(e.target.value)}
            >
              <option value="">Ziel-Eintrag wählen …</option>
              {otherEntities.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name} ({ENTITY_TYPE_LABELS[o.type]})
                </option>
              ))}
            </select>
            <input
              className="input"
              style={{ width: 190 }}
              placeholder="Beziehung (z. B. Bruder von)"
              value={relLabel}
              onChange={(e) => setRelLabel(e.target.value)}
            />
            <label style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <input type="checkbox" checked={relDirected} onChange={(e) => setRelDirected(e.target.checked)} />
              gerichtet
            </label>
            <button className="btn btn-sm btn-primary" onClick={addRelationship}>
              Verknüpfen
            </button>
          </div>
        )}
      </div>

      <div>
        <label className="field-label">Automatische Szenen-Auftrittsliste ({appearances.length})</label>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {appearances.map((ap) => (
            <button
              key={ap.sceneId}
              type="button"
              className="style-hit-item"
              style={{ textAlign: 'left', padding: '9px 11px' }}
              onClick={() => void openScene(ap.sceneId, true)}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <span style={{ fontWeight: 600 }}>
                  {ap.sceneTitle}{' '}
                  <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 400 }}>
                    ({ap.chapterTitle})
                  </span>
                </span>
                <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                  {ap.isPov && <span className="badge">POV</span>}
                  {ap.isLocation && <span className="badge">Ort</span>}
                  <span className="badge">{ap.matchCount}× erwähnt</span>
                  <ExternalLink size={12} color="var(--accent)" />
                </div>
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{ap.snippet}</div>
            </button>
          ))}
          {appearances.length === 0 && (
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Dieser Eintrag wird bisher in keiner Szene erwähnt oder als POV/Ort verwendet.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
