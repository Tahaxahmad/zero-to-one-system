import type { WeightGoal } from "./config";
import type { DayLog } from "./types";
import { addDays, diffDays, weekStart } from "./dates";

export type WeightPoint = { date: string; w: number; avg: number };

/** Every weigh-in with its 7-day average. */
export function weightSeries(days: Record<string, DayLog>): WeightPoint[] {
  const pts = Object.entries(days)
    .filter(([, d]) => typeof d.weight === "number")
    .map(([date, d]) => ({ date, w: d.weight! }))
    .sort((a, b) => a.date.localeCompare(b.date));
  return pts.map((p) => {
    const win = pts.filter((q) => q.date <= p.date && diffDays(q.date, p.date) < 7);
    return { ...p, avg: win.reduce((a, q) => a + q.w, 0) / win.length };
  });
}

/** Change per week, least squares over the last `days` days. */
export function weightTrend(series: { date: string; w: number }[], days = 21): number | null {
  if (series.length < 2) return null;
  const last = series[series.length - 1].date;
  const pts = series.filter((p) => diffDays(p.date, last) < days);
  if (pts.length < 2) return null;
  const xs = pts.map((p) => diffDays(pts[0].date, p.date));
  const ys = pts.map((p) => p.w);
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = ys.reduce((a, b) => a + b, 0) / ys.length;
  const num = xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0);
  const den = xs.reduce((a, x) => a + (x - mx) ** 2, 0);
  return den === 0 ? null : (num / den) * 7;
}

const along = (w: WeightGoal, date: string) => Math.max(0, Math.min(1, diffDays(w.from, date) / Math.max(1, diffDays(w.from, w.by))));

/** Where your 7-day average should be on a date: a straight line from start to goal. */
export const pathAt = (w: WeightGoal, date: string) => w.start + (w.goal - w.start) * along(w, date);

export const waistPathAt = (w: WeightGoal, date: string) => (w.waist ? w.waist.start + (w.waist.goal - w.waist.start) * along(w, date) : null);

/** Change needed per week. */
export const requiredRate = (w: WeightGoal) => (w.goal - w.start) / (diffDays(w.from, w.by) / 7);

/** Sunday checkpoints from start to deadline. */
export function checkpoints(w: WeightGoal) {
  const out: { date: string; target: number; waist: number | null }[] = [];
  for (let d = addDays(weekStart(w.from), 6); d <= w.by; d = addDays(d, 7)) out.push({ date: d, target: pathAt(w, d), waist: waistPathAt(w, d) });
  if (out[out.length - 1]?.date !== w.by) out.push({ date: w.by, target: w.goal, waist: w.waist?.goal ?? null });
  return out;
}
