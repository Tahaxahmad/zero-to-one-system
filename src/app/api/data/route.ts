import { connection } from "next/server";
import { loadSheet } from "@/lib/sheets";

export async function GET() {
  await connection(); // always read fresh
  return Response.json(await loadSheet(), { headers: { "Cache-Control": "no-store" } });
}
