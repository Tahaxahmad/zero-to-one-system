import type { Config } from "./config";
import type { DayLog, ManualState } from "./types";
import { addDays, diffDays, weekStart, weekday } from "./dates";

/*
  Made-up history for demo mode, so a fresh install doesn't open on an empty screen.
  It's generated from the dates, never saved, and disappears when you set demo: false.
*/

function rng(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

export function demoHistory(config: Config, todayKey: string): Pick<ManualState, "days" | "weekTicks"> {
  const days: Record<string, DayLog> = {};
  const weekTicks: NonNullable<ManualState["weekTicks"]> = {};
  const start = config.start;
  const total = Math.max(1, diffDays(start, todayKey));

  for (let date = start, i = 0; date <= todayKey; date = addDays(date, 1), i++) {
    const r = rng(date);
    const isToday = date === todayKey;
    // A decent first week, a rough patch in week two, then a strong run up to today.
    const t = i / total;
    const form = t < 0.25 ? 0.75 : t < 0.42 ? 0.3 : 0.9;
    const q: Record<string, number> = {};
    for (const quest of config.quests) {
      let chance = quest.bonus ? form * 0.55 : form;
      if (quest.type === "count" && weekday(date) === 5) chance *= 0.45; // Saturdays slip, so a pattern shows up
      if (isToday) chance = ["train", "water", "steps"].includes(quest.id) ? 1 : 0;
      const hit = r() < chance;
      if (quest.type === "count") {
        const target = quest.target ?? 1;
        const n = hit ? Math.round(target * (0.95 + r() * 0.5)) : isToday ? 0 : Math.round(target * r() * 0.6);
        if (n || !isToday) q[quest.id] = n;
      } else if (hit) q[quest.id] = 1;
      else if (!isToday) q[quest.id] = 0;
    }
    const day: DayLog = { q };
    const w = config.weight;
    if (w && date >= w.from && !isToday && r() < 0.8) {
      const along = diffDays(w.from, date);
      const rate = (w.goal - w.start) / Math.max(1, diffDays(w.from, w.by));
      day.weight = Math.round((w.start + rate * along * 1.05 + (r() - 0.5) * 0.9) * 10) / 10;
    }
    if (w?.waist && weekday(date) === 6) day.waist = Math.round((w.waist.start - (i / 7) * 0.25) * 10) / 10;
    days[date] = day;
  }

  // Tick a few weekly goal tasks in past weeks too.
  for (const g of config.goals ?? []) {
    const i = (g.steps ?? []).findIndex((s) => !s.done);
    if (i < 0 || !g.steps![i].weekly) continue;
    const key = `${g.name}#${i + 1}`;
    for (let ws = weekStart(start); ws < weekStart(todayKey); ws = addDays(ws, 7)) {
      if (rng(ws + key)() < 0.6) weekTicks[ws] = { ...(weekTicks[ws] ?? {}), [key]: addDays(ws, 2) };
    }
  }
  return { days, weekTicks };
}

/** Your own logs win over demo ones, quest by quest. */
export function withDemo(config: Config, manual: ManualState, todayKey: string): ManualState {
  if (!config.demo) return manual;
  const demo = demoHistory(config, todayKey);
  const days: Record<string, DayLog> = { ...demo.days };
  for (const [d, real] of Object.entries(manual.days)) days[d] = { ...days[d], ...real, q: { ...days[d]?.q, ...real.q } };
  const weekTicks = { ...demo.weekTicks };
  for (const [ws, t] of Object.entries(manual.weekTicks ?? {})) weekTicks[ws] = { ...weekTicks[ws], ...t };
  return { ...manual, days, weekTicks };
}
