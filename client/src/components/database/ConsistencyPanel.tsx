import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Info,
  MessageSquare,
  RefreshCw,
  ShieldCheck,
  Sparkles
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { useProjectStore } from '../../store/useProjectStore';

export type ConsistencyCategory = 'structure' | 'timeline' | 'worldbuilding' | 'comments';
export type ConsistencySeverity = 'warning' | 'info';

export interface ConsistencyIssue {
  id: string;
  category: ConsistencyCategory;
  severity: ConsistencySeverity;
  title: string;
  description: string;
  sceneId?: string;
  entityId?: string;
}

export interface ConsistencyReport {
  checkedAt: string;
  stats: {
    totalIssues: number;
    warnings: number;
    infos: number;
    openComments: number;
    orphanEntities: number;
  };
  issues: ConsistencyIssue[];
}

type CategoryFilter = 'all' | ConsistencyCategory;

const CATEGORY_LABELS: Record<CategoryFilter, string> = {
  all: 'Alle',
  structure: 'Struktur',
  timeline: 'Zeitstrahl',
  worldbuilding: 'Weltbau',
  comments: 'Kommentare'
};

interface ConsistencyPanelProps {
  onSelectEntity?: (entityId: string) => void;
}

export function ConsistencyPanel({ onSelectEntity }: ConsistencyPanelProps) {
  const { project, openScene, openEntity } = useProjectStore();
  const { pushToast } = useAppStore();
  const [report, setReport] = useState<ConsistencyReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<CategoryFilter>('all');

  const fetchReport = useCallback(
    async (projectId: string, signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/projects/${projectId}/consistency`, { signal });
        if (!res.ok) {
          let msg = `HTTP ${res.status}`;
          try {
            const data = await res.json();
            if (data?.error) msg = String(data.error);
          } catch {
            // ignore
          }
          throw new Error(msg);
        }
        const data = (await res.json()) as ConsistencyReport;
        if (!signal?.aborted) {
          setReport(data);
        }
      } catch (err) {
        if (signal?.aborted) return;
        const msg = err instanceof Error ? err.message : 'Prüfbericht konnte nicht geladen werden.';
        setError(msg);
        pushToast(`Prüfbericht fehlgeschlagen: ${msg}`, 'error');
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [pushToast]
  );

  useEffect(() => {
    if (!project) return;
    const controller = new AbortController();
    void fetchReport(project.id, controller.signal);
    return () => controller.abort();
  }, [project, fetchReport]);

  const countsByCategory = useMemo(() => {
    const counts: Record<CategoryFilter, number> = {
      all: 0,
      structure: 0,
      timeline: 0,
      worldbuilding: 0,
      comments: 0
    };
    if (!report) return counts;
    counts.all = report.issues.length;
    for (const issue of report.issues) {
      counts[issue.category] += 1;
    }
    return counts;
  }, [report]);

  const filteredIssues = useMemo(() => {
    if (!report) return [];
    if (filter === 'all') return report.issues;
    return report.issues.filter((i) => i.category === filter);
  }, [report, filter]);

  if (!project) return null;

  const handleJump = (issue: ConsistencyIssue) => {
    if (issue.sceneId) {
      void openScene(issue.sceneId, true);
      return;
    }
    if (issue.entityId) {
      if (onSelectEntity) {
        onSelectEntity(issue.entityId);
      } else {
        openEntity(issue.entityId);
      }
    }
  };

  const formattedCheckedAt = report
    ? new Date(report.checkedAt).toLocaleString('de-DE', {
        dateStyle: 'short',
        timeStyle: 'short'
      })
    : null;

  return (
    <div className="stats-layout">
      <div className="stats-inner">
        <div className="stats-header">
          <div>
            <h2 className="stats-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <ShieldCheck size={24} color="var(--accent)" />
              Prüfbericht
            </h2>
            <p className="stats-subtitle">
              Automatische Konsistenzprüfung für Struktur, Zeitstrahl, Weltbau und offene Kommentare
              {formattedCheckedAt ? ` · Stand: ${formattedCheckedAt}` : ''}.
            </p>
          </div>
          <button
            className="btn btn-sm btn-primary"
            disabled={loading}
            onClick={() => void fetchReport(project.id)}
          >
            <RefreshCw size={13} /> {loading ? 'Prüft …' : 'Neu prüfen'}
          </button>
        </div>

        {/* KPI Badges */}
        <div className="stats-kpi-grid">
          <div className="stats-kpi-card">
            <div className="stats-kpi-head">
              <span className="stats-kpi-label">Warnungen</span>
              <AlertTriangle size={16} color="var(--danger)" />
            </div>
            <div className="stats-kpi-value" style={{ color: (report?.stats.warnings ?? 0) > 0 ? 'var(--danger)' : 'var(--text-primary)' }}>
              {report ? report.stats.warnings : '—'}
            </div>
          </div>

          <div className="stats-kpi-card">
            <div className="stats-kpi-head">
              <span className="stats-kpi-label">Hinweise</span>
              <Info size={16} className="stats-kpi-icon" />
            </div>
            <div className="stats-kpi-value">{report ? report.stats.infos : '—'}</div>
          </div>

          <div className="stats-kpi-card">
            <div className="stats-kpi-head">
              <span className="stats-kpi-label">Offene Kommentare</span>
              <MessageSquare size={16} className="stats-kpi-icon teal" />
            </div>
            <div className="stats-kpi-value">{report ? report.stats.openComments : '—'}</div>
          </div>

          <div className="stats-kpi-card">
            <div className="stats-kpi-head">
              <span className="stats-kpi-label">Ungenutzte Einträge</span>
              <Sparkles size={16} className="stats-kpi-icon" />
            </div>
            <div className="stats-kpi-value">{report ? report.stats.orphanEntities : '—'}</div>
          </div>
        </div>

        {/* Filter pills */}
        <div className="module-toolbar-group">
          {(Object.keys(CATEGORY_LABELS) as CategoryFilter[]).map((cat) => (
            <button
              key={cat}
              className={`btn btn-sm ${filter === cat ? 'btn-primary' : ''}`}
              onClick={() => setFilter(cat)}
            >
              {CATEGORY_LABELS[cat]}
              <span style={{ opacity: 0.75 }}>({countsByCategory[cat]})</span>
            </button>
          ))}
        </div>

        {/* Error state */}
        {error && (
          <div
            className="card-box"
            style={{
              borderColor: 'var(--danger)',
              background: 'var(--danger-soft)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12
            }}
          >
            <span style={{ color: 'var(--danger)', fontSize: 13 }}>{error}</span>
            <button className="btn btn-sm" onClick={() => void fetchReport(project.id)}>
              Erneut versuchen
            </button>
          </div>
        )}

        {/* Loading placeholder */}
        {loading && !report && (
          <div className="card-box" style={{ textAlign: 'center', padding: 36, color: 'var(--text-muted)' }}>
            Manuskript wird geprüft …
          </div>
        )}

        {/* Issue list */}
        {report && !error && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {filteredIssues.length === 0 ? (
              <div
                className="card-box"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 8,
                  padding: 40,
                  textAlign: 'center',
                  color: 'var(--text-secondary)'
                }}
              >
                <CheckCircle2 size={28} color="var(--success)" />
                <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                  Keine Auffälligkeiten in dieser Kategorie
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                  {filter === 'all'
                    ? 'Dein Manuskript wirkt konsistent und frei von offenen Hinweisen.'
                    : `Im Bereich „${CATEGORY_LABELS[filter]}“ wurden keine Einträge gefunden.`}
                </div>
              </div>
            ) : (
              filteredIssues.map((issue) => {
                const isClickable = Boolean(issue.sceneId || issue.entityId);
                const isWarning = issue.severity === 'warning';
                const targetLabel = issue.sceneId ? 'Zur Szene' : issue.entityId ? 'Zum Eintrag' : null;
                return (
                  <button
                    key={issue.id}
                    type="button"
                    className="card-box"
                    disabled={!isClickable}
                    onClick={() => isClickable && handleJump(issue)}
                    style={{
                      width: '100%',
                      textAlign: 'left',
                      padding: '14px 16px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 6,
                      cursor: isClickable ? 'pointer' : 'default',
                      borderLeft: `4px solid ${isWarning ? 'var(--danger)' : 'var(--accent)'}`
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        flexWrap: 'wrap'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                        {isWarning ? (
                          <AlertTriangle size={15} color="var(--danger)" style={{ flexShrink: 0 }} />
                        ) : (
                          <Info size={15} color="var(--accent)" style={{ flexShrink: 0 }} />
                        )}
                        <span style={{ fontWeight: 600, fontSize: 13.5, color: 'var(--text-primary)' }}>
                          {issue.title}
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                        <span className="badge">{CATEGORY_LABELS[issue.category]}</span>
                        <span
                          className="badge"
                          style={{
                            color: isWarning ? 'var(--danger)' : 'var(--text-secondary)',
                            borderColor: isWarning ? 'var(--danger)' : 'var(--border)'
                          }}
                        >
                          {isWarning ? 'Warnung' : 'Hinweis'}
                        </span>
                        {targetLabel && (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              fontSize: 11.5,
                              fontWeight: 600,
                              color: 'var(--accent)'
                            }}
                          >
                            {targetLabel}
                            <ExternalLink size={12} />
                          </span>
                        )}
                      </div>
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', paddingLeft: 23 }}>
                      {issue.description}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
}
