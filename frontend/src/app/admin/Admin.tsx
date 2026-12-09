"use client";

import { useCallback, useEffect, useState } from "react";
import { adminKeyStore, api, ApiError, errorMessage, post } from "@/lib/api";
import { faNum, REGION_LABELS } from "@/lib/labels";
import type { FlaggedPrompt, Region } from "@/lib/types";
import { AdminTranslationReviews } from "./AdminTranslationReviews";

const FORMATS = [
  { format: "pairs", label: "جفت‌های فارسی→دشتی (JSONL)" },
  { format: "chat", label: "سؤال و جواب برای SFT (JSONL)" },
  { format: "curated-sentences", label: "sentences.csv" },
  { format: "curated-conversations", label: "conversations.csv" },
  { format: "curated-speakers", label: "speakers.csv" },
] as const;

/** Admin tools for the project lead: exports, flagged prompts, prompt import. Needs x-admin-key. */
export function Admin() {
  const [key, setKey] = useState<string | null>(null);
  const [keyInput, setKeyInput] = useState("");
  const [region, setRegion] = useState<Region | "">("");
  const [flagged, setFlagged] = useState<FlaggedPrompt[] | null>(null);
  const [message, setMessage] = useState<{ kind: "error" | "info"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const loadFlagged = useCallback(async () => {
    try {
      setFlagged(await api<FlaggedPrompt[]>("/admin/prompts/flagged", { auth: { admin: true } }));
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        adminKeyStore.set(null);
        setKey(null);
        setMessage({ kind: "error", text: "کلید ادمین اشتباهه." });
      } else setMessage({ kind: "error", text: errorMessage(err) });
    }
  }, []);

  // sessionStorage is browser-only, so the stored key is picked up after mount.
  useEffect(() => {
    async function resume() {
      const stored = adminKeyStore.get();
      if (!stored) return;
      setKey(stored);
      await loadFlagged();
    }
    void resume();
  }, [loadFlagged]);

  function signIn(e: React.FormEvent) {
    e.preventDefault();
    adminKeyStore.set(keyInput.trim());
    setKey(keyInput.trim());
    setKeyInput("");
    setMessage(null);
    void loadFlagged();
  }

  async function download(format: string) {
    setBusy(true);
    setMessage(null);
    try {
      const qs = new URLSearchParams({ format, ...(region ? { region } : {}) });
      const res = await fetch(`/api/admin/export?${qs}`, { headers: { "x-admin-key": key ?? "" }, cache: "no-store" });
      if (!res.ok) throw new ApiError(res.status, res.statusText);
      const name = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? `${format}.txt`;
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setMessage({ kind: "error", text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  async function toggle(p: FlaggedPrompt) {
    try {
      await api(`/admin/prompts/${p.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: !p.isActive }),
        auth: { admin: true },
      });
      await loadFlagged();
    } catch (err) {
      setMessage({ kind: "error", text: errorMessage(err) });
    }
  }

  async function importFile(file: File) {
    setBusy(true);
    setMessage(null);
    try {
      const bank = JSON.parse(await file.text()) as unknown;
      const res = await post<{ added: number; skipped: number }>("/admin/prompts/import", bank, { admin: true });
      setMessage({ kind: "info", text: `${faNum(res.added)} جملهٔ جدید اضافه شد، ${faNum(res.skipped)} تا از قبل بود.` });
    } catch (err) {
      setMessage({
        kind: "error",
        text: err instanceof SyntaxError ? "فایل JSON معتبر نیست." : errorMessage(err),
      });
    } finally {
      setBusy(false);
    }
  }

  if (!key) {
    return (
      <form className="card" onSubmit={signIn}>
        <h1>مدیریت</h1>
        <label htmlFor="key">کلید ادمین</label>
        <input id="key" type="password" value={keyInput} onChange={(e) => setKeyInput(e.target.value)} autoComplete="off" />
        <div className="hint">فقط تا وقتی این تب بازه نگه داشته می‌شه.</div>
        {message && <div className={`alert alert-${message.kind}`} style={{ marginTop: 12 }}>{message.text}</div>}
        <button className="btn btn-primary" style={{ marginTop: 16 }} disabled={!keyInput.trim()}>
          ورود
        </button>
      </form>
    );
  }

  return (
    <div className="stack">
      <div className="row">
        <h1 style={{ margin: 0 }}>مدیریت</h1>
        <span className="spacer" />
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => {
            adminKeyStore.set(null);
            setKey(null);
          }}
        >
          خروج
        </button>
      </div>

      {message && <div className={`alert alert-${message.kind}`} role="alert">{message.text}</div>}

      <section className="card">
        <h2>خروجی داده‌ها</h2>
        <p className="muted small">
          فایل‌های CSV همون ستون‌های <code>data/curated/</code> پروژهٔ مدل رو دارن. هر ردیف منطقه
          (village) رو داره؛ گویش‌ها رو قاطی نکن.
        </p>
        <div className="field">
          <label htmlFor="region">منطقه</label>
          <select id="region" value={region} onChange={(e) => setRegion(e.target.value as Region | "")}>
            <option value="">همهٔ منطقه‌ها</option>
            {(Object.keys(REGION_LABELS) as Region[]).map((r) => (
              <option key={r} value={r}>
                {REGION_LABELS[r]}
              </option>
            ))}
          </select>
        </div>
        <div className="grid-2" style={{ marginTop: 16 }}>
          {FORMATS.map((f) => (
            <button key={f.format} type="button" className="btn btn-ghost" disabled={busy} onClick={() => download(f.format)}>
              ⬇ {f.label}
            </button>
          ))}
        </div>
      </section>

      <AdminTranslationReviews />

      <section className="card">
        <h2>اضافه کردن جمله</h2>
        <p className="muted small">
          یه فایل JSON با همون شکل <code>sentences.json</code> (<code>statements</code> و <code>qa</code>).
          جمله‌های تکراری نادیده گرفته می‌شن.
        </p>
        <input
          type="file"
          accept="application/json,.json"
          disabled={busy}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void importFile(f);
            e.target.value = "";
          }}
        />
      </section>

      <section className="card">
        <h2>جمله‌های علامت‌خورده</h2>
        <p className="muted small">جمله‌هایی که مشارکت‌کننده‌ها «طبیعی نیست» یا «رد» زدن. غیرفعال‌ها دیگه نشون داده نمی‌شن.</p>
        {!flagged ? (
          <div className="skeleton" />
        ) : flagged.length === 0 ? (
          <p className="muted">هنوز چیزی علامت نخورده.</p>
        ) : (
          <div className="table-wrap">
            <table className="board">
              <thead>
                <tr>
                  <th>جمله</th>
                  <th>طبیعی نیست</th>
                  <th>رد</th>
                  <th>ترجمه</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {flagged.map((p) => (
                  <tr key={p.id} style={{ opacity: p.isActive ? 1 : 0.5 }}>
                    <td>
                      {p.faText}
                      {p.faAnswer && <div className="muted small">{p.faAnswer}</div>}
                    </td>
                    <td>{faNum(p.unnatural)}</td>
                    <td>{faNum(p.skipped)}</td>
                    <td>{faNum(p.translationCount)}</td>
                    <td>
                      <button type="button" className="btn btn-ghost" style={{ minHeight: 32, padding: "2px 10px" }} onClick={() => toggle(p)}>
                        {p.isActive ? "غیرفعال" : "فعال"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
