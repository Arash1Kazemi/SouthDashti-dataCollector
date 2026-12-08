"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Task } from "@/lib/types";

export type TaskAction =
  | { kind: "translate"; promptId: number; text: string; answerText?: string }
  | { kind: "skip"; promptId: number; reason: "skip" | "unnatural" }
  | {
      kind: "review";
      translationId: number;
      verdict: "up" | "down" | "edit";
      editedText?: string;
      editedAnswerText?: string;
    }
  | { kind: "pass" };

interface Props {
  task: Exclude<Task, { type: "done" }>;
  busy: boolean;
  /** Why the last save failed. The typed text stays; the main button becomes a retry. */
  saveError: string | null;
  /** Text restored from an earlier visit (guide, reload, failed save). */
  initialText?: string;
  initialAnswer?: string;
  /** Called on every keystroke so the parent can keep a draft. */
  onDraft: (text: string, answer: string) => void;
  onAction: (action: TaskAction) => void;
}

/** The current task. Remounted (via key) for every new task, so local state resets. */
export function TaskCard(props: Props) {
  if (props.task.type === "review") return <ReviewTask {...props} task={props.task} />;
  return <TranslateTask {...props} task={props.task} />;
}

const LEAVE_TYPED = "متنی که نوشته‌اید پاک می‌شود. برویم سراغ جملهٔ دیگر؟";

/** Submits on Ctrl/Cmd+Enter from any field in the card. */
function useSubmitShortcut(submit: () => void) {
  const ref = useRef(submit);
  useEffect(() => {
    ref.current = submit;
  });
  return (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      ref.current();
    }
  };
}

/**
 * The task heading takes focus on mount, so screen readers and keyboard users
 * start at the new prompt. It is not a field, so the phone keyboard stays closed.
 */
function TaskHeading({ children }: { children: React.ReactNode }) {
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

function SaveError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div className="alert alert-error" role="alert" style={{ marginTop: 16 }}>
      <strong>جمله ثبت نشد.</strong> {message} متن‌تان سر جایش است؛ دوباره «ثبت» را بزنید.
    </div>
  );
}

/** Below this visible height we take it that the phone keyboard is open. */
const KEYBOARD_OPEN_BELOW = 600;
/** Longest time the question is held in place after the tap (some keyboards open slowly). */
const KEYBOARD_HOLD_MS = 4000;

/**
 * Phone keyboard: when it opens, scroll so the task's question sits at the top of what is
 * left of the screen, with the Persian sentence, the box and the submit button below it,
 * wherever the page was scrolled. For a later box (a Q&A answer) its own block goes on top.
 *
 * While the keyboard opens, the browser scrolls the box into view on its own, sometimes
 * more than a second after the tap. So the question is held in place on every resize or
 * scroll the person didn't make, until they drag the page, start typing, leave the box,
 * or KEYBOARD_HOLD_MS passes. Tall screens (no keyboard) are left alone.
 */
function revealBlock(e: React.FocusEvent<HTMLTextAreaElement>) {
  const box = e.currentTarget;
  const card = box.closest(".task");
  const block = box.closest(".block");
  const target = card && block && card.querySelector(".block") !== block ? block : (card ?? block);
  if (!target) return;
  const viewport = window.visualViewport;

  const reveal = () => {
    if (document.activeElement !== box) return;
    const visible = viewport?.height ?? window.innerHeight;
    if (visible < KEYBOARD_OPEN_BELOW) target.scrollIntoView({ block: "start" });
  };
  const timers = [100, 300, 600, 1000, 1500, 2500].map((ms) => window.setTimeout(reveal, ms));
  viewport?.addEventListener("resize", reveal);
  viewport?.addEventListener("scroll", reveal);
  window.addEventListener("scroll", reveal, { passive: true });

  const stop = () => {
    viewport?.removeEventListener("resize", reveal);
    viewport?.removeEventListener("scroll", reveal);
    window.removeEventListener("scroll", reveal);
    timers.forEach((t) => window.clearTimeout(t));
    window.clearTimeout(cap);
    document.removeEventListener("touchmove", stop);
    box.removeEventListener("input", stop);
    box.removeEventListener("blur", stop);
  };
  const cap = window.setTimeout(stop, KEYBOARD_HOLD_MS);
  // The person takes over: they drag the page, or type (then the browser follows the caret).
  document.addEventListener("touchmove", stop, { passive: true });
  box.addEventListener("input", stop);
  box.addEventListener("blur", stop);
}

function KbdHint() {
  return (
    <div className="kbd-hint">
      <kbd>Ctrl</kbd> + <kbd>Enter</kbd> برای ثبت
    </div>
  );
}

function TranslateTask({
  task,
  busy,
  saveError,
  initialText = "",
  initialAnswer = "",
  onDraft,
  onAction,
}: Omit<Props, "task"> & { task: Extract<Task, { type: "statement" | "qa" }> }) {
  const isQa = task.type === "qa";
  const [text, setText] = useState(initialText);
  const [answer, setAnswer] = useState(initialAnswer);
  // Contributors sometimes paste the Persian back. Allow it (some sentences really are the
  // same in Dashti) but make them confirm once.
  const [confirmSame, setConfirmSame] = useState(false);
  const [missing, setMissing] = useState(false);

  const same = (a: string, b: string) => a.trim().replace(/\s+/g, " ") === b.trim().replace(/\s+/g, " ");
  const identical = same(text, task.faText) || (isQa && same(answer, task.faAnswer));
  const ready = text.trim() !== "" && (!isQa || answer.trim() !== "");
  const typed = text.trim() !== "" || answer.trim() !== "";

  function update(nextText: string, nextAnswer: string) {
    setText(nextText);
    setAnswer(nextAnswer);
    setConfirmSame(false);
    setMissing(false);
    onDraft(nextText, nextAnswer);
  }

  function submit() {
    if (busy) return;
    if (!ready) {
      setMissing(true);
      return;
    }
    if (identical && !confirmSame) {
      setConfirmSame(true);
      return;
    }
    onAction({ kind: "translate", promptId: task.promptId, text, answerText: isQa ? answer : undefined });
  }
  const onKeyDown = useSubmitShortcut(submit);

  function skip(reason: "skip" | "unnatural") {
    if (typed && !window.confirm(LEAVE_TYPED)) return;
    onAction({ kind: "skip", promptId: task.promptId, reason });
  }

  return (
    <section className="card task" onKeyDown={onKeyDown} aria-labelledby="task-title">
      <TaskHeading>
        <span id="task-title">
          {isQa ? "این سؤال و جواب را به دشتی چطور می‌گویید؟" : "این جمله را به دشتی چطور می‌گویید؟"}
        </span>
      </TaskHeading>

      <div className="block">
        {isQa && <div className="source-label">سؤال</div>}
        <p className="prompt" lang="fa">
          {task.faText}
        </p>
        <label htmlFor="t-text">
          {isQa ? "سؤال را همان‌طور که در خانه می‌پرسید بنویسید." : "همان‌طور که در خانه می‌گویید بنویسید."}
        </label>
        <textarea
          id="t-text"
          value={text}
          onFocus={revealBlock}
          maxLength={1000}
          dir="rtl"
          aria-invalid={(missing && text.trim() === "") || undefined}
          onChange={(e) => update(e.target.value, answer)}
        />
      </div>

      {isQa && (
        <div className="block">
          <div className="source-label">جواب</div>
          <p className="prompt" lang="fa">
            {task.faAnswer}
          </p>
          <label htmlFor="t-answer">جواب را هم همان‌طور که در خانه می‌گویید بنویسید.</label>
          <textarea
            id="t-answer"
            value={answer}
            onFocus={revealBlock}
            maxLength={1000}
            dir="rtl"
            aria-invalid={(missing && answer.trim() === "") || undefined}
            onChange={(e) => update(text, e.target.value)}
          />
        </div>
      )}

      {missing && (
        <div className="alert alert-warn" role="alert" style={{ marginTop: 16 }}>
          {isQa ? "هم سؤال و هم جواب را به دشتی بنویسید، بعد «ثبت» را بزنید." : "اول جمله را به دشتی بنویسید، بعد «ثبت جمله» را بزنید."}
        </div>
      )}

      {confirmSame && (
        <div className="alert alert-warn" role="alert" style={{ marginTop: 16 }}>
          این دقیقاً همان فارسی است. اگر در دشتی هم واقعاً همین‌طور می‌گویند، دوباره «ثبت» را بزنید.
        </div>
      )}

      <SaveError message={saveError} />

      <div className="actions-stack">
        <button type="button" className="btn btn-primary btn-block btn-lg" disabled={busy} onClick={submit}>
          {busy ? "در حال ثبت…" : saveError ? "دوباره ثبت کنید" : isQa ? "ثبت سؤال و جواب" : "ثبت جمله"}
        </button>
        <button type="button" className="btn btn-ghost btn-block" disabled={busy} onClick={() => skip("skip")}>
          {isQa ? "رفتن به سؤال دیگر" : "رفتن به جملهٔ دیگر"}
        </button>
      </div>
      <KbdHint />

      <div className="task-help">
        <Link href="/guide">راهنمای نوشتن</Link>
        <details className="report">
          <summary>گزارش مشکل جمله</summary>
          <p className="small">
            اگر این جملهٔ فارسی برای یک دشتی‌زبان عجیب است یا اصلاً این‌طور گفته نمی‌شود، گزارش کنید
            تا از فهرست برداریم.
          </p>
          <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => skip("unnatural")}>
            این جمله در دشتی این‌طور گفته نمی‌شود
          </button>
        </details>
      </div>
    </section>
  );
}

function ReviewTask({
  task,
  busy,
  saveError,
  onAction,
}: Omit<Props, "task"> & { task: Extract<Task, { type: "review" }> }) {
  const isQa = task.kind === "qa";
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(task.text);
  const [answer, setAnswer] = useState(task.answerText ?? "");

  const changed = text.trim() !== task.text || (isQa && answer.trim() !== (task.answerText ?? ""));
  const ready = editing && changed && text.trim() !== "" && (!isQa || answer.trim() !== "");

  function submitEdit() {
    if (!ready || busy) return;
    onAction({
      kind: "review",
      translationId: task.translationId,
      verdict: "edit",
      editedText: text,
      editedAnswerText: isQa ? answer : undefined,
    });
  }
  const onKeyDown = useSubmitShortcut(submitEdit);
  const vote = (verdict: "up" | "down") => onAction({ kind: "review", translationId: task.translationId, verdict });

  return (
    <section className="card task" onKeyDown={onKeyDown} aria-labelledby="task-title">
      <TaskHeading>
        <span id="task-title">در منطقهٔ شما این‌طور می‌گویند؟</span>
      </TaskHeading>
      <p className="muted">یکی از هم‌ولایتی‌هایتان این را نوشته است.</p>

      <div className="block">
        <div className="source-label">{isQa ? "سؤال به فارسی" : "به فارسی"}</div>
        <p className="prompt prompt-sm">{task.faText}</p>
        {editing ? (
          <>
            <label htmlFor="r-text">نسخهٔ درست به دشتی</label>
            <textarea id="r-text" value={text} maxLength={1000} dir="rtl" onFocus={revealBlock} onChange={(e) => setText(e.target.value)} />
          </>
        ) : (
          <>
            <div className="source-label">نوشته به دشتی</div>
            <p className="dashti-text">{task.text}</p>
          </>
        )}
      </div>

      {isQa && task.faAnswer && (
        <div className="block">
          <div className="source-label">جواب به فارسی</div>
          <p className="prompt prompt-sm">{task.faAnswer}</p>
          {editing ? (
            <>
              <label htmlFor="r-answer">جواب درست به دشتی</label>
              <textarea id="r-answer" value={answer} maxLength={1000} dir="rtl" onFocus={revealBlock} onChange={(e) => setAnswer(e.target.value)} />
            </>
          ) : (
            <>
              <div className="source-label">جواب به دشتی</div>
              <p className="dashti-text">{task.answerText}</p>
            </>
          )}
        </div>
      )}

      {saveError && (
        <div className="alert alert-error" role="alert" style={{ marginTop: 16 }}>
          <strong>نظرتان ثبت نشد.</strong> {saveError} دوباره امتحان کنید.
        </div>
      )}

      {editing ? (
        <>
          <div className="actions-stack">
            <button type="button" className="btn btn-primary btn-block btn-lg" disabled={!ready || busy} onClick={submitEdit}>
              {busy ? "در حال ثبت…" : "ثبت اصلاح"}
            </button>
            <button type="button" className="btn btn-ghost btn-block" disabled={busy} onClick={() => setEditing(false)}>
              انصراف
            </button>
          </div>
          <KbdHint />
        </>
      ) : (
        <div className="review-actions">
          <button type="button" className="btn btn-success" disabled={busy} onClick={() => vote("up")}>
            بله، درست است
          </button>
          <button type="button" className="btn btn-accent" disabled={busy} onClick={() => setEditing(true)}>
            درستش می‌کنم
          </button>
          <button type="button" className="btn btn-danger" disabled={busy} onClick={() => vote("down")}>
            نه، غلط است
          </button>
          <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => onAction({ kind: "pass" })}>
            مطمئن نیستم
          </button>
        </div>
      )}
    </section>
  );
}
