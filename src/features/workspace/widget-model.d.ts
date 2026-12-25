import type { WorkspaceSnapshot } from "./runtime";
export function widgetSnapshot(
  snapshot: WorkspaceSnapshot,
  now?: number,
  locale?: string,
): {
  version: number;
  updatedAt: number;
  language: string;
  twelveHour: boolean;
  sundayFirst: boolean;
  appearance: string;
  dayStartMinutes: number;
  ai: { provider: string; model: string };
  appliedOperations: string[];
  savedMeals: {
    name: string;
    grams?: number;
    calories: number;
    protein: number;
    fat: number;
    carbs: number;
    estimated: boolean;
  }[];
  recentMeals: {
    name: string;
    grams?: number;
    calories: number;
    protein: number;
    fat: number;
    carbs: number;
    estimated: boolean;
  }[];
  days: {
    date: string;
    items: {
      kind: string;
      id: number;
      title: string;
      start: string;
      end: string;
      duration: number;
      done: boolean;
      tone: string;
    }[];
    total: number;
    calories: number;
    foodTarget: number;
  }[];
};
