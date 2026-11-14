"use client";

import { useEffect, useRef, useState } from "react";
import { categoryLabel } from "@/lib/labels";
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
  onAction: (action: TaskAction) => void;
}

/** The current task. Remounted (via key) for every new task, so local state resets. */
export function TaskCard({ task, busy, onAction }: Props) {
  if (task.type === "review") return <ReviewTask task={task} busy={busy} onAction={onAction} />;
  return <TranslateTask task={task} busy={busy} onAction={onAction} />;
}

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

function Header({ title, category }: { title: string; category: string }) {
  return (
    <div className="task-kind">
      <strong>{title}</strong>
      <span className="pill">{categoryLabel(category)}</span>
    </div>
  );
}

function Source({ label, text }: { label: string; text: string }) {
  return (
    <div className="source">
      <div className="source-label">{label}</div>
      <p className="source-text">{text}</p>
    </div>
  );
}

function TranslateTask({
  task,
  busy,
  onAction,
}: {
  task: Extract<Task, { type: "statement" | "qa" }>;
  busy: boolean;
  onAction: (a: TaskAction) => void;
}) {
  const isQa = task.type === "qa";
  const [text, setText] = useState("");
  const [answer, setAnswer] = useState("");
  // Contributors sometimes paste the Persian back. Allow it (some sentences really are the
  // same in Dashti) but make them confirm once.
  const [confirmSame, setConfirmSame] = useState(false);

  const same = (a: string, b: string) => a.trim().replace(/\s+/g, " ") === b.trim().replace(/\s+/g, " ");
  const identical = same(text, task.faText) || (isQa && same(answer, task.faAnswer));
  const ready = text.trim() !== "" && (!isQa || answer.trim() !== "");

  function submit() {
    if (!ready || busy) return;
    if (identical && !confirmSame) {
      setConfirmSame(true);
      return;
    }
    onAction({ kind: "translate", promptId: task.promptId, text, answerText: isQa ? answer : undefined });
  }
  const onKeyDown = useSubmitShortcut(submit);

  return (
    <section className="card" onKeyDown={onKeyDown}>
      <Header title={isQa ? "سؤال و جواب" : "یه جمله"} category={task.category} />

      <div className="block">
        <Source label={isQa ? "سؤال به فارسی" : "به فارسی"} text={task.faText} />
        <label htmlFor="t-text">{isQa ? "همین سؤال به دشتی" : "به دشتی خودت"}</label>
        <textarea
          id="t-text"
          value={text}
          autoFocus
          maxLength={1000}
          onChange={(e) => {
            setText(e.target.value);
            setConfirmSame(false);
          }}
        />
      </div>

      {isQa && (
        <div className="block">
          <Source label="جواب به فارسی" text={task.faAnswer} />
          <label htmlFor="t-answer">همین جواب به دشتی</label>
          <textarea
            id="t-answer"
            value={answer}
            maxLength={1000}
            onChange={(e) => {
              setAnswer(e.target.value);
              setConfirmSame(false);
            }}
          />
        </div>
      )}

      {confirmSame && (
        <div className="alert alert-warn" role="alert" style={{ marginTop: 14 }}>
          این دقیقاً همون فارسیه. اگه تو دشتی هم واقعاً همین‌طوری می‌گن، دوباره «ثبت» رو بزن.
        </div>
      )}

      <div className="actions">
        <button type="button" className="btn btn-primary" disabled={!ready || busy} onClick={submit}>
          {busy ? "در حال ثبت…" : "ثبت و بعدی"}
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          disabled={busy}
          onClick={() => onAction({ kind: "skip", promptId: task.promptId, reason: "skip" })}
        >
          رد کن
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          disabled={busy}
          title="این جمله با طرز حرف زدن دشتی‌ها جور درنمیاد"
          onClick={() => onAction({ kind: "skip", promptId: task.promptId, reason: "unnatural" })}
        >
          تو دشتی این‌طوری نمی‌گن
        </button>
      </div>
      <div className="kbd-hint">
        <kbd>Ctrl</kbd> + <kbd>Enter</kbd> برای ثبت
      </div>
    </section>
  );
}

function ReviewTask({
  task,
  busy,
  onAction,
}: {
  task: Extract<Task, { type: "review" }>;
  busy: boolean;
  onAction: (a: TaskAction) => void;
}) {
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
    <section className="card" onKeyDown={onKeyDown}>
      <Header title="بررسی" category={task.category} />
      <p className="muted small">یکی از هم‌ولایتی‌هات این رو نوشته. به نظرت درسته و طبیعیه؟</p>

      <div className="block">
        <Source label={isQa ? "سؤال به فارسی" : "به فارسی"} text={task.faText} />
        {editing ? (
          <>
            <label htmlFor="r-text">نسخهٔ درست به دشتی</label>
            <textarea id="r-text" value={text} autoFocus maxLength={1000} onChange={(e) => setText(e.target.value)} />
          </>
        ) : (
          <div className="source">
            <div className="source-label">نوشته به دشتی</div>
            <p className="dashti-text">{task.text}</p>
          </div>
        )}
      </div>

      {isQa && task.faAnswer && (
        <div className="block">
          <Source label="جواب به فارسی" text={task.faAnswer} />
          {editing ? (
            <>
              <label htmlFor="r-answer">جواب درست به دشتی</label>
              <textarea id="r-answer" value={answer} maxLength={1000} onChange={(e) => setAnswer(e.target.value)} />
            </>
          ) : (
            <div className="source">
              <div className="source-label">جواب به دشتی</div>
              <p className="dashti-text">{task.answerText}</p>
            </div>
          )}
        </div>
      )}

      {editing ? (
        <>
          <div className="actions">
            <button type="button" className="btn btn-primary" disabled={!ready || busy} onClick={submitEdit}>
              {busy ? "در حال ثبت…" : "ثبت اصلاح"}
            </button>
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setEditing(false)}>
              انصراف
            </button>
          </div>
          <div className="kbd-hint">
            <kbd>Ctrl</kbd> + <kbd>Enter</kbd> برای ثبت
          </div>
        </>
      ) : (
        <div className="actions">
          <button type="button" className="btn btn-success" disabled={busy} onClick={() => vote("up")}>
            👍 درسته
          </button>
          <button type="button" className="btn btn-danger" disabled={busy} onClick={() => vote("down")}>
            👎 غلطه
          </button>
          <button type="button" className="btn btn-accent" disabled={busy} onClick={() => setEditing(true)}>
            ✏️ درستش می‌کنم
          </button>
          <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => onAction({ kind: "pass" })}>
            مطمئن نیستم
          </button>
        </div>
      )}
    </section>
  );
}
