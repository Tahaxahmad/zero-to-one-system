"use client";

import dynamic from "next/dynamic";

// The dashboard reads the clock and localStorage, so it renders in the browser only.
export const DashboardClient = dynamic(() => import("./Dashboard").then((m) => m.Dashboard), {
  ssr: false,
  loading: () => (
    <main className="shell">
      <p className="label">Loading the system…</p>
    </main>
  ),
});
