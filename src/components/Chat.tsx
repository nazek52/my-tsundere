"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, BookOpen, NotebookPen, Newspaper, RotateCcw, Scissors, Shuffle, Sparkles, ThumbsDown, ThumbsUp, TriangleAlert, Zap } from "lucide-react";
import { TOPIC_LABELS } from "@/data/character";
import type { UI } from "@/lib/i18n";
import type { AppState, ChatMessage, SignalKind } from "@/lib/types";

type T = (typeof UI)["ru"] | (typeof UI)["en"];

interface Props {
  state: AppState;
  t: T;
  busy: boolean;
  saveError: boolean;
  portrait: string | null;
  label: string;
  onSend: (text: string, retryOf?: string) => void;
  onFeedback: (m: ChatMessage, kind: SignalKind) => void;
}

const time = (ts: number) => new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

function AyaDot({ portrait, size = "h-8 w-8" }: { portrait: string | null; size?: string }) {
  return (
    <div className={`mt-1 flex ${size} shrink-0 items-center justify-center overflow-hidden rounded-full bg-surface-2 font-display text-xs italic text-cream ring-1 ring-cream/15`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {portrait ? <img src={portrait} alt="" className="h-full w-full object-cover" /> : "A"}
    </div>
  );
}

const dayKey = (ts: number) => new Date(ts).toDateString();
function dayLabel(ts: number, lang: "ru" | "en") {
  const d = new Date(ts);
  const today = new Date();
  const yest = new Date(Date.now() - 86_400_000);
  if (d.toDateString() === today.toDateString()) return lang === "ru" ? "Сегодня" : "Today";
  if (d.toDateString() === yest.toDateString()) return lang === "ru" ? "Вчера" : "Yesterday";
  return d.toLocaleDateString(lang === "ru" ? "ru-RU" : "en-GB", { day: "numeric", month: "long" });
}

export default function Chat({ state, t, busy, saveError, onSend, onFeedback, portrait, label }: Props) {
  const [text, setText] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const usedSignals = new Set(state.signals.map((s) => `${s.messageId}:${s.kind}`));
  const hasUserMsg = state.messages.some((m) => m.role === "user");
  const lastAyaId = [...state.messages].reverse().find((m) => m.role === "aya" && m.topic)?.id;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [state.messages.length, busy]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const v = text.trim();
    if (!v || busy) return;
    onSend(v);
    setText("");
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="hidden items-center gap-3 border-b border-cream/10 px-5 py-3 sm:px-7 md:flex">
        <div className="relative">
          <AyaDot portrait={portrait} size="h-10 w-10" />
          <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-sage ring-2 ring-surface" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="font-display text-lg italic leading-tight">{state.lang === "ru" ? "Ая" : "Aya"}</div>
          <div className="truncate text-xs font-semibold text-muted">
            {busy ? <span className="text-accent-soft">{t.typing}</span> : <>{t.online} · <span className="text-accent-soft">{label}</span></>}
          </div>
        </div>
        <div className="hidden text-right text-[11px] font-semibold text-muted sm:block">
          {state.messages.filter((m) => m.role === "user").length} {t.msgs}
        </div>
      </div>
      <div className="scroll-soft min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-6 sm:px-7" role="log" aria-live="polite">
        {!hasUserMsg && (
          <div className="rise pb-2 pt-2 sm:pt-6">
            <h1 className="font-display text-4xl leading-[1.05] sm:text-5xl">
              {t.heroA} <span className="serif-accent">{t.heroB}</span>
            </h1>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-muted">{t.heroText}</p>
          </div>
        )}
        {state.messages.map((m, i) => (
          <div key={m.id}>
            {(i === 0 || dayKey(state.messages[i - 1].ts) !== dayKey(m.ts)) && (
              <div className="my-2 flex items-center gap-3 text-[11px] font-bold uppercase tracking-[0.25em] text-muted">
                <span className="h-px flex-1 bg-cream/10" />
                {dayLabel(m.ts, state.lang)}
                <span className="h-px flex-1 bg-cream/10" />
              </div>
            )}
            <Message m={m} t={t} lang={state.lang} used={usedSignals} onFeedback={onFeedback} onRetry={() => m.retryOf && retryText(state, m.retryOf, onSend)} busy={busy} portrait={portrait} isLast={m.id === lastAyaId} />
          </div>
        ))}
        {busy && (
          <div className="rise flex items-end gap-2">
            <AyaDot portrait={portrait} />
            <div className="flex items-center gap-2 rounded-3xl rounded-bl-md bg-surface-2 px-4 py-3">
              <span className="inline-flex gap-1">
                <span className="h-2 w-2 animate-bounce rounded-full bg-accent [animation-delay:-0.3s]" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-accent-soft [animation-delay:-0.15s]" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-cream/70" />
              </span>
              <span className="text-xs font-semibold text-muted">{t.typing}</span>
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>
      {saveError && <div className="bg-accent/15 px-4 py-1 text-xs text-accent-soft">localStorage недоступен: история не сохраняется / history is not being saved</div>}
      {!hasUserMsg && (
        <div className="flex gap-2 overflow-x-auto px-4 pb-3 sm:px-7">
          {t.quick.map((q) => (
            <button key={q} onClick={() => onSend(q)} disabled={busy} className="min-h-11 shrink-0 rounded-full border border-cream/20 px-4 text-sm font-semibold text-cream transition hover:border-accent hover:text-accent-soft disabled:opacity-40 md:min-h-10">
              {q}
            </button>
          ))}
        </div>
      )}
      <form onSubmit={submit} className="flex items-center gap-2 border-t border-cream/10 p-3 sm:px-5">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t.placeholder}
          className="min-w-0 flex-1 rounded-full border border-cream/15 bg-bg px-5 py-3 text-base text-cream outline-none transition placeholder:text-muted focus:border-accent-soft"
          aria-label={t.placeholder}
        />
        <button
          type="submit"
          disabled={busy || !text.trim()}
          aria-label={t.send}
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent transition hover:bg-accent-soft active:scale-95 disabled:bg-surface-2 disabled:text-muted"
        >
          <ArrowRight className="h-5 w-5" strokeWidth={2.5} aria-hidden />
        </button>
      </form>
    </div>
  );
}

function retryText(state: AppState, id: string, onSend: Props["onSend"]) {
  const msg = state.messages.find((x) => x.id === id);
  if (msg) onSend(msg.text, id);
}

function Message({ m, t, lang, used, onFeedback, onRetry, busy, portrait, isLast }: { m: ChatMessage; t: T; lang: "ru" | "en"; used: Set<string>; onFeedback: Props["onFeedback"]; onRetry: () => void; busy: boolean; portrait: string | null; isLast: boolean }) {
  if (m.role === "user") {
    return (
      <div className="rise flex justify-end">
        <div className="max-w-[80%] rounded-3xl rounded-br-md bg-accent px-4 py-2.5 text-base font-medium text-on-accent">
          <p className="whitespace-pre-wrap">{m.text}</p>
          <div className="mt-0.5 text-right text-[11px] font-semibold text-on-accent/70">{time(m.ts)}</div>
        </div>
      </div>
    );
  }
  if (m.kind === "life") {
    return (
      <div className="rise mx-auto max-w-[92%] border-y border-cream/10 px-2 py-4 text-center">
        <div className="mb-2 flex items-center justify-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.25em] text-sage">
          <NotebookPen className="h-3.5 w-3.5" aria-hidden /> {t.life}
        </div>
        <p className="font-display text-lg italic leading-snug text-cream/90">«{m.text}»</p>
      </div>
    );
  }
  if (m.kind === "error") {
    return (
      <div className="rise flex items-center gap-3 rounded-2xl border border-danger/40 bg-danger/10 px-4 py-2.5 text-sm text-danger">
        <TriangleAlert className="h-5 w-5 shrink-0" aria-hidden />
        <span className="flex-1">{m.text}</span>
        <button onClick={onRetry} disabled={busy} className="min-h-9 rounded-full bg-danger px-4 text-xs font-bold text-on-accent hover:opacity-90 disabled:opacity-40">
          <span className="flex items-center gap-1"><RotateCcw className="h-3.5 w-3.5" aria-hidden />{t.retry}</span>
        </button>
      </div>
    );
  }
  const pill = "flex min-h-11 min-w-11 items-center justify-center rounded-full px-2 text-xs font-bold text-muted md:min-h-8 md:min-w-8 transition hover:bg-cream/10 hover:text-cream disabled:opacity-35 disabled:hover:bg-transparent";
  const done = (k: SignalKind) => used.has(`${m.id}:${k}`);
  return (
    <div className="rise group flex items-start gap-2">
      <AyaDot portrait={portrait} />
      <div className="max-w-[85%]">
        {(m.kind === "initiative" || m.kind === "news") && <div className="mb-1 flex items-center gap-1 text-xs font-bold text-accent-soft"><Sparkles className="h-3.5 w-3.5" aria-hidden /> {t.initiative}</div>}
        <div className="rounded-3xl rounded-tl-md bg-surface-2 px-4 py-2.5 text-base text-cream">
          <p className="whitespace-pre-wrap">{m.text}</p>
          {m.news && (
            <a href={m.news.url} target="_blank" rel="noopener noreferrer" className="mt-2 block rounded-2xl border border-cream/15 bg-bg px-3 py-2.5 text-sm transition hover:border-accent-soft">
              <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-sage">
                <span className="flex items-center gap-1"><Newspaper className="h-3.5 w-3.5" aria-hidden />{m.news.sample ? t.sampleNews : t.news} · {m.news.source}</span>
              </div>
              <div className="mt-0.5 font-display text-base text-cream">{m.news.title}</div>
              <div className="truncate text-[11px] text-muted underline">{m.news.url}</div>
            </a>
          )}
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-muted">
            <span>{time(m.ts)}</span>
            {m.topic && <span className="rounded-full border border-cream/15 px-2 py-0.5 text-cream/80">#{TOPIC_LABELS[m.topic][lang]}</span>}
            {m.offline && (
              <span className="rounded-full bg-accent/15 px-2 py-0.5 text-accent-soft" title={t.offlineHint}>
                <span className="inline-flex items-center gap-0.5"><Zap className="h-3 w-3" aria-hidden />{t.offline}</span>
              </span>
            )}
          </div>
        </div>
        {m.topic && (
          <div className={`${isLast || m.feedback ? "inline-flex" : "hidden md:inline-flex"} mt-1.5 items-center gap-0.5 rounded-full border border-cream/10 p-0.5 transition md:opacity-60 md:group-hover:opacity-100 md:has-[:focus-visible]:opacity-100`}>
            <button className={`${pill} ${m.feedback === "up" ? "!bg-sage/20 !text-sage" : ""}`} disabled={!!m.feedback} onClick={() => onFeedback(m, "like")} title={t.like} aria-label={t.like}>{<ThumbsUp className="h-4 w-4" aria-hidden />}</button>
            <button className={`${pill} ${m.feedback === "down" ? "!bg-danger/20 !text-danger" : ""}`} disabled={!!m.feedback} onClick={() => onFeedback(m, "dislike")} title={t.dislike} aria-label={t.dislike}>{<ThumbsDown className="h-4 w-4" aria-hidden />}</button>
            <span className="mx-0.5 h-4 w-px bg-cream/15" />
            <button className={pill} disabled={busy || done("change_topic")} onClick={() => onFeedback(m, "change_topic")} title={t.changeTopic}><Shuffle className="h-4 w-4" aria-hidden /><span className="ml-1 hidden sm:inline">{t.changeTopic}</span></button>
            <button className={pill} disabled={done("shorter")} onClick={() => onFeedback(m, "shorter")} title={t.shorter} aria-label={t.shorter}>{<Scissors className="h-4 w-4" aria-hidden />}</button>
            <button className={pill} disabled={done("longer")} onClick={() => onFeedback(m, "longer")} title={t.longer} aria-label={t.longer}>{<BookOpen className="h-4 w-4" aria-hidden />}</button>
          </div>
        )}
      </div>
    </div>
  );
}
