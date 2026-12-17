/* Dates are plain local "YYYY-MM-DD" keys everywhere, so nothing shifts with time zones. */

export function toKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function fromKey(k: string): Date {
  const [y, m, d] = k.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(k: string, n: number): string {
  const d = fromKey(k);
  d.setDate(d.getDate() + n);
  return toKey(d);
}

export function diffDays(a: string, b: string): number {
  return Math.round((fromKey(b).getTime() - fromKey(a).getTime()) / 86_400_000);
}

/** Monday = 0 … Sunday = 6 */
export function weekday(k: string): number {
  return (fromKey(k).getDay() + 6) % 7;
}

export function weekStart(k: string): string {
  return addDays(k, -weekday(k));
}

export const todayKey = () => toKey(new Date());

/** A date n days from today. Handy in the config while you're trying things out. */
export const inDays = (n: number) => addDays(todayKey(), n);

/** A date n days ago. */
export const daysAgo = (n: number) => addDays(todayKey(), -n);

export const short = (k: string) => fromKey(k).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
