import type { Config, Quest } from "./config";
import type { DayLog, ManualState } from "./types";
import type { GoalView } from "./goals";
import { addDays, weekStart, weekday } from "./dates";

/* ───────── modes ───────── */

export type Mode = "comeback" | "recover" | "steady" | "push";

export const MODE_INFO: Record<Mode, { label: string; mult: number }> = {
  comeback: { label: "Comeback", mult: 1.25 },
  recover: { label: "Recover", mult: 1 },
  steady: { label: "Steady", mult: 1 },
  push: { label: "Push", mult: 1 },
};

/** XP for a goal step's weekly task, a step's daily task, and finishing a goal. */
export const WEEKLY_TASK_XP = 100;
export const DAILY_TASK_XP = 30;
export const GOAL_XP = 500;

/* ───────── levels & ranks ───────── */

/** XP to go from level l to l+1. Early levels take about a day, level 40 about two weeks. */
export function xpForLevel(l: number): number {
  return Math.round(250 * Math.pow(1.07, l - 1));
}

export function levelFromXp(total: number) {
  let level = 1;
  let left = total;
  while (left >= xpForLevel(level)) {
    left -= xpForLevel(level);
    level++;
  }
  return { level, into: left, need: xpForLevel(level) };
}

export function xpAtLevel(level: number): number {
  let t = 0;
  for (let l = 1; l < level; l++) t += xpForLevel(l);
  return t;
}

/** E → D → C → B → A → S, each with three tiers (D, DD, DDD), then a star every 10 levels. */
export const RANKS: { rank: string; from: number }[] = (() => {
  const out: { rank: string; from: number }[] = [];
  ["E", "D", "C", "B", "A", "S"].forEach((letter, b) => {
    const base = b * 10;
    [b === 0 ? 1 : base, base + 4, base + 7].forEach((from, t) => out.push({ rank: letter.repeat(t + 1), from }));
  });
  for (let stars = 1; stars <= 5; stars++) out.push({ rank: `SSS ${"★".repeat(stars)}`, from: 50 + stars * 10 });
  return out;
})();

export function rankFor(level: number) {
  let i = 0;
  for (let j = 0; j < RANKS.length; j++) if (level >= RANKS[j].from) i = j;
  return { rank: RANKS[i].rank, from: RANKS[i].from, next: RANKS[i + 1] ?? null };
}

export function statLevel(xp: number): number {
  return Math.floor(Math.sqrt(xp / 30)) + 1;
}

export function grade(score: number | null): string {
  if (score === null) return "–";
  if (score >= 0.95) return "S";
  if (score >= 0.85) return "A";
  if (score >= 0.7) return "B";
  if (score >= 0.55) return "C";
  if (score >= 0.4) return "D";
  return "F";
}

/* ───────── simulation ───────── */

export type QuestResult = {
  def: Quest;
  progress: number | null; // null = doesn't count (before day 1)
  active: boolean; // part of today's required set
  priority: boolean; // missed yesterday → 1.5×
  bonus: boolean; // today's random 1.5× pick
  xpPossible: number;
  xpEarned: number;
  target?: number;
  count?: number;
};

export type DayResult = { date: string; mode: Mode; quests: QuestResult[]; coreRate: number | null; xp: number };

export type GameState = {
  today: DayResult;
  days: DayResult[];
  totalXp: number;
  level: ReturnType<typeof levelFromXp>;
  rank: ReturnType<typeof rankFor>;
  stats: Record<string, number>;
  targetNote: string | null;
  missStreak: number;
  rate7: number | null;
  streaks: Record<string, number>;
  weeks: { start: string; areas: Record<string, number | null>; overall: number | null }[];
};

/** Same number all day for a date, so the random bonus doesn't change on reload. */
function dateSeed(date: string): number {
  let h = 2166136261;
  for (let i = 0; i < date.length; i++) h = Math.imul(h ^ date.charCodeAt(i), 16777619);
  return Math.abs(h);
}

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export function simulate(config: Config, days: Record<string, DayLog>, manual: ManualState, goals: GoalView[], todayKey: string): GameState {
  const start = config.start;
  const quests = config.quests;
  const targets: Record<string, number> = Object.fromEntries(quests.filter((q) => q.type === "count").map((q) => [q.id, q.target ?? 1]));
  const comebackIds = config.comeback?.length ? config.comeback : quests.filter((q) => !q.bonus).slice(0, 3).map((q) => q.id);
  const stats: Record<string, number> = Object.fromEntries(Object.keys(config.stats).map((k) => [k, 0]));
  const addStat = (k: string, xp: number) => (stats[k] = (stats[k] ?? 0) + xp);
  const results: DayResult[] = [];
  let totalXp = 0;
  let targetNote: string | null = null;

  const first = start <= todayKey ? start : todayKey;
  for (let date = first; date <= todayKey; date = addDays(date, 1)) {
    // Every Monday, adaptive targets move with last week: +10% after a strong one, −15% after a weak one.
    if (weekday(date) === 0 && results.length >= 7) {
      const lastWeek = results.slice(-7);
      for (const q of quests) {
        if (q.type !== "count" || !q.adaptive) continue;
        const ps = lastWeek.map((r) => r.quests.find((x) => x.def.id === q.id)?.progress).filter((p): p is number => p != null);
        const a = avg(ps);
        if (a === null || ps.length < 3) continue;
        const base = q.target ?? 1;
        const lo = Math.max(1, Math.ceil(base / 3));
        const hi = base * 4;
        const before = targets[q.id];
        if (a >= 0.85) targets[q.id] = clamp(Math.round(before * 1.1), lo, hi);
        else if (a < 0.5) targets[q.id] = clamp(Math.round(before * 0.85), lo, hi);
        if (targets[q.id] !== before && date === weekStart(todayKey))
          targetNote = `${q.name} ${targets[q.id] > before ? "up" : "down"} to ${targets[q.id]}${q.unit ? ` ${q.unit}` : ""} this week, from how last week went.`;
      }
    }

    // Mode, from the 7 days before this one.
    const rate7 = avg(results.slice(-7).map((r) => r.coreRate).filter((r): r is number => r !== null));
    let missStreak = 0;
    for (let i = results.length - 1; i >= 0; i--) {
      const r = results[i].coreRate;
      if (r === null || r < 0.25) missStreak++;
      else break;
    }
    const mode: Mode = missStreak >= 3 ? "comeback" : rate7 === null ? "steady" : rate7 >= 0.85 ? "push" : rate7 < 0.5 ? "recover" : "steady";

    const yesterday = results[results.length - 1];
    const isPast = date < todayKey;
    const log = days[date]?.q ?? {};
    const isActive = (q: Quest) => !q.bonus && (mode !== "comeback" || comebackIds.includes(q.id));
    const missedYesterday = (q: Quest) => {
      const yq = yesterday?.quests.find((x) => x.def.id === q.id);
      return isActive(q) && !!yq && yq.active && yq.progress === 0;
    };
    // 1.5× today: anything missed yesterday, plus one random quest you didn't miss.
    const pool = quests.filter((q) => isActive(q) && !missedYesterday(q));
    const bonusId = pool.length ? pool[dateSeed(date) % pool.length].id : null;

    const out: QuestResult[] = [];
    for (const def of quests) {
      let target = def.type === "count" ? targets[def.id] : 1;
      // Hard weeks ease the numbers instead of piling on.
      if (def.type === "count" && def.adaptive && mode === "comeback") target = Math.max(1, Math.round(target / 2));
      if (def.type === "count" && def.adaptive && mode === "recover") target = Math.max(1, Math.round(target * 0.75));

      const raw = log[def.id];
      const n = typeof raw === "number" ? raw : 0;
      const p = raw === undefined && !isPast ? 0 : def.type === "count" ? clamp(n / target, 0, 1) : n >= 1 ? 1 : 0;

      const active = isActive(def);
      const priority = missedYesterday(def);
      const bonus = def.id === bonusId;
      const mult = (priority || bonus ? 1.5 : 1) * MODE_INFO[mode].mult;
      const xpPossible = Math.round(def.xp * mult);
      let xpEarned = Math.round(def.xp * p * mult);
      // Going past a count target pays a little extra, up to half the quest's XP.
      if (def.type === "count" && n > target) xpEarned += Math.min(Math.round(def.xp / 2), Math.round(((n - target) / target) * def.xp));

      out.push({ def, progress: p, active, priority, bonus, xpPossible, xpEarned, target: def.type === "count" ? target : undefined, count: def.type === "count" ? n : undefined });
      addStat(def.stat, xpEarned);
      totalXp += xpEarned;
    }

    const counted = out.filter((q) => q.active && q.progress !== null);
    const coreRate = avg(counted.map((q) => q.progress ?? 0));
    results.push({ date, mode, quests: out, coreRate, xp: out.reduce((a, q) => a + q.xpEarned, 0) });
  }

  const today = results[results.length - 1];

  // Streaks: full completions in a row. Today only counts once it's done.
  const streaks: Record<string, number> = {};
  for (const def of quests) {
    let n = 0;
    for (let i = results.length - 1; i >= 0; i--) {
      const q = results[i].quests.find((x) => x.def.id === def.id)!;
      if ((q.progress ?? 0) >= 1) n++;
      else if (i === results.length - 1) continue;
      else break;
    }
    streaks[def.id] = n;
  }

  const before = results.slice(0, -1);
  let missStreak = 0;
  for (let i = before.length - 1; i >= 0; i--) {
    const r = before[i].coreRate;
    if (r === null || r < 0.25) missStreak++;
    else break;
  }
  const rate7 = avg(before.slice(-7).map((r) => r.coreRate).filter((r): r is number => r !== null));

  // Weekly report card, one column per stat that has a daily quest.
  const areas = Object.keys(config.stats).filter((s) => quests.some((q) => !q.bonus && q.stat === s));
  const weeks: GameState["weeks"] = [];
  for (let ws = weekStart(first); ws <= todayKey; ws = addDays(ws, 7)) {
    const inWeek = results.filter((r) => r.date >= ws && r.date < addDays(ws, 7) && r.date < todayKey);
    if (!inWeek.length) continue;
    const row: Record<string, number | null> = {};
    for (const s of areas) row[s] = avg(inWeek.flatMap((r) => r.quests.filter((q) => q.active && q.def.stat === s && q.progress !== null).map((q) => q.progress!)));
    weeks.push({ start: ws, areas: row, overall: avg(Object.values(row).filter((v): v is number => v !== null)) });
  }

  // Goal steps: weekly tasks, daily tasks, and finished goals.
  const statOf = (key: string) => goals.find((g) => g.name === key.split("#")[0])?.stat ?? "mind";
  for (const ticks of Object.values(manual.weekTicks ?? {}))
    for (const [key, on] of Object.entries(ticks)) {
      if (!on) continue;
      totalXp += WEEKLY_TASK_XP;
      addStat(statOf(key), WEEKLY_TASK_XP);
    }
  for (const d of Object.values(days))
    for (const [key, on] of Object.entries(d.steps ?? {})) {
      if (!on) continue;
      totalXp += DAILY_TASK_XP;
      addStat(statOf(key), DAILY_TASK_XP);
    }
  for (const g of goals.filter((g) => g.progress >= 1)) {
    totalXp += GOAL_XP;
    addStat(g.stat, GOAL_XP);
  }

  const level = levelFromXp(totalXp);
  return { today, days: results, totalXp, level, rank: rankFor(level.level), stats, targetNote, missStreak, rate7, streaks, weeks };
}
