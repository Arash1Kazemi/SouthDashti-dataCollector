/**
 * Domain constants shared by the API and (by value) the frontend.
 * Changing a code here is a data change: existing rows keep the old code.
 */

/**
 * Where a contributor's Dashti comes from. The current dataset is western Dashti
 * (Shahniya, Bord Khun); other codes exist so other varieties stay separable and
 * are never mixed into the western set by accident.
 */
export const REGIONS = ['shahniya', 'bordkhun', 'khormuj', 'kaki', 'other'] as const;
export type Region = (typeof REGIONS)[number];

export const AGE_RANGES = ['under18', '18-30', '31-50', '51+'] as const;
export type AgeRange = (typeof AGE_RANGES)[number];

/** statement: one Persian sentence. qa: a Persian question + answer, both translated. */
export const PROMPT_KINDS = ['statement', 'qa'] as const;
export type PromptKind = (typeof PROMPT_KINDS)[number];

export const TASK_TYPES = ['statement', 'qa', 'review'] as const;
export type TaskType = (typeof TASK_TYPES)[number];

/** Share of each task type served when the contributor doesn't pick one. */
export const TASK_WEIGHTS: Record<TaskType, number> = {
    statement: 0.5,
    qa: 0.35,
    review: 0.15,
};

/** skip: too hard / not sure. unnatural: the Persian sentence doesn't fit how Dashti speakers talk. */
export const SKIP_REASONS = ['skip', 'unnatural'] as const;
export type SkipReason = (typeof SKIP_REASONS)[number];

/** edit carries a corrected Dashti text and counts against the original. */
export const REVIEW_VERDICTS = ['up', 'down', 'edit'] as const;
export type ReviewVerdict = (typeof REVIEW_VERDICTS)[number];

/** A translation stops being offered for review once it has this many reviews. */
export const MAX_REVIEWS_PER_TRANSLATION = 2;

export const MAX_TEXT_LENGTH = 1000;
export const NICKNAME_MAX_LENGTH = 40;

/** Header that carries the anonymous contributor token issued at sign-up. */
export const CONTRIBUTOR_TOKEN_HEADER = 'x-contributor-token';
