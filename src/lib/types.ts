/** One day of what you logged. Quest values: check = 1 or 0, count = the number. */
export type DayLog = {
  q?: Record<string, number>;
  weight?: number;
  waist?: number;
  /** Today's ticks on goal steps' daily tasks, key = goal#step. */
  steps?: Record<string, boolean>;
};

export type ManualState = {
  days: Record<string, DayLog>;
  /** Week start → goal#step → the date its weekly task was ticked. */
  weekTicks?: Record<string, Record<string, string | false>>;
  /** Goal name → current value, when you update it in the app. */
  goalCurrent?: Record<string, number>;
  /** goal#step → done, when you tick a step in the app. */
  stepDone?: Record<string, boolean>;
  /** Week start → goal name → where it was at the start of that week (for the weekly pace). */
  goalSnap?: Record<string, Record<string, number>>;
};

/** What /api/data sends back. When Google Sheets isn't set up, source is "browser" and the rest is empty. */
export type SheetPayload = {
  source: "browser" | "sheets";
  days: Record<string, DayLog>;
  goalCurrent: Record<string, number>;
  error?: string;
};
