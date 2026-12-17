import "server-only";
import { google } from "googleapis";
import config from "../../zero-to-one.config";
import type { DayLog, SheetPayload } from "./types";

/*
  Google Sheets is optional. Without it, everything lives in your browser.

  With it, one spreadsheet holds your log so it's the same on every device:
    Log tab    date | weight | waist | one column per quest id | steps
    Goals tab  goal | current      (optional: update goal numbers from the sheet)

  Set GOOGLE_SHEET_ID, GOOGLE_SERVICE_ACCOUNT_EMAIL and GOOGLE_PRIVATE_KEY (see .env.example),
  and share the sheet with the service account email as an Editor.
*/

const SHEET_ID = process.env.GOOGLE_SHEET_ID;

function client() {
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const key = process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (!SHEET_ID || !email || !key) return null;
  const auth = new google.auth.JWT({ email, key, scopes: ["https://www.googleapis.com/auth/spreadsheets"] });
  return google.sheets({ version: "v4", auth });
}

export const sheetsOn = () => client() !== null;

const columns = () => ["date", "weight", "waist", ...config.quests.map((q) => q.id), "steps"];

/** "2026-03-04", "4/3/2026" and real dates in the sheet all become "2026-03-04". */
function toDate(v: unknown): string | null {
  const s = String(v ?? "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return null;
}

const num = (v: unknown) => {
  const s = String(v ?? "").trim().toLowerCase();
  if (s === "") return undefined;
  if (s === "true" || s === "yes" || s === "✓") return 1;
  if (s === "false" || s === "no") return 0;
  const n = Number(s.replace(/,/g, ""));
  return Number.isFinite(n) ? n : undefined;
};

/** Makes sure the Log tab exists with the right headers, then returns its header row. */
async function ensureLog(sheets: NonNullable<ReturnType<typeof client>>): Promise<string[]> {
  const meta = await sheets.spreadsheets.get({ spreadsheetId: SHEET_ID!, fields: "sheets.properties.title" });
  const titles = (meta.data.sheets ?? []).map((s) => s.properties?.title);
  if (!titles.includes("Log")) {
    await sheets.spreadsheets.batchUpdate({ spreadsheetId: SHEET_ID!, requestBody: { requests: [{ addSheet: { properties: { title: "Log" } } }] } });
  }
  const res = await sheets.spreadsheets.values.get({ spreadsheetId: SHEET_ID!, range: "Log!1:1" });
  const header = ((res.data.values?.[0] ?? []) as string[]).map((h) => String(h).trim());
  const missing = columns().filter((c) => !header.includes(c));
  if (missing.length) {
    const next = [...header, ...missing];
    await sheets.spreadsheets.values.update({ spreadsheetId: SHEET_ID!, range: "Log!A1", valueInputOption: "RAW", requestBody: { values: [next] } });
    return next;
  }
  return header;
}

export async function loadSheet(): Promise<SheetPayload> {
  const sheets = client();
  if (!sheets) return { source: "browser", days: {}, goalCurrent: {} };
  try {
    const header = await ensureLog(sheets);
    const [log, goals] = await Promise.all([
      sheets.spreadsheets.values.get({ spreadsheetId: SHEET_ID!, range: "Log!A2:ZZ5000", valueRenderOption: "FORMATTED_VALUE" }),
      sheets.spreadsheets.values.get({ spreadsheetId: SHEET_ID!, range: "Goals!A2:B200" }).catch(() => null),
    ]);
    const days: Record<string, DayLog> = {};
    for (const row of (log.data.values ?? []) as unknown[][]) {
      const date = toDate(row[header.indexOf("date")]);
      if (!date) continue;
      const day: DayLog = { q: {} };
      for (const q of config.quests) {
        const v = num(row[header.indexOf(q.id)]);
        if (v !== undefined) day.q![q.id] = v;
      }
      const w = num(row[header.indexOf("weight")]);
      if (w !== undefined) day.weight = w;
      const waist = num(row[header.indexOf("waist")]);
      if (waist !== undefined) day.waist = waist;
      const steps = String(row[header.indexOf("steps")] ?? "").trim();
      if (steps) day.steps = Object.fromEntries(steps.split("|").map((k) => [k.trim(), true]));
      days[date] = day;
    }
    const goalCurrent: Record<string, number> = {};
    for (const row of (goals?.data.values ?? []) as unknown[][]) {
      const v = num(row[1]);
      if (row[0] && v !== undefined) goalCurrent[String(row[0]).trim()] = v;
    }
    return { source: "sheets", days, goalCurrent };
  } catch (err) {
    return { source: "browser", days: {}, goalCurrent: {}, error: err instanceof Error ? err.message : String(err) };
  }
}

/** Writes one day's row to the Log tab, adding it if it's not there yet. */
export async function saveDay(date: string, day: DayLog) {
  const sheets = client();
  if (!sheets) throw new Error("Google Sheets isn't set up");
  const header = await ensureLog(sheets);
  const dates = await sheets.spreadsheets.values.get({ spreadsheetId: SHEET_ID!, range: "Log!A2:A5000" });
  const i = ((dates.data.values ?? []) as unknown[][]).findIndex((r) => toDate(r[0]) === date);
  const row = header.map((h) => {
    if (h === "date") return date;
    if (h === "weight") return day.weight ?? "";
    if (h === "waist") return day.waist ?? "";
    if (h === "steps") return Object.keys(day.steps ?? {}).filter((k) => day.steps![k]).join(" | ");
    return day.q?.[h] ?? "";
  });
  if (i >= 0) {
    await sheets.spreadsheets.values.update({ spreadsheetId: SHEET_ID!, range: `Log!A${i + 2}`, valueInputOption: "USER_ENTERED", requestBody: { values: [row] } });
  } else {
    await sheets.spreadsheets.values.append({ spreadsheetId: SHEET_ID!, range: "Log!A1", valueInputOption: "USER_ENTERED", requestBody: { values: [row] } });
  }
}
