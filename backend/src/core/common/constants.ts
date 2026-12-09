/**
 * Domain constants shared by the API and (by value) the frontend.
 * Changing a code here is a data change: existing rows keep the old code.
 */

/**
 * Where a contributor's Dashti comes from. The current dataset is western Dashti
 * (Shahniya, Bord Khun); other codes exist so other varieties stay separable and
 * are never mixed into the western set by accident. `dashti` = Dashti in general,
 * no single village given.
 */
export const REGIONS = ['shahniya', 'bordkhun', 'khormuj', 'kaki', 'dayyer', 'other'] as const;
export type Region = (typeof REGIONS)[number];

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

export const ADMIN_REVIEW_VERDICTS = ['approved', 'rejected'] as const;
export type AdminReviewVerdict = (typeof ADMIN_REVIEW_VERDICTS)[number];

/** A translation stops being offered for review once it has this many reviews. */
export const MAX_REVIEWS_PER_TRANSLATION = 2;

export const MAX_TEXT_LENGTH = 1000;
export const NICKNAME_MAX_LENGTH = 40;

/** Header that carries the anonymous contributor token issued at sign-up. */
export const CONTRIBUTOR_TOKEN_HEADER = 'x-contributor-token';

/**
 * Version of the rules in core/common/text.ts. Stored next to every verbatim submission,
 * so the normalized column can be recomputed or audited later. Bump when the rules change.
 */
export const NORMALIZATION_VERSION = 1;

/**
 * Consent notices shown at sign-up. The exact Persian text of each version is stored once in
 * the consent_notices table (see the migration that adds it). Add a new version, and a
 * migration that inserts its text, whenever the sign-up wording changes.
 */
export const CONSENT_VERSIONS = ['v1'] as const;
export type ConsentVersion = (typeof CONSENT_VERSIONS)[number];

/**
 * What each notice lets us do with the text, in the training repo's vocabulary
 * (South-Dashti-dialect src/dashti/data.py CONSENT_SCOPES). v1 says contributions are
 * published without a name and used to build and train an open model.
 */
export const CONSENT_SCOPE: Record<ConsentVersion, 'archive_only' | 'train' | 'train_publish'> = {
    v1: 'train_publish',
};
