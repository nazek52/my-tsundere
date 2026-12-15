"use client";

import { useState } from "react";
import { BookHeart, Brain, Drama, Smile, UserCog, FastForward, HeartPulse, History, Newspaper, RotateCcw, Search, SlidersHorizontal, Target, TrendingUp, Users } from "lucide-react";
import { CHARACTER, TOPICS, TOPIC_LABELS } from "@/data/character";
import { DEFAULT_ADAPTATION, idleDelaySec, RULES } from "@/lib/adaptation";
import { lifeText } from "@/lib/life";
import { moodLabel } from "@/lib/mood";
import { currentEmotion, DEFAULT_PERSONALITY, EMOTIONS, EMOTION_EMOJI, EMOTION_LABELS, PERSONALITY_TRAITS, TRAIT_LABELS, type Emotion, type Personality } from "@/lib/emotion";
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
  tab: Tab;
  setTab: (t: Tab) => void;
  onPersonality: (p: Personality) => void;
  onPreviewEmotion: (e: Emotion) => void;
}
type Tab = "state" | "adapt" | "persona" | "life";
const TAB_ICON = { state: HeartPulse, adapt: SlidersHorizontal, persona: UserCog, life: BookHeart } as const;

function Bar({ value, min = 0, max = 1, initial, color }: { value: number; min?: number; max?: number; initial?: number; color: string }) {
  const pct = ((value - min) / (max - min)) * 100;
  const ip = initial !== undefined ? ((initial - min) / (max - min)) * 100 : null;
  return (
    <div className="relative h-1.5 w-full rounded-full bg-cream/10">
      <div className={`h-1.5 rounded-full transition-all duration-500 ${color}`} style={{ width: `${pct}%` }} />
      {ip !== null && <div className="absolute -top-1 h-3.5 w-0.5 rounded-full bg-cream/70" style={{ left: `${ip}%` }} title="initial" />}
    </div>
  );
}

const time = (ts: number) => new Date(ts).toLocaleString([], { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export default function SidePanel({ state, t, news, tab, setTab, onResetAdaptation, onResetAll, onSkipTime, onPersonality, onPreviewEmotion }: Props) {
  const p = state.personality ?? DEFAULT_PERSONALITY;
  const emo = currentEmotion(state.emotion);
  const [confirm, setConfirm] = useState(false);
  const lang = state.lang;
  const a = state.adaptation;
  const fmt = (v: number) => (v > 0 ? "+" : "") + v.toFixed(2);

  return (
    <div className="p-5 text-sm">
      <div className="sticky top-0 z-10 mb-5 flex rounded-full border border-cream/10 bg-surface p-1 text-xs font-bold lg:hidden">
        {(["state", "adapt", "persona", "life"] as const).map((k) => {
          const Icon = TAB_ICON[k];
          const label = k === "state" ? t.tabState : k === "adapt" ? t.tabAdapt : k === "persona" ? t.tabPersona : t.tabLife;
          return (
            <button key={k} onClick={() => setTab(k)} role="tab" aria-selected={tab === k} aria-label={label} className={`min-h-10 flex-1 rounded-full transition ${tab === k ? "bg-accent text-on-accent" : "text-muted hover:text-cream"}`}>
              <span className="flex items-center justify-center gap-1"><Icon className="h-4 w-4" aria-hidden /><span className="hidden min-[400px]:inline">{label}</span></span>
            </button>
          );
        })}
      </div>

      <h2 className="mb-5 hidden font-display text-3xl lg:block">
        {tab === "state" ? t.tabState : tab === "adapt" ? t.tabAdapt : tab === "persona" ? t.tabPersona : t.tabLife} <span className="serif-accent">{lang === "ru" ? (tab === "adapt" ? "к вам" : "Аи") : tab === "adapt" ? "to you" : "of Aya"}</span>
      </h2>

      {tab === "state" && (
        <div className="space-y-3">
          <section className="border-b border-cream/10 pb-4">
            <h3 className="mb-2 font-display text-lg italic">
              <Smile className="mr-1.5 inline h-4 w-4 align-[-2px] text-accent-soft" aria-hidden />{t.emotionNow}: <span className="text-accent-soft">{EMOTION_EMOJI[emo.name]} {EMOTION_LABELS[emo.name][lang]}</span>
              {emo.name !== "neutral" && <span className="ml-1 font-mono text-xs not-italic text-muted">{emo.intensity.toFixed(2)}</span>}
            </h3>
            <div className="mb-1 text-xs text-muted">{t.emotionPreview}</div>
            <div className="grid grid-cols-5 gap-1.5">
              {EMOTIONS.filter((e) => e !== "neutral").map((e) => (
                <button key={e} onClick={() => onPreviewEmotion(e)} title={EMOTION_LABELS[e][lang]} aria-label={EMOTION_LABELS[e][lang]} className="flex min-h-11 flex-col items-center justify-center rounded-2xl bg-surface-2 text-lg transition hover:bg-accent/15">
                  <span aria-hidden>{EMOTION_EMOJI[e]}</span>
                  <span className="text-[9px] font-bold leading-tight text-muted">{EMOTION_LABELS[e][lang]}</span>
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-[11px] text-muted">{t.emotionPreviewHint}</p>
          </section>
          <section className="border-b border-cream/10 pb-4">
            <h3 className="mb-3 font-display text-lg italic">
              <HeartPulse className="mr-1.5 inline h-4 w-4 align-[-2px] text-accent-soft" aria-hidden />{t.mood}: <span className="text-accent-soft">{moodLabel(state.mood, lang)}</span>
            </h3>
            <div className="space-y-2">
              <div>
                <div className="flex justify-between text-xs text-muted"><span>{t.valence}</span><span>{state.mood.valence.toFixed(2)}</span></div>
                <Bar value={state.mood.valence} min={-1} max={1} initial={0.2} color="bg-accent" />
              </div>
              <div>
                <div className="flex justify-between text-xs text-muted"><span>{t.energy}</span><span>{state.mood.energy.toFixed(2)}</span></div>
                <Bar value={state.mood.energy} min={-1} max={1} initial={0.3} color="bg-cream" />
              </div>
            </div>
          </section>
          <section className="border-b border-cream/10 pb-4">
            <h3 className="mb-3 font-display text-lg italic"><Search className="mr-1.5 inline h-4 w-4 align-[-2px] text-accent-soft" aria-hidden />{t.moodWhy}</h3>
            <ul className="space-y-1.5 text-xs">
              {state.moodLog.slice(-6).reverse().map((c, i) => (
                <li key={i} className="rounded-xl bg-surface-2 p-2.5">
                  <span className="font-mono text-muted">{fmt(c.after.valence - c.before.valence)} / {fmt(c.after.energy - c.before.energy)}</span> · {c.reason}
                </li>
              ))}
            </ul>
          </section>
          <section className="border-b border-cream/10 pb-4">
            <h3 className="mb-3 font-display text-lg italic"><Brain className="mr-1.5 inline h-4 w-4 align-[-2px] text-accent-soft" aria-hidden />{t.facts}</h3>
            {state.facts.length ? (
              <ul className="list-disc space-y-1 pl-4 text-xs">{state.facts.map((f) => <li key={f.id}>{f.text}</li>)}</ul>
            ) : (
              <p className="text-xs text-muted">{t.noFacts}</p>
            )}
          </section>
          <section className="border-b border-cream/10 pb-4">
            <h3 className="mb-3 font-display text-lg italic"><Newspaper className="mr-1.5 inline h-4 w-4 align-[-2px] text-accent-soft" aria-hidden />{t.newsList}{news.sample && <span className="ml-1 font-sans text-[11px] not-italic font-normal text-accent-soft">({t.sampleNews})</span>}</h3>
            {news.loading ? <p className="text-xs text-muted">{t.newsLoading}</p> : (
              <ul className="space-y-1 text-xs">
                {news.items.slice(0, 5).map((n) => (
                  <li key={n.id}><a className="text-cream hover:text-accent-soft hover:underline" href={n.url} target="_blank" rel="noopener noreferrer">{n.title}</a> <span className="text-muted">· {n.source}</span></li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {tab === "adapt" && (
        <div className="space-y-3">
          <section className="border-b border-cream/10 pb-4">
            <h3 className="mb-3 font-display text-lg italic"><Target className="mr-1.5 inline h-4 w-4 align-[-2px] text-accent-soft" aria-hidden />{t.topics}</h3>
            <div className="space-y-2">
              {TOPICS.map((tp) => (
                <div key={tp}>
                  <div className="flex justify-between text-xs"><span>{TOPIC_LABELS[tp][lang]}</span><span className="font-mono text-muted">{a.topicWeights[tp].toFixed(2)}</span></div>
                  <Bar value={a.topicWeights[tp]} initial={DEFAULT_ADAPTATION.topicWeights[tp]} color="bg-accent-soft" />
                </div>
              ))}
            </div>
          </section>
          <section className="space-y-3 border-b border-cream/10 pb-4">
            <div>
              <div className="flex justify-between text-xs"><span>{t.initiativeLbl}</span><span className="font-display text-2xl leading-none">{a.initiative.toFixed(2)}</span></div>
              <Bar value={a.initiative} initial={DEFAULT_ADAPTATION.initiative} color="bg-accent" />
              <div className="mt-0.5 text-[11px] text-muted">{t.idle(idleDelaySec(a.initiative))}</div>
            </div>
            <div>
              <div className="flex justify-between text-xs"><span>{t.verbosityLbl}</span><span className="font-display text-2xl leading-none">{a.verbosity.toFixed(2)}</span></div>
              <Bar value={a.verbosity} initial={DEFAULT_ADAPTATION.verbosity} color="bg-sage" />
            </div>
            <p className="text-[11px] text-muted">| — {t.initial}</p>
          </section>
          <section className="border-b border-cream/10 pb-4">
            <h3 className="mb-3 font-display text-lg italic"><TrendingUp className="mr-1.5 inline h-4 w-4 align-[-2px] text-accent-soft" aria-hidden />{t.signals}</h3>
            {state.signals.length ? (
              <ul className="space-y-1 text-xs">
                {state.signals.slice(-10).reverse().map((s) => (
                  <li key={s.id} className="flex items-baseline gap-2 rounded-xl bg-surface-2 p-2.5">
                    <span className="flex-1">{t.signal[s.kind]} → <b>{s.param.startsWith("topic:") ? TOPIC_LABELS[s.param.slice(6) as keyof typeof TOPIC_LABELS][lang] : s.param === "initiative" ? t.initiativeLbl : t.verbosityLbl}</b></span>
                    <span className="font-mono text-muted">{s.before.toFixed(2)}→{s.after.toFixed(2)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-muted">{t.noSignals}</p>
            )}
            <details className="mt-2 text-[11px] text-muted">
              <summary className="cursor-pointer">Rules</summary>
              <ul className="mt-1 space-y-0.5 font-mono">
                {Object.entries(RULES).map(([k, r]) => <li key={k}>{k}: {r.param} {fmt(r.delta)}</li>)}
              </ul>
            </details>
          </section>
          <section className="space-y-2 pt-1">
            <button onClick={onResetAdaptation} className="min-h-11 w-full rounded-full bg-accent text-sm font-bold text-on-accent transition hover:bg-accent-soft"><span className="flex items-center justify-center gap-1"><RotateCcw className="h-4 w-4" aria-hidden />{t.resetAdapt}</span></button>
            {confirm ? (
              <div className="rounded-2xl border border-danger/40 bg-danger/10 p-3 text-xs text-danger">
                {t.confirmReset}
                <div className="mt-2 flex gap-2">
                  <button onClick={onResetAll} className="min-h-9 flex-1 rounded-full bg-danger font-bold text-on-accent">OK</button>
                  <button onClick={() => setConfirm(false)} className="min-h-9 flex-1 rounded-full border border-cream/25 text-cream">✕</button>
                </div>
              </div>
            ) : (
              <button onClick={() => setConfirm(true)} className="min-h-11 w-full rounded-full text-xs font-bold text-danger hover:bg-danger/10">{t.resetAll}</button>
            )}
            <p className="text-[11px] text-muted">{t.storage}</p>
          </section>
        </div>
      )}

      {tab === "persona" && (
        <div className="space-y-3">
          <p className="text-xs leading-relaxed text-muted">{t.personaHint}</p>
          <section className="space-y-4 border-b border-cream/10 pb-4">
            {PERSONALITY_TRAITS.map((tr) => {
              const [title, lo, hi] = TRAIT_LABELS[tr][lang];
              return (
                <label key={tr} className="block">
                  <div className="flex items-baseline justify-between text-xs font-bold"><span>{title}</span><span className="font-display text-xl leading-none">{p[tr].toFixed(2)}</span></div>
                  <input
                    type="range" min={0} max={1} step={0.05} value={p[tr]}
                    onChange={(e) => onPersonality({ ...p, [tr]: Number(e.target.value) })}
                    className="mt-1 w-full accent-[#7c3aed]"
                  />
                  <div className="flex justify-between text-[11px] text-muted"><span>{lo}</span><span>{hi}</span></div>
                </label>
              );
            })}
          </section>
          <section className="border-b border-cream/10 pb-4">
            <label className="block text-xs font-bold">
              <Drama className="mr-1 inline h-4 w-4 align-[-3px] text-accent-soft" aria-hidden />{t.personaCustom}
              <textarea
                value={p.custom} maxLength={200} rows={3} placeholder={t.personaCustomPh}
                onChange={(e) => onPersonality({ ...p, custom: e.target.value })}
                className="mt-1.5 w-full resize-none rounded-2xl border border-cream/15 bg-bg p-3 text-sm font-normal text-cream outline-none placeholder:text-muted focus:border-accent"
              />
              <span className="block text-right text-[11px] font-normal text-muted">{p.custom.length}/200</span>
            </label>
          </section>
          <button onClick={() => onPersonality({ ...DEFAULT_PERSONALITY })} className="min-h-11 w-full rounded-full border border-cream/25 text-sm font-bold text-cream transition hover:border-accent hover:text-accent">
            <span className="flex items-center justify-center gap-1"><RotateCcw className="h-4 w-4" aria-hidden />{t.personaReset}</span>
          </button>
          <p className="text-[11px] text-muted">{t.storage}</p>
        </div>
      )}

      {tab === "life" && (
        <div className="space-y-3">
          <section className="border-b border-cream/10 pb-4">
            <p className="text-xs leading-relaxed text-cream/80">{CHARACTER.bio[lang]}</p>
          </section>
          <section className="border-b border-cream/10 pb-4">
            <h3 className="mb-3 font-display text-lg italic"><Users className="mr-1.5 inline h-4 w-4 align-[-2px] text-accent-soft" aria-hidden />{t.friends}</h3>
            <ul className="space-y-1 text-xs">{CHARACTER.friends.map((f) => <li key={f.id}><b>{f.name[lang]}</b> · {f.role[lang]}</li>)}</ul>
          </section>
          <section className="border-b border-cream/10 pb-4">
            <h3 className="mb-3 font-display text-lg italic"><History className="mr-1.5 inline h-4 w-4 align-[-2px] text-accent-soft" aria-hidden />{t.stories}</h3>
            <ul className="space-y-2 text-xs">
              {CHARACTER.storylines.map((s) => {
                const done = state.story[s.id] ?? 0;
                return (
                  <li key={s.id}>
                    <div className="flex justify-between"><span>{s.title[lang]}</span><span className="font-mono text-muted">{done}/{s.steps.length}</span></div>
                    <Bar value={done / s.steps.length} color="bg-sage" />
                  </li>
                );
              })}
            </ul>
          </section>
          <section className="border-b border-cream/10 pb-4">
            <ul className="space-y-1.5 text-xs">
              {state.lifeLog.length ? state.lifeLog.slice(-6).reverse().map((e) => (
                <li key={e.id} className="rounded-xl bg-surface-2 p-2.5 font-display italic text-cream/85"><span className="font-sans text-xs font-semibold not-italic text-accent-soft">{time(e.ts)}</span> · {lifeText(e, lang)}</li>
              )) : <li className="text-muted">{t.lifeEmpty}</li>}
            </ul>
            <button onClick={onSkipTime} className="mt-3 min-h-11 w-full rounded-full border border-cream/25 text-sm font-bold text-cream transition hover:border-accent-soft hover:text-accent-soft"><span className="flex items-center justify-center gap-1"><FastForward className="h-4 w-4" aria-hidden />{t.nextEvent}</span></button>
          </section>
        </div>
      )}
    </div>
  );
}
