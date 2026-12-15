"use client";

import { useEffect, useRef, useState } from "react";
import { TOPIC_LABELS } from "@/data/character";
import type { UI } from "@/lib/i18n";
import type { AppState, ChatMessage, SignalKind } from "@/lib/types";

type T = (typeof UI)["ru"] | (typeof UI)["en"];

interface Props {
  state: AppState;
  t: T;
  busy: boolean;
  saveError: boolean;
  onSend: (text: string, retryOf?: string) => void;
  onFeedback: (m: ChatMessage, kind: SignalKind) => void;
}

const time = (ts: number) => new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

export default function Chat({ state, t, busy, saveError, onSend, onFeedback }: Props) {
  const [text, setText] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const usedSignals = new Set(state.signals.map((s) => `${s.messageId}:${s.kind}`));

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
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-4 sm:px-5" role="log" aria-live="polite">
        {state.messages.map((m) => (
          <Message key={m.id} m={m} t={t} lang={state.lang} used={usedSignals} onFeedback={onFeedback} onRetry={() => m.retryOf && retryText(state, m.retryOf, onSend)} busy={busy} />
        ))}
        {busy && (
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <span className="inline-flex gap-1">
              <span className="h-2 w-2 animate-bounce rounded-full bg-rose-300 [animation-delay:-0.3s]" />
              <span className="h-2 w-2 animate-bounce rounded-full bg-rose-300 [animation-delay:-0.15s]" />
              <span className="h-2 w-2 animate-bounce rounded-full bg-rose-300" />
            </span>
            {t.typing}
          </div>
        )}
        <div ref={endRef} />
      </div>
      {saveError && <div className="bg-amber-100 px-4 py-1 text-xs text-amber-800">localStorage недоступен: история не сохраняется / history is not being saved</div>}
      <form onSubmit={submit} className="flex gap-2 border-t border-white/70 bg-white/80 p-3">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t.placeholder}
          className="min-w-0 flex-1 rounded-full border border-slate-200 bg-white px-4 py-2 text-[15px] outline-none focus:border-rose-300 focus:ring-2 focus:ring-rose-100"
          aria-label={t.placeholder}
        />
        <button type="submit" disabled={busy || !text.trim()} className="rounded-full bg-rose-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-rose-600 disabled:opacity-40">
          {t.send}
        </button>
      </form>
    </div>
  );
}

function retryText(state: AppState, id: string, onSend: Props["onSend"]) {
  const msg = state.messages.find((x) => x.id === id);
  if (msg) onSend(msg.text, id);
}

function Message({ m, t, lang, used, onFeedback, onRetry, busy }: { m: ChatMessage; t: T; lang: "ru" | "en"; used: Set<string>; onFeedback: Props["onFeedback"]; onRetry: () => void; busy: boolean }) {
  if (m.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[80%] rounded-2xl rounded-br-sm bg-sky-600 px-4 py-2 text-[15px] text-white shadow-sm">
          <p className="whitespace-pre-wrap">{m.text}</p>
          <div className="mt-1 text-right text-[10px] text-sky-100">{time(m.ts)}</div>
        </div>
      </div>
    );
  }
  if (m.kind === "life") {
    return (
      <div className="mx-auto max-w-[90%] rounded-xl border border-dashed border-violet-300 bg-violet-50 px-4 py-2 text-sm text-violet-900">
        <div className="mb-0.5 text-[11px] font-semibold uppercase tracking-wide text-violet-500">✦ {t.life}</div>
        {m.text}
      </div>
    );
  }
  if (m.kind === "error") {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800">
        <span className="flex-1">⚠ {m.text}</span>
        <button onClick={onRetry} disabled={busy} className="rounded-md bg-red-600 px-3 py-1 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-40">
          {t.retry}
        </button>
      </div>
    );
  }
  const btn = "rounded-md px-1.5 py-0.5 text-[11px] text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-40";
  const done = (k: SignalKind) => used.has(`${m.id}:${k}`);
  return (
    <div className="flex justify-start">
      <div className="max-w-[85%]">
        {(m.kind === "initiative" || m.kind === "news") && <div className="mb-1 text-[11px] text-rose-500">↪ {t.initiative}</div>}
        <div className="rounded-2xl rounded-bl-sm bg-white px-4 py-2 text-[15px] shadow-sm ring-1 ring-slate-100">
          <p className="whitespace-pre-wrap">{m.text}</p>
          {m.news && (
            <a href={m.news.url} target="_blank" rel="noopener noreferrer" className="mt-2 block rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm hover:bg-emerald-100">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
                📰 {m.news.sample ? t.sampleNews : t.news} · {m.news.source}
              </div>
              <div className="text-emerald-950">{m.news.title}</div>
              <div className="truncate text-[11px] text-emerald-700 underline">{m.news.url}</div>
            </a>
          )}
          <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-slate-400">
            <span>{time(m.ts)}</span>
            {m.topic && <span className="rounded bg-slate-100 px-1.5">{TOPIC_LABELS[m.topic][lang]}</span>}
            {m.offline && (
              <span className="rounded bg-amber-100 px-1.5 text-amber-700" title={t.offlineHint}>
                {t.offline}
              </span>
            )}
          </div>
        </div>
        {m.topic && (
          <div className="mt-0.5 flex flex-wrap gap-0.5">
            <button className={`${btn} ${m.feedback === "up" ? "bg-emerald-100 text-emerald-700" : ""}`} disabled={!!m.feedback} onClick={() => onFeedback(m, "like")} title={t.like}>
              👍
            </button>
            <button className={`${btn} ${m.feedback === "down" ? "bg-red-100 text-red-700" : ""}`} disabled={!!m.feedback} onClick={() => onFeedback(m, "dislike")} title={t.dislike}>
              👎
            </button>
            <button className={btn} disabled={busy || done("change_topic")} onClick={() => onFeedback(m, "change_topic")}>
              ↻ {t.changeTopic}
            </button>
            <button className={btn} disabled={done("shorter")} onClick={() => onFeedback(m, "shorter")}>
              {t.shorter}
            </button>
            <button className={btn} disabled={done("longer")} onClick={() => onFeedback(m, "longer")}>
              {t.longer}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
