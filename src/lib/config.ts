/* The shape of zero-to-one.config.ts. You shouldn't need to edit this file, only the config. */

export type QuestType = "check" | "count";

export type Quest = {
  /** Short id with no spaces. It's also the column name if you use Google Sheets. */
  id: string;
  /** What shows on the list. */
  name: string;
  /** Which stat it levels up. Must be one of the keys in `stats`. */
  stat: string;
  /** XP for doing it fully. 20 = small, 50 = normal, 80 = hard. */
  xp: number;
  /** "check" = done or not. "count" = a number you type in (reps, minutes, pages…). */
  type: QuestType;
  /** count only: the daily target. */
  target?: number;
  /** count only: how much the + and − buttons move. Default 1. */
  step?: number;
  /** count only: shown after the number, like "min" or "pages". */
  unit?: string;
  /** count only: target goes up 10% after a strong week, down 15% after a weak one. */
  adaptive?: boolean;
  /** Bonus quests give extra XP but never count against you. */
  bonus?: boolean;
  /** A little line under the name. */
  note?: string;
};

export type GoalStep = {
  /** What this step is. */
  name: string;
  /** When you want it done (YYYY-MM-DD). Optional. */
  due?: string;
  /** Something to do every week while you're on this step. Shows up in "goal focus". */
  weekly?: string;
  /** Something small to do every day while you're on this step. Shows up in today's list. */
  daily?: string;
  /** Tick it here, or in the app. */
  done?: boolean;
};

export type Goal = {
  name: string;
  /** Which stat finishing it levels up. */
  stat: string;
  /** "kg", "$", "users", "books"… whatever you're counting. */
  unit: string;
  start: number;
  target: number;
  /** Where you are right now. You can also update this in the app. */
  current: number;
  /** When you started (YYYY-MM-DD). */
  from?: string;
  /** Deadline (YYYY-MM-DD). With a deadline you get a weekly pace. */
  by?: string;
  /** Break it into steps. The app always shows you the next one. */
  steps?: GoalStep[];
};

export type WeightGoal = {
  unit: "kg" | "lb";
  /** Your 7-day average on the day you start. */
  start: number;
  goal: number;
  from: string;
  by: string;
  /** Optional: track your waist too. Same unit idea, inches or cm. */
  waist?: { unit: "in" | "cm"; start: number; goal: number };
};

export type Countdown = { label: string; date: string; note?: string };

export type Config = {
  /** Your name, or nothing. Shows in the header. */
  name?: string;
  /** Currency symbol for money goals. */
  currency: string;
  /** Day 1. Quests count from here. */
  start: string;
  /** true = fill the last few weeks with made-up history so you can see how it all looks. Turn off when you start for real. */
  demo: boolean;
  /** Stat id → the name you want to see. */
  stats: Record<string, string>;
  quests: Quest[];
  /** Quest ids that still count on a comeback day (after 3 missed days). Keep it to 2–3. */
  comeback?: string[];
  /** Leave out if you don't care about weight. */
  weight?: WeightGoal;
  goals?: Goal[];
  countdowns?: Countdown[];
};

export function defineConfig(c: Config): Config {
  return c;
}
