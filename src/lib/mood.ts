import type { Mood } from "./types";
import { clamp, round2 } from "./util";

export const BASELINE_MOOD: Mood = { valence: 0.2, energy: 0.3 };

export function applyMood(m: Mood, d: Mood, scale = 1): Mood {
  return {
    valence: round2(clamp(m.valence + d.valence * scale, -1, 1)),
    energy: round2(clamp(m.energy + d.energy * scale, -1, 1)),
  };
}

/** Между сессиями настроение плавно возвращается к базовому (половина пути за 12 часов). */
export function decayMood(m: Mood, hours: number): Mood {
  const k = 1 - Math.pow(0.5, hours / 12);
  return {
    valence: round2(m.valence + (BASELINE_MOOD.valence - m.valence) * k),
    energy: round2(m.energy + (BASELINE_MOOD.energy - m.energy) * k),
  };
}

export type ExpressionName = "happy" | "sad" | "angry" | "relaxed" | "surprised" | "neutral";

/** Настроение → выражение лица VRM-модели (веса 0..1). */
export function moodToExpression(m: Mood, flash?: ExpressionName | null): Record<ExpressionName, number> {
  const e: Record<ExpressionName, number> = { happy: 0, sad: 0, angry: 0, relaxed: 0, surprised: 0, neutral: 0 };
  // мягкую улыбку при хорошем настроении рисует Avatar3D, здесь только сильная радость
  if (m.valence > 0.45) e.happy = clamp((m.valence - 0.45) * 1.6, 0, 0.8);
  if (m.valence < -0.15) e.sad = clamp((-m.valence - 0.15) * 1.2, 0, 0.8);
  if (m.energy < -0.3 && m.valence > -0.3) e.relaxed = clamp(-m.energy - 0.3, 0, 0.6);
  if (m.valence < -0.4 && m.energy > 0.3) e.angry = 0.4;
  if (flash) e[flash] = Math.max(e[flash], 0.8);
  return e;
}

export function moodLabel(m: Mood, lang: "ru" | "en"): string {
  const ru = lang === "ru";
  if (m.valence > 0.5) return m.energy > 0.2 ? (ru ? "в восторге" : "excited") : ru ? "довольна и спокойна" : "content";
  if (m.valence > 0.15) return m.energy > 0.2 ? (ru ? "в хорошем настроении" : "in a good mood") : ru ? "спокойна" : "calm";
  if (m.valence > -0.15) return m.energy < -0.3 ? (ru ? "устала" : "tired") : ru ? "нейтрально" : "neutral";
  if (m.valence > -0.5) return m.energy > 0.3 ? (ru ? "раздражена" : "irritated") : ru ? "грустит" : "a bit down";
  return m.energy > 0.3 ? (ru ? "злится" : "upset") : ru ? "расстроена" : "sad";
}

/** Мини-словарь тональности для офлайн-режима и как запасной вариант. */
const POS = ["спасибо", "класс", "круто", "отлично", "супер", "люблю", "рад", "рада", "ура", "хорош", "прекрасн", "смешн", "thanks", "great", "awesome", "love", "glad", "cool", "nice", "happy", "haha", "ахах", "))", ":)"];
const NEG = ["плохо", "груст", "устал", "ненавиж", "бесит", "тупая", "дура", "скучн", "отстой", "печаль", "одинок", "sad", "tired", "hate", "stupid", "boring", "awful", "lonely", "bad", "((", ":("];
const RUDE = ["тупая", "дура", "заткнись", "идиот", "stupid", "shut up", "idiot"];

export function sentiment(text: string): { score: number; rude: boolean } {
  const t = text.toLowerCase();
  const p = POS.filter((w) => t.includes(w)).length;
  const n = NEG.filter((w) => t.includes(w)).length;
  const rude = RUDE.some((w) => t.includes(w));
  return { score: clamp((p - n) / 2, -1, 1), rude };
}

export function sentimentToMoodDelta(text: string): Mood {
  const { score, rude } = sentiment(text);
  if (rude) return { valence: -0.3, energy: 0.2 };
  return { valence: round2(score * 0.15), energy: round2(Math.abs(score) * 0.05) };
}
