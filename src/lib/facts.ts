/** Офлайн-извлечение фактов о собеседнике простыми шаблонами (LLM-режим извлекает факты сам). */
const PATTERNS: { re: RegExp; ru: (m: string) => string; en: (m: string) => string }[] = [
  { re: /меня зовут\s+([А-ЯЁA-Z][\p{L}-]+)/iu, ru: (m) => `Собеседника зовут ${m}`, en: (m) => `User's name is ${m}` },
  { re: /my name is\s+([A-Z][\p{L}-]+)/iu, ru: (m) => `Собеседника зовут ${m}`, en: (m) => `User's name is ${m}` },
  { re: /я живу в\s+([\p{L}-]+)/iu, ru: (m) => `Живёт в ${m}`, en: (m) => `Lives in ${m}` },
  { re: /i live in\s+([\p{L}-]+)/iu, ru: (m) => `Живёт в ${m}`, en: (m) => `Lives in ${m}` },
  { re: /я работаю\s+([\p{L}\s-]{3,30})/iu, ru: (m) => `Работает ${m.trim()}`, en: (m) => `Works ${m.trim()}` },
  { re: /i work (?:as|at)\s+([\p{L}\s-]{3,30})/iu, ru: (m) => `Работает: ${m.trim()}`, en: (m) => `Works as/at ${m.trim()}` },
  { re: /я (?:люблю|обожаю)\s+([\p{L}\s-]{3,30})/iu, ru: (m) => `Любит ${m.trim()}`, en: (m) => `Likes ${m.trim()}` },
  { re: /i (?:love|like)\s+([\p{L}\s-]{3,30})/iu, ru: (m) => `Любит ${m.trim()}`, en: (m) => `Likes ${m.trim()}` },
  { re: /я учусь\s+([\p{L}\s-]{3,30})/iu, ru: (m) => `Учится ${m.trim()}`, en: (m) => `Studies ${m.trim()}` },
  { re: /i study\s+([\p{L}\s-]{3,30})/iu, ru: (m) => `Учится: ${m.trim()}`, en: (m) => `Studies ${m.trim()}` },
];

export function extractFacts(text: string, lang: "ru" | "en"): string[] {
  const out: string[] = [];
  for (const p of PATTERNS) {
    const m = text.match(p.re);
    if (m) out.push(p[lang](m[1].replace(/[.,!?].*$/, "")));
  }
  return out;
}
