"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import { MessageCircle, Moon, Sun } from "lucide-react";
import { currentEmotion, EMOTION_EMOJI, EMOTION_LABELS, type EmotionState } from "@/lib/emotion";
import { moodLabel } from "@/lib/mood";
import type { Mood } from "@/lib/types";
import { mulberry32 } from "@/lib/util";

const Avatar3D = dynamic(() => import("./Avatar3D"), { ssr: false });

interface Props {
  name: string;
  mood: Mood;
  speaking: boolean;
  emotion?: EmotionState;
  lang: "ru" | "en";
  t: { loadingModel: string; modelError: string; valence: string; energy: string; city: string };
  onPortrait?: (url: string) => void;
}

/** Час в Астане (UTC+5) — небо за героиней совпадает с её реальным временем суток. */
function astanaHour(d = new Date()) {
  return (d.getUTCHours() + 5 + d.getUTCMinutes() / 60) % 24;
}

function skyFor(hour: number) {
  if (hour < 6 || hour >= 21) return { name: "night", bg: "linear-gradient(180deg,#1e1640 0%,#3b2a6e 55%,#7a3f8f 100%)", stars: true };
  if (hour < 10) return { name: "morning", bg: "linear-gradient(180deg,#a78bfa 0%,#f0abfc 60%,#fbcfe8 100%)", stars: false };
  if (hour < 17) return { name: "day", bg: "linear-gradient(180deg,#c4b5fd 0%,#e9d5ff 55%,#fce7f3 100%)", stars: false };
  return { name: "evening", bg: "linear-gradient(180deg,#4c1d95 0%,#a21caf 50%,#f472b6 100%)", stars: true };
}

const FLASH_EMOJI: Record<string, string> = { joy: "💖", sadness: "💧", crying: "💧", anger: "💢", disgust: "🤢", flirt: "💕", embarrassed: "💗", offended: "💢", surprise: "❗" };

function moodEmoji(m: Mood) {
  if (m.valence > 0.5) return "🤩";
  if (m.valence > 0.15) return m.energy > 0.2 ? "😊" : "😌";
  if (m.valence > -0.15) return m.energy < -0.3 ? "😪" : "🙂";
  if (m.valence > -0.5) return m.energy > 0.3 ? "😤" : "😔";
  return m.energy > 0.3 ? "😠" : "😢";
}

/** Город: обобщённый силуэт Астаны с башней-«шаром» (без копирования чужих изображений). */
function Skyline({ night }: { night: boolean }) {
  const fill = night ? "#1a1033" : "#8b7bc4";
  const win = night ? "#ffd98a" : "transparent";
  return (
    <>
    {/* дальний слой города: светлее и ниже, создаёт глубину */}
    <svg viewBox="0 0 400 120" preserveAspectRatio="xMidYMax slice" className="absolute inset-x-0 bottom-0 h-[46%] w-full" aria-hidden>
      <g fill={night ? "#2e1f55" : "#c4b5fd"} opacity={night ? 0.9 : 0.55}>
        <rect x="10" y="58" width="22" height="62" /><rect x="58" y="40" width="18" height="80" /><rect x="90" y="66" width="30" height="54" />
        <polygon points="150,120 160,36 170,120" /><rect x="175" y="52" width="20" height="68" /><rect x="214" y="44" width="16" height="76" />
        <path d="M240 120 V60 Q258 38 276 60 V120Z" /><rect x="318" y="50" width="22" height="70" /><rect x="352" y="62" width="30" height="58" />
      </g>
    </svg>
    <svg viewBox="0 0 400 120" preserveAspectRatio="xMidYMax slice" className="absolute inset-x-0 bottom-0 h-[38%] w-full" aria-hidden>
      <g fill={fill} opacity={night ? 0.95 : 0.55}>
        <rect x="0" y="70" width="40" height="50" />
        <rect x="35" y="50" width="28" height="70" />
        <rect x="68" y="78" width="30" height="42" />
        <polygon points="105,120 120,30 135,120" />
        <rect x="140" y="60" width="26" height="60" />
        {/* башня с шаром */}
        <rect x="196" y="22" width="6" height="98" />
        <path d="M188 30 Q199 8 210 30 Q199 40 188 30Z" />
        <circle cx="199" cy="22" r="9" fill={night ? "#ffcf6e" : "#ffd98a"} />
        <rect x="225" y="66" width="34" height="54" />
        <polygon points="262,120 262,56 300,40 300,120" />
        <rect x="305" y="74" width="26" height="46" />
        <path d="M335 120 V70 Q352 52 369 70 V120Z" />
        <rect x="372" y="58" width="28" height="62" />
      </g>
      <g fill={win}>
        {[[42, 60], [50, 72], [146, 70], [152, 86], [232, 76], [244, 92], [276, 64], [286, 80], [312, 84], [380, 68], [388, 84]].map(([x, y], i) => (
          <rect key={i} x={x} y={y} width="4" height="5" rx="1" />
        ))}
      </g>
    </svg>
    </>
  );
}

export default function Stage({ name, mood, speaking, emotion, lang, t, onPortrait }: Props) {
  const emo = currentEmotion(emotion);
  // всплывающий значок только при новой вспышке эмоции, не для фоновой радости
  const flash = emo.since > 0 && emo.name !== "neutral" ? emo.name : null;
  // подпись: яркая эмоция важнее фонового настроения
  const label = emo.name !== "neutral" ? EMOTION_LABELS[emo.name][lang] : moodLabel(mood, lang);
  const emoji = emo.name !== "neutral" ? EMOTION_EMOJI[emo.name] : moodEmoji(mood);
  const [hour, setHour] = useState(() => astanaHour());
  useEffect(() => {
    const id = setInterval(() => setHour(astanaHour()), 60_000);
    return () => clearInterval(id);
  }, []);
  const sky = skyFor(hour);
  const sad = mood.valence < -0.2 || emo.name === "sadness" || emo.name === "crying";

  const flakes = useMemo(() => {
    const r = mulberry32(7);
    return Array.from({ length: 36 }, (_, i) => ({
      left: r() * 100,
      size: 2 + r() * 4,
      dur: 7 + r() * 9,
      delay: -r() * 16,
      drift: (r() - 0.5) * 60,
      key: i,
    }));
  }, []);
  const stars = useMemo(() => {
    const r = mulberry32(3);
    return Array.from({ length: 28 }, (_, i) => ({ left: r() * 100, top: r() * 45, delay: r() * 3, key: i }));
  }, []);

  const time = `${String(Math.floor(hour)).padStart(2, "0")}:${String(Math.floor((hour % 1) * 60)).padStart(2, "0")}`;
  const pct = (v: number) => `${Math.round(((v + 1) / 2) * 100)}%`;

  return (
    <div className="relative h-full w-full overflow-hidden rounded-[28px] border border-violet-200 shadow-[0_20px_60px_-25px_rgba(124,58,237,0.45)]" style={{ background: sky.bg }}>
      {sky.stars && stars.map((s) => <span key={s.key} className="star" style={{ left: `${s.left}%`, top: `${s.top}%`, animationDelay: `${s.delay}s` }} />)}
      {/* настроение подкрашивает сцену: тепло при радости, холодная дымка при грусти */}
      <div className="pointer-events-none absolute inset-0 transition-all duration-1000" style={{ background: sad ? "rgba(90,80,160,0.25)" : mood.valence > 0.3 ? "radial-gradient(circle at 50% 35%, rgba(244,114,182,0.28), transparent 60%)" : "transparent" }} />
      <Skyline night={sky.stars} />
      <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-white/70 to-transparent" />
      {flakes.slice(0, sad ? 36 : 22).map((f) => (
        <span key={f.key} className="flake" style={{ left: `${f.left}%`, width: f.size, height: f.size, animationDuration: `${f.dur}s`, animationDelay: `${f.delay}s`, ["--drift" as string]: `${f.drift}px` }} />
      ))}

      <div className="pointer-events-none absolute bottom-[6%] left-1/2 h-16 w-2/3 -translate-x-1/2 rounded-[100%] bg-violet-900/20 blur-2xl" />
      <div className="absolute inset-0">
        <Avatar3D mood={mood} speaking={speaking} emotion={emotion} loadingText={t.loadingModel} errorText={t.modelError} onPortrait={onPortrait} />
      </div>

      {/* вращающийся круговой текст */}
      <div className="pointer-events-none absolute right-3 top-3 hidden h-28 w-28 sm:block" aria-hidden>
        <svg viewBox="0 0 100 100" className="spin-slow h-full w-full">
          <defs>
            <path id="ring" d="M50,50 m-38,0 a38,38 0 1,1 76,0 a38,38 0 1,1 -76,0" />
          </defs>
          <text fontSize="9.2" letterSpacing="2.6" fill="#ffffff" fontFamily="Manrope Variable, sans-serif" fontWeight="700">
            <textPath href="#ring">{lang === "ru" ? "ЖИВОЙ СОБЕСЕДНИК · АСТАНА · " : "LIVING COMPANION · ASTANA · "}</textPath>
          </text>
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-xl text-accent">✦</span>
      </div>

      {flash && FLASH_EMOJI[flash] && (
        <div key={`${flash}-${emotion?.since}`} className="pop pointer-events-none absolute left-[58%] top-[14%] text-4xl drop-shadow">
          {FLASH_EMOJI[flash]}
        </div>
      )}

      <div className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full border border-cream/15 bg-white/80 px-3 py-1.5 text-xs font-semibold text-cream backdrop-blur">
        {sky.stars ? <Moon className="h-3.5 w-3.5 text-accent-soft" aria-hidden /> : <Sun className="h-3.5 w-3.5 text-accent-soft" aria-hidden />}
        <span>{t.city}</span>
        <span className="tabular-nums text-muted">{time}</span>
      </div>

      <div className="absolute right-3 top-3 flex items-center gap-1 rounded-full border border-cream/15 bg-white/80 px-3 py-1.5 text-xs font-bold text-accent-soft backdrop-blur sm:hidden">
        <span>{emoji}</span>
        <span>{label}</span>
      </div>

      <div className="absolute inset-x-3 bottom-3 hidden rounded-2xl border border-cream/10 bg-white/85 p-4 backdrop-blur-md sm:block">
        <div className="flex items-center gap-3">
          <div className="text-3xl leading-none" aria-hidden>{emoji}</div>
          <div className="min-w-0 flex-1">
            <div className="font-display text-2xl italic leading-tight text-cream">{name}</div>
            <div className="truncate text-xs font-bold text-accent-soft">{label}{speaking && <MessageCircle className="ml-1 inline h-3 w-3" aria-hidden />}</div>
          </div>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-3 text-[11px] font-bold uppercase tracking-wider text-muted">
          <div>
            <div className="mb-1 flex justify-between"><span>{t.valence}</span><span>{mood.valence.toFixed(2)}</span></div>
            <div className="h-1 rounded-full bg-cream/15"><div className="h-1 rounded-full bg-accent transition-all duration-700" style={{ width: pct(mood.valence) }} /></div>
          </div>
          <div>
            <div className="mb-1 flex justify-between"><span>{t.energy}</span><span>{mood.energy.toFixed(2)}</span></div>
            <div className="h-1 rounded-full bg-cream/15"><div className="h-1 rounded-full bg-cream transition-all duration-700" style={{ width: pct(mood.energy) }} /></div>
          </div>
        </div>
      </div>
    </div>
  );
}
