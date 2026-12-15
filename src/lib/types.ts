import type { Lang, Topic } from "@/data/character";
import type { EmotionState, Personality } from "./emotion";

export interface NewsItem {
  id: string;
  title: string;
  url: string;
  source: string;
  published?: string;
  /** true — пример из локального файла (сеть недоступна), не реальная свежая новость. */
  sample?: boolean;
}

export type MessageKind = "chat" | "initiative" | "news" | "life" | "error";

export interface ChatMessage {
  id: string;
  role: "user" | "aya";
  text: string;
  ts: number;
  kind: MessageKind;
  topic?: Topic;
  news?: NewsItem;
  /** Ответ сгенерирован офлайн-движком (без LLM). */
  offline?: boolean;
  feedback?: "up" | "down";
  /** Для сообщений-ошибок: id пользовательского сообщения, которое можно переотправить. */
  retryOf?: string;
}

export interface Mood {
  /** -1 грустно … +1 радостно */
  valence: number;
  /** -1 устала … +1 бодрая */
  energy: number;
}

export interface MoodChange {
  ts: number;
  before: Mood;
  after: Mood;
  reason: string;
}

export interface Fact {
  id: string;
  about: "user" | "aya";
  text: string;
  ts: number;
}

export interface LifeEntry {
  id: string;
  storyline: string;
  step: number;
  ts: number;
  shared: boolean;
}

export interface Adaptation {
  topicWeights: Record<Topic, number>;
  /** 0..1: как часто Ая сама начинает разговор */
  initiative: number;
  /** 0..1: длина ответов (0 — коротко, 1 — подробно) */
  verbosity: number;
}

export type SignalKind =
  | "like"
  | "dislike"
  | "change_topic"
  | "shorter"
  | "longer"
  | "initiative_answered"
  | "initiative_ignored";

export interface Signal {
  id: string;
  ts: number;
  kind: SignalKind;
  /** Какой параметр изменился, например "topic:news" или "initiative". */
  param: string;
  before: number;
  after: number;
  /** Сообщение, к которому относится сигнал (для объяснения в панели). */
  messageId?: string;
}

export interface AppState {
  version: 1;
  lang: Lang;
  messages: ChatMessage[];
  mood: Mood;
  moodLog: MoodChange[];
  facts: Fact[];
  /** индекс следующего шага по каждому сюжету */
  story: Record<string, number>;
  lifeLog: LifeEntry[];
  adaptation: Adaptation;
  signals: Signal[];
  seenNews: string[];
  lastVisit: number;
  createdAt: number;
  /** текущая яркая эмоция (затухает со временем, обида — до извинения) */
  emotion?: EmotionState;
  /** характер, который пользователь настроил сам */
  personality: Personality;
  /** сколько раз начинали новый чат (старые сообщения удаляются, память остаётся) */
  chatCount?: number;
}

export interface ChatRequest {
  lang: Lang;
  mode: "reply" | "initiative";
  topic?: Topic;
  history: { role: "user" | "aya"; text: string }[];
  mood: Mood;
  facts: string[];
  life: string[];
  adaptation: Adaptation;
  news?: NewsItem;
  personality: Personality;
  emotion?: EmotionState;
}

export interface ChatResponse {
  reply: string;
  topic: Topic;
  moodDelta: Mood;
  userFacts: string[];
  offline: boolean;
  /** эмоция, с которой Ая отвечает */
  emotion?: EmotionState;
  /** причина офлайн-режима, если он включился */
  note?: string;
}
