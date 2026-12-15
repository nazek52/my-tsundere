"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Globe, MessageSquarePlus, SlidersHorizontal, Sparkles, X } from "lucide-react";
import { CHARACTER, type Lang, type Topic } from "@/data/character";
import { applySignal, DEFAULT_ADAPTATION, detectTopic, idleDelaySec, pickTopic } from "@/lib/adaptation";
import { demoReply } from "@/lib/demo";
import { advanceLife, lifeSummary } from "@/lib/life";
import { applyMood, BASELINE_MOOD, decayMood, moodLabel } from "@/lib/mood";
import { currentEmotion, DEFAULT_PERSONALITY, EMOTION_LABELS, emotionMoodShift, type EmotionState, type Personality } from "@/lib/emotion";
import { initialState, loadState, saveState } from "@/lib/store";
import { UI } from "@/lib/i18n";
import type { AppState, ChatMessage, ChatRequest, ChatResponse, Mood, NewsItem, SignalKind } from "@/lib/types";
import { clamp, detectLang, uid } from "@/lib/util";
import Chat from "./Chat";
import SidePanel from "./SidePanel";
import Stage from "./Stage";


type PanelTab = "state" | "adapt" | "persona" | "life";

const MARQUEE = {
  ru: ["Астана", "Архитектура", "Зимний бег", "Матча", "Баурсаки бабушки", "Инди-музыка", "Левый берег", "Диплом", "Настолки"],
  en: ["Astana", "Architecture", "Winter running", "Matcha", "Grandma's baursaks", "Indie music", "Left Bank", "Thesis", "Board games"],
};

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
  const [preview, setPreview] = useState<EmotionState | null>(null);
  // раз в 5 секунд перерисовываем подписи, чтобы было видно, как эмоция затухает
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((x) => x + 1), 5000);
    return () => clearInterval(id);
  }, []);
  const [news, setNews] = useState<{ items: NewsItem[]; sample: boolean; loading: boolean }>({ items: [], sample: false, loading: true });
  const [panelOpen, setPanelOpen] = useState(false);
  const [portrait, setPortrait] = useState<string | null>(null);
  const [panelTab, setPanelTab] = useState<PanelTab>("adapt");
  const [saveError] = useState(() => !storageWorks());
  const stateRef = useRef<AppState | null>(state);
  const resettingRef = useRef(false);

  // каждое изменение состояния сразу сохраняется в localStorage
  useEffect(() => {
    stateRef.current = state;
    if (state && !resettingRef.current) saveState(state);
  }, [state]);

  const update = useCallback((fn: (s: AppState) => AppState) => {
    setState((prev) => (prev ? fn(prev) : prev));
  }, []);

  // lastVisit обновляем при уходе со страницы, чтобы считать время отсутствия
  useEffect(() => {
    // при полном сбросе не сохраняем старое состояние обратно перед перезагрузкой
    const onHide = () => stateRef.current && !resettingRef.current && saveState({ ...stateRef.current, lastVisit: Date.now() });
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

  const speak = useCallback((text: string) => {
    setSpeaking(true);
    setTimeout(() => setSpeaking(false), Math.min(6000, 600 + text.length * 45));
  }, []);

  const buildRequest = useCallback((s: AppState, mode: ChatRequest["mode"], lang: Lang, extra?: Partial<ChatRequest>): ChatRequest => ({
    lang,
    mode,
    history: s.messages.filter((m) => m.kind !== "error").slice(-16).map((m) => ({ role: m.role, text: m.kind === "life" ? `(${m.text})` : m.text })),
    mood: s.mood,
    facts: s.facts.filter((f) => f.about === "user").map((f) => f.text),
    life: lifeSummary(s.lifeLog, lang),
    adaptation: s.adaptation,
    personality: s.personality ?? DEFAULT_PERSONALITY,
    emotion: currentEmotion(s.emotion),
    ...extra,
  }), []);

  const callChat = async (req: ChatRequest): Promise<ChatResponse> => {
    const r = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(req), signal: AbortSignal.timeout(30000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  };

  const applyResponse = useCallback((res: ChatResponse, kind: ChatMessage["kind"], reason: string, newsItem?: NewsItem) => {
    update((s) => {
      // настроение сдвигает и сама реплика (mood_delta), и вызванная ею эмоция
      const shift = kind === "chat" ? emotionMoodShift(res.emotion) : { valence: 0, energy: 0 };
      // помирились после обиды или слёз — настроение заметно поднимается
      const before = currentEmotion(s.emotion).name;
      if (kind === "chat" && (before === "offended" || before === "crying") && res.emotion && res.emotion.name !== before) shift.valence += 0.35;
      const delta = { valence: clamp(res.moodDelta.valence + shift.valence, -0.45, 0.45), energy: clamp(res.moodDelta.energy + shift.energy, -0.45, 0.45) };
      const why = res.emotion && kind === "chat" && (shift.valence || shift.energy) ? `${reason} → ${EMOTION_LABELS[res.emotion.name][s.lang]}` : reason;
      let n = withMood(s, delta, why);
      const known = new Set(n.facts.map((f) => f.text.toLowerCase()));
      const facts = res.userFacts.filter((f) => !known.has(f.toLowerCase())).map((text) => ({ id: uid(), about: "user" as const, text, ts: Date.now() }));
      n = {
        ...n,
        facts: [...n.facts, ...facts].slice(-40),
        emotion: res.emotion ?? n.emotion,
        seenNews: newsItem ? [...n.seenNews, newsItem.id].slice(-100) : n.seenNews,
        messages: [...n.messages, { id: uid(), role: "aya", kind, text: res.reply, ts: Date.now(), topic: res.topic, offline: res.offline, news: newsItem }],
      };
      return n;
    });
    speak(res.reply);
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
    // спросили про новости — даём Ае реальную новость, которую она ещё не обсуждала
    const newsItem = detectTopic(text) === "news" ? news.items.find((n) => !snapshot.seenNews.includes(n.id)) : undefined;
    try {
      const res = await callChat(buildRequest(history, "reply", lang, { news: newsItem }));
      const short = text.length > 40 ? text.slice(0, 40) + "…" : text;
      applyResponse(res, "chat", (lang === "ru" ? "ваше сообщение: «" : "your message: “") + short + (lang === "ru" ? "»" : "”"), newsItem);
    } catch {
      update((st) => ({ ...st, messages: [...st.messages, { id: uid(), role: "aya", kind: "error", text: UI[st.lang].errorSend, ts: Date.now(), retryOf: userMsgId }] }));
    } finally {
      setBusy(false);
    }
  }, [busy, buildRequest, applyResponse, update, news.items]);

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
      // обиженная или плачущая Ая сама разговор не начинает
      const ce = currentEmotion(stateRef.current?.emotion).name;
      if (ce === "offended" || ce === "crying") return;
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
    resettingRef.current = true;
    const lang = stateRef.current?.lang ?? "ru";
    localStorage.clear();
    window.location.reload();
    return lang;
  }, []);
  // новый чат: пустая переписка, Ая забывает всё, что знала о собеседнике,
  // настроение и эмоция возвращаются к начальным (радость). Характер и адаптация —
  // это настройки, они сохраняются (для них есть свои кнопки сброса).
  const newChat = useCallback(() => {
    update((st) => ({
      ...st,
      messages: [],
      facts: [],
      mood: { ...BASELINE_MOOD },
      moodLog: [],
      emotion: undefined,
      chatCount: (st.chatCount ?? 1) + 1,
    }));
  }, [update]);
  const setPersonality = useCallback((p: Personality) => update((st) => ({ ...st, personality: p })), [update]);
  const showEmotion = useCallback((e: EmotionState["name"]) => {
    setPreview({ name: e, intensity: 1, since: Date.now() });
    setTimeout(() => setPreview((p) => (p && Date.now() - p.since >= 3900 ? null : p)), 4000);
  }, []);
  const toggleLang = useCallback(() => update((st) => ({ ...st, lang: st.lang === "ru" ? "en" : "ru" })), [update]);

  const t = UI[state?.lang ?? "ru"];
  const emoNow = currentEmotion(state?.emotion);
  const label = state ? (emoNow.name !== "neutral" ? EMOTION_LABELS[emoNow.name][state.lang] : moodLabel(state.mood, state.lang)) : "";

  if (!state) {
    return <div className="flex h-dvh items-center justify-center text-muted">…</div>;
  }

  const marquee = MARQUEE[state.lang];
  const tabs: { id: PanelTab; label: string }[] = [
    { id: "state", label: t.tabState },
    { id: "adapt", label: t.tabAdapt },
    { id: "persona", label: t.tabPersona },
    { id: "life", label: t.tabLife },
  ];

  return (
    <div className="grain flex h-dvh flex-col">
      {/* заставка: имя проявляется и растворяется */}
      <div className="splash fixed inset-0 z-[60] flex items-center justify-center bg-bg" aria-hidden>
        <span className="splash-word font-display text-7xl italic text-cream/80">{CHARACTER.name[state.lang]}</span>
      </div>

      <header className="flex h-16 shrink-0 items-center gap-4 border-b border-cream/10 px-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          <div className="relative h-9 w-9 overflow-hidden rounded-full bg-surface-2 ring-1 ring-cream/15">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {portrait ? <img src={portrait} alt="" className="h-full w-full object-cover" /> : null}
          </div>
          <div className="leading-none">
            <div className="font-display text-2xl italic">{CHARACTER.name[state.lang]}</div>
          </div>
        </div>
        <nav className="hidden flex-1 items-center justify-center gap-7 text-sm text-muted lg:flex" aria-label="panel">
          {tabs.map((x) => (
            <button key={x.id} onClick={() => setPanelTab(x.id)} className={`relative py-1 transition hover:text-cream ${panelTab === x.id ? "text-cream after:absolute after:-bottom-1 after:left-1/2 after:h-1 after:w-1 after:-translate-x-1/2 after:rounded-full after:bg-accent" : ""}`}>
              {x.label}
            </button>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <button onClick={toggleLang} className="flex min-h-11 items-center gap-1.5 rounded-full border border-cream/20 px-4 text-xs font-bold text-cream transition hover:border-cream/50 md:min-h-10" aria-label="language">
            <Globe className="h-4 w-4" aria-hidden />{t.langBtn}
          </button>
          <button onClick={newChat} disabled={busy} className="flex min-h-11 items-center gap-1.5 rounded-full border border-cream/20 px-4 text-xs font-bold text-cream transition hover:border-accent hover:text-accent disabled:opacity-50 md:min-h-10" aria-label={t.newChat}>
            <MessageSquarePlus className="h-4 w-4" aria-hidden /><span className="hidden sm:inline">{t.newChat}</span>
          </button>
          <button onClick={() => initiate()} disabled={busy} className="hidden min-h-10 items-center gap-1.5 rounded-full bg-accent px-5 text-sm font-bold text-on-accent transition hover:bg-accent-soft disabled:opacity-50 sm:flex">
            <Sparkles className="h-4 w-4" aria-hidden />{t.newTopic}
          </button>
          <button onClick={() => setPanelOpen((v) => !v)} aria-expanded={panelOpen} className="flex min-h-11 items-center gap-1.5 rounded-full bg-cream px-4 text-xs font-bold text-on-accent lg:hidden">
            {panelOpen ? <X className="h-4 w-4" aria-label="close" /> : <><SlidersHorizontal className="h-4 w-4" aria-hidden />{t.tabAdapt}</>}
          </button>
        </div>
      </header>

      {/* бегущая строка с тем, из чего состоит жизнь Аи */}
      <div className="hidden shrink-0 overflow-hidden border-b border-cream/10 bg-surface py-2.5 md:block" aria-hidden>
        <div className="marquee flex w-max items-center gap-8 whitespace-nowrap font-display text-xl italic text-cream/90">
          {[...marquee, ...marquee].map((w, i) => (
            <span key={i} className="flex items-center gap-8">
              {w}<span className="not-italic text-accent">✦</span>
            </span>
          ))}
        </div>
      </div>

      <div className="relative flex min-h-0 flex-1 flex-col gap-4 p-3 sm:p-4 md:flex-row">
        <section className="h-60 shrink-0 sm:h-72 md:h-auto md:w-[34%] md:max-w-md">
          <Stage name={CHARACTER.name[state.lang]} mood={state.mood} speaking={speaking} emotion={preview ?? state.emotion} lang={state.lang} t={t} onPortrait={setPortrait} />
        </section>
        <main className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[28px] border border-cream/10 bg-surface">
          {(() => {
            const ce = currentEmotion(state.emotion).name;
            if (ce !== "offended" && ce !== "crying") return null;
            return (
              <div className="flex items-center gap-2 border-b border-accent-soft/30 bg-accent-soft/10 px-5 py-2 text-xs font-bold text-accent-soft" role="status">
                <span aria-hidden>{ce === "offended" ? "😤" : "😭"}</span>{ce === "offended" ? t.offendedHint : t.cryingHint}
              </div>
            );
          })()}
          <Chat state={state} t={t} busy={busy} portrait={portrait} label={label} onSend={send} onFeedback={feedback} saveError={saveError} />
        </main>
        <aside
          className={`${panelOpen ? "absolute inset-3 z-20 block" : "hidden"} scroll-soft overflow-y-auto rounded-[28px] border border-cream/10 bg-surface lg:static lg:block lg:w-80`}
        >
          <SidePanel state={state} t={t} news={news} tab={panelTab} setTab={setPanelTab} onResetAdaptation={resetAdaptation} onResetAll={resetAll} onSkipTime={skipTime} onPersonality={setPersonality} onPreviewEmotion={showEmotion} />
        </aside>
      </div>
    </div>
  );
}
