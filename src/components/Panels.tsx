"use client";

import { useState } from "react";
import config from "../../zero-to-one.config";
import { MODE_INFO, grade, statLevel, xpAtLevel, type GameState } from "@/lib/game";
import { addDays, diffDays, short, weekStart, weekday } from "@/lib/dates";
import { fmtAmount, type GoalView } from "@/lib/goals";
import { insights, modeLine } from "@/lib/insights";
import { pathAt, weightSeries, weightTrend } from "@/lib/weight";
import type { DayLog } from "@/lib/types";

export function PanelHead({ title, right }: { title: string; right?: string }) {
  return (
    <div className="panel-head">
      <h2>{title}</h2>
      {right && <span className="label">{right}</span>}
    </div>
  );
}

/* ───────── player ───────── */

export function PlayerCard({ game, goals, todayKey }: { game: GameState; goals: GoalView[]; todayKey: string }) {
  const { level, rank, totalXp } = game;
  const pct = (level.into / level.need) * 100;
  const next = rank.next;
  // "+N XP" by the bar whenever total XP goes up (not on first load).
  const [seenXp, setSeenXp] = useState(totalXp);
  const [gain, setGain] = useState<{ n: number; id: number } | null>(null);
  if (totalXp !== seenXp) {
    if (totalXp > seenXp) setGain({ n: totalXp - seenXp, id: totalXp });
    setSeenXp(totalXp);
  }
  const tierStart = xpAtLevel(rank.from);
  const tierPct = next ? Math.min(1, (totalXp - tierStart) / (xpAtLevel(next.from) - tierStart)) : 1;
  // The open goal with the nearest deadline.
  const nextGoal = goals.filter((g) => g.progress < 1 && g.by).sort((a, b) => a.by!.localeCompare(b.by!))[0];

  return (
    <section className="panel player">
      <div className="player-row">
        <div>
          <div className="label">Level</div>
          <div className="level-num">{level.level}</div>
        </div>
        <div className="rank-block">
          <div className="label">Rank</div>
          <div className="rank">{rank.rank}</div>
        </div>
      </div>
      <div className="bar level-bar">
        <div className="bar-fill" style={{ width: `${pct}%` }} />
        {gain && (
          <span key={gain.id} className="xp-gain mono" style={{ left: `${pct}%` }}>
            +{gain.n} XP
          </span>
        )}
      </div>
      <div className="xp-meta label">
        <span>
          {level.into.toLocaleString()} / {level.need.toLocaleString()} XP to level {level.level + 1}
        </span>
        <span>{totalXp.toLocaleString()} total</span>
      </div>
      <div className="player-foot">
        <div title={next ? `${Math.round(tierPct * 100)}% of the way from ${rank.rank} to ${next.rank}` : ""}>
          <div className="label">Next rank</div>
          <div className="foot-value">
            {next ? (
              <>
                <strong>{next.rank}</strong> in {next.from - level.level} level{next.from - level.level === 1 ? "" : "s"}
              </>
            ) : (
              "Top rank"
            )}
          </div>
        </div>
        {nextGoal && (
          <div>
            <div className="label">Next deadline · {diffDays(todayKey, nextGoal.by!)}d</div>
            <div className="foot-value">
              <strong>{nextGoal.name}</strong> · {fmtAmount(Math.abs(nextGoal.target - nextGoal.current), nextGoal.unit, config.currency)} to go
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

export function ModeCard({ game, todayKey }: { game: GameState; todayKey: string }) {
  const mode = game.today.mode;
  const pattern = insights(game, todayKey)[0];
  const boosted = game.today.quests.filter((q) => q.priority || q.bonus);
  const rate = game.rate7 === null ? null : Math.round(game.rate7 * 100);
  return (
    <section className={`panel mode mode-${mode}`}>
      <div className="mode-top">
        <div className="label">Mode</div>
        <div className="label">{rate === null ? "" : `Last 7 days ${rate}%`}</div>
      </div>
      <div className="mode-name">{MODE_INFO[mode].label}</div>
      <p className="mode-copy">{modeLine(game, todayKey)}</p>
      <div className="mode-foot">
        {boosted.length > 0 && (
          <div className="mode-line">
            <span className="label">1.5× today</span>
            <span>
              {boosted.map((q, i) => (
                <span key={q.def.id} title={q.priority ? "Missed yesterday" : "Today's random pick"}>
                  {i > 0 && " · "}
                  <strong>{q.def.name}</strong>
                </span>
              ))}
            </span>
          </div>
        )}
        {game.targetNote && (
          <div className="mode-line">
            <span className="label">Targets</span>
            <span>{game.targetNote}</span>
          </div>
        )}
        {pattern && (
          <div className="mode-line">
            <span className="label">Pattern</span>
            <span>{pattern}</span>
          </div>
        )}
      </div>
    </section>
  );
}

/* ───────── this week ───────── */

export function ThisWeek({ game, todayKey }: { game: GameState; todayKey: string }) {
  const ws = weekStart(todayKey);
  const dates = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  const byDate = new Map(game.days.map((d) => [d.date, d]));
  const habits = game.today.quests.filter((q) => !q.def.bonus);
  const xp = dates.reduce((a, k) => a + (byDate.get(k)?.xp ?? 0), 0);

  const cell = (id: string, k: string) => {
    if (k > todayKey) return "future";
    const q = byDate.get(k)?.quests.find((x) => x.def.id === id);
    if (!q || q.progress === null) return k === todayKey ? "open" : "off";
    if (q.progress >= 1) return "done";
    if (q.progress > 0) return "part";
    return k === todayKey ? "open" : "miss";
  };

  return (
    <section className="panel week">
      <PanelHead title="This week" right={`${xp.toLocaleString()} XP`} />
      <div className="wk">
        <span />
        {dates.map((k) => (
          <span key={k} className={`wk-day label ${k === todayKey ? "today" : ""}`}>
            {"MTWTFSS"[weekday(k)]}
          </span>
        ))}
        <span />
        {habits.map((q) => {
          const states = dates.map((k) => cell(q.def.id, k));
          const n = states.filter((st) => st === "done").length;
          return (
            <div key={q.def.id} className="wk-row">
              <span className="wk-name">{q.def.name}</span>
              {states.map((st, i) => (
                <span key={dates[i]} className={`wk-cell ${st} ${dates[i] === todayKey ? "today" : ""}`} />
              ))}
              <span className={`wk-n mono ${n >= 7 ? "hit" : ""}`}>{n}/7</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function Countdowns({ todayKey }: { todayKey: string }) {
  return (
    <section className="panel countdowns">
      <PanelHead title="Countdowns" />
      <div className="counts">
        {(config.countdowns ?? []).map((c) => {
          const d = diffDays(todayKey, c.date);
          return (
            <div key={c.label} className="count">
              <div className="label">{c.label}</div>
              <div className="mono big">{d >= 0 ? `${d}d` : `+${-d}d`}</div>
              {c.note && <div className="label dim">{c.note}</div>}
            </div>
          );
        })}
      </div>
    </section>
  );
}

/* ───────── weight ───────── */

export function WeightPanel({ days, todayKey }: { days: Record<string, DayLog>; todayKey: string }) {
  const goal = config.weight!;
  const unit = goal.unit;
  const series = weightSeries(days).filter((p) => p.date <= todayKey);
  const trend = weightTrend(series);
  if (series.length < 2) {
    return (
      <section className="panel">
        <PanelHead title="Weight" />
        <p className="label">Log a couple of weigh-ins to see the trend.</p>
      </section>
    );
  }
  const W = 320, H = 160, L = 30, R = 6, T = 6, B = 20;
  const first = series[0].date;
  const lastPt = series[series.length - 1];
  const end = lastPt.date > todayKey ? lastPt.date : todayKey;
  const span = Math.max(1, diffDays(first, end));
  const pathFrom = goal.from < first ? first : goal.from;
  const showPath = pathFrom < end;
  const ws = [...series.flatMap((p) => [p.w, p.avg]), ...(showPath ? [pathAt(goal, pathFrom), pathAt(goal, end)] : [])];
  const lo = Math.floor(Math.min(...ws) - 0.3);
  const hi = Math.ceil(Math.max(...ws) + 0.3);
  const x = (d: string) => L + (diffDays(first, d) / span) * (W - L - R);
  const y = (w: number) => T + ((hi - w) / (hi - lo)) * (H - T - B);
  const line = series.map((p, i) => `${i ? "L" : "M"}${x(p.date).toFixed(1)},${y(p.avg).toFixed(1)}`).join(" ");
  const ticks = [lo, (lo + hi) / 2, hi];
  const mid = addDays(first, Math.round(span / 2));

  return (
    <section className="panel">
      <PanelHead title="Weight" right={`${lastPt.avg.toFixed(1)} ${unit}, 7-day avg`} />
      <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label={`Weight trend in ${unit}`}>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className="grid-line" />
            <text x={L - 5} y={y(v) + 3} className="axis" textAnchor="end">
              {Number.isInteger(v) ? v : v.toFixed(1)}
            </text>
          </g>
        ))}
        {[first, mid, end].map((d, i) => (
          <text key={d} x={x(d)} y={H - 5} className="axis" textAnchor={i === 0 ? "start" : i === 2 ? "end" : "middle"}>
            {short(d)}
          </text>
        ))}
        {showPath && <line x1={x(pathFrom)} x2={x(end)} y1={y(pathAt(goal, pathFrom))} y2={y(pathAt(goal, end))} className="goal-line" />}
        {series.map((p) => (
          <circle key={p.date} cx={x(p.date)} cy={y(p.w)} r={2} className="pt" />
        ))}
        <path d={line} className="avg-line" />
      </svg>
      <div className="chart-legend label">
        <span><i className="lg-dot" /> Weigh-in</span>
        <span><i className="lg-line" /> 7-day average</span>
        <span><i className="lg-dash" /> Goal path</span>
        <span className="dim">{unit}</span>
      </div>
      <div className="kv">
        <div>
          <span className="label">Trend</span>
          <span className="mono">{trend === null ? "–" : `${trend > 0 ? "+" : ""}${trend.toFixed(2)} ${unit}/wk`}</span>
        </div>
        <div>
          <span className="label">Lowest</span>
          <span className="mono">
            {Math.min(...series.map((p) => p.w)).toFixed(1)} {unit}
          </span>
        </div>
        <div>
          <span className="label">Since {short(first)}</span>
          <span className="mono">
            {(lastPt.avg - series[0].avg > 0 ? "+" : "") + (lastPt.avg - series[0].avg).toFixed(1)} {unit}
          </span>
        </div>
      </div>
    </section>
  );
}

/* ───────── stats & report card ───────── */

export function StatsPanel({ game }: { game: GameState }) {
  const entries = Object.entries(game.stats).filter(([k]) => k in config.stats);
  const maxLvl = Math.max(...entries.map(([, v]) => statLevel(v)), 5);
  return (
    <section className="panel">
      <PanelHead title="Stats" />
      <div className="stats">
        {entries.map(([k, v]) => {
          const lvl = statLevel(v);
          return (
            <div key={k} className="stat-row">
              <span className="stat-name label">{config.stats[k]}</span>
              <div className="bar thin">
                <div className="bar-fill" style={{ width: `${(lvl / maxLvl) * 100}%` }} />
              </div>
              <span className="mono">{lvl}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function ReportCard({ game, todayKey }: { game: GameState; todayKey: string }) {
  const thisWeek = weekStart(todayKey);
  const weeks = game.weeks.slice(-4).reverse();
  const areas = Object.keys(weeks[0]?.areas ?? {});
  return (
    <section className="panel">
      <PanelHead title="Report card" />
      {weeks.length === 0 ? (
        <p className="label dim">Your first grades show up after day 1.</p>
      ) : (
        <table className="report">
          <thead>
            <tr>
              <th className="label">Week</th>
              {areas.map((a) => (
                <th key={a} className="label">
                  {config.stats[a]}
                </th>
              ))}
              <th className="label">All</th>
            </tr>
          </thead>
          <tbody>
            {weeks.map((w) => (
              <tr key={w.start}>
                <td className="label">{w.start === thisWeek ? "This" : short(w.start)}</td>
                {areas.map((a) => (
                  <td key={a} className={`g g-${grade(w.areas[a] ?? null)}`}>
                    {grade(w.areas[a] ?? null)}
                  </td>
                ))}
                <td className={`g g-${grade(w.overall)} strong`}>{grade(w.overall)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

export function ActivityHeatmap({ game, todayKey }: { game: GameState; todayKey: string }) {
  const byDate = new Map(game.days.map((d) => [d.date, d]));
  const start = addDays(weekStart(todayKey), -7 * 5);
  const cells = Array.from({ length: 42 }, (_, i) => addDays(start, i)).map((date) => {
    const d = byDate.get(date);
    const v = d && date < todayKey ? d.coreRate : null;
    const cls = date >= todayKey ? "future" : v === null ? "none" : v >= 0.85 ? "l4" : v >= 0.6 ? "l3" : v >= 0.35 ? "l2" : v > 0 ? "l1" : "l0";
    return { date, cls, title: `${date}: ${v === null ? "no data" : Math.round(v * 100) + "%"}${d ? ` · ${d.xp} XP` : ""}` };
  });
  const strong = game.days.filter((d) => d.date < todayKey && (d.coreRate ?? 0) >= 0.6).length;
  return (
    <section className="panel">
      <PanelHead title="Completion" right={`${strong} strong days`} />
      <div className="heat-range label dim">
        {short(cells[0].date)} – {short(cells[cells.length - 1].date)}
      </div>
      <div className="heat-days label">
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
          <span key={i}>{d}</span>
        ))}
      </div>
      <div className="heat">
        {cells.map((c) => (
          <span key={c.date} className={`cell ${c.cls}`} title={c.title}>
            <i>{Number(c.date.slice(8))}</i>
          </span>
        ))}
      </div>
      <div className="legend label">
        <span>Less</span>
        {["l0", "l1", "l2", "l3", "l4"].map((l) => (
          <span key={l} className={`cell ${l}`} />
        ))}
        <span>More</span>
      </div>
    </section>
  );
}
