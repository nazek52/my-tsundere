import { DEFAULT_ADAPTATION } from "./adaptation";
import { BASELINE_MOOD } from "./mood";
import { DEFAULT_PERSONALITY } from "./emotion";
import type { AppState } from "./types";

/** Всё состояние хранится в localStorage браузера под этим ключом. */
export const STORAGE_KEY = "zhivoy-sobesednik:v1";

export function initialState(lang: "ru" | "en" = "ru"): AppState {
  const now = Date.now();
  return {
    version: 1,
    lang,
    messages: [],
    mood: { ...BASELINE_MOOD },
    moodLog: [],
    facts: [],
    story: {},
    lifeLog: [],
    adaptation: structuredClone(DEFAULT_ADAPTATION),
    signals: [],
    seenNews: [],
    lastVisit: now,
    createdAt: now,
    personality: { ...DEFAULT_PERSONALITY },
    chatCount: 1,
  };
}

export function loadState(): AppState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as AppState;
    if (s.version !== 1) return null;
    // мягкая миграция: добавляем недостающие поля
    const base = initialState(s.lang);
    return { ...base, ...s, personality: { ...base.personality, ...s.personality }, adaptation: { ...base.adaptation, ...s.adaptation, topicWeights: { ...base.adaptation.topicWeights, ...s.adaptation?.topicWeights } } };
  } catch {
    return null;
  }
}

export function saveState(s: AppState): boolean {
  try {
    // ограничиваем объём: последние 300 сообщений и 200 сигналов
    const trimmed: AppState = { ...s, messages: s.messages.slice(-300), signals: s.signals.slice(-200), moodLog: s.moodLog.slice(-100) };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
    return true;
  } catch {
    return false;
  }
}
