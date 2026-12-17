import type { Config, Goal, GoalStep } from "./config";
import type { ManualState } from "./types";
import { diffDays, fromKey, short } from "./dates";

export type GoalView = Goal & {
  progress: number; // 0..1
  expected: number | null; // 0..1, where you should be by today
  status: "Done" | "On track" | "Behind" | "Open" | "Not started";
  statusText: string;
};

export type Step = { goal: string; step: GoalStep; index: number; total: number; overdue: boolean; key: string };

export const stepKey = (goal: string, i: number) => `${goal}#${i + 1}`;

export function fmtAmount(n: number, unit: string, currency = "$") {
  if (unit === currency || unit === "$") return `${unit}${Math.round(n).toLocaleString()}`;
  const num = Number.isInteger(n) ? n.toLocaleString() : n.toLocaleString(undefined, { maximumFractionDigits: 1 });
  const u = n === 1 && unit.endsWith("s") ? unit.slice(0, -1) : unit;
  return `${num}${u ? ` ${u}` : ""}`;
}

/** Goals with your in-app updates applied, plus progress and whether you're on pace. */
export function goalViews(config: Config, manual: ManualState, todayKey: string, sheetCurrent: Record<string, number> = {}): GoalView[] {
  return (config.goals ?? []).map((g) => {
    const current = manual.goalCurrent?.[g.name] ?? sheetCurrent[g.name] ?? g.current;
    const span = g.target - g.start;
    const progress = span === 0 ? 1 : Math.max(0, Math.min(1, (current - g.start) / span));
    let expected: number | null = null;
    if (g.from && g.by) {
      const total = Math.max(1, diffDays(g.from, g.by));
      expected = Math.max(0, Math.min(1, diffDays(g.from, todayKey) / total));
    }
    let status: GoalView["status"];
    if (progress >= 1) status = "Done";
    else if (g.from && g.from > todayKey) status = "Not started";
    else if (expected === null) status = "Open";
    else status = progress + 0.03 >= expected ? "On track" : "Behind";
    const statusText = status === "Not started" ? `Starts ${short(g.from!)}` : status;
    return { ...g, current, progress, expected, status, statusText };
  });
}

/** The first unfinished step of each goal. */
export function currentSteps(goals: GoalView[], manual: ManualState, todayKey: string): Map<string, Step> {
  const out = new Map<string, Step>();
  for (const g of goals) {
    const steps = g.steps ?? [];
    const isDone = (i: number) => manual.stepDone?.[stepKey(g.name, i)] ?? !!steps[i].done;
    const i = steps.findIndex((_, j) => !isDone(j));
    if (i < 0) continue;
    const s = steps[i];
    out.set(g.name, { goal: g.name, step: s, index: i + 1, total: steps.length, overdue: !!s.due && s.due < todayKey, key: stepKey(g.name, i) });
  }
  return out;
}

export function stepIsDone(g: Goal, i: number, manual: ManualState) {
  return manual.stepDone?.[stepKey(g.name, i)] ?? !!g.steps?.[i].done;
}

export type Plan = { state: "done" | "not-started" | "no-deadline" | "weekly" | "slow"; text: string; need: number; done: number };

/**
 * What to do about a goal this week: whatever's left divided by the weeks left.
 * It rises when you fall behind and drops when you get ahead.
 */
export function planGoal(g: GoalView, todayKey: string, weekStartValue: number | undefined, currency: string): Plan {
  const base = { need: 0, done: 0 };
  if (g.progress >= 1) return { ...base, state: "done", text: "Done" };
  if (g.from && g.from > todayKey) return { ...base, state: "not-started", text: `Starts ${short(g.from)}` };
  if (!g.by) return { ...base, state: "no-deadline", text: "Add a deadline to get a weekly pace" };
  const remaining = g.target - g.current;
  const weeksLeft = Math.max(1, diffDays(todayKey, g.by) / 7);
  const perWeek = Math.abs(remaining) / weeksLeft;
  const money = g.unit === currency || g.unit === "$";
  // Less than one a week: say how often instead of "+0.3 books".
  if (!money && perWeek < 1) {
    const every = Math.max(1, Math.round(1 / Math.max(perWeek, 0.01)));
    const one = g.unit.endsWith("s") ? g.unit.slice(0, -1) : g.unit;
    return { ...base, state: "slow", text: every === 1 ? `1 ${one} a week` : `1 ${one} every ${every} weeks` };
  }
  const need = money ? Math.ceil(perWeek / 10) * 10 : Math.ceil(perWeek);
  const moved = weekStartValue === undefined ? 0 : (g.current - weekStartValue) * Math.sign(remaining || 1);
  const sign = remaining < 0 ? "−" : "+";
  return { ...base, state: "weekly", need, done: Math.max(0, moved), text: `${sign}${fmtAmount(need, g.unit, currency)} this week` };
}

export type WeeklyRow =
  | { kind: "step"; key: string; goal: GoalView; task: string; step: Step }
  | { kind: "pace"; key: string; goal: GoalView; task: string; plan: Plan };

/** Every goal's job for this week: the current step's weekly task, or the pace to the deadline. */
export function weeklyRows(goals: GoalView[], steps: Map<string, Step>, todayKey: string, snap: Record<string, number> | undefined, currency: string): WeeklyRow[] {
  return goals
    .filter((g) => g.progress < 1 && !(g.from && g.from > todayKey))
    .flatMap((g): WeeklyRow[] => {
      const st = steps.get(g.name);
      if (st?.step.weekly) return [{ kind: "step", key: st.key, goal: g, task: st.step.weekly, step: st }];
      const plan = planGoal(g, todayKey, snap?.[g.name], currency);
      return plan.state === "weekly" ? [{ kind: "pace", key: `${g.name}#pace`, goal: g, task: plan.text.replace(" this week", ""), plan }] : [];
    });
}

/**
 * Today's focus: up to two of this week's goal tasks. Ones ticked today stay visible,
 * the rest rotate each day so the whole week's list gets covered.
 */
export function todaysFocus(rows: WeeklyRow[], ticks: Record<string, string | false>, todayKey: string, n = 2): WeeklyRow[] {
  const tickable = rows.filter((r) => r.kind === "step");
  const doneToday = tickable.filter((r) => ticks[r.key] === todayKey);
  const open = tickable.filter((r) => !ticks[r.key]);
  if (!open.length) return doneToday;
  const day = Math.floor(fromKey(todayKey).getTime() / 86_400_000);
  const start = ((day % open.length) + open.length) % open.length;
  const rotated = [...open.slice(start), ...open.slice(0, start)];
  return [...doneToday, ...rotated].slice(0, Math.max(n, doneToday.length));
}
