import { saveDay, sheetsOn } from "@/lib/sheets";
import type { DayLog } from "@/lib/types";

/** Saves one day to the Log tab. Body: { date: "YYYY-MM-DD", day: DayLog }. Only used when Google Sheets is set up. */
export async function POST(req: Request) {
  // Only this app's own pages may write.
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (origin && host && new URL(origin).host !== host) return Response.json({ ok: false, error: "Wrong origin" }, { status: 403 });
  if (!sheetsOn()) return Response.json({ ok: false, error: "Google Sheets isn't set up" }, { status: 400 });

  const body = (await req.json().catch(() => null)) as { date?: unknown; day?: DayLog } | null;
  const date = typeof body?.date === "string" ? body.date : "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !body?.day || typeof body.day !== "object") return Response.json({ ok: false, error: "Bad request" }, { status: 400 });

  const src = body.day;
  const ok = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0 && v < 100_000;
  const day: DayLog = { q: {} };
  for (const [k, v] of Object.entries(src.q ?? {})) if (/^[\w-]{1,40}$/.test(k) && ok(v)) day.q![k] = v;
  if (ok(src.weight)) day.weight = src.weight;
  if (ok(src.waist)) day.waist = src.waist;
  if (src.steps && typeof src.steps === "object")
    day.steps = Object.fromEntries(Object.entries(src.steps).filter(([k, v]) => k.length < 200 && v === true));

  try {
    await saveDay(date, day);
    return Response.json({ ok: true });
  } catch (err) {
    return Response.json({ ok: false, error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
}
