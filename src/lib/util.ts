export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const round2 = (v: number) => Math.round(v * 100) / 100;
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

/** Детерминированный ГПСЧ, чтобы поведение было воспроизводимым в тестах. */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Язык текста: если кириллицы больше, чем латиницы — русский. */
export function detectLang(text: string): "ru" | "en" | null {
  const cyr = (text.match(/[а-яё]/gi) || []).length;
  const lat = (text.match(/[a-z]/gi) || []).length;
  if (cyr === 0 && lat === 0) return null;
  return cyr >= lat ? "ru" : "en";
}
