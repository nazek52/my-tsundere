/**
 * Офлайн-движок ответов. Работает без ключа и без сети, чтобы проект можно было
 * проверить бесплатно, а история не терялась при сбое LLM.
 * Ответы проще, чем у LLM, но используют то же состояние: настроение, факты, сюжеты, новости.
 */
import { CHARACTER, TOPIC_LABELS, type Topic } from "@/data/character";
import { detectTopic } from "./adaptation";
import { extractFacts } from "./facts";
import { sentiment, sentimentToMoodDelta } from "./mood";
import { currentEmotion, detectEmotion, DEFAULT_PERSONALITY, type Emotion } from "./emotion";
import type { ChatRequest, ChatResponse } from "./types";
import { mulberry32 } from "./util";

const pick = <T,>(arr: T[], rnd: () => number) => arr[Math.floor(rnd() * arr.length)];

/** Реплики под яркую эмоцию: заменяют обычный ответ. */
const EMO: Record<"ru" | "en", Partial<Record<Emotion | "forgive" | "stillOffended" | "stillCrying" | "calmDown", string[]>>> = {
  ru: {
    offended: ["Знаешь, мне обидно. Я не хочу так разговаривать.", "Вот сейчас было неприятно. Я обиделась."],
    stillOffended: ["Я всё ещё обижаюсь.", "Хм. Может, сначала извинишься?", "Не хочу пока разговаривать."],
    crying: ["За что ты так?.. *всхлипывает* Мне правда больно это читать.", "Я... я не понимаю, зачем ты так. *плачет*"],
    stillCrying: ["*всхлипывает* Я не могу сейчас говорить.", "*вытирает слёзы* Оставь меня ненадолго."],
    calmDown: ["*шмыгает носом* Ладно... Спасибо, что извинился(-ась). Мне уже чуть легче.", "Хорошо... Я прощаю. Просто дай мне минутку."],
    forgive: ["Ладно, прощаю. Но больше так не надо, хорошо?", "Хорошо, мир. Спасибо, что извинился(-ась)."],
    anger: ["Слушай, это уже злит. Давай без такого.", "Так, стоп. Мне это не нравится, и я злюсь."],
    disgust: ["Фу-у, даже представлять не хочу!", "Бр-р, гадость какая. Давай о чём-нибудь другом?"],
    flirt: ["Ой, а ты умеешь делать комплименты 😉", "Хм, осторожнее, а то я начну краснеть... но продолжай.", "Ну всё, теперь я улыбаюсь как дурочка."],
    embarrassed: ["Ой... спасибо, я аж покраснела.", "Э-э, неожиданно. Мне приятно, правда, просто я смущаюсь."],
    sadness: ["Мне очень жаль. Это правда тяжело. Хочешь рассказать, что случилось?", "Ох... Я рядом, если хочешь поговорить."],
    surprise: ["Да ладно?! Серьёзно? Рассказывай!", "Ничего себе! Вот это поворот."],
  },
  en: {
    offended: ["You know, that hurt. I don't want to talk like this.", "That was unpleasant. I'm offended."],
    stillOffended: ["I'm still upset.", "Hmm. Maybe apologise first?", "I don't feel like talking right now."],
    crying: ["Why would you say that?.. *sobs* It really hurts to read.", "I... I don't get why you're doing this. *cries*"],
    stillCrying: ["*sniffles* I can't talk right now.", "*wipes tears* Leave me alone for a bit."],
    calmDown: ["*sniffles* Okay... Thank you for apologising. I feel a little better.", "Alright... I forgive you. Just give me a minute."],
    forgive: ["Okay, I forgive you. Just don't do that again, alright?", "Alright, peace. Thanks for apologising."],
    anger: ["Okay, now that makes me angry. Let's not do that.", "Stop. I don't like this, and I'm getting angry."],
    disgust: ["Ew, I don't even want to imagine that!", "Yuck, gross. Can we talk about something else?"],
    flirt: ["Oh, you're good at compliments 😉", "Careful, I might start blushing... but go on.", "Okay, now I'm smiling like an idiot."],
    embarrassed: ["Oh... thank you, I'm actually blushing.", "Um, that's unexpected. It's sweet, I'm just a bit shy."],
    sadness: ["I'm so sorry. That's really hard. Do you want to tell me what happened?", "Oh... I'm here if you want to talk."],
    surprise: ["No way?! Seriously? Tell me everything!", "Wow! What a twist."],
  },
};

const R = {
  ru: {
    greet: ["Привет! Я только с пары, голова гудит. Как ты?", "О, привет! Как проходит день?", "Привет-привет. Рада, что заглянул(а)."],
    question: ["Хороший вопрос. Честно, точно не знаю, но думаю так: лучше проверить в надёжном источнике, чем верить мне на слово.", "Не уверена, что знаю ответ. Могу рассказать, как я это вижу, но это будет мнение, а не факт."],
    empathy: ["Звучит непросто. Я не буду делать вид, что знаю, что ты чувствуешь, но если хочешь рассказать подробнее, я слушаю.", "Похоже, день был тяжёлый, или я ошибаюсь? Что случилось?"],
    happy: ["Ха, это же классно! Расскажи ещё.", "Вот это новость, я прям улыбаюсь."],
    rude: ["Эй, так не пойдёт. Я могу спорить, но давай без оскорблений.", "Мне неприятно такое слышать. Давай поговорим нормально?"],
    disagree: ["Хм, не соглашусь. Мне кажется, всё сложнее, чем «всегда» или «никогда».", "Не уверена, что это так. У меня другой опыт."],
    neutral: ["Понимаю. А ты сам(а) как к этому относишься?", "Интересно. Я об этом не думала с такой стороны.", "Угу. Кстати, а что у тебя сегодня было самое интересное?"],
    topic: {
      news: "Я сегодня листала новости Астаны. Хочешь, расскажу, что зацепило?",
      study: "Диплом съедает всё время. Я делаю эко-дом для степи, и это сложнее, чем звучит.",
      running: "Я сегодня бегала в манеже, на улице минус двадцать. А ты занимаешься спортом?",
      friends: "Мадина опять на ночном дежурстве, квартира пустая. А с кем ты обычно проводишь вечера?",
      music: "Тимур скинул новое демо своей группы. Что ты сейчас слушаешь?",
      food: "Бабушка прислала баурсаки из Караганды, пахнет на весь подъезд. Какое у тебя любимое блюдо?",
      user: "Слушай, я всё про себя да про себя. Расскажи, чем ты сейчас занимаешься?",
    } as Record<Topic, string>,
    newsIntro: (t: string, s: string) => `Видел(а) новость? «${t}» (${s}). Что думаешь?`,
    rememberName: (n: string) => `Кстати, ${n}, `,
    short: "Коротко: ",
  },
  en: {
    greet: ["Hi! Just got out of class, my head is buzzing. How are you?", "Oh, hey! How is your day going?", "Hi there. Glad you dropped by."],
    question: ["Good question. Honestly, I'm not sure. Better to check a reliable source than take my word for it.", "I don't think I know the answer. I can tell you my take, but it's an opinion, not a fact."],
    empathy: ["That sounds hard. I won't pretend I know how you feel, but if you want to tell me more, I'm listening.", "Sounds like a rough day, or am I reading it wrong? What happened?"],
    happy: ["Ha, that's great! Tell me more.", "That's lovely news, I'm actually smiling."],
    rude: ["Hey, not cool. I can take an argument, but not insults.", "That's unpleasant to hear. Can we talk normally?"],
    disagree: ["Hmm, I disagree. I think it's more complicated than “always” or “never”.", "I'm not sure that's true. My experience is different."],
    neutral: ["I see. How do you feel about it yourself?", "Interesting. I hadn't thought about it that way.", "Mm-hm. By the way, what was the most interesting thing in your day?"],
    topic: {
      news: "I was reading Astana news today. Want me to share what caught my eye?",
      study: "My thesis eats all my time. I'm designing an eco-house for the steppe, and it's harder than it sounds.",
      running: "I ran indoors today, it's minus twenty outside. Do you do any sport?",
      friends: "Madina is on a night shift again, the flat is empty. Who do you usually spend evenings with?",
      music: "Timur sent me a new demo from his band. What are you listening to these days?",
      food: "Grandma sent baursaks from Karaganda, the whole stairwell smells of them. What's your favourite dish?",
      user: "Hey, I keep talking about myself. What are you up to these days?",
    } as Record<Topic, string>,
    newsIntro: (t: string, s: string) => `Did you see this? “${t}” (${s}). What do you think?`,
    rememberName: (n: string) => `By the way, ${n}, `,
    short: "",
  },
};

export function demoReply(req: ChatRequest, seed = Date.now()): ChatResponse {
  const rnd = mulberry32(seed);
  const L = R[req.lang];
  const last = [...req.history].reverse().find((h) => h.role === "user")?.text ?? "";

  if (req.mode === "initiative") {
    const topic = req.topic ?? "user";
    let reply = L.topic[topic];
    if (topic === "news" && req.news) reply = L.newsIntro(req.news.title, req.news.source);
    if (topic !== "news" && req.life.length && rnd() < 0.5) {
      reply = (req.lang === "ru" ? "Кстати, у меня новости: " : "By the way, some news from me: ") + req.life[req.life.length - 1];
    }
    return { reply, topic, moodDelta: { valence: 0, energy: 0 }, userFacts: [], offline: true };
  }

  const low = last.toLowerCase();
  const s = sentiment(last);
  const personality = req.personality ?? DEFAULT_PERSONALITY;
  const before = currentEmotion(req.emotion);
  const emotion = detectEmotion(last, personality, req.emotion);
  const E = EMO[req.lang];
  const emoLine = (k: keyof (typeof EMO)["ru"]) => pick(E[k] ?? [""], rnd);
  // яркая эмоция задаёт ответ целиком
  if (before.name === "offended" || before.name === "crying" || ["offended", "crying", "anger", "disgust", "flirt", "embarrassed", "sadness", "surprise"].includes(emotion.name)) {
    let line: string | null = null;
    if (before.name === "crying") line = emotion.name === "crying" ? emoLine("stillCrying") : emoLine("calmDown");
    else if (emotion.name === "crying") line = emoLine("crying");
    else if (before.name === "offended") line = emotion.name === "offended" ? emoLine("stillOffended") : emoLine("forgive");
    else if (emotion.since > (req.emotion?.since ?? 0) || emotion.name === "offended") line = emoLine(emotion.name as keyof (typeof EMO)["ru"]);
    if (line) {
      const md = emotion.name === "crying" ? { valence: -0.35, energy: -0.1 } : emotion.name === "offended" || emotion.name === "anger" ? { valence: -0.25, energy: 0.15 } : emotion.name === "sadness" ? { valence: -0.1, energy: -0.05 } : emotion.name === "disgust" ? { valence: -0.05, energy: 0.05 } : sentimentToMoodDelta(last);
      return { reply: line, topic: detectTopic(last) ?? "user", moodDelta: md, userFacts: extractFacts(last, req.lang), offline: true, emotion };
    }
  }
  const facts = extractFacts(last, req.lang);
  const topic: Topic = detectTopic(last) ?? "user";
  let reply: string;

  const isGreeting = /^(привет|здравств|хай|салем|сәлем|hi|hello|hey)(?=[\s,!.)]|$)/i.test(low.trim());
  const newName = facts.find((f) => /зовут|name is/i.test(f))?.split(" ").pop();
  if (newName) reply = req.lang === "ru" ? `Приятно познакомиться, ${newName}! ` : `Nice to meet you, ${newName}! `;
  else reply = "";
  if (isGreeting && !newName) reply = pick(L.greet, rnd);
  else if (s.rude) reply += pick(L.rude, rnd);
  else if (/(^|[\s,])(всегда|никогда|все|always|never|everyone)(?=[\s,.!?]|$)/i.test(low) && rnd() < 0.6) reply += pick(L.disagree, rnd);
  else if (s.score < 0) reply += pick(L.empathy, rnd);
  else if (topic === "news" && req.news) reply += L.newsIntro(req.news.title, req.news.source);
  else if (last.trim().endsWith("?")) {
    // На вопросы о себе отвечаем из биографии, на остальные честно говорим, что не знаем.
    if (/(^|[\s,])(ты|тебя|тебе|твой|твоя|you|your)(?=[\s,.!?]|$)/i.test(low)) {
      reply += topic !== "user" ? L.topic[topic] : CHARACTER.bio[req.lang];
    } else reply += pick(L.question, rnd);
  } else if (topic !== "user") reply += (s.score > 0 && !newName ? pick(L.happy, rnd) + " " : "") + L.topic[topic];
  else if (s.score > 0) reply += pick(L.happy, rnd);
  else reply += newName ? L.topic.user : pick(L.neutral, rnd);

  const name = req.facts.find((f) => /зовут|name is/i.test(f))?.split(" ").pop();
  if (name && !newName && !s.rude && s.score >= 0 && rnd() < 0.25) reply = L.rememberName(name) + reply.charAt(0).toLowerCase() + reply.slice(1);
  if (req.adaptation.verbosity < 0.3) reply = reply.split(/(?<=[.!?])\s/)[0];
  if (req.adaptation.verbosity > 0.7 && topic !== "user") {
    reply += " " + (req.lang === "ru" ? `Вообще, тема «${TOPIC_LABELS[topic].ru}» мне близка, могу говорить долго.` : `Honestly, ${TOPIC_LABELS[topic].en.toLowerCase()} is close to my heart, I could talk about it for ages.`);
  }

  // характер: шутливая иногда добавляет шутку, сдержанная отвечает короче
  if (personality.humor > 0.7 && rnd() < 0.4) reply += req.lang === "ru" ? " Шучу, конечно. Ну, почти 😄" : " Just kidding. Well, almost 😄";
  if (personality.warmth < 0.3) reply = reply.split(/(?<=[.!?])\s/)[0];
  return { reply, topic, moodDelta: sentimentToMoodDelta(last), userFacts: facts, offline: true, emotion };
}
