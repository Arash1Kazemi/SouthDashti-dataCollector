// Mirrors the API's response shapes (backend/src/modules/*).

export type Region = "shahniya" | "bordkhun" | "khormuj" | "kaki" | "other";
export type AgeRange = "under18" | "18-30" | "31-50" | "51+";
export type TaskType = "statement" | "qa" | "review";

export interface Contributor {
  id: string;
  nickname: string;
  region: Region;
  isNative: boolean;
  ageRange: AgeRange;
  consentAt: string;
  createdAt: string;
}

export interface Progress {
  translations: number;
  reviews: number;
  skips: number;
}

export type Task =
  | { type: "statement"; promptId: number; category: string; faText: string }
  | { type: "qa"; promptId: number; category: string; faText: string; faAnswer: string }
  | {
      type: "review";
      translationId: number;
      kind: "statement" | "qa";
      category: string;
      faText: string;
      faAnswer: string | null;
      text: string;
      answerText: string | null;
    }
  | { type: "done" };

export interface PublicStats {
  prompts: { statement: number; qa: number; covered: number };
  translations: number;
  reviews: number;
  contributors: number;
  byRegion: { region: Region; contributors: number; translations: number }[];
  leaderboard: { nickname: string; region: Region; translations: number; reviews: number }[];
}

export interface FlaggedPrompt {
  id: number;
  kind: "statement" | "qa";
  faText: string;
  faAnswer: string | null;
  category: string;
  isActive: boolean;
  translationCount: number;
  unnatural: number;
  skipped: number;
}
