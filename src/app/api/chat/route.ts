import { TOPICS, type Topic } from "@/data/character";
import { demoReply } from "@/lib/demo";
import { buildSystemPrompt, buildUserTurn } from "@/lib/prompt";
import type { ChatRequest, ChatResponse } from "@/lib/types";
import { clamp } from "@/lib/util";

/**
 * LLM через OpenAI-совместимый API (по умолчанию Google Gemini, бесплатный тариф).
 * Без LLM_API_KEY или при ошибке возвращает ответ офлайн-движка с пометкой offline.
 */
const BASE = process.env.LLM_BASE_URL || "https://generativelanguage.googleapis.com/v1beta/openai";
const MODEL = process.env.LLM_MODEL || "gemini-3.8-flash";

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
    const r = await fetch(`${BASE.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({ model: MODEL, messages, temperature: 0.8 }),
      signal: AbortSignal.timeout(25000),
    });
    if (!r.ok) throw new Error(`LLM HTTP ${r.status}`);
    const data = await r.json();
    const content: string = data?.choices?.[0]?.message?.content ?? "";
    const j = parseJson(content);
    const reply = typeof j?.reply === "string" ? j.reply : content.trim();
    if (!reply) throw new Error("empty reply");
    const md = (j?.mood_delta ?? {}) as { valence?: number; energy?: number };
    const topic = TOPICS.includes(j?.topic as Topic) ? (j!.topic as Topic) : req.topic ?? "user";
    const res: ChatResponse = {
      reply,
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
