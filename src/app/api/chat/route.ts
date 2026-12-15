import { TOPICS, type Topic } from "@/data/character";
import { demoReply } from "@/lib/demo";
import { extractFacts } from "@/lib/facts";
import { currentEmotion, DEFAULT_PERSONALITY, detectEmotion, isApology, parseEmotion } from "@/lib/emotion";
import { buildSystemPrompt, buildUserTurn } from "@/lib/prompt";
import type { ChatRequest, ChatResponse } from "@/lib/types";
import { clamp } from "@/lib/util";

/**
 * LLM через OpenAI-совместимый API (по умолчанию Google Gemini, бесплатный тариф).
 * Без LLM_API_KEY или при ошибке возвращает ответ офлайн-движка с пометкой offline.
 */
const BASE = process.env.LLM_BASE_URL || "https://generativelanguage.googleapis.com/v1beta/openai";
// flash-lite — самая быстрая модель (~1 с) с самыми щедрыми бесплатными лимитами
const MODEL = process.env.LLM_MODEL || "gemini-3.5-flash-lite";
// запасные модели на случай перегрузки основной (HTTP 429/503) — тоже бесплатные
const FALLBACKS = (process.env.LLM_FALLBACK_MODELS || "gemini-3.6-flash,gemini-3.1-flash-lite,gemini-3.8-flash")
  .split(",")
  .map((m) => m.trim())
  .filter(Boolean);

const cooldown = new Map<string, number>();

async function complete(key: string, messages: { role: string; content: string }[]): Promise<string> {
  let lastError = "llm_error";
  const started = Date.now();
  const chain = [MODEL, ...FALLBACKS.filter((m) => m !== MODEL)];
  // модели, упёршиеся в лимит (429), пропускаем минуту — так не тратим время на заведомо неудачные запросы
  const ready = chain.filter((m) => (cooldown.get(m) ?? 0) < Date.now());
  for (const model of ready.length ? ready : chain) {
    if (Date.now() - started > 25000) break;
    const r = await fetch(`${BASE.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      // у lite-моделей отключаем долгие «размышления» — ответ приходит примерно за секунду
      body: JSON.stringify({ model, messages, temperature: 0.8, max_tokens: 1200, response_format: { type: "json_object" }, ...(model.includes("lite") ? { reasoning_effort: "minimal" } : {}) }),
      // зависший запрос не ждём долго: лучше быстро переключиться на запасную модель
      signal: AbortSignal.timeout(9000),
    }).catch((e: unknown) => {
      lastError = e instanceof Error ? e.message : "network";
      return null;
    });
    if (!r) continue;
    if (r.ok) {
      const data = await r.json();
      return data?.choices?.[0]?.message?.content ?? "";
    }
    lastError = `LLM HTTP ${r.status} (${model})`;
    console.warn("[chat]", lastError);
    if (r.status === 429) cooldown.set(model, Date.now() + 60_000);
    // перегрузка, лимит или неизвестная модель — пробуем следующую; ошибка ключа — сразу выходим
    if (![400, 404, 429, 500, 503].includes(r.status)) break;
  }
  throw new Error(lastError);
}

function parseJson(text: string): Record<string, unknown> | null {
  const m = text.match(/\{[\s\S]*\}/);
  if (m) {
    try {
      return JSON.parse(m[0]);
    } catch {
      /* ниже — разбор «сломанного» JSON по полям */
    }
  }
  // модель иногда возвращает почти-JSON (лишние кавычки, обрезанный конец): вытаскиваем поля по отдельности
  const str = (key: string) => {
    const r = text.match(new RegExp(`"${key}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`));
    if (!r) return undefined;
    try {
      return JSON.parse(`"${r[1]}"`) as string;
    } catch {
      return r[1];
    }
  };
  const num = (key: string) => Number(text.match(new RegExp(`"${key}"\\s*:\\s*(-?[\\d.]+)`))?.[1]);
  const reply = str("reply");
  if (!reply) return null;
  return { reply, emotion: str("emotion"), intensity: num("intensity"), topic: str("topic"), mood_delta: { valence: num("valence"), energy: num("energy") } };
}

/** Ответ похож на сырой JSON, который не удалось разобрать — показывать его нельзя. */
const looksLikeRawJson = (t: string) => /^\s*(```|\{)/.test(t);

export async function POST(request: Request) {
  let req: ChatRequest;
  try {
    req = (await request.json()) as ChatRequest;
  } catch {
    return Response.json({ error: "bad json" }, { status: 400 });
  }
  const key = process.env.LLM_API_KEY;
  if (!key) {
    return Response.json({ ...demoReply(req), note: "no_key" } satisfies ChatResponse);
  }

  const messages = [
    { role: "system", content: buildSystemPrompt(req) },
    ...req.history.slice(-16).map((h) => ({ role: h.role === "user" ? "user" : "assistant", content: h.text })),
  ];
  const extra = buildUserTurn(req);
  if (extra) messages.push({ role: "user", content: extra });

  try {
    // если модель вернула неразборчивый ответ, спрашиваем ещё раз (один раз)
    let j: Record<string, unknown> | null = null;
    let reply = "";
    for (let attempt = 0; attempt < 2 && !reply; attempt++) {
      const content = await complete(key, messages);
      j = parseJson(content);
      reply = typeof j?.reply === "string" ? j.reply.trim() : looksLikeRawJson(content) ? "" : content.trim();
    }
    if (!reply) throw new Error("unparsable reply");
    const md = (j?.mood_delta ?? {}) as { valence?: number; energy?: number };
    const topic = TOPICS.includes(j?.topic as Topic) ? (j!.topic as Topic) : req.topic ?? "user";
    const lastUser = [...req.history].reverse().find((h) => h.role === "user")?.text ?? "";
    let emotion = parseEmotion(j?.emotion, j?.intensity) ?? (req.mode === "reply" ? detectEmotion(lastUser, req.personality ?? DEFAULT_PERSONALITY, req.emotion) : undefined);
    // характер, настроенный пользователем, важнее выбора модели:
    // необидчивая не обижается, а злится; без флирта вместо флирта — смущение
    const pers = req.personality ?? DEFAULT_PERSONALITY;
    if (emotion?.name === "offended" && pers.touchiness < 0.35) emotion = { ...emotion, name: "anger" };
    if (emotion?.name === "flirt" && pers.flirt < 0.4) emotion = { ...emotion, name: "embarrassed" };
    // после извинения обида и слёзы проходят, даже если модель «забыла» сменить эмоцию
    const prev = currentEmotion(req.emotion).name;
    if (req.mode === "reply" && (prev === "offended" || prev === "crying") && emotion?.name === prev && isApology(lastUser)) {
      emotion = detectEmotion(lastUser, req.personality ?? DEFAULT_PERSONALITY, req.emotion);
    }
    const res: ChatResponse = {
      reply,
      emotion,
      topic,
      moodDelta: { valence: clamp(Number(md.valence) || 0, -0.3, 0.3), energy: clamp(Number(md.energy) || 0, -0.3, 0.3) },
      // надёжные правила (имя, город, работа) + факты от модели, которые не повторяют их
      userFacts: (() => {
        const rule = req.mode === "reply" ? extractFacts(lastUser, req.lang) : [];
        const keys = rule.map((f) => f.split(" ").pop()!.toLowerCase());
        const llm = Array.isArray(j?.user_facts) ? (j!.user_facts as unknown[]).filter((x): x is string => typeof x === "string") : [];
        return [...rule, ...llm.filter((f) => !keys.some((k) => f.toLowerCase().includes(k)))].slice(0, 4);
      })(),
      offline: false,
    };
    return Response.json(res);
  } catch (e) {
    // Сбой внешнего сервиса: история не теряется, отвечаем офлайн-движком.
    return Response.json({ ...demoReply(req), note: e instanceof Error ? e.message : "llm_error" } satisfies ChatResponse);
  }
}
