# My Tsundere — Aya, a living 3D AI companion

🇷🇺 [Русская версия](README.ru.md)

**Live demo:** https://zhivoy-sobesednik.vercel.app (no sign-up; replies come from Google Gemini on the free tier).

Test assignment #3, "Living companion". Aya is an AI character with a 3D body, a personality, moods, real emotions on her face, a memory of you, her own life that goes on between your visits, and real news from Kazakhstan. She adapts to your feedback, and every change is visible in the side panel and can be reset with one button.

![Main screen](docs/screenshots/desktop.png)

## Meet Aya

Aya (Ая) is 21, a fourth-year architecture student in **Astana, Kazakhstan**. She was born in Karaganda, shares a flat on the Left Bank with her friend Madina, and works weekend shifts as a barista in a small café by the Yesil embankment. She dreams of designing houses that stay warm at minus thirty.

- **Character:** curious, direct, with a dry sense of humour. She argues when she disagrees, honestly says "I don't know", and dislikes small talk. She is a bit of a tsundere: friendly by default, but she gets offended or angry if you are rude, and she can be brought to tears.
- **Habits:** morning runs along the Yesil (indoors in winter), matcha, sketching buildings on the bus, a call to grandma every Sunday.
- **Interests:** architecture and urbanism, winter running, indie music, Kazakh cuisine, board games.
- **Friends:** Madina (flatmate, medical student, always on night shifts), Timur (classmate, bass player in the band Sary-Arka), Dana (childhood friend, studies in Almaty), Grandma Saule (makes the best baursaks).
- **Languages:** Russian and English. She answers in the language you write in; the RU/EN button switches the interface.

Her life events are fiction and are always labelled as such. News is real and always comes with a source link.

## What she can do

- **Talk about anything.** Replies come from Gemini, so she answers arbitrary questions in character, not only scripted ones. Without a key, an offline rule engine keeps her working.
- **Show 9 emotions on her face:** joy, sadness, anger, disgust, flirt, embarrassment, offence, crying and surprise. Each face is built from separate VRoid morphs (brows, eyes, mouth), so anger looks angry rather than sad.
- **Get offended.** She frowns, pouts, turns away and **crosses her arms**, answers coldly and stops starting conversations until you apologise.
- **Cry.** Keep being rude while she is offended or sad and she bursts into tears (tears run down, shoulders shake). An apology calms her down.
- **Blush and flirt.** Embarrassed Aya smiles shyly, blushes and looks down; flirting Aya winks. Flirting stays tasteful.
- **Have a mood.** Positivity and energy change with every message and every life event, slowly drift back to baseline, and every change is logged with its reason.
- **Remember you.** She picks up facts from the chat (your name, city, what you like) and uses them later.
- **Live her own life.** Three storylines (her thesis, a half-marathon, Timur's gig) move forward while you are away.
- **Start conversations.** After a pause she talks first, about the topic you liked most, sometimes with a real news story.
- **Adapt to you.** 👍 / 👎 / "Change topic" / "Shorter" / "More detail" change topic weights and reply length; the panel shows what changed and why.
- **Be customised.** The Personality tab has sliders for warmth, humour, sass, flirt and touchiness, plus free-text traits.
- **Start fresh.** "New chat" opens an empty chat: she forgets you and returns to her default cheerful mood, while your personality and adaptation settings stay.
- **Look alive.** She breathes, shifts her weight, blinks, nods while talking, follows the cursor, and the sky behind her matches the real time in Astana.

![Aya's emotions](docs/screenshots/emotions.png)

| Crying | Personality | Offended vs embarrassed |
|---|---|---|
| ![](docs/screenshots/crying.png) | ![](docs/screenshots/personality.png) | ![](docs/screenshots/offended-vs-embarrassed.png) |

## Quick start

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # 20 logic tests (adaptation, mood, emotions, storylines, memory, RSS)
```

No keys are required. Without a key Aya replies with a local behaviour engine (the reply is marked "offline reply"). To enable the LLM:

```bash
cp .env.example .env.local
# set LLM_API_KEY to a free Google Gemini key: https://aistudio.google.com/apikey
```

Any OpenAI-compatible API works (`LLM_BASE_URL`, `LLM_MODEL`), for example Groq. The key is used only on the server (`/api/chat`) and never reaches the browser. The default model is `gemini-3.5-flash-lite`: it replies in about a second and has the most generous free limits. If it is overloaded (HTTP 429/503) or errors, the request is retried on fallback models from `LLM_FALLBACK_MODELS` (default `gemini-3.6-flash`, `gemini-3.1-flash-lite`, `gemini-3.8-flash`), and only then the offline engine answers. A model that returned 429 is skipped for a minute.

## How to check it (5 minutes)

The interface opens in Russian; press **EN** in the header to switch.

1. Open the page. Aya says hello, a purple **"From Aya's life · fiction"** card appears, and that event has already changed her mood (State tab → "What changed the mood").
2. Write "Hi, my name is …, I love …". A block "Aya remembers about you" appears in the State tab.
3. Write in English and she answers in English; write in Russian and she switches back.
4. Be rude: she gets offended and crosses her arms. Keep going and she cries. Say "sorry" and she forgives you. Compliment her and she blushes or flirts, depending on the Personality sliders.
5. Under her replies press 👍 / 👎 / "Change topic" / "Shorter". In the Adaptation tab the weight bars change (the grey tick is the initial value), and "What changed the behaviour" shows the signal and `before → after`.
6. Stay silent for about 2.5 minutes. Aya starts talking on the topic with the highest weight, sometimes with real news (a green card with a link). Answering raises her initiative; ignoring her lowers it.
7. Life tab → "Skip 6 hours ahead": a storyline moves forward and her mood changes. The same happens by itself if you close the tab and come back after 6+ hours.
8. "Reset adaptation" restores the initial weights; "New chat" wipes the conversation and memory; "Start over" erases everything.
9. Network failure: stop the server and send a message. A red banner with a "Retry" button appears, and your message is kept.

## Architecture

```
src/
  data/character.ts     personality, friends, storylines, topics (fixed base)
  lib/adaptation.ts     topic weights, initiative, verbosity; rules and signals
  lib/emotion.ts        9 emotions, offline detection, personality, apology, mood shift
  lib/mood.ts           mood (positivity/energy), decay, facial expression
  lib/life.ts           storylines between sessions
  lib/facts.ts          extracting facts about the user (offline)
  lib/demo.ts           offline reply engine (no LLM)
  lib/prompt.ts         system prompt for the LLM
  lib/rss.ts            RSS/Atom parsing
  lib/store.ts          saving state to localStorage
  app/api/chat          LLM (OpenAI-compatible API) with fallback models and offline engine
  app/api/news          real news from RSS, 30-minute cache, sample fallback
  components/Avatar3D   VRM 3D model (three.js + @pixiv/three-vrm): faces, arms, tears, blush
  components/Stage      scene: Astana-time sky, snow, city skyline, mood card
  components/Chat, SidePanel, Companion
```

**Stack:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, three.js, @pixiv/three-vrm, @fontsource, Vitest. Hosted on Vercel (free Hobby plan).

### Key decisions

- **State lives in the browser (localStorage)**, not in a database: the project runs without sign-up or paid services, and every reviewer gets their own Aya. Key: `zhivoy-sobesednik:v1`.
- **Save before the request.** The user's message is written to state before the LLM call, so an external failure never loses history.
- **Two layers of fault tolerance.** If the LLM fails or there is no key, the server answers with the offline engine (marked "offline reply"). If the server itself is unreachable, the client shows an error with a "Retry" button.
- **Base personality is separate from adaptation.** `character.ts` never changes. Feedback changes only topic weights, initiative and reply length; the Personality tab changes tone and reactions, and the prompt forbids the LLM from rewriting who she is.
- **Fiction is separate from facts.** Life events are purple "fiction" cards. News is green cards with a source and link. The LLM is not allowed to invent news: it only gets real headlines from RSS.
- **The LLM returns JSON:** `reply`, `topic`, `emotion`, `mood_delta`, `user_facts`. Mood change is capped at ±0.3 per message. The server double-checks the emotion against the personality (for example, low touchiness turns offence into anger), and raw JSON is never shown in the chat.
- **Emotions are a fast layer over a slow mood.** A flash of emotion fades in 90 seconds back to light joy; offence and crying last until an apology (or 15 minutes).

### Design

A light theme in white, purple and pink: white cards on a lavender background, a purple-to-pink gradient on primary buttons, deep plum text (contrast ≥ 4.5:1). The sky is pastel during the day and violet at night. Headings use **Playfair Display**, body text uses **Manrope**, both with Cyrillic and loaded locally via `@fontsource`. SVG icons (lucide) have `aria-label`s, focus is visible, buttons on mobile are at least 44×44 px, animations respect `prefers-reduced-motion`. On a phone the scene sits on top with a close-up of her face and the panel opens with a button.

| Welcome | State and memory | Life and storylines | Phone |
|---|---|---|---|
| ![](docs/screenshots/welcome.png) | ![](docs/screenshots/state.png) | ![](docs/screenshots/life.png) | ![](docs/screenshots/mobile.png) |

## Data and external services

| What | Source | Key | If unavailable |
|---|---|---|---|
| Replies | Google Gemini (free tier) or another OpenAI-compatible API | `LLM_API_KEY`, optional | fallback models, then the offline engine `lib/demo.ts` |
| News | RSS from [Tengrinews](https://tengrinews.kz/news.rss) and [The Astana Times](https://astanatimes.com/feed/) | none | samples from `src/data/news-sample.json` labelled "Sample (feed unavailable)" |
| 3D model | `public/models/aya.vrm` | none | "3D failed to load" message, chat keeps working |
| Hosting | Vercel Hobby (free) | none | run locally with `npm run dev` |

News about Astana is shown first.

## Adaptation

**Signals and rules** (`src/lib/adaptation.ts`, `RULES`):

| Signal | Parameter | Change |
|---|---|---|
| 👍 under a reply | weight of the reply's topic | +0.10 |
| 👎 under a reply | weight of the reply's topic | −0.15 |
| "Change topic" | weight of the reply's topic | −0.10, and Aya immediately suggests another topic |
| "Shorter" / "More detail" | verbosity | −0.15 / +0.15 |
| Replying to a message Aya started herself | initiative | +0.05 |
| Ignoring Aya's message | initiative | −0.10 |

**Initial values:** topic weights: news 0.5, studies 0.6, running 0.4, friends 0.5, music 0.4, food 0.3, the user's life 0.6; initiative 0.5; verbosity 0.5.

**Bounds:** topic weight 0.05–1 (a topic never disappears completely), initiative and verbosity 0–1. Each signal counts once per message.

**What it affects:**
- topic weights decide what Aya brings up herself (weighted random choice) and are passed to the LLM prompt;
- initiative sets the pause before she speaks first: 240 s at 0, 45 s at 1 (`idleDelaySec`);
- verbosity sets reply length in the prompt (1–2, 2–4 or 4–6 sentences).

**Personality** (Personality tab) is a second set of adjustable parameters: warmth, humour, sass, flirt and touchiness (0–1, initial 0.7 / 0.5 / 0.4 / 0.5 / 0.5) and free-text traits up to 200 characters. They go into the LLM prompt and the offline rules (for example, with flirt ≥ 0.6 a compliment makes her flirt rather than blush; with touchiness < 0.35 rudeness makes her angry rather than offended).

**Where to see it:** the Adaptation tab shows current values, initial values (grey tick), the last 10 signals with `before → after`, and an expandable list of rules. The State tab shows the current emotion and "What changed the mood".

**Reset:** "Reset adaptation" restores initial values and clears signals (memory, history and storylines stay). "Reset personality" restores the default character. "New chat" clears the conversation, memory, mood and emotion. "Start over" clears localStorage completely.

## Mood, memory, storylines

- **Mood:** two numbers from −1 to 1 (positivity and energy). User messages (`mood_delta` from the LLM plus the shift of the detected emotion, or a sentiment dictionary offline) and life events change it. Between visits it drifts back to baseline (0.2 / 0.3) with a 12-hour half-life. Every change is logged with its reason.
- **Memory:** the last 300 messages and up to 40 facts about the user, extracted by the LLM and by offline patterns ("my name is…", "I live in…", "I love…"), without duplicates.
- **Storylines:** 3 lines (thesis, half-marathon, Timur's gig) of 3–4 steps each. One event happens per 6 hours of absence, at most 2 per visit. The storyline that has been still the longest goes next.

## Known limitations

- The offline engine is much simpler than the LLM: it works on templates and keywords. A key is needed for a real conversation.
- State lives in one browser: there is no sync between devices.
- In offline mode topic and sentiment detection uses a dictionary and can be wrong.
- The Gemini free tier is rate-limited per minute: under load Aya answers with a fallback model and, as a last resort, the offline engine.
- Free LLM model names change over time: if `LLM_MODEL` stops working, use a current name from the provider's docs.
- Storylines are pre-written (10 events). Once they end, no new events appear.
- Aya speaks only Russian and English.

## Licences

- Code: MIT.
- 3D model: "千駄ヶ谷渋 / Sendagaya Shibu" (AvatarSample_D) by VRoid Project, released as CC0 ([OpenGameArt](https://opengameart.org/content/vroid-studio-cc0-models), [VRoid Hub](https://hub.vroid.com/characters/675572020956181239/models/4479743608263344465)). Modification, redistribution and commercial use are allowed, attribution is not required. Aya's name, age and biography were made up for this project.

## AI chat history

The project was built together with Claude (Anthropic) in Claude Code. The planning and development conversation is in [`docs/ai-history.md`](docs/ai-history.md).
