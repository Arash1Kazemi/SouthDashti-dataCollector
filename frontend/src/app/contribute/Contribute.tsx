"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { JoinForm } from "@/components/JoinForm";
import { TaskCard, type TaskAction } from "@/components/TaskCard";
import { api, ApiError, errorMessage, post, tokenStore } from "@/lib/api";
import { modeDraft, taskDraft } from "@/lib/draft";
import { faNum } from "@/lib/labels";
import type { Contributor, Progress, Task, TaskType } from "@/lib/types";

type Mode = "all" | TaskType;
type OpenTask = Exclude<Task, { type: "done" }>;

const MODES: { mode: Mode; label: string; about: string; nativeOnly?: boolean }[] = [
  { mode: "statement", label: "جمله", about: "یک جملهٔ فارسی را به دشتی بنویسید." },
  { mode: "qa", label: "سؤال و جواب", about: "یک سؤال و جوابش را، هر کدام جدا، به دشتی بنویسید." },
  {
    mode: "review",
    label: "بررسی",
    about: "نوشتهٔ یک هم‌ولایتی را ببینید و بگویید در منطقهٔ شما همین‌طور می‌گویند یا نه.",
    nativeOnly: true,
  },
  { mode: "all", label: "همه‌چیز با هم", about: "هر بار یکی از این کارها، برای تنوع." },
];
const isMode = (m: string | null): m is Mode => MODES.some((x) => x.mode === m);

type View =
  | { name: "loading" }
  | { name: "join" }
  | { name: "task" }
  | { name: "saved"; kind: "translation" | "review"; text?: string; answer?: string; already: boolean }
  | { name: "empty" }
  | { name: "choose" };

export function Contribute() {
  const [view, setView] = useState<View>({ name: "loading" });
  const [me, setMe] = useState<Contributor | null>(null);
  const [progress, setProgress] = useState<Progress>({ translations: 0, reviews: 0, skips: 0 });
  // New contributors start with a plain sentence; other kinds come from «انتخاب نوع کار».
  const [mode, setMode] = useState<Mode>("statement");
  const [task, setTask] = useState<OpenTask | null>(null);
  const [taskKey, setTaskKey] = useState(0);
  const [restored, setRestored] = useState<{ text: string; answer: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // Reviews the contributor passed on ("not sure") this session, so they aren't shown again right away.
  const passed = useRef(new Set<number>());
  // What is typed in the current task, so switching away can ask first.
  const typed = useRef(false);

  const signOut = useCallback(() => {
    tokenStore.set(null);
    setMe(null);
    setTask(null);
    setView({ name: "join" });
  }, []);

  const loadTask = useCallback(
    async (m: Mode) => {
      setLoadError(null);
      setSaveError(null);
      setRestored(null);
      setTask(null);
      typed.current = false;
      taskDraft.set(null);
      setView({ name: "task" });
      try {
        const query = m === "all" ? "" : `?type=${m}`;
        let next = await api<Task>(`/tasks/next${query}`, { auth: { contributor: true } });
        for (let i = 0; i < 3 && next.type === "review" && passed.current.has(next.translationId); i++) {
          next = await api<Task>(`/tasks/next${query}`, { auth: { contributor: true } });
        }
        if (next.type === "done") {
          setView({ name: "empty" });
          return;
        }
        setTask(next);
        setTaskKey((k) => k + 1);
        taskDraft.set({ task: next, text: "", answer: "" });
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) return signOut();
        setLoadError(errorMessage(err));
      }
    },
    [signOut],
  );

  const refreshProgress = useCallback(async () => {
    try {
      const res = await api<{ progress: Progress }>("/contributors/me", { auth: { contributor: true } });
      setProgress(res.progress);
    } catch {
      // Only the counters are stale; nothing to tell the contributor.
    }
  }, []);

  // Resume an existing contributor from the stored token, and the task they were on.
  // Storage is only readable in the browser, so this can't be initial state.
  const resume = useCallback(async () => {
    if (!tokenStore.get()) {
      setView({ name: "join" });
      return;
    }
    const savedMode = modeDraft.get();
    const m: Mode = isMode(savedMode) ? savedMode : "statement";
    setMode(m);
    try {
      const res = await api<{ contributor: Contributor; progress: Progress }>("/contributors/me", {
        auth: { contributor: true },
      });
      setMe(res.contributor);
      setProgress(res.progress);
      const draft = taskDraft.get();
      if (draft) {
        setTask(draft.task);
        setRestored({ text: draft.text, answer: draft.answer });
        typed.current = (draft.text + draft.answer).trim() !== "";
        setTaskKey((k) => k + 1);
        setView({ name: "task" });
      } else {
        await loadTask(m);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) signOut();
      else {
        // Profile didn't load; any typed draft stays in storage for the retry.
        setLoadError(errorMessage(err));
        setView({ name: "task" });
      }
    }
  }, [loadTask, signOut]);

  useEffect(() => {
    async function start() {
      await resume();
    }
    void start();
  }, [resume]);

  function onJoined(c: Contributor) {
    setMe(c);
    setProgress({ translations: 0, reviews: 0, skips: 0 });
    setMode("statement");
    modeDraft.set("statement");
    void loadTask("statement");
  }

  function chooseMode(m: Mode) {
    setMode(m);
    modeDraft.set(m);
    void loadTask(m);
  }

  function openChooser() {
    if (view.name === "task" && typed.current && !window.confirm("متنی که نوشته‌اید پاک می‌شود. ادامه می‌دهید؟")) {
      return;
    }
    setView({ name: "choose" });
  }

  function onDraft(text: string, answer: string) {
    if (!task) return;
    typed.current = (text + answer).trim() !== "";
    taskDraft.set({ task, text, answer });
  }

  async function onAction(action: TaskAction) {
    setNotice(null);
    if (action.kind === "pass") {
      if (task?.type === "review") passed.current.add(task.translationId);
      return loadTask(mode);
    }
    if (action.kind === "skip") {
      // Best effort: a failed skip only means the prompt may come back later.
      setBusy(true);
      try {
        await post("/skips", { promptId: action.promptId, reason: action.reason }, { contributor: true });
        setProgress((p) => ({ ...p, skips: p.skips + 1 }));
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) return signOut();
      } finally {
        setBusy(false);
      }
      if (action.reason === "unnatural") setNotice("سپاسگزاریم؛ مشکل آن جمله را ثبت کردیم.");
      return loadTask(mode);
    }

    setBusy(true);
    setSaveError(null);
    const kind = action.kind === "translate" ? "translation" : "review";
    const text = action.kind === "translate" ? action.text : action.editedText;
    const answer = action.kind === "translate" ? action.answerText : action.editedAnswerText;
    try {
      if (action.kind === "translate") {
        await post(
          "/translations",
          { promptId: action.promptId, text: action.text, answerText: action.answerText },
          { contributor: true },
        );
        setProgress((p) => ({ ...p, translations: p.translations + 1 }));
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
      }
      taskDraft.set(null);
      typed.current = false;
      setView({ name: "saved", kind, text, answer, already: false });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return signOut();
      if (err instanceof ApiError && err.status === 409) {
        // An earlier attempt reached the server but its reply was lost. It counts once.
        taskDraft.set(null);
        typed.current = false;
        void refreshProgress();
        setView({ name: "saved", kind, text, answer, already: true });
      } else if (err instanceof ApiError && (err.status === 403 || err.status === 404)) {
        setNotice(
          kind === "translation"
            ? "آن جمله دیگر در فهرست نیست و ثبت نشد. جملهٔ دیگری آوردیم."
            : "آن نوشته دیگر برای بررسی در دسترس نیست. مورد دیگری آوردیم.",
        );
        await loadTask(mode);
      } else {
        // Keep the task and the typed text; the card turns its button into a retry.
        setSaveError(errorMessage(err));
      }
    } finally {
      setBusy(false);
    }
  }

  if (view.name === "loading") {
    return (
      <div className="card stack" aria-busy>
        <div className="skeleton" style={{ width: "50%" }} />
        <div className="skeleton" />
        <div className="skeleton" style={{ height: 96 }} />
      </div>
    );
  }

  if (view.name !== "join" && !me && loadError) {
    return (
      <LoadError message={loadError} onRetry={() => {
          setLoadError(null);
          void resume();
        }} />
    );
  }

  if (view.name === "join" || !me) return <JoinForm onJoined={onJoined} />;

  const modes = MODES.filter((m) => !m.nativeOnly || me.isNative);
  const contributed = progress.translations + progress.reviews > 0;

  return (
    <>
      <div className="me-bar">
        <span className="who">سلام {me.nickname}</span>
        <span className="spacer" />
        <span className="pill">{faNum(progress.translations)} جمله</span>
        {me.isNative && <span className="pill">{faNum(progress.reviews)} بررسی</span>}
        {view.name === "task" && contributed && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={openChooser}>
            نوع کار
          </button>
        )}
      </div>

      {notice && (
        <div className="alert alert-info" role="status" style={{ marginBottom: 16 }}>
          {notice}
        </div>
      )}

      {view.name === "task" && loadError && <LoadError message={loadError} onRetry={() => void loadTask(mode)} />}

      {view.name === "task" && !loadError && !task && (
        <div className="card stack" aria-busy>
          <div className="skeleton" style={{ width: "60%" }} />
          <div className="skeleton" style={{ height: 72 }} />
          <div className="skeleton" style={{ height: 120 }} />
        </div>
      )}

      {view.name === "task" && !loadError && task && (
        <TaskCard
          key={taskKey}
          task={task}
          busy={busy}
          saveError={saveError}
          initialText={restored?.text}
          initialAnswer={restored?.answer}
          onDraft={onDraft}
          onAction={onAction}
        />
      )}

      {view.name === "saved" && <Saved view={view} onNext={() => loadTask(mode)} onChoose={openChooser} />}

      {view.name === "empty" && (
        <section className="card stack">
          <FocusHeading>
            {mode === "review" ? "فعلاً چیزی برای بررسی نمانده" : "فعلاً کاری از این نوع نمانده"}
          </FocusHeading>
          <p>
            {mode === "review"
              ? "نوشتهٔ تازه‌ای از منطقهٔ شما برای بررسی نیست. بعداً سر بزنید."
              : mode === "statement"
                ? "همهٔ جمله‌هایی که الان داریم را نوشته‌اید یا از کنارشان گذشته‌اید. سپاسگزاریم! می‌توانید کار دیگری انتخاب کنید یا برای امروز تمام کنید."
                : "همهٔ موردهای این بخش را انجام داده‌اید. سپاسگزاریم! می‌توانید کار دیگری انتخاب کنید یا برای امروز تمام کنید."}
          </p>
          <ModeList modes={modes.filter((m) => m.mode !== mode)} onChoose={chooseMode} />
          <Link href="/" className="btn btn-ghost btn-block">
            پایان برای امروز
          </Link>
        </section>
      )}

      {view.name === "choose" && (
        <section className="card stack">
          <FocusHeading>انتخاب نوع کار</FocusHeading>
          <ModeList modes={modes} current={mode} onChoose={chooseMode} />
        </section>
      )}

      <Withdraw onWithdrawn={signOut} />
    </>
  );
}

/** Lets a contributor take back their consent. Everything they wrote leaves future exports. */
function Withdraw({ onWithdrawn }: { onWithdrawn: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function withdraw() {
    if (!window.confirm("مطمئنید؟ جمله‌ها و بررسی‌هایتان دیگر در هیچ خروجی و آموزشی استفاده نمی‌شوند و این نام مستعار بسته می‌شود.")) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await post("/contributors/me/withdraw", {}, { contributor: true });
      taskDraft.set(null);
      modeDraft.set(null);
      onWithdrawn();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="report withdraw">
      <summary>پس گرفتن رضایت</summary>
      <p className="small">
        اگر دیگر نمی‌خواهید نوشته‌هایتان استفاده شود، رضایت‌تان را پس بگیرید. از این به بعد جمله‌ها و
        اصلاح‌هایتان از همهٔ خروجی‌ها و آموزش‌های بعدی کنار گذاشته می‌شوند.
      </p>
      {error && (
        <div className="alert alert-error" role="alert" style={{ marginBottom: 12 }}>
          {error}
        </div>
      )}
      <button type="button" className="btn btn-danger" disabled={busy} onClick={withdraw}>
        {busy ? "یک لحظه…" : "پس گرفتن رضایت"}
      </button>
    </details>
  );
}

/** Loading failed (not saving): nothing typed is at stake, so retry just loads again. */
function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="card stack" role="alert">
      <h1 className="task-title">جمله بارگیری نشد</h1>
      <p>{message}</p>
      <button type="button" className="btn btn-primary btn-block btn-lg" onClick={onRetry}>
        دوباره تلاش کنید
      </button>
      <Link href="/" className="btn btn-ghost btn-block">
        پایان برای امروز
      </Link>
    </div>
  );
}

function FocusHeading({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);
  return (
    <h1 ref={ref} tabIndex={-1} className="task-title">
      {children}
    </h1>
  );
}

function Saved({
  view,
  onNext,
  onChoose,
}: {
  view: Extract<View, { name: "saved" }>;
  onNext: () => void;
  onChoose: () => void;
}) {
  const isTranslation = view.kind === "translation";
  return (
    <section className="card stack saved" role="status">
      <FocusHeading>
        <span className="saved-mark" aria-hidden>
          ✓
        </span>{" "}
        {isTranslation ? "جمله‌تان ثبت شد. سپاسگزاریم." : "نظرتان ثبت شد. سپاسگزاریم."}
      </FocusHeading>
      {view.already && (
        <p>
          این را پیش‌تر فرستاده بودید و همان موقع به دست ما رسیده بود؛ فقط یک بار شمرده می‌شود.
        </p>
      )}
      {view.text && (
        <div className="source">
          <div className="source-label">آنچه فرستادید</div>
          <p className="dashti-text">{view.text}</p>
          {view.answer && <p className="dashti-text">{view.answer}</p>}
        </div>
      )}
      <button type="button" className="btn btn-primary btn-block btn-lg" onClick={onNext}>
        {isTranslation ? "نوشتن جملهٔ بعدی" : "بررسی بعدی"}
      </button>
      <div className="review-actions" style={{ marginTop: 10 }}>
        <button type="button" className="btn btn-ghost" onClick={onChoose}>
          انتخاب نوع کار
        </button>
        <Link href="/" className="btn btn-ghost">
          پایان برای امروز
        </Link>
      </div>
    </section>
  );
}

function ModeList({
  modes,
  current,
  onChoose,
}: {
  modes: typeof MODES;
  current?: Mode;
  onChoose: (m: Mode) => void;
}) {
  return (
    <ul className="mode-list">
      {modes.map((m) => (
        <li key={m.mode}>
          <button type="button" className="mode-option" aria-current={m.mode === current || undefined} onClick={() => onChoose(m.mode)}>
            <strong>{m.label}</strong>
            <span>{m.about}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
