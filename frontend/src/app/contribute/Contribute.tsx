"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { JoinForm } from "@/components/JoinForm";
import { TaskCard, type TaskAction } from "@/components/TaskCard";
import { api, ApiError, errorMessage, post, tokenStore } from "@/lib/api";
import { faNum, REGION_LABELS } from "@/lib/labels";
import type { Contributor, Progress, Task, TaskType } from "@/lib/types";

type Mode = "all" | TaskType;

const MODES: { mode: Mode; label: string; nativeOnly?: boolean }[] = [
  { mode: "all", label: "همه‌چی" },
  { mode: "statement", label: "جمله" },
  { mode: "qa", label: "سؤال و جواب" },
  { mode: "review", label: "بررسی", nativeOnly: true },
];

type Phase = "loading" | "join" | "ready";

export function Contribute() {
  const [phase, setPhase] = useState<Phase>("loading");
  const [me, setMe] = useState<Contributor | null>(null);
  const [progress, setProgress] = useState<Progress>({ translations: 0, reviews: 0, skips: 0 });
  const [session, setSession] = useState(0);
  const [mode, setMode] = useState<Mode>("all");
  const [task, setTask] = useState<Task | null>(null);
  const [taskKey, setTaskKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  // Reviews the contributor passed on ("not sure") this session, so they aren't shown again right away.
  const passed = useRef(new Set<number>());

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 1800);
  };

  const signOut = useCallback(() => {
    tokenStore.set(null);
    setMe(null);
    setTask(null);
    setPhase("join");
  }, []);

  const loadTask = useCallback(
    async (m: Mode) => {
      setError(null);
      setTask(null);
      try {
        const query = m === "all" ? "" : `?type=${m}`;
        let next = await api<Task>(`/tasks/next${query}`, { auth: { contributor: true } });
        for (let i = 0; i < 3 && next.type === "review" && passed.current.has(next.translationId); i++) {
          next = await api<Task>(`/tasks/next${query}`, { auth: { contributor: true } });
        }
        setTask(next);
        setTaskKey((k) => k + 1);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) return signOut();
        setError(errorMessage(err));
      }
    },
    [signOut],
  );

  // Resume an existing contributor from the stored token.
  // Storage is only readable in the browser, so this can't be initial state.
  useEffect(() => {
    async function resume() {
      if (!tokenStore.get()) {
        setPhase("join");
        return;
      }
      try {
        const res = await api<{ contributor: Contributor; progress: Progress }>("/contributors/me", {
          auth: { contributor: true },
        });
        setMe(res.contributor);
        setProgress(res.progress);
        setPhase("ready");
        await loadTask("all");
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) signOut();
        else {
          setError(errorMessage(err));
          setPhase("ready");
        }
      }
    }
    void resume();
  }, [loadTask, signOut]);

  function onJoined(c: Contributor) {
    setMe(c);
    setProgress({ translations: 0, reviews: 0, skips: 0 });
    setPhase("ready");
    void loadTask("all");
  }

  function changeMode(m: Mode) {
    setMode(m);
    void loadTask(m);
  }

  async function onAction(action: TaskAction) {
    if (action.kind === "pass") {
      if (task?.type === "review") passed.current.add(task.translationId);
      return loadTask(mode);
    }
    setBusy(true);
    setError(null);
    try {
      if (action.kind === "translate") {
        await post("/translations", { promptId: action.promptId, text: action.text, answerText: action.answerText }, { contributor: true });
        setProgress((p) => ({ ...p, translations: p.translations + 1 }));
        setSession((s) => s + 1);
        showToast("ثبت شد، دستت درد نکنه!");
      } else if (action.kind === "skip") {
        await post("/skips", { promptId: action.promptId, reason: action.reason }, { contributor: true });
        setProgress((p) => ({ ...p, skips: p.skips + 1 }));
        showToast(action.reason === "unnatural" ? "ممنون، علامت زدیم." : "رد شد.");
      } else {
        await post(
          "/reviews",
          {
            translationId: action.translationId,
            verdict: action.verdict,
            editedText: action.editedText,
            editedAnswerText: action.editedAnswerText,
          },
          { contributor: true },
        );
        setProgress((p) => ({ ...p, reviews: p.reviews + 1 }));
        setSession((s) => s + 1);
        showToast("نظرت ثبت شد!");
      }
      await loadTask(mode);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return signOut();
      // Already done (409) or no longer valid (403/404): just move on.
      if (err instanceof ApiError && [403, 404, 409].includes(err.status)) {
        await loadTask(mode);
      } else {
        setError(errorMessage(err));
      }
    } finally {
      setBusy(false);
    }
  }

  if (phase === "loading") {
    return (
      <div className="card stack" aria-busy>
        <div className="skeleton" style={{ width: "50%" }} />
        <div className="skeleton" />
        <div className="skeleton" style={{ height: 96 }} />
      </div>
    );
  }

  if (phase === "join" || !me) return <JoinForm onJoined={onJoined} />;

  const modes = MODES.filter((m) => !m.nativeOnly || me.isNative);

  return (
    <>
      <div className="me-bar">
        <span className="who">سلام {me.nickname}!</span>
        <span className="pill">{REGION_LABELS[me.region]}</span>
        <span className="spacer" />
        <span className="pill pill-strong">{faNum(progress.translations)} ترجمه</span>
        {me.isNative && <span className="pill pill-strong">{faNum(progress.reviews)} بررسی</span>}
      </div>

      <div className="tabs" role="group" aria-label="نوع کار">
        {modes.map((m) => (
          <button key={m.mode} type="button" aria-pressed={mode === m.mode} onClick={() => changeMode(m.mode)}>
            {m.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="alert alert-error" role="alert" style={{ marginBottom: 16 }}>
          {error}{" "}
          <button type="button" className="btn btn-ghost" style={{ minHeight: 32, padding: "2px 10px" }} onClick={() => loadTask(mode)}>
            دوباره
          </button>
        </div>
      )}

      {!task && !error && (
        <div className="card stack" aria-busy>
          <div className="skeleton" style={{ width: "30%" }} />
          <div className="skeleton" style={{ height: 60 }} />
          <div className="skeleton" style={{ height: 96 }} />
        </div>
      )}

      {task?.type === "done" && (
        <div className="card center">
          <h2>این بخش فعلاً تموم شد! 🎉</h2>
          <p className="muted">
            {mode === "review"
              ? "فعلاً چیزی برای بررسی از منطقهٔ تو نمونده. بعداً سر بزن."
              : "همهٔ جمله‌های این بخش رو انجام دادی. یه بخش دیگه رو امتحان کن."}
          </p>
          {mode !== "all" && (
            <button type="button" className="btn btn-primary" onClick={() => changeMode("all")}>
              برو سراغ همه‌چی
            </button>
          )}
        </div>
      )}

      {task && task.type !== "done" && <TaskCard key={taskKey} task={task} busy={busy} onAction={onAction} />}

      <div className="row small muted" style={{ marginTop: 16 }}>
        {session > 0 && <span>این دفعه: {faNum(session)} مورد</span>}
        <span className="spacer" />
        <Link href="/guide">راهنمای نوشتن</Link>
      </div>

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </>
  );
}
