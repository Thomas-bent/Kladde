import { useMemo, useState } from 'react';
import {
  Activity,
  BookOpen,
  CheckCircle2,
  Clock,
  Flame,
  PieChart,
  Target,
  TrendingUp,
  Users
} from 'lucide-react';
import {
  computePacingAnalysis,
  computeWritingStats,
  ENTITY_TYPE_LABELS,
  formatNormseiten,
  SCENE_STATUS_COLORS,
  type DailyWritingPoint,
  type ScenePacingPoint
} from '@kladde/shared';
import { useAppStore } from '../../store/useAppStore';
import { useProjectStore } from '../../store/useProjectStore';
import { ManuscriptReaderModal } from './ManuscriptReaderModal';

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
  const [hoveredScene, setHoveredScene] = useState<ScenePacingPoint | null>(null);
  const [readerOpen, setReaderOpen] = useState(false);

  const stats = useMemo(() => {
    if (!project) return null;
    return computeWritingStats(project, database, sceneTextIndex, settings.normseiteCharsPerPage);
  }, [project, database, sceneTextIndex, settings.normseiteCharsPerPage]);

  const pacing = useMemo(() => {
    if (!project) return null;
    return computePacingAnalysis(project, database, sceneTextIndex);
  }, [project, database, sceneTextIndex]);

  if (!project || !stats || !pacing) return null;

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
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setReaderOpen(true)}
                style={{ height: 34, alignSelf: 'flex-end' }}
              >
                <BookOpen size={15} /> Buch lesen (Lesemodus)
              </button>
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

          {/* Pacing & POV Balance Analytics */}
          <PacingAnalyticsCards
            pacing={pacing}
            hoveredScene={hoveredScene}
            onHoverScene={setHoveredScene}
            onOpenScene={(sceneId) => void openScene(sceneId, true)}
            onOpenEntity={openEntity}
          />
        </div>
      </div>

      {readerOpen && (
        <ManuscriptReaderModal
          project={project}
          database={database}
          sceneTextIndex={sceneTextIndex}
          onClose={() => setReaderOpen(false)}
          onEditScene={(sceneId) => void openScene(sceneId, true)}
        />
      )}
    </section>
  );
}

interface PacingAnalyticsCardsProps {
  pacing: ReturnType<typeof computePacingAnalysis>;
  hoveredScene: ScenePacingPoint | null;
  onHoverScene: (scene: ScenePacingPoint | null) => void;
  onOpenScene: (sceneId: string) => void;
  onOpenEntity: (entityId: string) => void;
}

function PacingAnalyticsCards({
  pacing,
  hoveredScene,
  onHoverScene,
  onOpenScene,
  onOpenEntity
}: PacingAnalyticsCardsProps) {
  const { scenes, avgSceneWords, shortestScene, longestScene, avgDialoguePercent, povBalance } =
    pacing;

  // Pacing SVG geometry
  const pPadLeft = 48;
  const pPadRight = 46;
  const pPadTop = 24;
  const pPadBottom = 38;
  const pPlotH = 190;
  const pChartH = pPadTop + pPlotH + pPadBottom;

  const minPlotW = 640;
  const dynamicSlot = scenes.length > 0 ? Math.max(36, Math.min(82, minPlotW / scenes.length)) : 52;
  const pPlotW = scenes.length > 0 ? Math.max(minPlotW, scenes.length * dynamicSlot) : minPlotW;
  const pChartW = pPlotW + pPadLeft + pPadRight;
  const pSlotW = scenes.length > 0 ? pPlotW / scenes.length : pPlotW;
  const pBarW = Math.max(14, Math.min(38, pSlotW * 0.56));

  const maxSceneWordsRaw = Math.max(100, ...scenes.map((s) => s.wordCount));
  const pStep = maxSceneWordsRaw > 2500 ? 1000 : maxSceneWordsRaw > 1000 ? 500 : maxSceneWordsRaw > 400 ? 200 : 100;
  const pYMax = Math.ceil((maxSceneWordsRaw * 1.1) / pStep) * pStep;
  const pYTicks = [0, Math.round(pYMax / 2), pYMax];
  const avgLineY =
    avgSceneWords > 0
      ? pPadTop + pPlotH - (Math.min(avgSceneWords, pYMax) / pYMax) * pPlotH
      : null;

  const dialoguePoints = scenes.map((s, idx) => {
    const cx = pPadLeft + idx * pSlotW + pSlotW / 2;
    const cy = pPadTop + pPlotH - (Math.max(0, Math.min(100, s.dialoguePercent)) / 100) * pPlotH;
    return { scene: s, cx, cy };
  });
  const polylinePoints = dialoguePoints.map((pt) => `${pt.cx},${pt.cy}`).join(' ');
  const showAllDialogueLabels = scenes.length <= 16;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Card 1: Szenen-Rhythmus & Dialog-Anteil */}
      <section className="card-box stats-chart-card">
        <div className="stats-section-head">
          <div>
            <h2 className="stats-section-title">
              <Activity size={16} />
              Szenen-Rhythmus &amp; Dialog-Anteil (Pacing)
            </h2>
            <p className="stats-section-desc">
              {scenes.length === 0
                ? 'Lege Szenen an, um Wortumfang, Dialog-Anteil und Rhythmus zu analysieren.'
                : `⌀ ${avgSceneWords.toLocaleString('de-DE')} Wörter pro Szene · ⌀ ${avgDialoguePercent} % Dialog · Klicke auf einen Balken, um die Szene zu öffnen.`}
            </p>
          </div>

          {scenes.length > 0 && (
            <div className="stats-legend-inline" style={{ flexWrap: 'wrap' }}>
              <span>
                <i className="stats-legend-swatch" style={{ background: 'var(--accent)' }} />
                Wortanzahl (POV-Farbe)
              </span>
              <span>
                <i
                  className="stats-legend-swatch"
                  style={{
                    background: 'var(--accent-teal)',
                    borderRadius: '50%'
                  }}
                />
                Dialog-Anteil (%)
              </span>
            </div>
          )}
        </div>

        {scenes.length === 0 ? (
          <p className="stats-empty">Noch keine Szenen vorhanden.</p>
        ) : (
          <>
            {(shortestScene || longestScene) && (
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 8,
                  marginBottom: 12,
                  fontSize: 12
                }}
              >
                {shortestScene && (
                  <button
                    type="button"
                    onClick={() => onOpenScene(shortestScene.sceneId)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '4px 10px',
                      borderRadius: 999,
                      border: '1px solid var(--border)',
                      background: 'var(--bg-surface)',
                      color: 'var(--text-secondary)',
                      fontSize: 12
                    }}
                  >
                    <span
                      className="status-dot"
                      style={{ background: shortestScene.povColor }}
                    />
                    <span>
                      Kürzeste: <strong style={{ color: 'var(--text-primary)' }}>{shortestScene.title}</strong>{' '}
                      ({shortestScene.wordCount.toLocaleString('de-DE')} W.)
                    </span>
                  </button>
                )}
                {longestScene && longestScene.sceneId !== shortestScene?.sceneId && (
                  <button
                    type="button"
                    onClick={() => onOpenScene(longestScene.sceneId)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '4px 10px',
                      borderRadius: 999,
                      border: '1px solid var(--border)',
                      background: 'var(--bg-surface)',
                      color: 'var(--text-secondary)',
                      fontSize: 12
                    }}
                  >
                    <span
                      className="status-dot"
                      style={{ background: longestScene.povColor }}
                    />
                    <span>
                      Längste: <strong style={{ color: 'var(--text-primary)' }}>{longestScene.title}</strong>{' '}
                      ({longestScene.wordCount.toLocaleString('de-DE')} W.)
                    </span>
                  </button>
                )}
              </div>
            )}

            <div
              className="stats-chart-wrap"
              style={{ overflowX: 'auto', paddingBottom: 4 }}
              onMouseLeave={() => onHoverScene(null)}
            >
              <svg
                viewBox={`0 0 ${pChartW} ${pChartH}`}
                className="stats-svg-chart"
                style={{ minWidth: Math.min(pChartW, Math.max(520, scenes.length * 36)) }}
                role="img"
                aria-label="Szenen-Rhythmus mit Wortanzahl je Szene und Dialog-Anteil in Prozent"
              >
                {/* Horizontal gridlines + left/right Y axes */}
                {pYTicks.map((tick, idx) => {
                  const y = pPadTop + pPlotH - (tick / pYMax) * pPlotH;
                  const pctTick = idx === 0 ? '0 %' : idx === 1 ? '50 %' : '100 %';
                  return (
                    <g key={tick}>
                      <line
                        x1={pPadLeft}
                        x2={pChartW - pPadRight}
                        y1={y}
                        y2={y}
                        className="stats-grid-line"
                      />
                      <text
                        x={pPadLeft - 8}
                        y={y + 4}
                        textAnchor="end"
                        className="stats-axis-text"
                      >
                        {tick.toLocaleString('de-DE')}
                      </text>
                      <text
                        x={pChartW - pPadRight + 8}
                        y={y + 4}
                        textAnchor="start"
                        style={{
                          fill: 'var(--accent-teal)',
                          fontSize: 10.5,
                          fontVariantNumeric: 'tabular-nums'
                        }}
                      >
                        {pctTick}
                      </text>
                    </g>
                  );
                })}

                {/* Average scene length dashed line */}
                {avgLineY !== null && (
                  <g>
                    <line
                      x1={pPadLeft}
                      x2={pChartW - pPadRight}
                      y1={avgLineY}
                      y2={avgLineY}
                      stroke="var(--border-strong)"
                      strokeWidth={1.25}
                      strokeDasharray="4 4"
                    />
                    <text
                      x={pPadLeft + 4}
                      y={avgLineY - 5}
                      style={{
                        fill: 'var(--text-muted)',
                        fontSize: 10,
                        fontWeight: 600
                      }}
                    >
                      ⌀ {avgSceneWords.toLocaleString('de-DE')} W.
                    </text>
                  </g>
                )}

                {/* Vertical Word-Count Bars colored by POV */}
                {scenes.map((scene, index) => {
                  const x = pPadLeft + index * pSlotW + (pSlotW - pBarW) / 2;
                  const barH =
                    scene.wordCount > 0 ? Math.max(4, (scene.wordCount / pYMax) * pPlotH) : 0;
                  const y = pPadTop + pPlotH - barH;
                  const isHovered = hoveredScene?.sceneId === scene.sceneId;
                  const shortLabel =
                    scene.title.length > 9 ? `${scene.title.slice(0, 8)}…` : scene.title;

                  return (
                    <g
                      key={scene.sceneId}
                      className="stats-bar-group"
                      tabIndex={0}
                      role="button"
                      aria-label={`${scene.title} (${scene.chapterTitle}): ${scene.wordCount} Wörter, ${scene.dialoguePercent}% Dialog`}
                      onClick={() => onOpenScene(scene.sceneId)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onOpenScene(scene.sceneId);
                        }
                      }}
                      onMouseEnter={() => onHoverScene(scene)}
                      onFocus={() => onHoverScene(scene)}
                      onBlur={() => onHoverScene(null)}
                    >
                      <rect
                        x={pPadLeft + index * pSlotW}
                        y={pPadTop}
                        width={pSlotW}
                        height={pPlotH + pPadBottom}
                        fill="transparent"
                      />
                      <rect
                        x={x}
                        y={pPadTop}
                        width={pBarW}
                        height={pPlotH}
                        rx={5}
                        className="stats-bar-track"
                        opacity={isHovered ? 0.85 : 0.25}
                      />
                      {barH > 0 && (
                        <rect
                          x={x}
                          y={y}
                          width={pBarW}
                          height={barH}
                          rx={5}
                          fill={scene.povColor}
                          opacity={hoveredScene && !isHovered ? 0.55 : 0.9}
                          style={{
                            transition: 'opacity 0.14s ease, filter 0.14s ease',
                            filter: isHovered ? 'brightness(1.1)' : 'none'
                          }}
                        />
                      )}
                      <text
                        x={x + pBarW / 2}
                        y={pChartH - 20}
                        textAnchor="middle"
                        className="stats-axis-text"
                        style={{
                          fill: isHovered ? 'var(--text-primary)' : undefined,
                          fontWeight: isHovered ? 700 : undefined
                        }}
                      >
                        S{index + 1}
                      </text>
                      {pSlotW >= 54 && (
                        <text
                          x={x + pBarW / 2}
                          y={pChartH - 7}
                          textAnchor="middle"
                          style={{
                            fill: 'var(--text-muted)',
                            fontSize: 9.5
                          }}
                        >
                          {shortLabel}
                        </text>
                      )}
                    </g>
                  );
                })}

                {/* Overlaid Dialogue-% line */}
                {dialoguePoints.length >= 2 && (
                  <polyline
                    points={polylinePoints}
                    fill="none"
                    stroke="var(--accent-teal)"
                    strokeWidth={1.75}
                    strokeDasharray="3 3"
                    pointerEvents="none"
                    opacity={0.78}
                  />
                )}

                {/* Overlaid Dialogue-% dots & labels */}
                {dialoguePoints.map(({ scene, cx, cy }) => {
                  const isHovered = hoveredScene?.sceneId === scene.sceneId;
                  return (
                    <g key={`dlg-${scene.sceneId}`} pointerEvents="none">
                      <circle
                        cx={cx}
                        cy={cy}
                        r={isHovered ? 6 : 4.2}
                        fill="var(--bg-elevated)"
                        stroke="var(--accent-teal)"
                        strokeWidth={isHovered ? 2.5 : 2}
                      />
                      {(showAllDialogueLabels || isHovered) && (
                        <text
                          x={cx}
                          y={Math.max(pPadTop - 6, cy - 9)}
                          textAnchor="middle"
                          style={{
                            fill: 'var(--accent-teal)',
                            fontSize: isHovered ? 11 : 9.5,
                            fontWeight: 700,
                            fontVariantNumeric: 'tabular-nums'
                          }}
                        >
                          {scene.dialoguePercent}%
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>

              {hoveredScene && (
                <div className="stats-chart-tooltip" role="status" style={{ minWidth: 210 }}>
                  <strong style={{ color: 'var(--text-primary)' }}>{hoveredScene.title}</strong>
                  <span style={{ color: 'var(--text-muted)', fontSize: 11.5 }}>
                    {hoveredScene.chapterTitle}
                  </span>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      marginTop: 4,
                      fontSize: 12
                    }}
                  >
                    <span
                      className="status-dot"
                      style={{ background: hoveredScene.povColor }}
                    />
                    <span>{hoveredScene.povName}</span>
                  </div>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'auto auto',
                      gap: '2px 12px',
                      marginTop: 4,
                      fontSize: 11.5,
                      fontVariantNumeric: 'tabular-nums'
                    }}
                  >
                    <span style={{ color: 'var(--text-muted)' }}>Wörter:</span>
                    <strong style={{ textAlign: 'right' }}>
                      {hoveredScene.wordCount.toLocaleString('de-DE')}
                    </strong>
                    <span style={{ color: 'var(--text-muted)' }}>Dialog-Anteil:</span>
                    <strong style={{ textAlign: 'right', color: 'var(--accent-teal)' }}>
                      {hoveredScene.dialoguePercent} %
                    </strong>
                    <span style={{ color: 'var(--text-muted)' }}>⌀ Satzlänge:</span>
                    <strong style={{ textAlign: 'right' }}>
                      {hoveredScene.avgSentenceLength.toLocaleString('de-DE')} W.
                    </strong>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </section>

      {/* Card 2: Perspektiv-Verteilung (POV-Balance) */}
      <section className="card-box">
        <div className="stats-section-head">
          <div>
            <h2 className="stats-section-title">
              <PieChart size={16} />
              Perspektiv-Verteilung (POV-Balance)
            </h2>
            <p className="stats-section-desc">
              Anteil jeder Erzählperspektive am Gesamtumfang (Klick öffnet die Figur in der Datenbank).
            </p>
          </div>
        </div>

        {povBalance.length === 0 ? (
          <p className="stats-empty">Noch keine Szenen zur Auswertung vorhanden.</p>
        ) : (
          <>
            {/* Compact stacked proportion bar */}
            <div className="stats-status-bar" role="img" aria-label="Anteil der Erzählperspektiven">
              {povBalance.map((entry) => {
                if (entry.percent <= 0) return null;
                return (
                  <div
                    key={entry.entityId ?? '__unassigned__'}
                    className="stats-status-seg"
                    style={{
                      width: `${entry.percent}%`,
                      background: entry.color
                    }}
                    title={`${entry.name}: ${entry.percent.toLocaleString('de-DE')} % (${entry.wordCount.toLocaleString('de-DE')} Wörter)`}
                  />
                );
              })}
            </div>

            <div className="stats-entity-list">
              {povBalance.map((entry) => {
                const isCharacter = entry.entityId !== null;
                const inner = (
                  <>
                    <div className="stats-entity-top">
                      <span className="stats-entity-name-wrap">
                        <span
                          className="status-dot"
                          style={{ background: entry.color }}
                        />
                        <span className="stats-entity-name">{entry.name}</span>
                        {!isCharacter && (
                          <span className="stats-entity-type">nicht zugewiesen</span>
                        )}
                      </span>
                      <span className="stats-entity-count">
                        <strong>{entry.percent.toLocaleString('de-DE')} %</strong> ·{' '}
                        {entry.wordCount.toLocaleString('de-DE')} W. · {entry.sceneCount}{' '}
                        {entry.sceneCount === 1 ? 'Szene' : 'Szenen'}
                      </span>
                    </div>
                    <div className="stats-bar-row-track thin">
                      <div
                        className="stats-bar-row-fill"
                        style={{
                          width: `${Math.max(entry.wordCount > 0 ? 2 : 0, entry.percent)}%`,
                          background: entry.color
                        }}
                      />
                    </div>
                  </>
                );

                if (isCharacter) {
                  return (
                    <button
                      key={entry.entityId}
                      type="button"
                      className="stats-entity-row"
                      onClick={() => onOpenEntity(entry.entityId!)}
                    >
                      {inner}
                    </button>
                  );
                }

                return (
                  <div
                    key="__unassigned__"
                    className="stats-entity-row"
                    style={{ cursor: 'default' }}
                  >
                    {inner}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
