// Per-tab drafts in sessionStorage, so typed text survives a visit to the guide,
// a reload or a failed save. Never holds anything sensitive.
import type { Task } from "./types";

function read<T>(key: string): T | null {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private mode / blocked storage: drafts just don't survive a reload.
  }
}

/** The task on screen and what the contributor has typed for it. */
export interface TaskDraft {
  task: Exclude<Task, { type: "done" }>;
  text: string;
  answer: string;
}

const TASK_KEY = "dashti.taskDraft";
export const taskDraft = {
  get: () => read<TaskDraft>(TASK_KEY),
  set: (d: TaskDraft | null) => write(TASK_KEY, d),
};

/** The kind of work the contributor picked this tab: "statement", "qa", "review" or "all". */
const MODE_KEY = "dashti.mode";
export const modeDraft = {
  get: () => read<string>(MODE_KEY),
  set: (m: string | null) => write(MODE_KEY, m),
};

export interface JoinDraft {
  nickname: string;
  region: string;
  isNative: boolean | null;
  ageRange: string;
  consent: boolean;
}

const JOIN_KEY = "dashti.joinDraft";
export const joinDraft = {
  get: () => read<JoinDraft>(JOIN_KEY),
  set: (d: JoinDraft | null) => write(JOIN_KEY, d),
};
