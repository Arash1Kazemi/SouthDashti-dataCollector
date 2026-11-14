"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { faNum, REGION_LABELS } from "@/lib/labels";
import type { PublicStats } from "@/lib/types";

export function StatsPanel() {
  const [stats, setStats] = useState<PublicStats | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    api<PublicStats>("/stats")
      .then(setStats)
      .catch(() => setFailed(true));
  }, []);

  if (failed) return null;

  if (!stats) {
    return (
      <div className="card stack" aria-busy>
        <div className="skeleton" style={{ width: "40%" }} />
        <div className="skeleton" />
        <div className="skeleton" style={{ width: "70%" }} />
      </div>
    );
  }

  const totalPrompts = stats.prompts.statement + stats.prompts.qa;
  const coverage = totalPrompts ? Math.round((stats.prompts.covered / totalPrompts) * 100) : 0;

  return (
    <>
      <section className="card">
        <h2>تا الان با هم چی کار کردیم</h2>
        <div className="stats-grid">
          <Stat value={stats.translations} label="ترجمه" />
          <Stat value={stats.reviews} label="بررسی" />
          <Stat value={stats.contributors} label="مشارکت‌کننده" />
          <Stat value={totalPrompts} label="جمله تو بانک" />
        </div>
        <div style={{ marginTop: 18 }}>
          <div className="row small muted" style={{ marginBottom: 6 }}>
            <span>جمله‌هایی که حداقل یه ترجمه دارن</span>
            <span className="spacer" />
            <span>
              {faNum(stats.prompts.covered)} از {faNum(totalPrompts)} ({faNum(coverage)}٪)
            </span>
          </div>
          <div className="progress" role="progressbar" aria-valuenow={coverage} aria-valuemin={0} aria-valuemax={100}>
            <div style={{ width: `${coverage}%` }} />
          </div>
        </div>
      </section>

      {stats.leaderboard.length > 0 && (
        <section className="card">
          <h2>فعال‌ترین‌ها</h2>
          <div className="table-wrap">
            <table className="board">
              <thead>
                <tr>
                  <th>#</th>
                  <th>اسم مستعار</th>
                  <th>اهل</th>
                  <th>ترجمه</th>
                  <th>بررسی</th>
                </tr>
              </thead>
              <tbody>
                {stats.leaderboard.map((r, i) => (
                  <tr key={`${r.nickname}-${i}`}>
                    <td>{faNum(i + 1)}</td>
                    <td>{r.nickname}</td>
                    <td>{REGION_LABELS[r.region] ?? r.region}</td>
                    <td>{faNum(r.translations)}</td>
                    <td>{faNum(r.reviews)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="stat">
      <div className="stat-value">{faNum(value)}</div>
      <div className="stat-label">{label}</div>
    </div>
  );
}
