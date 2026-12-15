/**
 * Эмоции Аи — короткие яркие состояния поверх фонового настроения (valence/energy).
 * Настроение меняется медленно, эмоция вспыхивает от конкретной реплики и затухает.
 * Если продолжать грубить обиженной или грустной Ае, она плачет.
 * Обида и слёзы — особые эмоции: она не проходит сама, пока пользователь не извинится
 * (или пока не пройдёт OFFENDED_MAX_MS).
 */
import type { Lang } from "@/data/character";
import { sentiment } from "./mood";
import { clamp } from "./util";

export const EMOTIONS = ["neutral", "joy", "sadness", "anger", "disgust", "flirt", "embarrassed", "offended", "crying", "surprise"] as const;
export type Emotion = (typeof EMOTIONS)[number];

export interface EmotionState {
  name: Emotion;
  /** 0..1 — сила эмоции в момент `since` */
  intensity: number;
  since: number;
}

export const NEUTRAL: EmotionState = { name: "neutral", intensity: 0, since: 0 };
/** Эмоция по умолчанию: лёгкая радость (Ая по натуре весёлая). */
export const DEFAULT_EMOTION: EmotionState = { name: "joy", intensity: 0.3, since: 0 };
/** Порог, ниже которого радость считается фоновой, а не вспышкой. */
export const BASE_INTENSITY = 0.3;

/** Сколько живёт вспышка эмоции (кроме обиды). */
export const EMOTION_FADE_MS = 90_000;
/** Обида проходит сама только через 15 минут. */
export const OFFENDED_MAX_MS = 15 * 60_000;

export const EMOTION_LABELS: Record<Emotion, Record<Lang, string>> = {
  neutral: { ru: "спокойна", en: "calm" },
  joy: { ru: "радуется", en: "happy" },
  sadness: { ru: "грустит", en: "sad" },
  anger: { ru: "злится", en: "angry" },
  disgust: { ru: "противно", en: "disgusted" },
  flirt: { ru: "флиртует", en: "flirty" },
  embarrassed: { ru: "смущена", en: "embarrassed" },
  offended: { ru: "обиделась", en: "offended" },
  crying: { ru: "плачет", en: "crying" },
  surprise: { ru: "удивлена", en: "surprised" },
};

export const EMOTION_EMOJI: Record<Emotion, string> = {
  neutral: "🙂",
  joy: "😄",
  sadness: "😢",
  anger: "😠",
  disgust: "🤢",
  flirt: "😉",
  embarrassed: "😳",
  offended: "😤",
  crying: "😭",
  surprise: "😮",
};

/**
 * Текущая эмоция с учётом затухания. Когда вспышка проходит, Ая возвращается
 * к фоновой радости (DEFAULT_EMOTION).
 */
export function currentEmotion(e: EmotionState | undefined, now = Date.now()): EmotionState {
  if (!e || e.name === "neutral") return DEFAULT_EMOTION;
  const age = now - e.since;
  // обида и слёзы не проходят сами (только извинение или долгое время)
  if (e.name === "offended" || e.name === "crying") return age < OFFENDED_MAX_MS ? e : DEFAULT_EMOTION;
  const k = 1 - age / EMOTION_FADE_MS;
  const faded = { ...e, intensity: clamp(e.intensity * k, 0, 1) };
  // радость затухает до фоновой, остальные эмоции — до фоновой радости
  if (e.name === "joy") return faded.intensity > BASE_INTENSITY ? faded : DEFAULT_EMOTION;
  if (k <= 0.05) return DEFAULT_EMOTION;
  return faded;
}

/* ---------- Характер, который пользователь настраивает сам ---------- */

export interface Personality {
  /** 0 — сдержанная, 1 — очень тёплая */
  warmth: number;
  /** 0 — серьёзная, 1 — постоянно шутит */
  humor: number;
  /** 0 — мягкая, 1 — дерзкая и прямолинейная */
  sass: number;
  /** 0 — не флиртует, 1 — игриво флиртует */
  flirt: number;
  /** 0 — не обидчивая, 1 — очень обидчивая */
  touchiness: number;
  /** Свободное описание от пользователя, до 200 символов */
  custom: string;
}

export const DEFAULT_PERSONALITY: Personality = { warmth: 0.7, humor: 0.5, sass: 0.4, flirt: 0.5, touchiness: 0.5, custom: "" };

export const PERSONALITY_TRAITS = ["warmth", "humor", "sass", "flirt", "touchiness"] as const;
export type Trait = (typeof PERSONALITY_TRAITS)[number];

export const TRAIT_LABELS: Record<Trait, Record<Lang, [string, string, string]>> = {
  warmth: { ru: ["Теплота", "сдержанная", "очень тёплая"], en: ["Warmth", "reserved", "very warm"] },
  humor: { ru: ["Юмор", "серьёзная", "шутит всё время"], en: ["Humor", "serious", "jokes a lot"] },
  sass: { ru: ["Дерзость", "мягкая", "дерзкая"], en: ["Sass", "gentle", "sassy"] },
  flirt: { ru: ["Флирт", "не флиртует", "игривая"], en: ["Flirt", "never", "playful"] },
  touchiness: { ru: ["Обидчивость", "не обижается", "легко обижается"], en: ["Touchiness", "thick-skinned", "easily hurt"] },
};

/* ---------- Определение эмоции по реплике (офлайн-правила) ---------- */

export function isApology(text: string): boolean {
  const t = ` ${text.toLowerCase()} `;
  return APOLOGY.some((w) => t.includes(w));
}

const has = (t: string, words: string[]) => words.some((w) => t.includes(w));

const APOLOGY = ["прости", "извини", "сорри", "простите", "извините", "мне жаль", "виноват", "sorry", "apologi", "my bad", "forgive"];
const COMPLIMENT = ["красивая", "красотка", "милая", "симпатичная", "умница", "ты классная", "ты лучшая", "нравишься", "обожаю тебя", "cute", "beautiful", "pretty", "gorgeous", "you're the best", "i like you", "adorable"];
const FLIRTY = ["свидание", "поцелу", "люблю тебя", "влюб", "обнять", "обнимаш", "встретимся", "date", "kiss", "love you", "crush", "hug"];
const DISGUST = ["фу", "фу,", "гадость", "мерзк", "отврат", "тошнит", "тараканы", "черви", "плесень", "сопли", "gross", "disgusting", "yuck", "ew ", "eww", "cockroach", "vomit"];
const INJUSTICE = ["несправедлив", "обманул", "кинул", "украл", "уволил", "не выплатил", "издевает", "унизил", "cheated", "stole", "fired me", "unfair", "ripped off"];
const ANGER = ["бесишь", "надоела", "достала", "ты бесполезн", "ты глупая", "annoying", "useless", "you're dumb"];
const SAD = ["умер", "умерла", "погиб", "груст", "одинок", "плачу", "расстал", "уволили", "died", "lonely", "crying", "broke up", "got fired"];
const SURPRISE = ["представляешь", "не поверишь", "прикинь", "вау", "ничего себе", "guess what", "wow", "no way", "can you believe"];

/**
 * Эмоция Аи в ответ на реплику пользователя.
 * Характер влияет на исход: обидчивая обижается, флиртующая отвечает флиртом, а не смущением.
 */
export function detectEmotion(text: string, p: Personality, prev: EmotionState | undefined, now = Date.now()): EmotionState {
  const t = ` ${text.toLowerCase()} `;
  const cur = currentEmotion(prev, now);
  const s = sentiment(text);
  const mk = (name: Emotion, intensity: number): EmotionState => ({ name, intensity: clamp(intensity, 0, 1), since: now });

  const rude = s.rude || has(t, ANGER);
  // плачущая успокаивается после извинения, но ещё грустит
  if (cur.name === "crying") {
    if (has(t, APOLOGY)) return mk("sadness", 0.6);
    return { ...cur };
  }
  // грубость в ответ на обиду или грусть доводит до слёз
  if (rude && (cur.name === "offended" || cur.name === "sadness")) return mk("crying", 1);
  // обиженная Ая прощает только после извинения
  if (cur.name === "offended") {
    if (has(t, APOLOGY)) return mk("joy", 0.55);
    return { ...cur };
  }
  if (rude && cur.name === "anger") return mk("offended", 0.9);
  if (rude) {
    // обидчивая обижается, необидчивая злится
    return p.touchiness >= 0.35 ? mk("offended", 0.6 + p.touchiness * 0.4) : mk("anger", 0.7 + p.sass * 0.3);
  }
  // несправедливость по отношению к собеседнику злит Аю «за него»
  if (has(t, INJUSTICE)) return mk("anger", 0.7 + p.sass * 0.3);
  if (has(t, DISGUST)) return mk("disgust", 0.85);
  if (has(t, FLIRTY)) return p.flirt >= 0.45 ? mk("flirt", 0.6 + p.flirt * 0.4) : mk("embarrassed", 0.9);
  if (has(t, COMPLIMENT)) return p.flirt >= 0.6 ? mk("flirt", 0.8) : mk("embarrassed", 0.75 + (1 - p.sass) * 0.25);
  if (has(t, SAD)) return mk("sadness", 0.6 + p.warmth * 0.4);
  if (has(t, SURPRISE) || /!\?|\?!/.test(t)) return mk("surprise", 0.8);
  if (s.score > 0) return mk("joy", clamp(0.5 + s.score * 0.25, 0, 1));
  return cur;
}

/** Проверка ответа LLM: неизвестная эмоция превращается в neutral. */
export function parseEmotion(name: unknown, intensity: unknown, now = Date.now()): EmotionState | null {
  if (typeof name !== "string" || !(EMOTIONS as readonly string[]).includes(name)) return null;
  const i = Number(intensity);
  return { name: name as Emotion, intensity: clamp(Number.isFinite(i) ? i : 0.7, 0, 1), since: now };
}

/**
 * Как эмоция от реплики сдвигает фоновое настроение (при силе 1).
 * Так настроение меняется после каждого сообщения, а не только от явных слов.
 */
const MOOD_SHIFT: Record<Emotion, { valence: number; energy: number }> = {
  neutral: { valence: 0, energy: 0 },
  joy: { valence: 0.2, energy: 0.1 },
  sadness: { valence: -0.2, energy: -0.1 },
  crying: { valence: -0.35, energy: -0.15 },
  anger: { valence: -0.2, energy: 0.25 },
  disgust: { valence: -0.1, energy: 0.05 },
  flirt: { valence: 0.2, energy: 0.15 },
  embarrassed: { valence: 0.1, energy: 0.05 },
  offended: { valence: -0.3, energy: 0.1 },
  surprise: { valence: 0.05, energy: 0.2 },
};

export function emotionMoodShift(e: EmotionState | undefined): { valence: number; energy: number } {
  if (!e || (e.name === "joy" && e.intensity <= BASE_INTENSITY)) return { valence: 0, energy: 0 };
  const m = MOOD_SHIFT[e.name];
  return { valence: Math.round(m.valence * e.intensity * 100) / 100, energy: Math.round(m.energy * e.intensity * 100) / 100 };
}
