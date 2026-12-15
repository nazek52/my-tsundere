import { CHARACTER } from "@/data/character";
import type { AppState, LifeEntry, Mood } from "./types";
import { uid } from "./util";

/** Каждые 6 часов отсутствия в жизни Аи происходит одно событие (не больше 2 за раз). */
export const HOURS_PER_EVENT = 6;
export const MAX_EVENTS_PER_VISIT = 2;

export interface LifeEvent {
  entry: LifeEntry;
  text: string;
  mood: Mood;
}

/**
 * Продвигает сюжеты. Выбирается сюжет, который дольше всех стоял на месте.
 * Чистая функция: возвращает новые события и новый прогресс.
 */
export function advanceLife(state: Pick<AppState, "story" | "lifeLog">, hoursAway: number, lang: "ru" | "en", force = 0): { events: LifeEvent[]; story: Record<string, number> } {
  const story = { ...state.story };
  const count = Math.min(MAX_EVENTS_PER_VISIT, Math.max(force, Math.floor(hoursAway / HOURS_PER_EVENT)));
  const events: LifeEvent[] = [];
  const lastTouched = (id: string) => {
    const e = [...state.lifeLog, ...events.map((x) => x.entry)].filter((l) => l.storyline === id);
    return e.length ? e[e.length - 1].ts : 0;
  };
  for (let i = 0; i < count; i++) {
    const open = CHARACTER.storylines.filter((s) => (story[s.id] ?? 0) < s.steps.length);
    if (!open.length) break;
    open.sort((a, b) => lastTouched(a.id) - lastTouched(b.id));
    const s = open[0];
    const stepIdx = story[s.id] ?? 0;
    const step = s.steps[stepIdx];
    story[s.id] = stepIdx + 1;
    events.push({
      entry: { id: uid(), storyline: s.id, step: stepIdx, ts: Date.now() + i, shared: false },
      text: step.text[lang],
      mood: step.mood,
    });
  }
  return { events, story };
}

export function lifeText(e: LifeEntry, lang: "ru" | "en"): string {
  const s = CHARACTER.storylines.find((x) => x.id === e.storyline);
  return s?.steps[e.step]?.text[lang] ?? "";
}

/** Краткая сводка для промпта: последние события по каждому сюжету. */
export function lifeSummary(log: LifeEntry[], lang: "ru" | "en"): string[] {
  return log.slice(-5).map((e) => lifeText(e, lang));
}
