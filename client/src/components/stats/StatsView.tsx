import { useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Clock,
  Flame,
  Target,
  TrendingUp,
  Users
} from 'lucide-react';
import {
  computeWritingStats,
  ENTITY_TYPE_LABELS,
  formatNormseiten,
  SCENE_STATUS_COLORS,
  type DailyWritingPoint
} from '@kladde/shared';
import { useAppStore } from '../../store/useAppStore';
import { useProjectStore } from '../../store/useProjectStore';

function formatReadingTime(minutes: number): string {
  if (minutes <= 0) return '0 Min.';
  if (minutes < 60) return `${minutes.toLocaleString('de-DE')} Min.`;
  const hours = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return rem === 0 ? `${hours} Std.` : `${hours} Std. ${rem} Min.`;
}

function formatFullGermanDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  if (!y || !m || !d) return iso;
  return `${d}.${m}.${y}`;
}

export function StatsView() {
  const { settings } = useAppStore();
  const { project, database, sceneTextIndex, openScene, openEntity, updateProjectMeta } =
    useProjectStore();
  const [hoveredDay, setHoveredDay] = useState<DailyWritingPoint | null>(null);

  const stats = useMemo(() => {
    if (!project) return null;
    return computeWritingStats(project, database, sceneTextIndex, settings.normseiteCharsPerPage);
  }, [project, database, sceneTextIndex, settings.normseiteCharsPerPage]);

  if (!project || !stats) return null;

  const totalScenes = project.chapters.reduce((sum, ch) => sum + ch.scenes.length, 0);
  const maxChapterWords = Math.max(1, ...stats.chapterBreakdown.map((ch) => ch.words));
  const maxEntityMentions = Math.max(1, ...stats.topEntities.map((e) => e.mentions));
  const totalDailyWords14 = stats.dailySeries.reduce((sum, d) => sum + d.words, 0);
  const activeDays14 = stats.dailySeries.filter((d) => d.words > 0).length;
  const activeAvg14 = activeDays14 > 0 ? Math.round(totalDailyWords14 / activeDays14) : 0;

  const dailyGoalPct =
    project.dailyWordGoal > 0
      ? Math.min(100, Math.round((stats.todayWords / project.dailyWordGoal) * 100))
      : stats.todayWords > 0
        ? 100
        : 0;
  const dailyRemaining =
    project.dailyWordGoal > 0 ? Math.max(0, project.dailyWordGoal - stats.todayWords) : 0;

  // SVG 14-day chart geometry
  const chartW = 760;
  const chartH = 220;
  const padLeft = 48;
  const padRight = 20;
  const padTop = 20;
  const padBottom = 34;
  const plotW = chartW - padLeft - padRight;
  const plotH = chartH - padTop - padBottom;

  const maxBarValue = Math.max(
    project.dailyWordGoal > 0 ? project.dailyWordGoal * 1.15 : 0,
    ...stats.dailySeries.map((d) => d.words),
    200
  );
  // Round Y scale nicely up to nearest 100 or 250
  const stepUnit = maxBarValue > 2000 ? 500 : maxBarValue > 800 ? 250 : 100;
  const yMax = Math.ceil(maxBarValue / stepUnit) * stepUnit;
  const yTicks = [0, Math.round(yMax / 2), yMax];

  const slotW = plotW / stats.dailySeries.length;
  const barW = Math.max(14, Math.min(34, slotW * 0.62));
  const goalY =
    project.dailyWordGoal > 0
      ? padTop + plotH - (Math.min(project.dailyWordGoal, yMax) / yMax) * plotH
      : null;

  const handleGoalChange = (field: 'wordGoal' | 'dailyWordGoal', raw: string) => {
    const parsed = parseInt(raw, 10);
    const value = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
    updateProjectMeta({ [field]: value });
  };

  const handleJumpToChapter = (chapterId: string) => {
    const chapter = project.chapters.find((ch) => ch.id === chapterId);
    const firstSceneId = chapter?.scenes[0]?.id;
    if (firstSceneId) {
      void openScene(firstSceneId, true);
    }
  };

  const statusTotalCount = Math.max(
    1,
    stats.statusDistribution.reduce((sum, item) => sum + item.count, 0)
  );

  const etaLabel =
    project.wordGoal <= 0
      ? 'Kein Gesamtziel festgelegt'
      : stats.estimatedDaysToGoal === 0
        ? 'Gesamtziel erreicht!'
        : stats.estimatedDaysToGoal !== null
          ? `ca. ${stats.estimatedDaysToGoal.toLocaleString('de-DE')} ${stats.estimatedDaysToGoal === 1 ? 'Tag' : 'Tage'} bei ⌀ ${activeAvg14.toLocaleString('de-DE')} W./Tag`
          : 'Noch kein Schreibschnitt (14 Tage)';

  return (
    <section className="module-view">
      <div className="stats-layout">
        <div className="stats-inner">
          {/* Header & Goal Quick-Adjust */}
          <header className="stats-header">
            <div>
              <h1 className="stats-title">Schreibstatistik</h1>
              <p className="stats-subtitle">
                {project.title} · {project.chapters.length}{' '}
                {project.chapters.length === 1 ? 'Kapitel' : 'Kapitel'} · {totalScenes}{' '}
                {totalScenes === 1 ? 'Szene' : 'Szenen'}
              </p>
            </div>
            <div className="stats-goals-bar">
              <label className="stats-goal-field">
                <span>Gesamtziel (Wörter)</span>
                <input
                  type="number"
                  min={0}
                  step={500}
                  className="input stats-goal-input"
                  value={project.wordGoal}
                  onChange={(e) => handleGoalChange('wordGoal', e.target.value)}
                />
              </label>
              <label className="stats-goal-field">
                <span>Tagesziel (Wörter)</span>
                <input
                  type="number"
                  min={0}
                  step={50}
                  className="input stats-goal-input"
                  value={project.dailyWordGoal}
                  onChange={(e) => handleGoalChange('dailyWordGoal', e.target.value)}
                />
              </label>
            </div>
          </header>

          {/* KPI Strip */}
          <div className="stats-kpi-grid">
            <article className="stats-kpi-card">
              <div className="stats-kpi-head">
                <span className="stats-kpi-label">Gesamtwörter</span>
                <Target size={16} className="stats-kpi-icon" />
              </div>
              <div className="stats-kpi-value">{stats.totalWords.toLocaleString('de-DE')}</div>
              <div className="progress-track">
                <div
                  className="progress-fill"
                  style={{ width: `${stats.goalProgressPercent}%` }}
                />
              </div>
              <div className="stats-kpi-meta">
                <span>
                  {project.wordGoal > 0
                    ? `${stats.goalProgressPercent} % von ${project.wordGoal.toLocaleString('de-DE')}`
                    : 'Ohne Zielwert'}
                </span>
                <span>{etaLabel}</span>
              </div>
            </article>

            <article className="stats-kpi-card">
              <div className="stats-kpi-head">
                <span className="stats-kpi-label">Normseiten &amp; Lesezeit</span>
                <BookOpen size={16} className="stats-kpi-icon teal" />
              </div>
              <div className="stats-kpi-value">
                {formatNormseiten(stats.totalNormseiten)} <span className="stats-kpi-unit">NS</span>
              </div>
              <div className="stats-kpi-meta">
                <span className="stats-inline-meta">
                  <Clock size={12} /> Lesezeit: {formatReadingTime(stats.estimatedReadingMinutes)}
                </span>
                <span>
                  {stats.totalChars.toLocaleString('de-DE')} Zeichen ({settings.normseiteCharsPerPage} Z./NS)
                </span>
              </div>
            </article>

            <article className="stats-kpi-card">
              <div className="stats-kpi-head">
                <span className="stats-kpi-label">Schreibserie</span>
                <Flame size={16} className="stats-kpi-icon" />
              </div>
              <div className="stats-kpi-value">
                {stats.currentStreakDays}{' '}
                <span className="stats-kpi-unit">
                  {stats.currentStreakDays === 1 ? 'Tag' : 'Tage'}
                </span>
              </div>
              <div className="stats-kpi-meta">
                <span>
                  Längste Serie: <strong>{stats.longestStreakDays}</strong>{' '}
                  {stats.longestStreakDays === 1 ? 'Tag' : 'Tage'}
                </span>
                <span>
                  {activeDays14} von 14 Tagen aktiv
                </span>
              </div>
            </article>

            <article className="stats-kpi-card">
              <div className="stats-kpi-head">
                <span className="stats-kpi-label">Heutiges Tagesziel</span>
                <CheckCircle2
                  size={16}
                  className={`stats-kpi-icon ${stats.dailyGoalReachedToday ? 'success' : ''}`}
                />
              </div>
              <div className="stats-kpi-value">
                {stats.todayWords.toLocaleString('de-DE')}
                {project.dailyWordGoal > 0 && (
                  <span className="stats-kpi-unit">
                    {' '}
                    / {project.dailyWordGoal.toLocaleString('de-DE')}
                  </span>
                )}
              </div>
              <div className="progress-track">
                <div
                  className="progress-fill"
                  style={{
                    width: `${dailyGoalPct}%`,
                    background: stats.dailyGoalReachedToday ? 'var(--accent-teal)' : 'var(--accent)'
                  }}
                />
              </div>
              <div className="stats-kpi-meta">
                {stats.dailyGoalReachedToday ? (
                  <span className="stats-goal-badge reached">Tagesziel erreicht</span>
                ) : (
                  <span>
                    {project.dailyWordGoal > 0
                      ? `Noch ${dailyRemaining.toLocaleString('de-DE')} Wörter offen`
                      : 'Tagesziel nicht gesetzt'}
                  </span>
                )}
              </div>
            </article>
          </div>

          {/* 14-day SVG Bar Chart */}
          <section className="card-box stats-chart-card">
            <div className="stats-section-head">
              <div>
                <h2 className="stats-section-title">
                  <TrendingUp size={16} />
                  14-Tage-Schreibverlauf
                </h2>
                <p className="stats-section-desc">
                  Gesamt: {totalDailyWords14.toLocaleString('de-DE')} Wörter in den letzten 14 Tagen
                  {activeAvg14 > 0 ? ` · Schnitt aktiver Tage: ${activeAvg14.toLocaleString('de-DE')} W.` : ''}
                </p>
              </div>
              <div className="stats-legend-inline">
                <span>
                  <i className="stats-legend-swatch" style={{ background: 'var(--accent-teal)' }} />
                  Ziel erreicht
                </span>
                <span>
                  <i className="stats-legend-swatch" style={{ background: 'var(--accent)' }} />
                  Unter Ziel
                </span>
              </div>
            </div>

            <div className="stats-chart-wrap" onMouseLeave={() => setHoveredDay(null)}>
              <svg
                viewBox={`0 0 ${chartW} ${chartH}`}
                className="stats-svg-chart"
                role="img"
                aria-label="Balkendiagramm der geschriebenen Wörter der letzten 14 Tage"
              >
                {/* Horizontal Gridlines & Y-axis Labels */}
                {yTicks.map((tick) => {
                  const y = padTop + plotH - (tick / yMax) * plotH;
                  return (
                    <g key={tick}>
                      <line
                        x1={padLeft}
                        x2={chartW - padRight}
                        y1={y}
                        y2={y}
                        className="stats-grid-line"
                      />
                      <text x={padLeft - 8} y={y + 4} textAnchor="end" className="stats-axis-text">
                        {tick.toLocaleString('de-DE')}
                      </text>
                    </g>
                  );
                })}

                {/* Daily goal dashed reference line */}
                {goalY !== null && project.dailyWordGoal > 0 && (
                  <g>
                    <line
                      x1={padLeft}
                      x2={chartW - padRight}
                      y1={goalY}
                      y2={goalY}
                      className="stats-goal-line"
                    />
                    <text
                      x={chartW - padRight}
                      y={goalY - 5}
                      textAnchor="end"
                      className="stats-goal-line-label"
                    >
                      Ziel: {project.dailyWordGoal.toLocaleString('de-DE')}
                    </text>
                  </g>
                )}

                {/* Bars */}
                {stats.dailySeries.map((day, index) => {
                  const x = padLeft + index * slotW + (slotW - barW) / 2;
                  const barH = day.words > 0 ? Math.max(4, (day.words / yMax) * plotH) : 0;
                  const y = padTop + plotH - barH;
                  const isHovered = hoveredDay?.date === day.date;
                  const isToday = index === stats.dailySeries.length - 1;

                  return (
                    <g
                      key={day.date}
                      className="stats-bar-group"
                      tabIndex={0}
                      onMouseEnter={() => setHoveredDay(day)}
                      onFocus={() => setHoveredDay(day)}
                      onBlur={() => setHoveredDay(null)}
                    >
                      {/* Hover target */}
                      <rect
                        x={padLeft + index * slotW}
                        y={padTop}
                        width={slotW}
                        height={plotH + padBottom}
                        fill="transparent"
                      />
                      {/* Subtle track */}
                      <rect
                        x={x}
                        y={padTop}
                        width={barW}
                        height={plotH}
                        rx={5}
                        className="stats-bar-track"
                        opacity={isHovered ? 0.9 : 0.35}
                      />
                      {barH > 0 && (
                        <rect
                          x={x}
                          y={y}
                          width={barW}
                          height={barH}
                          rx={5}
                          className={`stats-bar-fill ${day.goalMet ? 'met' : 'partial'} ${isHovered ? 'hovered' : ''}`}
                        />
                      )}
                      <text
                        x={x + barW / 2}
                        y={chartH - 12}
                        textAnchor="middle"
                        className={`stats-axis-text ${isToday ? 'today' : ''}`}
                      >
                        {isToday ? 'Heute' : day.label}
                      </text>
                      <title>
                        {`${formatFullGermanDate(day.date)}: ${day.words.toLocaleString('de-DE')} Wörter`}
                      </title>
                    </g>
                  );
                })}
              </svg>

              {hoveredDay && (
                <div className="stats-chart-tooltip" role="status">
                  <strong>{formatFullGermanDate(hoveredDay.date)}</strong>
                  <span>{hoveredDay.words.toLocaleString('de-DE')} Wörter</span>
                  <span className={hoveredDay.goalMet ? 'stats-tooltip-met' : 'stats-tooltip-muted'}>
                    {hoveredDay.words === 0
                      ? 'Kein Eintrag'
                      : hoveredDay.goalMet
                        ? 'Tagesziel erreicht'
                        : project.dailyWordGoal > 0
                          ? `${Math.round((hoveredDay.words / project.dailyWordGoal) * 100)} % vom Tagesziel`
                          : 'Geschrieben'}
                  </span>
                </div>
              )}
            </div>
          </section>

          {/* Bottom 2-column grid */}
          <div className="stats-two-col">
            {/* Chapter word-count bars */}
            <section className="card-box">
              <div className="stats-section-head">
                <div>
                  <h2 className="stats-section-title">Kapitelumfang</h2>
                  <p className="stats-section-desc">
                    Klicke auf ein Kapitel, um zur ersten Szene zu springen.
                  </p>
                </div>
              </div>

              {stats.chapterBreakdown.length === 0 ? (
                <p className="stats-empty">Noch keine Kapitel angelegt.</p>
              ) : (
                <div className="stats-chapter-list">
                  {stats.chapterBreakdown.map((ch) => {
                    const pct = Math.max(ch.words > 0 ? 2 : 0, (ch.words / maxChapterWords) * 100);
                    const hasScenes = ch.scenes > 0;
                    return (
                      <button
                        key={ch.chapterId}
                        type="button"
                        className={`stats-chapter-row ${hasScenes ? 'clickable' : ''}`}
                        disabled={!hasScenes}
                        onClick={() => handleJumpToChapter(ch.chapterId)}
                      >
                        <div className="stats-chapter-top">
                          <span className="stats-chapter-title">{ch.title}</span>
                          <span className="stats-chapter-nums">
                            <strong>{ch.words.toLocaleString('de-DE')}</strong> W. ·{' '}
                            {formatNormseiten(ch.normseiten)} NS · {ch.scenes}{' '}
                            {ch.scenes === 1 ? 'Szene' : 'Szenen'}
                          </span>
                        </div>
                        <div className="stats-bar-row-track">
                          <div className="stats-bar-row-fill" style={{ width: `${pct}%` }} />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Right column: Status breakdown + Top entities */}
            <div className="stats-right-stack">
              <section className="card-box">
                <div className="stats-section-head">
                  <div>
                    <h2 className="stats-section-title">Szenenstatus</h2>
                    <p className="stats-section-desc">
                      Verteilung aller {totalScenes} {totalScenes === 1 ? 'Szene' : 'Szenen'} nach Bearbeitungsstand.
                    </p>
                  </div>
                </div>

                {totalScenes === 0 ? (
                  <p className="stats-empty">Noch keine Szenen vorhanden.</p>
                ) : (
                  <>
                    <div className="stats-status-bar" role="img" aria-label="Statusverteilung der Szenen">
                      {stats.statusDistribution.map((item) => {
                        if (item.count === 0) return null;
                        const pct = (item.count / statusTotalCount) * 100;
                        return (
                          <div
                            key={item.status}
                            className="stats-status-seg"
                            style={{
                              width: `${pct}%`,
                              background: SCENE_STATUS_COLORS[item.status]
                            }}
                            title={`${item.label}: ${item.count} Szenen (${item.words.toLocaleString('de-DE')} Wörter)`}
                          />
                        );
                      })}
                    </div>

                    <div className="stats-status-legend">
                      {stats.statusDistribution.map((item) => {
                        const pct = Math.round((item.count / statusTotalCount) * 100);
                        return (
                          <div key={item.status} className="stats-status-item">
                            <span
                              className="status-dot"
                              style={{ background: SCENE_STATUS_COLORS[item.status] }}
                            />
                            <span className="stats-status-label">{item.label}</span>
                            <span className="stats-status-val">
                              <strong>{item.count}</strong> ({pct} %) ·{' '}
                              {item.words.toLocaleString('de-DE')} W.
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </section>

              <section className="card-box">
                <div className="stats-section-head">
                  <div>
                    <h2 className="stats-section-title">
                      <Users size={16} />
                      Top-Figuren &amp; Orte
                    </h2>
                    <p className="stats-section-desc">
                      Häufigste Erwähnungen im Manuskript (klicken zum Öffnen).
                    </p>
                  </div>
                </div>

                {stats.topEntities.length === 0 ? (
                  <p className="stats-empty">
                    Keine Datenbank-Einträge im Text gefunden. Lege Figuren oder Orte in der Datenbank an.
                  </p>
                ) : (
                  <div className="stats-entity-list">
                    {stats.topEntities.map((ent) => {
                      const pct = Math.max(4, (ent.mentions / maxEntityMentions) * 100);
                      return (
                        <button
                          key={ent.entityId}
                          type="button"
                          className="stats-entity-row"
                          onClick={() => openEntity(ent.entityId)}
                        >
                          <div className="stats-entity-top">
                            <span className="stats-entity-name-wrap">
                              <span
                                className="status-dot"
                                style={{ background: ent.color || 'var(--accent)' }}
                              />
                              <span className="stats-entity-name">{ent.name}</span>
                              <span className="stats-entity-type">
                                {ENTITY_TYPE_LABELS[ent.type]}
                              </span>
                            </span>
                            <span className="stats-entity-count">
                              <strong>{ent.mentions}×</strong> · {ent.sceneCount}{' '}
                              {ent.sceneCount === 1 ? 'Szene' : 'Szenen'}
                            </span>
                          </div>
                          <div className="stats-bar-row-track thin">
                            <div
                              className="stats-bar-row-fill"
                              style={{
                                width: `${pct}%`,
                                background: ent.color || 'var(--accent-teal)'
                              }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
