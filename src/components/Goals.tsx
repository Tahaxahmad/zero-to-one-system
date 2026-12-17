"use client";

import { useState } from "react";
import config from "../../zero-to-one.config";
import { WEEKLY_TASK_XP } from "@/lib/game";
import { diffDays, short, weekStart } from "@/lib/dates";
import { fmtAmount, planGoal, stepIsDone, stepKey, type GoalView, type Step, type WeeklyRow } from "@/lib/goals";
import { checkpoints, pathAt, requiredRate, waistPathAt, weightSeries, weightTrend } from "@/lib/weight";
import type { DayLog, ManualState } from "@/lib/types";
import type { Update } from "./Dashboard";
import { Xp } from "./Xp";

function Metric({ label, value, sub, accent }: { label: string; value: string; sub?: string; accent?: boolean }) {
  return (
    <div className="metric">
      <div className="label">{label}</div>
      <div className={`mono ${accent ? "warn" : ""}`}>{value}</div>
      {sub && <div className="label dim sub">{sub}</div>}
    </div>
  );
}

/* ───────── weight goal ───────── */

export function WeightGoalPanel({ days, todayKey, setDay }: { days: Record<string, DayLog>; todayKey: string; setDay: (fn: (d: DayLog) => DayLog) => void }) {
  const goal = config.weight!;
  const u = goal.unit;
  const [waistInput, setWaistInput] = useState("");
  const [waistError, setWaistError] = useState("");

  const series = weightSeries(days).filter((p) => p.date <= todayKey);
  const latest = series[series.length - 1];
  const trend = weightTrend(series);
  const daysLeft = diffDays(todayKey, goal.by);
  const totalWeeks = Math.ceil(diffDays(goal.from, goal.by) / 7);
  const week = Math.min(totalWeeks, Math.max(1, Math.floor(diffDays(goal.from, todayKey) / 7) + 1));
  const rate = requiredRate(goal);
  const losing = goal.goal < goal.start;
  const dir = losing ? 1 : -1; // positive gap = behind, either way

  const now = latest?.avg ?? goal.start;
  const onPath = pathAt(goal, latest?.date ?? todayKey);
  const gap = (now - onPath) * dir;
  const status = gap <= 0.15 ? (gap < -0.3 ? "Ahead" : "On track") : `Behind ${gap.toFixed(1)} ${u}`;
  const projected = trend === null || !latest ? null : now + trend * (diffDays(latest.date, goal.by) / 7);

  const waists = Object.entries(days)
    .filter(([d, x]) => typeof x.waist === "number" && d <= todayKey)
    .sort(([a], [b]) => a.localeCompare(b));
  const lastWaist = waists[waists.length - 1];
  const avgAt = (date: string) => {
    const pts = series.filter((p) => p.date <= date && diffDays(p.date, date) < 7);
    return pts.length ? pts.reduce((a, p) => a + p.w, 0) / pts.length : null;
  };

  function logWaist() {
    const n = Number(waistInput.replace(",", "."));
    if (!waistInput.trim() || !Number.isFinite(n) || n < 15 || n > 200) {
      setWaistError(`Just the number, in ${goal.waist?.unit}`);
      return;
    }
    setDay((d) => ({ ...d, waist: Math.round(n * 10) / 10 }));
    setWaistInput("");
    setWaistError("");
  }

  return (
    <section className="panel abs">
      <div className="panel-head">
        <h2>
          Body <span className="dim">·</span> {goal.goal} {u} by {short(goal.by)}
        </h2>
        <span className="label">
          Week {week} of {totalWeeks} · {Math.max(0, daysLeft)} days left
        </span>
      </div>

      <div className="abs-grid">
        <div className="abs-metrics">
          <Metric label="Now (7-day avg)" value={`${now.toFixed(1)} ${u}`} />
          <Metric label="Should be" value={`${onPath.toFixed(1)} ${u}`} />
          <Metric label="Status" value={status} accent={gap > 0.15} />
          <Metric label={`${short(goal.by)} at this pace`} value={projected === null ? "–" : `${projected.toFixed(1)} ${u}`} accent={projected !== null && (projected - goal.goal) * dir > 0.5} />
          {goal.waist ? (
            <Metric
              label="Waist"
              value={lastWaist ? `${lastWaist[1].waist} ${goal.waist.unit}` : "–"}
              sub={`path ${waistPathAt(goal, lastWaist?.[0] ?? todayKey)!.toFixed(1)} · goal ${goal.waist.goal}`}
            />
          ) : (
            <Metric label="Start" value={`${goal.start} ${u}`} />
          )}
          <Metric label="Needed" value={`${rate > 0 ? "+" : "−"}${Math.abs(rate).toFixed(2)} ${u}/wk`} />
        </div>

        {goal.waist && (
          <div className="abs-today">
            <div className="label">Sunday waist check</div>
            <div className="waist-log">
              <input
                className="input"
                inputMode="decimal"
                placeholder={`Waist today, ${goal.waist.unit}`}
                value={waistInput}
                onChange={(e) => {
                  setWaistInput(e.target.value);
                  setWaistError("");
                }}
                onKeyDown={(e) => e.key === "Enter" && logWaist()}
              />
              <button className="btn" onClick={logWaist}>
                Log waist
              </button>
            </div>
            {waistError && <p className="label warn">{waistError}</p>}
          </div>
        )}
      </div>

      <div className="checkpoints">
        {checkpoints(goal).map((c) => {
          const past = c.date < todayKey;
          const actual = past ? avgAt(c.date) : null;
          const hit = actual !== null && (actual - c.target) * dir <= 0.15;
          const current = !past && diffDays(todayKey, c.date) < 7;
          const toGo = (now - c.target) * dir;
          return (
            <div key={c.date} className={`cp ${current ? "current" : ""} ${past ? (hit ? "hit" : "miss") : ""}`}>
              <span className="label">{short(c.date)}</span>
              <span className="mono">{c.target.toFixed(1)}</span>
              {current ? (
                <>
                  <span className="label">now {now.toFixed(1)}</span>
                  <span className={`label ${toGo > 0.15 ? "warn" : ""}`}>{toGo > 0.15 ? `${toGo.toFixed(1)} ${u} to go` : "on pace ✓"}</span>
                </>
              ) : (
                <span className="label dim">{actual !== null ? `${actual.toFixed(1)} ${hit ? "✓" : "✗"}` : c.waist !== null ? c.waist.toFixed(1) : ""}</span>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

/* ───────── this week's goal tasks ───────── */

export function GoalQuests({ rows, ticks, onToggle }: { rows: WeeklyRow[]; ticks: Record<string, string | false>; onToggle: (key: string) => void }) {
  const done = rows.filter((r) => ticks[r.key]).length;
  return (
    <section className="panel goal-quests">
      <div className="panel-head">
        <h2>This week&apos;s goal quests</h2>
        <span className="label">
          {done} of {rows.length} done
        </span>
      </div>
      {rows.length === 0 ? (
        <p className="label dim">Give a goal a deadline or a step with a weekly task, and it shows up here.</p>
      ) : (
        <div className="gq-grid">
          {rows.map((r) => {
            const on = !!ticks[r.key];
            const note = r.kind === "step" ? r.goal.name : `${r.goal.name} · ${fmtAmount(r.plan.done, r.goal.unit, config.currency)} of ${fmtAmount(r.plan.need, r.goal.unit, config.currency)} so far`;
            const due = r.kind === "step" ? r.step.step.due : null;
            const late = r.kind === "step" && r.step.overdue;
            return (
              <div key={r.key} className={`row ${on ? "done" : ""}`}>
                {r.kind === "step" ? (
                  <button className={`check ${on ? "on" : ""}`} aria-label={`Mark ${r.task} done`} onClick={() => onToggle(r.key)}>
                    {on ? "✓" : ""}
                  </button>
                ) : (
                  <span className="check static" />
                )}
                <div className="row-main">
                  <div className="row-title">
                    {r.task}
                    {r.kind === "step" && <Xp value={WEEKLY_TASK_XP} earned={on} />}
                  </div>
                  <div className="row-sub">
                    {note}
                    {due && <span className={late ? "warn" : ""}> · {late ? "overdue" : "due"} {short(due)}</span>}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

/* ───────── all goals ───────── */

const CLS: Record<GoalView["status"], "done" | "behind" | "ok" | "idle"> = { Done: "done", Behind: "behind", "On track": "ok", Open: "idle", "Not started": "idle" };
const cls = (g: GoalView) => CLS[g.status];

export function GoalsBoard({
  goals,
  manual,
  steps,
  todayKey,
  snap,
  update,
}: {
  goals: GoalView[];
  manual: ManualState;
  steps: Map<string, Step>;
  todayKey: string;
  snap?: Record<string, number>;
  update: Update;
}) {
  const week = weekStart(todayKey);
  const order = { behind: 0, ok: 1, idle: 2, done: 3 };
  const sorted = [...goals].sort((a, b) => order[cls(a)] - order[cls(b)]);
  const behind = goals.filter((g) => g.status === "Behind").length;

  return (
    <section className="panel">
      <PanelHeadGoals behind={behind} />
      <div className="goals">
        {sorted.map((g) => {
          const c = cls(g);
          const st = steps.get(g.name);
          const list = g.steps ?? [];
          const plan = planGoal(g, todayKey, snap?.[g.name], config.currency);
          return (
            <div key={g.name} className={`goal ${c}`}>
              <div className="goal-top">
                <span className="goal-name">{g.name}</span>
                <span className={`goal-status ${c}`}>{g.statusText}</span>
              </div>
              <div className="bar goal-bar">
                <div className="bar-fill" style={{ width: `${g.progress * 100}%` }} />
                {g.expected !== null && g.expected > 0 && g.expected < 1 && <span className="goal-expected" style={{ left: `${g.expected * 100}%` }} title="Where you should be by today" />}
              </div>
              <div className="goal-meta label">
                <span>
                  {config.stats[g.stat] ?? g.stat}
                  {g.by && ` · by ${short(g.by)}`}
                </span>
                <CurrentInput g={g} onSave={(v) =>
                    update((m) => {
                      // Remember where it was at the start of the week, for the weekly pace.
                      const snapNow = { ...(m.goalSnap?.[week] ?? {}) };
                      if (snapNow[g.name] === undefined) snapNow[g.name] = g.current;
                      return { ...m, goalCurrent: { ...m.goalCurrent, [g.name]: v }, goalSnap: { [week]: snapNow } };
                    })
                  } />
              </div>
              {list.length > 0 ? (
                <div className="goal-steps">
                  <div className="pips">
                    {list.map((s, i) => (
                      <button
                        key={i}
                        className={stepIsDone(g, i, manual) ? "on" : st?.index === i + 1 ? (st.overdue ? "late" : "now") : ""}
                        title={`${s.name}. Tap to mark ${stepIsDone(g, i, manual) ? "not done" : "done"}`}
                        aria-label={s.name}
                        onClick={() => update((m) => ({ ...m, stepDone: { ...m.stepDone, [stepKey(g.name, i)]: !stepIsDone(g, i, manual) } }))}
                      />
                    ))}
                  </div>
                  <div className="goal-quest">
                    <span className="label">Step {st ? `${st.index}/${st.total}` : "done"}</span> {st ? st.step.name : "All steps done"}
                    {st?.step.due && (
                      <span className={`label ${st.overdue ? "warn" : "dim"}`}>
                        {" "}
                        · {st.overdue ? "overdue" : "by"} {short(st.step.due)}
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                plan.state !== "done" && (
                  <div className={`goal-quest ${plan.state === "no-deadline" ? "dim" : ""}`}>
                    <span className="label">Pace</span> {plan.text}
                  </div>
                )
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function PanelHeadGoals({ behind }: { behind: number }) {
  return (
    <div className="panel-head">
      <h2>All goals</h2>
      <span className="label">{behind ? `${behind} behind` : "nothing behind"}</span>
    </div>
  );
}

/** "1,350 → $5,000", where the first number is tappable to update. */
function CurrentInput({ g, onSave }: { g: GoalView; onSave: (v: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const v = Number(draft.replace(/,/g, ""));
    if (draft.trim() !== "" && Number.isFinite(v) && v !== g.current) onSave(v);
    setDraft(null);
  };
  return (
    <span className="mono goal-current">
      <input
        className="input num-input mono"
        inputMode="decimal"
        aria-label={`${g.name}: where you are now`}
        title="Tap to update"
        value={draft ?? String(g.current)}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      />{" "}
      → {fmtAmount(g.target, g.unit, config.currency)}
    </span>
  );
}
