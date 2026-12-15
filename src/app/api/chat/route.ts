import { TOPICS, type Topic } from "@/data/character";
import { demoReply } from "@/lib/demo";
import { DEFAULT_PERSONALITY, detectEmotion, parseEmotion } from "@/lib/emotion";
import { buildSystemPrompt, buildUserTurn } from "@/lib/prompt";
import type { ChatRequest, ChatResponse } from "@/lib/types";
import { clamp } from "@/lib/util";

/**
 * LLM через OpenAI-совместимый API (по умолчанию Google Gemini, бесплатный тариф).
 * Без LLM_API_KEY или при ошибке возвращает ответ офлайн-движка с пометкой offline.
 */
const BASE = process.env.LLM_BASE_URL || "https://generativelanguage.googleapis.com/v1beta/openai";
const MODEL = process.env.LLM_MODEL || "gemini-3.8-flash";
// запасные модели на случай перегрузки основной (HTTP 429/503) — тоже бесплатные
const FALLBACKS = (process.env.LLM_FALLBACK_MODELS || "gemini-3.6-flash,gemini-3.5-flash-lite")
  .split(",")
  .map((m) => m.trim())
  .filter(Boolean);

async function complete(key: string, messages: { role: string; content: string }[]): Promise<string> {
  let lastError = "llm_error";
  for (const model of [MODEL, ...FALLBACKS.filter((m) => m !== MODEL)]) {
    const r = await fetch(`${BASE.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({ model, messages, temperature: 0.8 }),
      signal: AbortSignal.timeout(15000),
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
    // перегрузка, лимит или неизвестная модель — пробуем следующую; ошибка ключа — сразу выходим
    if (![404, 429, 500, 503].includes(r.status)) break;
  }
  throw new Error(lastError);
}

function parseJson(text: string): Record<string, unknown> | null {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    return JSON.parse(m[0]);
  } catch {
    return null;
  }
}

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
    const content = await complete(key, messages);
    const j = parseJson(content);
    const reply = typeof j?.reply === "string" ? j.reply : content.trim();
    if (!reply) throw new Error("empty reply");
    const md = (j?.mood_delta ?? {}) as { valence?: number; energy?: number };
    const topic = TOPICS.includes(j?.topic as Topic) ? (j!.topic as Topic) : req.topic ?? "user";
    const lastUser = [...req.history].reverse().find((h) => h.role === "user")?.text ?? "";
    const emotion = parseEmotion(j?.emotion, j?.intensity) ?? (req.mode === "reply" ? detectEmotion(lastUser, req.personality ?? DEFAULT_PERSONALITY, req.emotion) : undefined);
    const res: ChatResponse = {
      reply,
      emotion,
      topic,
      moodDelta: { valence: clamp(Number(md.valence) || 0, -0.3, 0.3), energy: clamp(Number(md.energy) || 0, -0.3, 0.3) },
      userFacts: Array.isArray(j?.user_facts) ? (j!.user_facts as unknown[]).filter((x): x is string => typeof x === "string").slice(0, 3) : [],
      offline: false,
    };
    return Response.json(res);
  } catch (e) {
    // Сбой внешнего сервиса: история не теряется, отвечаем офлайн-движком.
    return Response.json({ ...demoReply(req), note: e instanceof Error ? e.message : "llm_error" } satisfies ChatResponse);
  }
}
