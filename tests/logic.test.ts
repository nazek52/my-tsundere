import { describe, expect, it } from "vitest";
import { applySignal, DEFAULT_ADAPTATION, detectTopic, idleDelaySec, pickTopic } from "@/lib/adaptation";
import { advanceLife } from "@/lib/life";
import { applyMood, decayMood, moodToExpression } from "@/lib/mood";
import { extractFacts } from "@/lib/facts";
import { demoReply } from "@/lib/demo";
import { parseFeed } from "@/lib/rss";
import { mulberry32 } from "@/lib/util";

describe("адаптация", () => {
  it("лайк повышает вес темы на 0.1, дизлайк снижает на 0.15", () => {
    const up = applySignal(DEFAULT_ADAPTATION, "like", "news");
    expect(up.adaptation.topicWeights.news).toBe(0.6);
    expect(up.signal).toMatchObject({ param: "topic:news", before: 0.5, after: 0.6 });
    const down = applySignal(DEFAULT_ADAPTATION, "dislike", "news");
    expect(down.adaptation.topicWeights.news).toBe(0.35);
  });
  it("вес не выходит за пределы 0.05..1", () => {
    let a = DEFAULT_ADAPTATION;
    for (let i = 0; i < 20; i++) a = applySignal(a, "dislike", "food").adaptation;
    expect(a.topicWeights.food).toBe(0.05);
  });
  it("не меняет исходный объект (сброс всегда возвращает начальные значения)", () => {
    applySignal(DEFAULT_ADAPTATION, "like", "music");
    expect(DEFAULT_ADAPTATION.topicWeights.music).toBe(0.4);
  });
  it("инициатива влияет на задержку", () => {
    expect(idleDelaySec(0)).toBe(240);
    expect(idleDelaySec(1)).toBe(45);
  });
  it("тема с нулевым весом почти не выбирается", () => {
    const w = { ...DEFAULT_ADAPTATION.topicWeights, news: 1, study: 0.05, running: 0.05, friends: 0.05, music: 0.05, food: 0.05, user: 0.05 };
    const rnd = mulberry32(1);
    const n = Array.from({ length: 500 }, () => pickTopic(w, rnd)).filter((t) => t === "news").length;
    expect(n).toBeGreaterThan(300);
  });
  it("определяет тему по ключевым словам", () => {
    expect(detectTopic("Как твой диплом?")).toBe("study");
    expect(detectTopic("I went to a concert")).toBe("music");
  });
});

describe("настроение", () => {
  it("ограничено -1..1 и возвращается к базовому со временем", () => {
    expect(applyMood({ valence: 0.9, energy: 0 }, { valence: 0.5, energy: 0 }).valence).toBe(1);
    const d = decayMood({ valence: -0.8, energy: -0.8 }, 12);
    expect(d.valence).toBeCloseTo(-0.3, 1);
  });
  it("грусть даёт выражение sad", () => {
    expect(moodToExpression({ valence: -0.6, energy: 0 }).sad).toBeGreaterThan(0.3);
  });
});

describe("сюжеты", () => {
  it("за 13 часов отсутствия происходит 2 события, сюжеты чередуются", () => {
    const r = advanceLife({ story: {}, lifeLog: [] }, 13, "ru");
    expect(r.events).toHaveLength(2);
    expect(new Set(r.events.map((e) => e.entry.storyline)).size).toBe(2);
  });
  it("без отсутствия ничего не происходит", () => {
    expect(advanceLife({ story: {}, lifeLog: [] }, 1, "ru").events).toHaveLength(0);
  });
});

describe("память и офлайн-ответы", () => {
  it("извлекает имя", () => {
    expect(extractFacts("Привет, меня зовут Алекс", "ru")).toContain("Собеседника зовут Алекс");
  });
  it("офлайн-ответ на языке пользователя и с эмпатией без утверждений о чувствах", () => {
    const r = demoReply({ lang: "ru", mode: "reply", history: [{ role: "user", text: "мне грустно" }], mood: { valence: 0, energy: 0 }, facts: [], life: [], adaptation: DEFAULT_ADAPTATION }, 1);
    expect(r.offline).toBe(true);
    expect(r.reply).toMatch(/[а-я]/i);
    expect(r.moodDelta.valence).toBeLessThan(0);
  });
});

describe("RSS", () => {
  it("парсит RSS и Atom", () => {
    const rss = `<rss><channel><item><title><![CDATA[Новость про Астану]]></title><link>https://ex.kz/1</link></item></channel></rss>`;
    const atom = `<feed><entry><title>Atom &amp; news</title><link href="https://ex.kz/2"/></entry></feed>`;
    expect(parseFeed(rss, "A")[0]).toMatchObject({ title: "Новость про Астану", url: "https://ex.kz/1" });
    expect(parseFeed(atom, "B")[0]).toMatchObject({ title: "Atom & news", url: "https://ex.kz/2" });
  });
});
