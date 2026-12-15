import { TOPICS, TOPIC_KEYWORDS, type Topic } from "@/data/character";
import type { Adaptation, Signal, SignalKind } from "./types";
import { clamp, round2, uid } from "./util";

/**
 * Начальные параметры адаптации. Сброс возвращает именно их.
 * Веса тем 0.05..1: чем выше, тем чаще Ая сама заводит разговор на эту тему.
 */
export const DEFAULT_ADAPTATION: Adaptation = {
  topicWeights: { news: 0.5, study: 0.6, running: 0.4, friends: 0.5, music: 0.4, food: 0.3, user: 0.6 },
  initiative: 0.5,
  verbosity: 0.5,
};

/** Правила изменения. Все шаги видны в панели «Адаптация». */
export const RULES = {
  like: { param: "topic", delta: +0.1 },
  dislike: { param: "topic", delta: -0.15 },
  change_topic: { param: "topic", delta: -0.1 },
  shorter: { param: "verbosity", delta: -0.15 },
  longer: { param: "verbosity", delta: +0.15 },
  initiative_answered: { param: "initiative", delta: +0.05 },
  initiative_ignored: { param: "initiative", delta: -0.1 },
} as const satisfies Record<SignalKind, { param: string; delta: number }>;

export const LIMITS = { topicMin: 0.05, topicMax: 1, paramMin: 0, paramMax: 1 };

export function applySignal(
  a: Adaptation,
  kind: SignalKind,
  topic?: Topic,
  messageId?: string,
): { adaptation: Adaptation; signal: Signal | null } {
  const rule = RULES[kind];
  const next: Adaptation = { ...a, topicWeights: { ...a.topicWeights } };
  let param: string;
  let before: number;
  let after: number;
  if (rule.param === "topic") {
    if (!topic) return { adaptation: a, signal: null };
    param = `topic:${topic}`;
    before = a.topicWeights[topic];
    after = round2(clamp(before + rule.delta, LIMITS.topicMin, LIMITS.topicMax));
    next.topicWeights[topic] = after;
  } else {
    const key = rule.param as "initiative" | "verbosity";
    param = key;
    before = a[key];
    after = round2(clamp(before + rule.delta, LIMITS.paramMin, LIMITS.paramMax));
    next[key] = after;
  }
  return { adaptation: next, signal: { id: uid(), ts: Date.now(), kind, param, before, after, messageId } };
}

/** Взвешенный выбор темы для инициативы. */
export function pickTopic(weights: Record<Topic, number>, rnd: () => number, exclude?: Topic): Topic {
  const items = TOPICS.filter((t) => t !== exclude);
  const total = items.reduce((s, t) => s + weights[t], 0);
  let r = rnd() * total;
  for (const t of items) {
    r -= weights[t];
    if (r <= 0) return t;
  }
  return items[items.length - 1];
}

/** Через сколько секунд молчания Ая начнёт разговор сама: 240с при 0 … 45с при 1. */
export function idleDelaySec(initiative: number) {
  return Math.round(240 - 195 * clamp(initiative, 0, 1));
}

/** Определение темы по ключевым словам. */
export function detectTopic(text: string): Topic | null {
  const t = " " + text.toLowerCase() + " ";
  let best: Topic | null = null;
  let bestScore = 0;
  for (const topic of TOPICS) {
    if (topic === "user") continue;
    const score = TOPIC_KEYWORDS[topic].filter((k) => t.includes(k)).length;
    if (score > bestScore) {
      best = topic;
      bestScore = score;
    }
  }
  if (!best && TOPIC_KEYWORDS.user.some((k) => t.includes(" " + k))) return "user";
  return best;
}
