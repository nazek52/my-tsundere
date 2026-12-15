import { describe, expect, it } from "vitest";
import { applySignal, DEFAULT_ADAPTATION, detectTopic, idleDelaySec, pickTopic } from "@/lib/adaptation";
import { advanceLife } from "@/lib/life";
import { applyMood, decayMood, moodToExpression } from "@/lib/mood";
import { currentEmotion, DEFAULT_PERSONALITY, detectEmotion } from "@/lib/emotion";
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
    const r = demoReply({ lang: "ru", mode: "reply", history: [{ role: "user", text: "мне грустно" }], mood: { valence: 0, energy: 0 }, facts: [], life: [], adaptation: DEFAULT_ADAPTATION, personality: DEFAULT_PERSONALITY }, 1);
    expect(r.offline).toBe(true);
    expect(r.reply).toMatch(/[а-я]/i);
    expect(r.moodDelta.valence).toBeLessThan(0);
  });
});

describe("эмоции и обида", () => {
  const P = DEFAULT_PERSONALITY;
  it("грубость обижает обидчивую и злит необидчивую", () => {
    expect(detectEmotion("ты тупая", P, undefined, 1000).name).toBe("offended");
    expect(detectEmotion("ты тупая", { ...P, touchiness: 0.1 }, undefined, 1000).name).toBe("anger");
  });
  it("обида держится до извинения, потом прощает", () => {
    const off = detectEmotion("ты тупая", P, undefined, 1000);
    expect(detectEmotion("как дела?", P, off, 5000).name).toBe("offended");
    expect(detectEmotion("прости меня", P, off, 6000).name).toBe("joy");
  });
  it("грубость к обиженной доводит до слёз, извинение успокаивает", () => {
    const off = detectEmotion("ты тупая", P, undefined, 1000);
    const cry = detectEmotion("заткнись", P, off, 2000);
    expect(cry.name).toBe("crying");
    expect(detectEmotion("ну и ладно", P, cry, 3000).name).toBe("crying");
    expect(detectEmotion("извини, пожалуйста", P, cry, 4000).name).toBe("sadness");
  });
  it("комплимент смущает, а при высоком флирте вызывает флирт", () => {
    expect(detectEmotion("ты такая милая", P, undefined, 1000).name).toBe("embarrassed");
    expect(detectEmotion("ты такая милая", { ...P, flirt: 0.8 }, undefined, 1000).name).toBe("flirt");
  });
  it("несправедливость злит, флирт при флирте ≥ 0.45 вызывает флирт", () => {
    expect(detectEmotion("начальник меня обманул и не выплатил зарплату", P, undefined, 1000).name).toBe("anger");
    expect(detectEmotion("пойдём на свидание?", P, undefined, 1000).name).toBe("flirt");
    expect(detectEmotion("пойдём на свидание?", { ...P, flirt: 0.2 }, undefined, 1000).name).toBe("embarrassed");
  });
  it("вспышка эмоции затухает, обида — нет", () => {
    expect(currentEmotion({ name: "anger", intensity: 1, since: 0 }, 200_000)).toMatchObject({ name: "joy", intensity: 0.3 });
    expect(currentEmotion(undefined).name).toBe("joy");
    expect(currentEmotion({ name: "offended", intensity: 1, since: 0 }, 200_000).name).toBe("offended");
  });
  it("офлайн-ответ на грубость — обиженная реплика с эмоцией", () => {
    const r = demoReply({ lang: "ru", mode: "reply", history: [{ role: "user", text: "ты дура" }], mood: { valence: 0, energy: 0 }, facts: [], life: [], adaptation: DEFAULT_ADAPTATION, personality: P }, 1);
    expect(r.emotion?.name).toBe("offended");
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
