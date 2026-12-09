"use client";

import { useEffect, useState } from "react";
import { api, errorMessage } from "@/lib/api";
import { REGION_LABELS } from "@/lib/labels";
import type { Region } from "@/lib/types";

type Verdict = "approved" | "rejected";
type ReviewStatus = "pending" | "reviewed";
type ReviewPage = {
  items: {
    id: number;
    faText: string;
    faAnswer: string | null;
    text: string;
    answerText: string | null;
    region: Region;
    verdict: Verdict | null;
  }[];
  next: number | null;
};

const VERDICTS = [
  { value: "approved", action: "تأیید", label: "تأیید شده", style: "success" },
  { value: "rejected", action: "رد", label: "رد شده", style: "danger" },
] as const;

export function AdminTranslationReviews() {
  const [request, setRequest] = useState<{ status: ReviewStatus; cursors: number[] }>({
    status: "pending",
    cursors: [],
  });
  const [page, setPage] = useState<ReviewPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");
  const [saving, setSaving] = useState(false);
  const next = page?.next;

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ status: request.status });
    const after = request.cursors.at(-1);
    if (after !== undefined) params.set("after", String(after));

    void api<ReviewPage>(`/admin/reviews?${params}`, {
      auth: { admin: true },
      signal: controller.signal,
    }).then(
      (result) => {
        if (!controller.signal.aborted) setPage(result);
      },
      (err: unknown) => {
        if (!controller.signal.aborted) setError(errorMessage(err));
      },
    );
    return () => controller.abort();
  }, [request]);

  function load(status: ReviewStatus, cursors: number[]) {
    setPage(null);
    setError(null);
    setFeedback("");
    setRequest({ status, cursors });
  }

  async function save(id: number, verdict: Verdict) {
    if (!page || saving) return;
    setSaving(true);
    setError(null);
    setFeedback("");
    try {
      await api(`/admin/reviews/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ verdict }),
        auth: { admin: true },
      });
      const items = request.status === "pending"
        ? page.items.filter((item) => item.id !== id)
        : page.items.map((item) => item.id === id ? { ...item, verdict } : item);
      setPage({ ...page, items });
      setFeedback(verdict === "approved" ? "ترجمه تأیید شد." : "ترجمه رد شد.");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="card stack" aria-labelledby="admin-review-heading">
      <h2 id="admin-review-heading">بررسی ترجمه‌های ثبت‌شده</h2>
      <div className="field">
        <label htmlFor="admin-review-status">وضعیت بررسی</label>
        <select
          id="admin-review-status"
          value={request.status}
          disabled={saving}
          onChange={(event) => load(event.target.value as ReviewStatus, [])}
        >
          <option value="pending">در انتظار بررسی</option>
          <option value="reviewed">بررسی‌شده</option>
        </select>
      </div>

      {error && (
        <div className="alert alert-error row" role="alert">
          {error}
          <button className="btn btn-ghost btn-sm" onClick={() => load(request.status, request.cursors)}>
            بارگیری دوباره
          </button>
        </div>
      )}
      {feedback && <p className="alert alert-info" role="status">{feedback}</p>}
      {!page && !error && <p className="muted" role="status">در حال بارگیری…</p>}

      {page && page.items.length === 0 && <p className="muted">ترجمه‌ای در این صفحه نیست.</p>}
      {page?.items.map((item) => (
        <article className="card" key={item.id}>
          <p className="muted small">
            {REGION_LABELS[item.region]}
            {item.verdict && ` · ${VERDICTS.find(({ value }) => value === item.verdict)?.label}`}
          </p>
          <div className="grid-2" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
            <div>
              <h3>فارسی</h3>
              <p>{item.faText}</p>
              {item.faAnswer !== null && <p>{item.faAnswer}</p>}
            </div>
            <div>
              <h3>ترجمهٔ دشتی</h3>
              <p>{item.text}</p>
              {item.answerText !== null && <p>{item.answerText}</p>}
            </div>
          </div>
          <div className="review-actions">
            {VERDICTS.map(({ value, action, style }) => (
              <button
                className={`btn btn-${style}`}
                key={value}
                disabled={saving || item.verdict === value}
                onClick={() => void save(item.id, value)}
              >
                {action}
              </button>
            ))}
          </div>
        </article>
      ))}

      {(request.cursors.length > 0 || next != null) && (
        <div className="row">
          {request.cursors.length > 0 && (
            <button className="btn btn-ghost" disabled={saving} onClick={() => load(request.status, request.cursors.slice(0, -1))}>
              صفحهٔ قبل
            </button>
          )}
          {next != null && (
            <button className="btn btn-ghost" disabled={saving} onClick={() => load(request.status, [...request.cursors, next])}>
              صفحهٔ بعد
            </button>
          )}
        </div>
      )}
    </section>
  );
}
