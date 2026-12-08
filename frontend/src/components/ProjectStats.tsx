"use client";

import { useState } from "react";
import { StatsPanel } from "./StatsPanel";

/** Project numbers and the leaderboard, closed by default; fetched only when opened. */
export function ProjectStats() {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button
        type="button"
        className="btn btn-ghost btn-block"
        aria-expanded={open}
        aria-controls="project-stats"
        onClick={() => setOpen((o) => !o)}
      >
        {open ? "بستن آمار پروژه ▴" : "آمار پروژه و فعال‌ترین‌ها ▾"}
      </button>
      <div id="project-stats" style={{ marginTop: open ? "var(--gap)" : 0 }}>
        {open && <StatsPanel />}
      </div>
    </div>
  );
}
