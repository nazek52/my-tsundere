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
    <div className={`mt-1 flex ${size} shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-[#c9bcff] to-[#ffb3d4] font-display text-[11px] text-white shadow-md ring-2 ring-white`}>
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
      <div className="hidden items-center gap-3 border-b border-white/70 bg-white/40 px-4 py-2.5 sm:px-6 md:flex">
        <div className="relative">
          <AyaDot portrait={portrait} size="h-10 w-10" />
          <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-emerald-400 ring-2 ring-white" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="font-display text-sm">{state.lang === "ru" ? "Ая" : "Aya"}</div>
          <div className="truncate text-xs font-semibold text-muted">
            {busy ? <span className="text-plum">{t.typing}</span> : <>{t.online} · <span className="text-candy-ink">{label}</span></>}
          </div>
        </div>
        <div className="hidden text-right text-[11px] font-semibold text-muted sm:block">
          {state.messages.filter((m) => m.role === "user").length} {t.msgs}
        </div>
      </div>
      <div className="scroll-soft min-h-0 flex-1 space-y-4 overflow-y-auto px-3 py-5 sm:px-6" role="log" aria-live="polite">
        {state.messages.map((m, i) => (
          <div key={m.id}>
            {(i === 0 || dayKey(state.messages[i - 1].ts) !== dayKey(m.ts)) && (
              <div className="my-2 flex items-center gap-3 text-[11px] font-extrabold uppercase tracking-widest text-muted">
                <span className="h-px flex-1 bg-plum/10" />
                {dayLabel(m.ts, state.lang)}
                <span className="h-px flex-1 bg-plum/10" />
              </div>
            )}
            <Message m={m} t={t} lang={state.lang} used={usedSignals} onFeedback={onFeedback} onRetry={() => m.retryOf && retryText(state, m.retryOf, onSend)} busy={busy} portrait={portrait} isLast={m.id === lastAyaId} />
          </div>
        ))}
        {busy && (
          <div className="rise flex items-end gap-2">
            <AyaDot portrait={portrait} />
            <div className="flex items-center gap-2 rounded-3xl rounded-bl-md bg-white px-4 py-3 shadow-sm">
              <span className="inline-flex gap-1">
                <span className="h-2 w-2 animate-bounce rounded-full bg-candy [animation-delay:-0.3s]" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-plum [animation-delay:-0.15s]" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-mint" />
              </span>
              <span className="text-xs font-semibold text-muted">{t.typing}</span>
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>
      {saveError && <div className="bg-amber-100 px-4 py-1 text-xs text-amber-800">localStorage недоступен: история не сохраняется / history is not being saved</div>}
      {!hasUserMsg && (
        <div className="flex gap-2 overflow-x-auto px-3 pb-2 sm:px-6">
          {t.quick.map((q) => (
            <button key={q} onClick={() => onSend(q)} disabled={busy} className="min-h-11 shrink-0 rounded-full border border-plum/20 bg-white/80 px-4 text-sm md:min-h-9 md:text-xs font-bold text-plum transition hover:-translate-y-0.5 hover:border-plum/50 hover:bg-white disabled:opacity-40">
              {q}
            </button>
          ))}
        </div>
      )}
      <form onSubmit={submit} className="flex items-center gap-2 border-t border-white/70 bg-white/50 p-3">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t.placeholder}
          className="min-w-0 flex-1 rounded-full border-2 border-transparent bg-white px-5 py-3 text-base shadow-inner outline-none ring-1 ring-plum/10 transition placeholder:text-muted focus:border-plum/40"
          aria-label={t.placeholder}
        />
        <button
          type="submit"
          disabled={busy || !text.trim()}
          aria-label={t.send}
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-plum to-candy text-white shadow-lg shadow-candy/30 transition hover:scale-105 active:scale-95 disabled:opacity-35 disabled:shadow-none"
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
        <div className="max-w-[80%] rounded-3xl rounded-br-md bg-gradient-to-br from-plum to-[#9b6bf2] px-4 py-2.5 text-base text-white shadow-md shadow-plum/25">
          <p className="whitespace-pre-wrap">{m.text}</p>
          <div className="mt-0.5 text-right text-[11px] font-semibold text-white/60">{time(m.ts)}</div>
        </div>
      </div>
    );
  }
  if (m.kind === "life") {
    return (
      <div className="rise mx-auto max-w-[92%] -rotate-[0.6deg] rounded-2xl border-2 border-dashed border-plum/25 bg-[#f4f0ff] px-4 py-3 text-sm text-ink/80 shadow-sm">
        <div className="mb-1 flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-plum">
          <NotebookPen className="h-3.5 w-3.5" aria-hidden /> {t.life}
        </div>
        <p className="italic">{m.text}</p>
      </div>
    );
  }
  if (m.kind === "error") {
    return (
      <div className="rise flex items-center gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">
        <TriangleAlert className="h-5 w-5 shrink-0" aria-hidden />
        <span className="flex-1">{m.text}</span>
        <button onClick={onRetry} disabled={busy} className="rounded-full bg-red-500 px-3 py-1 text-xs font-bold text-white hover:bg-red-600 disabled:opacity-40">
          <span className="flex items-center gap-1"><RotateCcw className="h-3.5 w-3.5" aria-hidden />{t.retry}</span>
        </button>
      </div>
    );
  }
  const pill = "flex min-h-11 min-w-11 items-center justify-center rounded-full px-2 text-xs font-bold text-muted md:min-h-8 md:min-w-8 transition hover:bg-plum/10 hover:text-ink disabled:opacity-35 disabled:hover:bg-transparent";
  const done = (k: SignalKind) => used.has(`${m.id}:${k}`);
  return (
    <div className="rise group flex items-start gap-2">
      <AyaDot portrait={portrait} />
      <div className="max-w-[85%]">
        {(m.kind === "initiative" || m.kind === "news") && <div className="mb-1 flex items-center gap-1 text-xs font-bold text-candy-ink"><Sparkles className="h-3.5 w-3.5" aria-hidden /> {t.initiative}</div>}
        <div className="rounded-3xl rounded-tl-md bg-white px-4 py-2.5 text-base shadow-sm ring-1 ring-plum/5">
          <p className="whitespace-pre-wrap">{m.text}</p>
          {m.news && (
            <a href={m.news.url} target="_blank" rel="noopener noreferrer" className="mt-2 block rounded-2xl border border-mint/40 bg-gradient-to-br from-[#e9fbf5] to-[#f3fffb] px-3 py-2 text-sm transition hover:-translate-y-0.5 hover:shadow-md">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700">
                <span className="flex items-center gap-1"><Newspaper className="h-3.5 w-3.5" aria-hidden />{m.news.sample ? t.sampleNews : t.news} · {m.news.source}</span>
              </div>
              <div className="font-semibold text-emerald-950">{m.news.title}</div>
              <div className="truncate text-[11px] text-emerald-700/80 underline">{m.news.url}</div>
            </a>
          )}
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-muted">
            <span>{time(m.ts)}</span>
            {m.topic && <span className="rounded-full bg-plum/10 px-2 py-0.5 text-plum">#{TOPIC_LABELS[m.topic][lang]}</span>}
            {m.offline && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-700" title={t.offlineHint}>
                <span className="inline-flex items-center gap-0.5"><Zap className="h-3 w-3" aria-hidden />{t.offline}</span>
              </span>
            )}
          </div>
        </div>
        {m.topic && (
          <div className={`${isLast || m.feedback ? "inline-flex" : "hidden md:inline-flex"} mt-1.5 items-center gap-0.5 rounded-full bg-white/80 p-0.5 shadow-sm ring-1 ring-plum/10 transition md:opacity-60 md:group-hover:opacity-100 md:has-[:focus-visible]:opacity-100`}>
            <button className={`${pill} ${m.feedback === "up" ? "!bg-emerald-100 !text-emerald-700" : ""}`} disabled={!!m.feedback} onClick={() => onFeedback(m, "like")} title={t.like} aria-label={t.like}>{<ThumbsUp className="h-4 w-4" aria-hidden />}</button>
            <button className={`${pill} ${m.feedback === "down" ? "!bg-red-100 !text-red-700" : ""}`} disabled={!!m.feedback} onClick={() => onFeedback(m, "dislike")} title={t.dislike} aria-label={t.dislike}>{<ThumbsDown className="h-4 w-4" aria-hidden />}</button>
            <span className="mx-0.5 h-4 w-px bg-plum/15" />
            <button className={pill} disabled={busy || done("change_topic")} onClick={() => onFeedback(m, "change_topic")} title={t.changeTopic}><Shuffle className="h-4 w-4" aria-hidden /><span className="ml-1 hidden sm:inline">{t.changeTopic}</span></button>
            <button className={pill} disabled={done("shorter")} onClick={() => onFeedback(m, "shorter")} title={t.shorter} aria-label={t.shorter}>{<Scissors className="h-4 w-4" aria-hidden />}</button>
            <button className={pill} disabled={done("longer")} onClick={() => onFeedback(m, "longer")} title={t.longer} aria-label={t.longer}>{<BookOpen className="h-4 w-4" aria-hidden />}</button>
          </div>
        )}
      </div>
    </div>
  );
}
