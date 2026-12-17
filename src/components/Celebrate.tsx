"use client";

import { useEffect, useState } from "react";

type Moment = { kind: "level"; level: number; rank: string; from: string | null } | { kind: "day"; xp: number };

/** Level-up, rank-up and day-cleared moments, plus the little pop on every tick. Never fires on first load. */
export function Celebrate({ level, rank, cleared, dayXp }: { level: number; rank: string; cleared: boolean; dayXp: number }) {
  const [seen, setSeen] = useState({ level, rank, cleared });
  const [moment, setMoment] = useState<Moment | null>(null);
  if (level !== seen.level || rank !== seen.rank || cleared !== seen.cleared) {
    if (level > seen.level) setMoment({ kind: "level", level, rank, from: rank !== seen.rank ? seen.rank : null });
    else if (cleared && !seen.cleared) setMoment({ kind: "day", xp: dayXp });
    setSeen({ level, rank, cleared });
  }

  useEffect(() => {
    if (!moment) return;
    const t = setTimeout(() => setMoment(null), moment.kind === "level" ? 4200 : 2600);
    return () => clearTimeout(t);
  }, [moment]);

  // Restart a short pop animation on whatever control was just pressed.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const el = (e.target as HTMLElement).closest(".check, .dot, .star");
      if (!el || (el as HTMLButtonElement).disabled) return;
      el.classList.remove("pop");
      void (el as HTMLElement).offsetWidth;
      el.classList.add("pop");
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  if (!moment) return null;
  if (moment.kind === "day") {
    return (
      <div className="moment day" role="status" onClick={() => setMoment(null)}>
        <div className="moment-card">
          <span className="label">Day cleared</span>
          <span className="mono">+{moment.xp} XP</span>
        </div>
      </div>
    );
  }
  return (
    <div className={`moment level ${moment.from ? "rank-up" : ""}`} role="status" onClick={() => setMoment(null)}>
      <div className="moment-body">
        <span className="moment-rule" />
        <span className="label moment-kicker">{moment.from ? "Rank up" : "Level up"}</span>
        {moment.from ? (
          <div className="moment-rank">
            <span className="old">{moment.from}</span>
            <span className="arrow">→</span>
            <span className="new">{moment.rank}</span>
          </div>
        ) : (
          <div className="moment-num mono">{moment.level}</div>
        )}
        <span className="label dim">{moment.from ? `Level ${moment.level}` : `Rank ${moment.rank}`}</span>
        <span className="moment-rule" />
      </div>
    </div>
  );
}

