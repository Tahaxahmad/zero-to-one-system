"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import config from "../../zero-to-one.config";
import { DAILY_TASK_XP, WEEKLY_TASK_XP, simulate, type GameState, type QuestResult } from "@/lib/game";
import { diffDays, fromKey, toKey, weekStart } from "@/lib/dates";
import { currentSteps, goalViews, todaysFocus, weeklyRows, type WeeklyRow } from "@/lib/goals";
import { withDemo } from "@/lib/demo";
import { pathAt } from "@/lib/weight";
import type { DayLog, ManualState, SheetPayload } from "@/lib/types";
import { Xp } from "./Xp";
import { Celebrate } from "./Celebrate";
import { ActivityHeatmap, Countdowns, ModeCard, PanelHead, PlayerCard, ReportCard, StatsPanel, ThisWeek, WeightPanel } from "./Panels";
import { GoalQuests, GoalsBoard, WeightGoalPanel } from "./Goals";

const STORAGE = "zero-to-one/v1";
const EMPTY: ManualState = { days: {} };

export type Update = (fn: (m: ManualState) => ManualState) => void;

export function Dashboard() {
  // This only renders in the browser (see DashboardClient), so localStorage is safe here.
  const [manual, setManual] = useState<ManualState>(() => {
    try {
      const raw = localStorage.getItem(STORAGE);
      return raw ? { ...EMPTY, ...JSON.parse(raw) } : EMPTY;
    } catch {
      return EMPTY;
    }
  });
  const [sheet, setSheet] = useState<SheetPayload | null>(null);
  const [todayKey, setTodayKey] = useState(() => toKey(new Date()));
  const [tab, setTab] = useState<Tab>("today");
  const [loading, setLoading] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const pending = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const failed = useRef(new Set<string>());
  const manualRef = useRef(manual);

  useEffect(() => {
    manualRef.current = manual;
  }, [manual]);

  const update: Update = useCallback((fn) => {
    setManual((m) => {
      const next = fn(m);
      localStorage.setItem(STORAGE, JSON.stringify(next));
      return next;
    });
  }, []);

  // Google Sheets, if it's set up: the sheet is the record, this browser is a cache.
  const load = useCallback(async () => {
    setTodayKey(toKey(new Date())); // rolls over at midnight
    const res = await fetch("/api/data", { cache: "no-store" }).catch(() => null);
    const json: SheetPayload | null = res?.ok ? await res.json() : null;
    if (!json) return;
    setSheet(json);
    if (json.source !== "sheets") return;
    const busy = new Set([...pending.current.keys(), ...failed.current]);
    update((m) => {
      const days = { ...m.days };
      for (const [d, row] of Object.entries(json.days)) if (!busy.has(d)) days[d] = row;
      return { ...m, days };
    });
  }, [update]);

  useEffect(() => {
    // State only changes after the fetch resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    const t = setInterval(load, 5 * 60_000);
    return () => clearInterval(t);
  }, [load]);

  const live = sheet?.source === "sheets";

  const saveDay = useCallback(async (d: string) => {
    try {
      const res = await fetch("/api/log", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ date: d, day: manualRef.current.days[d] ?? {} }),
      });
      const out = await res.json().catch(() => ({ ok: false }));
      if (!res.ok || !out.ok) throw new Error(out.error ?? res.statusText);
      failed.current.delete(d);
    } catch {
      failed.current.add(d);
    } finally {
      pending.current.delete(d);
      setSaveError(failed.current.size > 0);
    }
  }, []);

  const setDay = useCallback(
    (fn: (d: DayLog) => DayLog, date = todayKey) => {
      update((m) => ({ ...m, days: { ...m.days, [date]: fn(m.days[date] ?? {}) } }));
      if (!live) return;
      clearTimeout(pending.current.get(date));
      pending.current.set(date, setTimeout(() => saveDay(date), 700));
    },
    [todayKey, update, live, saveDay],
  );

  const refresh = () => {
    setLoading(true);
    for (const d of failed.current) saveDay(d);
    load().finally(() => setLoading(false));
  };

  const ws = weekStart(todayKey);
  const view = useMemo(() => withDemo(config, manual, todayKey), [manual, todayKey]);
  const goals = useMemo(() => goalViews(config, view, todayKey, sheet?.goalCurrent), [view, todayKey, sheet]);
  const game = useMemo(() => simulate(config, view.days, view, goals, todayKey), [view, goals, todayKey]);

  const steps = currentSteps(goals, view, todayKey);
  const weekTicks = view.weekTicks?.[ws] ?? {};
  const weekly = weeklyRows(goals, steps, todayKey, manual.goalSnap?.[ws], config.currency);
  const focus = todaysFocus(weekly, weekTicks, todayKey);
  const goalDaily = [...steps.values()].filter((s) => s.step.daily).map((s) => ({ key: s.key, goal: s.goal, text: s.step.daily! }));
  const toggleWeek = (key: string) =>
    update((m) => {
      const wk = { ...(m.weekTicks?.[ws] ?? {}) };
      wk[key] = weekTicks[key] ? false : todayKey;
      return { ...m, weekTicks: { ...(m.weekTicks ?? {}), [ws]: wk } };
    });

  const today = view.days[todayKey] ?? {};
  const core = game.today.quests.filter((q) => q.active);
  const cleared = core.length > 0 && core.every((q) => (q.progress ?? 0) >= 1);
  const dayN = diffDays(config.start, todayKey) + 1;
  const g = (t: Tab) => `group ${tab === t ? "active" : ""}`;

  return (
    <main className="shell">
      <Header todayKey={todayKey} dayN={dayN} live={live} error={sheet?.error} loading={loading} saveError={saveError} onRefresh={refresh} />
      <Celebrate level={game.level.level} rank={game.rank.rank} cleared={cleared} dayXp={game.today.xp} />

      <div className={g("today")}>
        {config.demo && (
          <p className="banner">
            Demo mode. The last few weeks are made up so you can see how it works. Set <code>demo: false</code> in{" "}
            <code>zero-to-one.config.ts</code> when you start for real.
          </p>
        )}
        {dayN < 1 && <p className="banner">Day 1 is in {1 - dayN} day{dayN === 0 ? "" : "s"}. Nothing counts until then.</p>}
        <div className="grid-top">
          <PlayerCard game={game} goals={goals} todayKey={todayKey} />
          <ModeCard game={game} todayKey={todayKey} />
        </div>
        <div className="grid-main">
          <section className={`panel today-panel ${cleared ? "cleared" : ""}`}>
            <PanelHead title={cleared ? "Day cleared" : "Today's quests"} right={`+${game.today.xp} XP`} />
            <div className="quests">
              {config.weight && <WeighIn day={today} should={pathAt(config.weight, todayKey)} unit={config.weight.unit} setDay={setDay} />}
              {game.today.quests.filter((q) => q.active).map((q) => (
                <QuestRow key={q.def.id} q={q} streak={game.streaks[q.def.id] ?? 0} setDay={setDay} />
              ))}
              <GoalFocus focus={focus} goalDaily={goalDaily} weekOpen={weekly.filter((r) => r.kind === "step" && !weekTicks[r.key]).length} weekTicks={weekTicks} onToggleWeek={toggleWeek} day={today} setDay={setDay} />
              {game.today.quests.some((q) => !q.active) && (
                <div className="quest-divider bonus">
                  <span className="divider-name">{game.today.mode === "comeback" ? "Paused today" : "Bonus"}</span>
                  <span className="divider-count">extra XP, no penalty</span>
                </div>
              )}
              {game.today.quests.filter((q) => !q.active).map((q) => (
                <QuestRow key={q.def.id} q={q} streak={game.streaks[q.def.id] ?? 0} setDay={setDay} />
              ))}
            </div>
          </section>
          <div className="stack">
            <ThisWeek game={game} todayKey={todayKey} />
            {config.weight && <WeightPanel days={view.days} todayKey={todayKey} />}
            {(config.countdowns?.length ?? 0) > 0 && <Countdowns todayKey={todayKey} />}
          </div>
        </div>
      </div>

      <div className={g("goals")}>
        <GroupTitle n="02" title="The long game" />
        {config.weight && <WeightGoalPanel days={view.days} todayKey={todayKey} setDay={setDay} />}
        {goals.length > 0 ? (
          <>
            <GoalQuests rows={weekly} ticks={weekTicks} onToggle={toggleWeek} />
            <GoalsBoard goals={goals} manual={view} steps={steps} todayKey={todayKey} snap={manual.goalSnap?.[ws]} update={update} />
          </>
        ) : (
          <section className="panel">
            <p className="label dim">Add goals in zero-to-one.config.ts and they show up here.</p>
          </section>
        )}
      </div>

      <div className={g("stats")}>
        <GroupTitle n="03" title="Track record" />
        <div className="grid-2">
          <StatsPanel game={game} />
          <ReportCard game={game} todayKey={todayKey} />
        </div>
        <ActivityHeatmap game={game} todayKey={todayKey} />
      </div>

      <nav className="tabbar" aria-label="Sections">
        <span className="tab-indicator" aria-hidden="true" style={{ transform: `translateX(calc(${TABS.findIndex((t) => t.id === tab)} * 100%))` }} />
        {TABS.map((t) => (
          <button
            key={t.id}
            className={tab === t.id ? "on" : ""}
            aria-current={tab === t.id ? "page" : undefined}
            onClick={() => {
              setTab(t.id);
              window.scrollTo({ top: 0 });
            }}
          >
            <TabIcon id={t.id} />
            <span>{t.label}</span>
          </button>
        ))}
      </nav>
    </main>
  );
}

type Tab = "today" | "goals" | "stats";
const TABS: { id: Tab; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "goals", label: "Goals" },
  { id: "stats", label: "Stats" },
];

function TabIcon({ id }: { id: Tab }) {
  const paths: Record<Tab, React.ReactNode> = {
    today: (<><circle cx="12" cy="12" r="9" /><path d="M8 12.5l2.6 2.6L16 9.5" /></>),
    goals: (<><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1.2" fill="currentColor" /></>),
    stats: (<><path d="M4 20h16" /><path d="M7 16v-5M12 16V6M17 16v-8" /></>),
  };
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" aria-hidden="true">
      {paths[id]}
    </svg>
  );
}

function GroupTitle({ n, title }: { n: string; title: string }) {
  return (
    <div className="group-title">
      <span className="mono dim">{n}</span>
      <h3>{title}</h3>
    </div>
  );
}

function Header({ todayKey, dayN, live, error, loading, saveError, onRefresh }: { todayKey: string; dayN: number; live: boolean; error?: string; loading: boolean; saveError: boolean; onRefresh: () => void }) {
  return (
    <header className="header">
      <div className="brand">
        <span className="mark">0→1</span>
        <span className="label">{config.name ? `${config.name}'s system` : "System"}</span>
      </div>
      <div className="header-right">
        <span className="label">
          {fromKey(todayKey).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}
          {dayN >= 1 && <> · Day {dayN}</>}
        </span>
        {saveError && (
          <span className="label warn" title="Something didn't reach the sheet. It's kept here; tap Sync to retry.">
            Not saved
          </span>
        )}
        <button
          className={`btn ghost sync ${live ? "live" : ""}`}
          onClick={onRefresh}
          disabled={loading}
          title={live ? "Live from your Google Sheet" : error ? `Sheet error: ${error}` : "Saved in this browser"}
        >
          <span className="sync-dot" />
          {loading ? "Syncing" : live ? "Sync" : "Local"}
        </button>
      </div>
    </header>
  );
}

/* ───────── today ───────── */

type SetDay = (fn: (d: DayLog) => DayLog, date?: string) => void;
const setQ = (id: string, v: number) => (d: DayLog) => ({ ...d, q: { ...d.q, [id]: v } });

function QuestRow({ q, streak, setDay }: { q: QuestResult; streak: number; setDay: SetDay }) {
  const p = q.progress ?? 0;
  const done = p >= 1;
  const { def } = q;
  let control: React.ReactNode;
  let sub = def.note ?? "";

  if (def.type === "check") {
    control = (
      <button className={`check ${done ? "on" : ""}`} aria-label={`Mark ${def.name} done`} onClick={() => setDay(setQ(def.id, done ? 0 : 1))}>
        {done ? "✓" : ""}
      </button>
    );
  } else {
    const n = q.count ?? 0;
    const step = def.step ?? 1;
    control = (
      <div className="stepper">
        <button className="btn ghost sm" onClick={() => setDay(setQ(def.id, Math.max(0, n - step)))} aria-label={`Less ${def.name}`}>
          −
        </button>
        <NumberInput value={n} label={`${def.name} today`} onCommit={(v) => setDay(setQ(def.id, v))} />
        <button className="btn ghost sm" onClick={() => setDay(setQ(def.id, n + step))} aria-label={`More ${def.name}`}>
          +
        </button>
      </div>
    );
    sub = `${sub ? `${sub} · ` : ""}${n} / ${q.target}${def.unit ? ` ${def.unit}` : ""}`;
  }

  return (
    <div className={`quest ${done ? "done" : ""} ${q.priority || q.bonus ? "boosted" : ""}`}>
      <div className="quest-main">
        <div className="quest-name">
          {def.name}
          <Xp value={done ? q.xpEarned : q.xpPossible} earned={done} boost={q.priority ? "missed yesterday" : q.bonus ? "random pick" : undefined} />
        </div>
        {(sub || streak > 1) && (
          <div className="quest-sub">
            {sub && <span>{sub}</span>}
            {streak > 1 && <span className="streak">{streak}-day streak</span>}
          </div>
        )}
        {p > 0 && p < 1 && (
          <div className="bar thin">
            <div className="bar-fill" style={{ width: `${p * 100}%` }} />
          </div>
        )}
      </div>
      <div className="quest-ctl">{control}</div>
    </div>
  );
}

function GoalFocus({
  focus,
  goalDaily,
  weekOpen,
  weekTicks,
  onToggleWeek,
  day,
  setDay,
}: {
  focus: WeeklyRow[];
  goalDaily: { key: string; goal: string; text: string }[];
  weekOpen: number;
  weekTicks: Record<string, string | false>;
  onToggleWeek: (key: string) => void;
  day: DayLog;
  setDay: SetDay;
}) {
  if (!focus.length && !goalDaily.length) return null;
  const ticks = day.steps ?? {};
  const row = (key: string, text: string, goal: string, xp: number, on: boolean, toggle: () => void) => (
    <div key={key} className={`quest ${on ? "done" : ""}`}>
      <div className="quest-main">
        <div className="quest-name">
          {text}
          <Xp value={xp} earned={on} />
        </div>
        <div className="quest-sub">
          <span>{goal}</span>
        </div>
      </div>
      <div className="quest-ctl">
        <button className={`check ${on ? "on" : ""}`} aria-label={`Mark ${text} done`} onClick={toggle}>
          {on ? "✓" : ""}
        </button>
      </div>
    </div>
  );
  return (
    <>
      <div className="quest-divider focus">
        <span className="divider-name">Goal focus</span>
        <span className="divider-count">{weekOpen} left this week</span>
      </div>
      {focus.map((f) => row(f.key, f.task, f.goal.name, WEEKLY_TASK_XP, !!weekTicks[f.key], () => onToggleWeek(f.key)))}
      {goalDaily.map((d) => row(`d:${d.key}`, d.text, d.goal, DAILY_TASK_XP, !!ticks[d.key], () => setDay((x) => ({ ...x, steps: { ...x.steps, [d.key]: !ticks[d.key] } }))))}
    </>
  );
}

/** A number you can type over: saves on Enter or when you tap away. */
function NumberInput({ value, label, onCommit }: { value: number; label: string; onCommit: (v: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const v = Math.round(Number(draft));
    if (draft.trim() !== "" && Number.isFinite(v) && v >= 0 && v < 100_000 && v !== value) onCommit(v);
    setDraft(null);
  };
  return (
    <input
      className="input num-input mono"
      inputMode="numeric"
      aria-label={label}
      value={draft ?? String(value)}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setDraft(e.target.value.replace(/[^0-9]/g, ""))}
      onBlur={commit}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
    />
  );
}

function WeighIn({ day, should, unit, setDay }: { day: DayLog; should: number; unit: string; setDay: SetDay }) {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState(false);
  const w = day.weight ?? null;
  const save = () => {
    const n = Number(draft.replace(",", "."));
    if (!draft.trim() || !Number.isFinite(n) || n < 20 || n > 600) {
      setError(!!draft.trim());
      return;
    }
    setDay((d) => ({ ...d, weight: Math.round(n * 100) / 100 }));
    setDraft("");
    setError(false);
  };
  const diff = w === null ? null : w - should;
  return (
    <div className={`quest weigh ${w !== null ? "done" : ""}`}>
      <div className="quest-main">
        <div className="quest-name">Weigh-in</div>
        <div className="quest-sub">
          {error ? (
            <span className="warn">Just the number, like 78.4</span>
          ) : w !== null ? (
            <span>
              {w.toFixed(1)} {unit}
              {diff !== null && ` · ${Math.abs(diff).toFixed(1)} ${diff > 0 ? "above" : "under"} today's path`}
            </span>
          ) : (
            <span>
              path says {should.toFixed(1)} {unit} today
            </span>
          )}
        </div>
      </div>
      <div className="quest-ctl weigh-ctl">
        <input
          className="input num-input wide mono"
          inputMode="decimal"
          aria-label={`Today's weight in ${unit}`}
          placeholder={w !== null ? w.toFixed(1) : unit}
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            setError(false);
          }}
          onKeyDown={(e) => e.key === "Enter" && save()}
        />
        <button className="btn ghost sm" onClick={save}>
          {w !== null ? "Update" : "Log"}
        </button>
      </div>
    </div>
  );
}

export type { GameState };
