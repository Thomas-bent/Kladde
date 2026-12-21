import { useEffect, useState } from 'react';
import { FileText, Search, StickyNote, Users, X } from 'lucide-react';
import type { SearchHit } from '@kladde/shared';
import { api } from '../../api/client';
import { useAppStore } from '../../store/useAppStore';
import { useProjectStore } from '../../store/useProjectStore';

export function CommandSearch() {
  const { searchOpen, setSearchOpen } = useAppStore();
  const { project, openScene, openEntity } = useProjectStore();
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!searchOpen || !project) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setHits([]);
      return;
    }
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await api.searchProject(project.id, trimmed);
        setHits(res.hits);
      } catch {
        setHits([]);
      } finally {
        setLoading(false);
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [query, searchOpen, project]);

  if (!searchOpen || !project) return null;

  const handleSelect = (hit: SearchHit) => {
    setSearchOpen(false);
    setQuery('');
    if (hit.kind === 'entity') {
      openEntity(hit.id);
    } else if (hit.sceneId) {
      void openScene(hit.sceneId, true);
    }
  };

  return (
    <div className="modal-backdrop" onClick={() => setSearchOpen(false)}>
      <div className="modal-panel" style={{ maxWidth: 620 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header" style={{ gap: 10 }}>
          <Search size={17} style={{ color: 'var(--text-muted)' }} />
          <input
            autoFocus
            className="input"
            style={{ border: 'none', background: 'transparent', boxShadow: 'none', padding: 0, fontSize: 15 }}
            placeholder="Im gesamten Buch suchen (Szenen, Klemmbrett, Figuren, Orte) …"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setSearchOpen(false);
              if (e.key === 'Enter' && hits.length > 0) handleSelect(hits[0]);
            }}
          />
          <button className="icon-btn" onClick={() => setSearchOpen(false)}>
            <X size={16} />
          </button>
        </div>
        <div className="modal-body" style={{ padding: 10, maxHeight: 420 }}>
          {!query.trim() && (
            <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)' }}>
              Tippe einen Suchbegriff ein (z. B. Figurenname, Ort oder Textstelle).
            </div>
          )}
          {loading && (
            <div style={{ padding: 16, textAlign: 'center', color: 'var(--text-muted)' }}>Suche …</div>
          )}
          {!loading && query.trim() && hits.length === 0 && (
            <div style={{ padding: 20, textAlign: 'center', color: 'var(--text-muted)' }}>
              Keine Treffer für „{query}“.
            </div>
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {hits.map((hit) => (
              <button
                key={`${hit.kind}_${hit.id}_${hit.sceneId ?? ''}`}
                className="style-hit-item"
                style={{ textAlign: 'left', padding: '10px 12px' }}
                onClick={() => handleSelect(hit)}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 600 }}>
                  {hit.kind === 'scene' && <FileText size={14} color="var(--accent)" />}
                  {hit.kind === 'note' && <StickyNote size={14} color="#c78b18" />}
                  {hit.kind === 'entity' && <Users size={14} color="var(--accent-teal)" />}
                  <span>{hit.title}</span>
                  {(hit.chapterTitle || hit.subtitle) && (
                    <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 400 }}>
                      {hit.subtitle || hit.chapterTitle}
                    </span>
                  )}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{hit.snippet}</div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
