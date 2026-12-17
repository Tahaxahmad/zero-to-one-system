import { MODE_INFO, type GameState } from "./game";
import { addDays, fromKey, weekStart, weekday } from "./dates";

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** Same pick all day, a different one tomorrow. */
function daily<T>(list: T[], todayKey: string, salt = 0): T {
  const n = Math.floor(fromKey(todayKey).getTime() / 86_400_000) + salt;
  return list[((n % list.length) + list.length) % list.length];
}

export function modeLine(game: GameState, todayKey: string): string {
  const mode = game.today.mode;
  const r = game.rate7 === null ? null : Math.round(game.rate7 * 100);
  const n = game.missStreak;
  const few = game.today.quests.filter((q) => q.active).map((q) => q.def.name);
  const lines: Record<typeof mode, string[]> = {
    comeback: [
      `${n} days off. The system doesn't ask why. Just ${few.length} quests today, and they pay ${MODE_INFO.comeback.mult}×.`,
      `Restart day. Only ${few.join(", ")} count. Clear them and comeback ends.`,
      `${n} days out. Don't make up for them, just clear today's ${few.length}.`,
    ],
    recover: [
      `${r}% over 7 days. Targets are eased until you're back above 50%.`,
      `${r}% this week. It's a rebuild, not a failure. Clear the core and steady comes back.`,
      `${r}% lately. Pick the two quests you skip most and do those first.`,
    ],
    steady: [
      `${r ?? "–"}% over 7 days. Holding. A week at 85% unlocks push.`,
      `${r ?? "–"}%. Consistent beats intense. ${r === null ? "" : `${Math.max(0, 85 - r)} points from push.`}`,
      `Steady at ${r ?? "–"}%. Nothing dramatic needed today, just the list.`,
    ],
    push: [
      `${r}% over 7 days. You're in form, so targets rise every Monday while you hold it.`,
      `Push mode, ${r}%. This is where levels come fast.`,
      `${r}%. Keep the standard, it compounds from here.`,
    ],
  };
  return daily(lines[mode], todayKey);
}

type Insight = { text: string; score: number };

/** Patterns from your own history. Up to two, rotating daily among the strongest. */
export function insights(game: GameState, todayKey: string): string[] {
  const out: Insight[] = [];
  const past = game.days.filter((d) => d.date < todayKey && d.date >= addDays(todayKey, -28));
  const todayWd = weekday(todayKey);
  const core = game.today.quests.filter((q) => !q.def.bonus).map((q) => q.def);

  // Weak weekdays.
  const weak: { name: string; hit: number; n: number; others: number; gap: number }[][] = Array.from({ length: 7 }, () => []);
  for (const def of core) {
    const byWd = Array.from({ length: 7 }, () => ({ hit: 0, n: 0 }));
    let hit = 0,
      n = 0;
    for (const d of past) {
      const q = d.quests.find((x) => x.def.id === def.id);
      if (!q || q.progress === null) continue;
      const ok = q.progress >= 1 ? 1 : 0;
      byWd[weekday(d.date)].hit += ok;
      byWd[weekday(d.date)].n++;
      hit += ok;
      n++;
    }
    if (n < 10) continue;
    byWd.forEach((b, w) => {
      if (b.n < 3) return;
      const others = (hit - b.hit) / Math.max(1, n - b.n);
      const gap = others - b.hit / b.n;
      if (gap >= 0.35) weak[w].push({ name: def.name.toLowerCase(), hit: b.hit, n: b.n, others, gap });
    });
  }
  weak.forEach((list, w) => {
    if (!list.length) return;
    const isToday = w === todayWd;
    const score = Math.max(...list.map((l) => l.gap)) + (isToday ? 0.5 : 0) + (list.length - 1) * 0.1;
    const text =
      list.length === 1
        ? `${list[0].name[0].toUpperCase() + list[0].name.slice(1)} drops on ${WEEKDAYS[w]}s: ${list[0].hit} of ${list[0].n} lately, ${Math.round(list[0].others * 100)}% on other days.`
        : `${WEEKDAYS[w]}s are your weak spot: ${list.map((l) => `${l.name} ${l.hit}/${l.n}`).join(", ")} over the last 4 weeks.`;
    out.push({ score, text: isToday ? `Today is a ${WEEKDAYS[w]}. ${text} Plan around it.` : text });
  });

  // A streak on the line.
  for (const [id, s] of Object.entries(game.streaks)) {
    const q = game.today.quests.find((x) => x.def.id === id);
    if (s >= 3 && q && (q.progress ?? 0) < 1) out.push({ score: 0.6 + s / 30, text: `Your ${s}-day ${q.def.name.toLowerCase()} streak is on the line today.` });
  }

  // Pace against last week.
  const ws = weekStart(todayKey);
  const thisWeek = game.days.filter((d) => d.date >= ws && d.date < todayKey).reduce((a, d) => a + d.xp, 0);
  const lastWeek = game.days.filter((d) => d.date >= addDays(ws, -7) && d.date < addDays(todayKey, -7)).reduce((a, d) => a + d.xp, 0);
  if (todayWd >= 2 && lastWeek > 0 && Math.abs(thisWeek - lastWeek) > 100) {
    const diff = thisWeek - lastWeek;
    out.push({ score: 0.45, text: diff > 0 ? `${diff.toLocaleString()} XP ahead of last week's pace.` : `${(-diff).toLocaleString()} XP behind last week at this point.` });
  }

  // Strongest and weakest habit this past week.
  const week = game.days.filter((d) => d.date < todayKey && d.date >= addDays(todayKey, -7));
  const rates = core
    .map((def) => {
      const ps = week.map((d) => d.quests.find((x) => x.def.id === def.id)?.progress).filter((p): p is number => p != null);
      return { name: def.name.toLowerCase(), rate: ps.length >= 4 ? ps.reduce((a, b) => a + b, 0) / ps.length : null };
    })
    .filter((x): x is { name: string; rate: number } => x.rate !== null)
    .sort((a, b) => b.rate - a.rate);
  if (rates.length >= 3 && rates[0].rate - rates[rates.length - 1].rate >= 0.4) {
    const best = rates[0],
      worst = rates[rates.length - 1];
    out.push({ score: 0.4, text: `Strongest this week: ${best.name} (${Math.round(best.rate * 100)}%). Weakest: ${worst.name} (${Math.round(worst.rate * 100)}%).` });
  }

  out.sort((a, b) => b.score - a.score);
  const pool = out.slice(0, 4);
  if (pool.length <= 2) return pool.map((p) => p.text);
  const first = daily(pool, todayKey);
  return [first.text, daily(pool.filter((p) => p !== first), todayKey, 1).text];
}
