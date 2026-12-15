"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CHARACTER, type Lang, type Topic } from "@/data/character";
import { applySignal, DEFAULT_ADAPTATION, idleDelaySec, pickTopic } from "@/lib/adaptation";
import { demoReply } from "@/lib/demo";
import { advanceLife, lifeSummary } from "@/lib/life";
import { applyMood, decayMood, moodLabel, type ExpressionName } from "@/lib/mood";
import { initialState, loadState, saveState } from "@/lib/store";
import { UI } from "@/lib/i18n";
import type { AppState, ChatMessage, ChatRequest, ChatResponse, Mood, NewsItem, SignalKind } from "@/lib/types";
import { detectLang, uid } from "@/lib/util";
import Chat from "./Chat";
import SidePanel from "./SidePanel";

const Avatar3D = dynamic(() => import("./Avatar3D"), { ssr: false });

function withMood(s: AppState, delta: Mood, reason: string): AppState {
  if (!delta.valence && !delta.energy) return s;
  const after = applyMood(s.mood, delta);
  return { ...s, mood: after, moodLog: [...s.moodLog, { ts: Date.now(), before: s.mood, after, reason }] };
}

/** Начало сессии: загрузка состояния, «жизнь» между визитами, приветствие. Без побочных эффектов. */
function startSession(): AppState {
  const loaded = loadState();
  const lang: Lang = loaded?.lang ?? (navigator.language.startsWith("ru") ? "ru" : "en");
  let s = loaded ?? initialState(lang);
  const now = Date.now();
  const hoursAway = loaded ? (now - s.lastVisit) / 3_600_000 : 0;
  if (loaded) s = { ...s, mood: decayMood(s.mood, hoursAway) };
  const { events, story } = advanceLife(s, hoursAway, s.lang, loaded ? 0 : 1);
  s = { ...s, story, lifeLog: [...s.lifeLog, ...events.map((e) => e.entry)] };
  for (const e of events) {
    s = withMood(s, e.mood, `${UI[s.lang].life}: ${e.text}`);
    s.messages = [...s.messages, { id: uid(), role: "aya", kind: "life", text: e.text, ts: e.entry.ts }];
  }
  if (!loaded) {
    const hi = s.lang === "ru"
      ? `Привет! Я ${CHARACTER.name.ru}, учусь на архитектора в Астане. Сегодня день не очень: научрук разнёс мой диплом. Но я рада компании. Как тебя зовут?`
      : `Hi! I'm ${CHARACTER.name.en}, an architecture student in Astana. Not the best day: my supervisor tore my thesis apart. But I'm glad for the company. What's your name?`;
    s.messages = [...s.messages, { id: uid(), role: "aya", kind: "chat", text: hi, ts: now + 5, topic: "study" }];
  }
  return { ...s, lastVisit: now };
}

function storageWorks(): boolean {
  try {
    localStorage.setItem("__t", "1");
    localStorage.removeItem("__t");
    return true;
  } catch {
    return false;
  }
}

export default function Companion() {
  const [state, setState] = useState<AppState | null>(() => startSession());
  const [busy, setBusy] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [flash, setFlash] = useState<ExpressionName | null>(null);
  const [news, setNews] = useState<{ items: NewsItem[]; sample: boolean; loading: boolean }>({ items: [], sample: false, loading: true });
  const [panelOpen, setPanelOpen] = useState(false);
  const [saveError] = useState(() => !storageWorks());
  const stateRef = useRef<AppState | null>(state);

  // каждое изменение состояния сразу сохраняется в localStorage
  useEffect(() => {
    stateRef.current = state;
    if (state) saveState(state);
  }, [state]);

  const update = useCallback((fn: (s: AppState) => AppState) => {
    setState((prev) => (prev ? fn(prev) : prev));
  }, []);

  // lastVisit обновляем при уходе со страницы, чтобы считать время отсутствия
  useEffect(() => {
    const onHide = () => stateRef.current && saveState({ ...stateRef.current, lastVisit: Date.now() });
    window.addEventListener("pagehide", onHide);
    return () => window.removeEventListener("pagehide", onHide);
  }, []);

  // --- реальные новости
  useEffect(() => {
    fetch("/api/news")
      .then((r) => r.json())
      .then((d) => setNews({ items: d.items ?? [], sample: !!d.sample, loading: false }))
      .catch(() => setNews({ items: [], sample: false, loading: false }));
  }, []);

  const speak = useCallback((text: string, mood: Mood) => {
    setSpeaking(true);
    setTimeout(() => setSpeaking(false), Math.min(6000, 600 + text.length * 45));
    if (mood.valence > 0.08) setFlash("happy");
    else if (mood.valence < -0.2) setFlash(mood.energy > 0.1 ? "angry" : "sad");
    else setFlash(null);
    setTimeout(() => setFlash(null), 2500);
  }, []);

  const buildRequest = useCallback((s: AppState, mode: ChatRequest["mode"], lang: Lang, extra?: Partial<ChatRequest>): ChatRequest => ({
    lang,
    mode,
    history: s.messages.filter((m) => m.kind !== "error").slice(-16).map((m) => ({ role: m.role, text: m.kind === "life" ? `(${m.text})` : m.text })),
    mood: s.mood,
    facts: s.facts.filter((f) => f.about === "user").map((f) => f.text),
    life: lifeSummary(s.lifeLog, lang),
    adaptation: s.adaptation,
    ...extra,
  }), []);

  const callChat = async (req: ChatRequest): Promise<ChatResponse> => {
    const r = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(req), signal: AbortSignal.timeout(30000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  };

  const applyResponse = useCallback((res: ChatResponse, kind: ChatMessage["kind"], reason: string, newsItem?: NewsItem) => {
    update((s) => {
      let n = withMood(s, res.moodDelta, reason);
      const known = new Set(n.facts.map((f) => f.text.toLowerCase()));
      const facts = res.userFacts.filter((f) => !known.has(f.toLowerCase())).map((text) => ({ id: uid(), about: "user" as const, text, ts: Date.now() }));
      n = {
        ...n,
        facts: [...n.facts, ...facts].slice(-40),
        seenNews: newsItem ? [...n.seenNews, newsItem.id].slice(-100) : n.seenNews,
        messages: [...n.messages, { id: uid(), role: "aya", kind, text: res.reply, ts: Date.now(), topic: res.topic, offline: res.offline, news: newsItem }],
      };
      return n;
    });
    speak(res.reply, res.moodDelta);
  }, [speak, update]);

  // --- отправка сообщения
  const send = useCallback(async (text: string, retryOf?: string) => {
    const s = stateRef.current;
    if (!s || busy) return;
    const lang = detectLang(text) ?? s.lang;
    let userMsgId = retryOf;
    if (!retryOf) {
      userMsgId = uid();
      const msg: ChatMessage = { id: userMsgId, role: "user", kind: "chat", text, ts: Date.now() };
      update((st) => {
        let n = { ...st, messages: [...st.messages, msg] };
        // сигнал: ответили на инициативу Аи
        const lastAya = [...st.messages].reverse().find((m) => m.role === "aya" && m.kind !== "life");
        const lastMsg = st.messages[st.messages.length - 1];
        if (lastAya && lastMsg?.id === lastAya.id && (lastAya.kind === "initiative" || lastAya.kind === "news")) {
          const r = applySignal(n.adaptation, "initiative_answered", undefined, lastAya.id);
          if (r.signal) n = { ...n, adaptation: r.adaptation, signals: [...n.signals, r.signal] };
        }
        return n;
      });
    } else {
      update((st) => ({ ...st, messages: st.messages.filter((m) => m.retryOf !== retryOf) }));
    }
    setBusy(true);
    const snapshot = stateRef.current!;
    const history = retryOf ? snapshot : { ...snapshot, messages: [...snapshot.messages, { id: userMsgId!, role: "user" as const, kind: "chat" as const, text, ts: Date.now() }] };
    try {
      const res = await callChat(buildRequest(history, "reply", lang));
      const short = text.length > 40 ? text.slice(0, 40) + "…" : text;
      applyResponse(res, "chat", (lang === "ru" ? "ваше сообщение: «" : "your message: “") + short + (lang === "ru" ? "»" : "”"));
    } catch {
      update((st) => ({ ...st, messages: [...st.messages, { id: uid(), role: "aya", kind: "error", text: UI[st.lang].errorSend, ts: Date.now(), retryOf: userMsgId }] }));
    } finally {
      setBusy(false);
    }
  }, [busy, buildRequest, applyResponse, update]);

  // --- инициатива: Ая сама начинает разговор
  const initiate = useCallback(async (exclude?: Topic) => {
    const s = stateRef.current;
    if (!s) return;
    const unseen = news.items.filter((n) => !s.seenNews.includes(n.id));
    // не повторяем тему последней реплики Аи
    const lastAyaTopic = [...s.messages].reverse().find((m) => m.role === "aya" && m.topic)?.topic;
    let topic = pickTopic(s.adaptation.topicWeights, Math.random, exclude ?? lastAyaTopic);
    if (topic === "news" && !unseen.length) topic = pickTopic(s.adaptation.topicWeights, Math.random, "news");
    const newsItem = topic === "news" ? unseen[0] : undefined;
    const lastUser = [...s.messages].reverse().find((m) => m.role === "user");
    const lang = (lastUser && detectLang(lastUser.text)) || s.lang;
    setBusy(true);
    try {
      let res: ChatResponse;
      try {
        res = await callChat(buildRequest(s, "initiative", lang, { topic, news: newsItem }));
      } catch {
        res = demoReply(buildRequest(s, "initiative", lang, { topic, news: newsItem }));
      }
      applyResponse({ ...res, topic, moodDelta: { valence: 0, energy: 0 } }, newsItem ? "news" : "initiative", "", newsItem);
    } finally {
      setBusy(false);
    }
  }, [news.items, buildRequest, applyResponse]);

  // таймер тишины
  const lastMsg = state?.messages[state.messages.length - 1];
  useEffect(() => {
    if (!state || busy || !lastMsg) return;
    const delay = idleDelaySec(state.adaptation.initiative) * 1000;
    const since = Date.now() - lastMsg.ts;
    const id = setTimeout(() => {
      if (document.hidden) return;
      const cur = stateRef.current!;
      const last = cur.messages[cur.messages.length - 1];
      if (last.role === "aya" && (last.kind === "initiative" || last.kind === "news")) {
        // инициативу проигнорировали: снижаем инициативу один раз и молчим
        if (!cur.signals.some((sg) => sg.kind === "initiative_ignored" && sg.messageId === last.id)) {
          update((st) => {
            const r = applySignal(st.adaptation, "initiative_ignored", undefined, last.id);
            return r.signal ? { ...st, adaptation: r.adaptation, signals: [...st.signals, r.signal] } : st;
          });
        }
        return;
      }
      initiate();
    }, Math.max(1000, delay - since));
    return () => clearTimeout(id);
  }, [state, busy, lastMsg, initiate, update]);

  // --- обратная связь
  const feedback = useCallback((msg: ChatMessage, kind: SignalKind) => {
    update((st) => {
      const r = applySignal(st.adaptation, kind, msg.topic, msg.id);
      if (!r.signal) return st;
      const fb = kind === "like" ? "up" : kind === "dislike" ? "down" : undefined;
      return {
        ...st,
        adaptation: r.adaptation,
        signals: [...st.signals, r.signal],
        messages: fb ? st.messages.map((m) => (m.id === msg.id ? { ...m, feedback: fb } : m)) : st.messages,
      };
    });
    if (kind === "change_topic") setTimeout(() => initiate(msg.topic), 50);
  }, [initiate, update]);

  const skipTime = useCallback(() => {
    update((st) => {
      const { events, story } = advanceLife(st, 6, st.lang, 1);
      let n: AppState = { ...st, story, lifeLog: [...st.lifeLog, ...events.map((e) => e.entry)] };
      for (const e of events) {
        n = withMood(n, e.mood, `${UI[st.lang].life}: ${e.text}`);
        n.messages = [...n.messages, { id: uid(), role: "aya", kind: "life", text: e.text, ts: Date.now() }];
      }
      return n;
    });
  }, [update]);

  const resetAdaptation = useCallback(() => update((st) => ({ ...st, adaptation: structuredClone(DEFAULT_ADAPTATION), signals: [] })), [update]);
  const resetAll = useCallback(() => {
    const lang = stateRef.current?.lang ?? "ru";
    localStorage.clear();
    window.location.reload();
    return lang;
  }, []);
  const toggleLang = useCallback(() => update((st) => ({ ...st, lang: st.lang === "ru" ? "en" : "ru" })), [update]);

  const t = UI[state?.lang ?? "ru"];
  const label = useMemo(() => (state ? moodLabel(state.mood, state.lang) : ""), [state]);

  if (!state) {
    return <div className="flex h-dvh items-center justify-center text-slate-500">…</div>;
  }

  return (
    <div className="flex h-dvh flex-col bg-gradient-to-b from-sky-50 to-rose-50 text-slate-800">
      <header className="flex items-center gap-3 border-b border-white/60 bg-white/70 px-4 py-2 backdrop-blur">
        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-rose-200 font-semibold text-rose-700">{CHARACTER.name[state.lang][0]}</div>
        <div className="min-w-0 flex-1">
          <div className="font-semibold leading-tight">{CHARACTER.name[state.lang]}</div>
          <div className="truncate text-xs text-slate-500">
            {t.subtitle} · <span className="text-rose-600">{label}</span>
          </div>
        </div>
        <button onClick={toggleLang} className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium hover:bg-slate-50" aria-label="language">
          {t.langBtn}
        </button>
        <button onClick={() => setPanelOpen((v) => !v)} className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium hover:bg-slate-50 lg:hidden">
          {panelOpen ? "✕" : t.tabAdapt}
        </button>
      </header>

      <div className="relative flex min-h-0 flex-1 flex-col md:flex-row">
        <section className="h-56 shrink-0 md:h-auto md:w-[34%] md:max-w-md">
          <Avatar3D mood={state.mood} speaking={speaking} flash={flash} loadingText={t.loadingModel} errorText={t.modelError} />
        </section>
        <main className="flex min-h-0 flex-1 flex-col border-white/60 bg-white/50 md:border-l">
          <Chat state={state} t={t} busy={busy} onSend={send} onFeedback={feedback} saveError={saveError} />
        </main>
        <aside
          className={`${panelOpen ? "absolute inset-0 z-20 block" : "hidden"} overflow-y-auto border-l border-white/60 bg-white/95 lg:static lg:block lg:w-80 lg:bg-white/70`}
        >
          <SidePanel state={state} t={t} news={news} onResetAdaptation={resetAdaptation} onResetAll={resetAll} onSkipTime={skipTime} />
        </aside>
      </div>
    </div>
  );
}
