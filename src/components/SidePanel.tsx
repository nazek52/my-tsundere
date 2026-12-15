"use client";

import { useState } from "react";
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
    <div className="relative h-2 w-full rounded-full bg-slate-100">
      <div className={`h-2 rounded-full transition-all duration-500 ${color}`} style={{ width: `${pct}%` }} />
      {ip !== null && <div className="absolute -top-0.5 h-3 w-0.5 bg-slate-400" style={{ left: `${ip}%` }} title="initial" />}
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
      <div className="mb-4 flex rounded-lg bg-slate-100 p-1 text-xs font-medium">
        {(["state", "adapt", "life"] as const).map((k) => (
          <button key={k} onClick={() => setTab(k)} className={`flex-1 rounded-md py-1.5 ${tab === k ? "bg-white shadow-sm" : "text-slate-500"}`}>
            {k === "state" ? t.tabState : k === "adapt" ? t.tabAdapt : t.tabLife}
          </button>
        ))}
      </div>

      {tab === "state" && (
        <div className="space-y-5">
          <section>
            <h3 className="mb-2 font-semibold">
              {t.mood}: <span className="text-rose-600">{moodLabel(state.mood, lang)}</span>
            </h3>
            <div className="space-y-2">
              <div>
                <div className="flex justify-between text-xs text-slate-500"><span>{t.valence}</span><span>{state.mood.valence.toFixed(2)}</span></div>
                <Bar value={state.mood.valence} min={-1} max={1} initial={0.2} color="bg-rose-400" />
              </div>
              <div>
                <div className="flex justify-between text-xs text-slate-500"><span>{t.energy}</span><span>{state.mood.energy.toFixed(2)}</span></div>
                <Bar value={state.mood.energy} min={-1} max={1} initial={0.3} color="bg-amber-400" />
              </div>
            </div>
          </section>
          <section>
            <h3 className="mb-2 font-semibold">{t.moodWhy}</h3>
            <ul className="space-y-1.5 text-xs">
              {state.moodLog.slice(-6).reverse().map((c, i) => (
                <li key={i} className="rounded-md bg-slate-50 p-2">
                  <span className="font-mono text-slate-500">{fmt(c.after.valence - c.before.valence)} / {fmt(c.after.energy - c.before.energy)}</span> · {c.reason}
                </li>
              ))}
            </ul>
          </section>
          <section>
            <h3 className="mb-2 font-semibold">{t.facts}</h3>
            {state.facts.length ? (
              <ul className="list-disc space-y-1 pl-4 text-xs">{state.facts.map((f) => <li key={f.id}>{f.text}</li>)}</ul>
            ) : (
              <p className="text-xs text-slate-500">{t.noFacts}</p>
            )}
          </section>
          <section>
            <h3 className="mb-2 font-semibold">{t.newsList}{news.sample && <span className="ml-1 text-[11px] font-normal text-amber-600">({t.sampleNews})</span>}</h3>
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
        <div className="space-y-5">
          <section>
            <h3 className="mb-2 font-semibold">{t.topics}</h3>
            <div className="space-y-2">
              {TOPICS.map((tp) => (
                <div key={tp}>
                  <div className="flex justify-between text-xs"><span>{TOPIC_LABELS[tp][lang]}</span><span className="font-mono text-slate-500">{a.topicWeights[tp].toFixed(2)}</span></div>
                  <Bar value={a.topicWeights[tp]} initial={DEFAULT_ADAPTATION.topicWeights[tp]} color="bg-sky-400" />
                </div>
              ))}
            </div>
          </section>
          <section className="space-y-2">
            <div>
              <div className="flex justify-between text-xs"><span>{t.initiativeLbl}</span><span className="font-mono text-slate-500">{a.initiative.toFixed(2)}</span></div>
              <Bar value={a.initiative} initial={DEFAULT_ADAPTATION.initiative} color="bg-rose-400" />
              <div className="mt-0.5 text-[11px] text-slate-500">{t.idle(idleDelaySec(a.initiative))}</div>
            </div>
            <div>
              <div className="flex justify-between text-xs"><span>{t.verbosityLbl}</span><span className="font-mono text-slate-500">{a.verbosity.toFixed(2)}</span></div>
              <Bar value={a.verbosity} initial={DEFAULT_ADAPTATION.verbosity} color="bg-violet-400" />
            </div>
            <p className="text-[11px] text-slate-400">| — {t.initial}</p>
          </section>
          <section>
            <h3 className="mb-2 font-semibold">{t.signals}</h3>
            {state.signals.length ? (
              <ul className="space-y-1 text-xs">
                {state.signals.slice(-10).reverse().map((s) => (
                  <li key={s.id} className="flex items-baseline gap-2 rounded-md bg-slate-50 p-2">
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
          <section className="space-y-2 border-t pt-4">
            <button onClick={onResetAdaptation} className="w-full rounded-md border border-slate-300 bg-white py-2 text-xs font-medium hover:bg-slate-50">↺ {t.resetAdapt}</button>
            {confirm ? (
              <div className="rounded-md border border-red-200 bg-red-50 p-2 text-xs text-red-800">
                {t.confirmReset}
                <div className="mt-2 flex gap-2">
                  <button onClick={onResetAll} className="flex-1 rounded bg-red-600 py-1 text-white">OK</button>
                  <button onClick={() => setConfirm(false)} className="flex-1 rounded border border-slate-300 bg-white py-1">✕</button>
                </div>
              </div>
            ) : (
              <button onClick={() => setConfirm(true)} className="w-full rounded-md py-1 text-xs text-red-600 hover:bg-red-50">{t.resetAll}</button>
            )}
            <p className="text-[11px] text-slate-400">{t.storage}</p>
          </section>
        </div>
      )}

      {tab === "life" && (
        <div className="space-y-5">
          <section>
            <p className="text-xs leading-relaxed text-slate-600">{CHARACTER.bio[lang]}</p>
          </section>
          <section>
            <h3 className="mb-2 font-semibold">{t.friends}</h3>
            <ul className="space-y-1 text-xs">{CHARACTER.friends.map((f) => <li key={f.id}><b>{f.name[lang]}</b> · {f.role[lang]}</li>)}</ul>
          </section>
          <section>
            <h3 className="mb-2 font-semibold">{t.stories}</h3>
            <ul className="space-y-2 text-xs">
              {CHARACTER.storylines.map((s) => {
                const done = state.story[s.id] ?? 0;
                return (
                  <li key={s.id}>
                    <div className="flex justify-between"><span>{s.title[lang]}</span><span className="font-mono text-slate-500">{done}/{s.steps.length}</span></div>
                    <Bar value={done / s.steps.length} color="bg-violet-400" />
                  </li>
                );
              })}
            </ul>
          </section>
          <section>
            <ul className="space-y-1.5 text-xs">
              {state.lifeLog.length ? state.lifeLog.slice(-6).reverse().map((e) => (
                <li key={e.id} className="rounded-md bg-violet-50 p-2 text-violet-900"><span className="text-violet-400">{time(e.ts)}</span> · {lifeText(e, lang)}</li>
              )) : <li className="text-slate-500">{t.lifeEmpty}</li>}
            </ul>
            <button onClick={onSkipTime} className="mt-3 w-full rounded-md border border-violet-300 bg-white py-2 text-xs font-medium text-violet-700 hover:bg-violet-50">⏩ {t.nextEvent}</button>
          </section>
        </div>
      )}
    </div>
  );
}
