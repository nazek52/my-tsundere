"use client";

import { useState } from "react";
import { BookHeart, Brain, FastForward, HeartPulse, History, Newspaper, RotateCcw, Search, SlidersHorizontal, Target, TrendingUp, Users } from "lucide-react";
import { CHARACTER, TOPICS, TOPIC_LABELS } from "@/data/character";
import { DEFAULT_ADAPTATION, idleDelaySec, RULES } from "@/lib/adaptation";
import { lifeText } from "@/lib/life";
import { moodLabel } from "@/lib/mood";
import type { UI } from "@/lib/i18n";
import type { AppState, NewsItem } from "@/lib/types";

type T = (typeof UI)["ru"] | (typeof UI)["en"];

interface Props {
  state: AppState;
  t: T;
  news: { items: NewsItem[]; sample: boolean; loading: boolean };
  onResetAdaptation: () => void;
  onResetAll: () => void;
  onSkipTime: () => void;
}

function Bar({ value, min = 0, max = 1, initial, color }: { value: number; min?: number; max?: number; initial?: number; color: string }) {
  const pct = ((value - min) / (max - min)) * 100;
  const ip = initial !== undefined ? ((initial - min) / (max - min)) * 100 : null;
  return (
    <div className="relative h-2.5 w-full rounded-full bg-plum/10">
      <div className={`h-2.5 rounded-full transition-all duration-500 ${color}`} style={{ width: `${pct}%` }} />
      {ip !== null && <div className="absolute -top-0.5 h-3.5 w-1 rounded-full bg-ink/40 ring-2 ring-white" style={{ left: `${ip}%` }} title="initial" />}
    </div>
  );
}

const time = (ts: number) => new Date(ts).toLocaleString([], { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export default function SidePanel({ state, t, news, onResetAdaptation, onResetAll, onSkipTime }: Props) {
  const [tab, setTab] = useState<"state" | "adapt" | "life">("adapt");
  const [confirm, setConfirm] = useState(false);
  const lang = state.lang;
  const a = state.adaptation;
  const fmt = (v: number) => (v > 0 ? "+" : "") + v.toFixed(2);

  return (
    <div className="p-4 text-sm">
      <div className="sticky top-0 z-10 mb-4 flex rounded-full bg-[#efeafd] p-1 text-xs font-extrabold shadow-sm">
        {(["state", "adapt", "life"] as const).map((k) => (
          <button key={k} onClick={() => setTab(k)} role="tab" aria-selected={tab === k} className={`min-h-10 flex-1 rounded-full transition ${tab === k ? "bg-white text-plum shadow-sm" : "text-muted hover:text-ink"}`}>
            <span className="flex items-center justify-center gap-1">{k === "state" ? <HeartPulse className="h-4 w-4" aria-hidden /> : k === "adapt" ? <SlidersHorizontal className="h-4 w-4" aria-hidden /> : <BookHeart className="h-4 w-4" aria-hidden />}{k === "state" ? t.tabState : k === "adapt" ? t.tabAdapt : t.tabLife}</span>
          </button>
        ))}
      </div>

      {tab === "state" && (
        <div className="space-y-3">
          <section className="rounded-2xl bg-white/80 p-3 shadow-sm ring-1 ring-plum/5">
            <h3 className="mb-2 font-display text-[13px]">
              <HeartPulse className="mr-1 inline h-4 w-4 align-[-2px] text-plum" aria-hidden />{t.mood}: <span className="text-rose-600">{moodLabel(state.mood, lang)}</span>
            </h3>
            <div className="space-y-2">
              <div>
                <div className="flex justify-between text-xs text-slate-500"><span>{t.valence}</span><span>{state.mood.valence.toFixed(2)}</span></div>
                <Bar value={state.mood.valence} min={-1} max={1} initial={0.2} color="bg-gradient-to-r from-plum to-candy" />
              </div>
              <div>
                <div className="flex justify-between text-xs text-slate-500"><span>{t.energy}</span><span>{state.mood.energy.toFixed(2)}</span></div>
                <Bar value={state.mood.energy} min={-1} max={1} initial={0.3} color="bg-gradient-to-r from-amber-300 to-orange-400" />
              </div>
            </div>
          </section>
          <section className="rounded-2xl bg-white/80 p-3 shadow-sm ring-1 ring-plum/5">
            <h3 className="mb-2 font-display text-[13px]"><Search className="mr-1 inline h-4 w-4 align-[-2px] text-plum" aria-hidden />{t.moodWhy}</h3>
            <ul className="space-y-1.5 text-xs">
              {state.moodLog.slice(-6).reverse().map((c, i) => (
                <li key={i} className="rounded-xl bg-plum/5 p-2">
                  <span className="font-mono text-slate-500">{fmt(c.after.valence - c.before.valence)} / {fmt(c.after.energy - c.before.energy)}</span> · {c.reason}
                </li>
              ))}
            </ul>
          </section>
          <section className="rounded-2xl bg-white/80 p-3 shadow-sm ring-1 ring-plum/5">
            <h3 className="mb-2 font-display text-[13px]"><Brain className="mr-1 inline h-4 w-4 align-[-2px] text-plum" aria-hidden />{t.facts}</h3>
            {state.facts.length ? (
              <ul className="list-disc space-y-1 pl-4 text-xs">{state.facts.map((f) => <li key={f.id}>{f.text}</li>)}</ul>
            ) : (
              <p className="text-xs text-slate-500">{t.noFacts}</p>
            )}
          </section>
          <section className="rounded-2xl bg-white/80 p-3 shadow-sm ring-1 ring-plum/5">
            <h3 className="mb-2 font-display text-[13px]"><Newspaper className="mr-1 inline h-4 w-4 align-[-2px] text-plum" aria-hidden />{t.newsList}{news.sample && <span className="ml-1 text-[11px] font-normal text-amber-600">({t.sampleNews})</span>}</h3>
            {news.loading ? <p className="text-xs text-slate-500">{t.newsLoading}</p> : (
              <ul className="space-y-1 text-xs">
                {news.items.slice(0, 5).map((n) => (
                  <li key={n.id}><a className="text-emerald-700 hover:underline" href={n.url} target="_blank" rel="noopener noreferrer">{n.title}</a> <span className="text-slate-400">· {n.source}</span></li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {tab === "adapt" && (
        <div className="space-y-3">
          <section className="rounded-2xl bg-white/80 p-3 shadow-sm ring-1 ring-plum/5">
            <h3 className="mb-2 font-display text-[13px]"><Target className="mr-1 inline h-4 w-4 align-[-2px] text-plum" aria-hidden />{t.topics}</h3>
            <div className="space-y-2">
              {TOPICS.map((tp) => (
                <div key={tp}>
                  <div className="flex justify-between text-xs"><span>{TOPIC_LABELS[tp][lang]}</span><span className="font-mono text-slate-500">{a.topicWeights[tp].toFixed(2)}</span></div>
                  <Bar value={a.topicWeights[tp]} initial={DEFAULT_ADAPTATION.topicWeights[tp]} color="bg-gradient-to-r from-sky-300 to-plum" />
                </div>
              ))}
            </div>
          </section>
          <section className="space-y-3 rounded-2xl bg-white/80 p-3 shadow-sm ring-1 ring-plum/5">
            <div>
              <div className="flex justify-between text-xs"><span>{t.initiativeLbl}</span><span className="font-mono text-slate-500">{a.initiative.toFixed(2)}</span></div>
              <Bar value={a.initiative} initial={DEFAULT_ADAPTATION.initiative} color="bg-gradient-to-r from-plum to-candy" />
              <div className="mt-0.5 text-[11px] text-slate-500">{t.idle(idleDelaySec(a.initiative))}</div>
            </div>
            <div>
              <div className="flex justify-between text-xs"><span>{t.verbosityLbl}</span><span className="font-mono text-slate-500">{a.verbosity.toFixed(2)}</span></div>
              <Bar value={a.verbosity} initial={DEFAULT_ADAPTATION.verbosity} color="bg-gradient-to-r from-violet-300 to-violet-500" />
            </div>
            <p className="text-[11px] text-slate-400">| — {t.initial}</p>
          </section>
          <section className="rounded-2xl bg-white/80 p-3 shadow-sm ring-1 ring-plum/5">
            <h3 className="mb-2 font-display text-[13px]"><TrendingUp className="mr-1 inline h-4 w-4 align-[-2px] text-plum" aria-hidden />{t.signals}</h3>
            {state.signals.length ? (
              <ul className="space-y-1 text-xs">
                {state.signals.slice(-10).reverse().map((s) => (
                  <li key={s.id} className="flex items-baseline gap-2 rounded-xl bg-plum/5 p-2">
                    <span className="flex-1">{t.signal[s.kind]} → <b>{s.param.startsWith("topic:") ? TOPIC_LABELS[s.param.slice(6) as keyof typeof TOPIC_LABELS][lang] : s.param === "initiative" ? t.initiativeLbl : t.verbosityLbl}</b></span>
                    <span className="font-mono text-slate-500">{s.before.toFixed(2)}→{s.after.toFixed(2)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-slate-500">{t.noSignals}</p>
            )}
            <details className="mt-2 text-[11px] text-slate-500">
              <summary className="cursor-pointer">Rules</summary>
              <ul className="mt-1 space-y-0.5 font-mono">
                {Object.entries(RULES).map(([k, r]) => <li key={k}>{k}: {r.param} {fmt(r.delta)}</li>)}
              </ul>
            </details>
          </section>
          <section className="space-y-2 pt-1">
            <button onClick={onResetAdaptation} className="w-full rounded-full bg-gradient-to-r from-plum to-candy min-h-11 text-xs font-extrabold text-white shadow-md shadow-candy/25 transition hover:-translate-y-0.5"><span className="flex items-center justify-center gap-1"><RotateCcw className="h-4 w-4" aria-hidden />{t.resetAdapt}</span></button>
            {confirm ? (
              <div className="rounded-2xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                {t.confirmReset}
                <div className="mt-2 flex gap-2">
                  <button onClick={onResetAll} className="flex-1 rounded bg-red-600 py-1 text-white">OK</button>
                  <button onClick={() => setConfirm(false)} className="flex-1 rounded border border-slate-300 bg-white py-1">✕</button>
                </div>
              </div>
            ) : (
              <button onClick={() => setConfirm(true)} className="min-h-11 w-full rounded-full text-xs font-bold text-red-600 hover:bg-red-50">{t.resetAll}</button>
            )}
            <p className="text-[11px] text-slate-400">{t.storage}</p>
          </section>
        </div>
      )}

      {tab === "life" && (
        <div className="space-y-3">
          <section className="rounded-2xl bg-white/80 p-3 shadow-sm ring-1 ring-plum/5">
            <p className="text-xs leading-relaxed text-slate-600">{CHARACTER.bio[lang]}</p>
          </section>
          <section className="rounded-2xl bg-white/80 p-3 shadow-sm ring-1 ring-plum/5">
            <h3 className="mb-2 font-display text-[13px]"><Users className="mr-1 inline h-4 w-4 align-[-2px] text-plum" aria-hidden />{t.friends}</h3>
            <ul className="space-y-1 text-xs">{CHARACTER.friends.map((f) => <li key={f.id}><b>{f.name[lang]}</b> · {f.role[lang]}</li>)}</ul>
          </section>
          <section className="rounded-2xl bg-white/80 p-3 shadow-sm ring-1 ring-plum/5">
            <h3 className="mb-2 font-display text-[13px]"><History className="mr-1 inline h-4 w-4 align-[-2px] text-plum" aria-hidden />{t.stories}</h3>
            <ul className="space-y-2 text-xs">
              {CHARACTER.storylines.map((s) => {
                const done = state.story[s.id] ?? 0;
                return (
                  <li key={s.id}>
                    <div className="flex justify-between"><span>{s.title[lang]}</span><span className="font-mono text-slate-500">{done}/{s.steps.length}</span></div>
                    <Bar value={done / s.steps.length} color="bg-gradient-to-r from-violet-300 to-violet-500" />
                  </li>
                );
              })}
            </ul>
          </section>
          <section className="rounded-2xl bg-white/80 p-3 shadow-sm ring-1 ring-plum/5">
            <ul className="space-y-1.5 text-xs">
              {state.lifeLog.length ? state.lifeLog.slice(-6).reverse().map((e) => (
                <li key={e.id} className="rounded-xl bg-[#f4f0ff] p-2 italic text-ink/75"><span className="font-semibold not-italic text-plum">{time(e.ts)}</span> · {lifeText(e, lang)}</li>
              )) : <li className="text-slate-500">{t.lifeEmpty}</li>}
            </ul>
            <button onClick={onSkipTime} className="mt-3 min-h-11 w-full rounded-full border-2 border-dashed border-plum/30 bg-white text-xs font-extrabold text-plum transition hover:border-plum/60 hover:bg-plum/5"><span className="flex items-center justify-center gap-1"><FastForward className="h-4 w-4" aria-hidden />{t.nextEvent}</span></button>
          </section>
        </div>
      )}
    </div>
  );
}
