import type { NextRequest } from "next/server";
import sample from "@/data/news-sample.json";
import { parseFeed } from "@/lib/rss";
import type { NewsItem } from "@/lib/types";

/**
 * Реальные новости из открытых RSS/Atom-лент без ключей.
 * Новости про Астану поднимаются наверх. При недоступности лент — примеры из файла с пометкой sample.
 */
const FEEDS: { url: string; source: string; lang: "ru" | "en" }[] = [
  { url: "https://tengrinews.kz/news.rss", source: "Tengrinews", lang: "ru" },
  { url: "https://astanatimes.com/feed/", source: "The Astana Times", lang: "en" },
];

let cache: { at: number; items: NewsItem[] } | null = null;
const TTL = 30 * 60 * 1000;

async function load(): Promise<{ items: NewsItem[]; errors: string[] }> {
  const errors: string[] = [];
  const results = await Promise.all(
    FEEDS.map(async (f) => {
      try {
        const r = await fetch(f.url, { signal: AbortSignal.timeout(8000), headers: { "User-Agent": "zhivoy-sobesednik/1.0 (RSS reader)" } });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return parseFeed(await r.text(), f.source).slice(0, 25);
      } catch (e) {
        errors.push(`${f.source}: ${e instanceof Error ? e.message : "error"}`);
        return [];
      }
    }),
  );
  const items = results.flat();
  const isAstana = (n: NewsItem) => /астан|astana|столиц/i.test(n.title);
  items.sort((a, b) => Number(isAstana(b)) - Number(isAstana(a)));
  return { items, errors };
}

export async function GET(request: NextRequest) {
  const force = request.nextUrl.searchParams.get("refresh") === "1";
  if (!force && cache && Date.now() - cache.at < TTL) return Response.json({ items: cache.items, cached: true, errors: [] });
  const { items, errors } = await load();
  if (items.length) {
    cache = { at: Date.now(), items };
    return Response.json({ items, cached: false, errors });
  }
  return Response.json({ items: sample as NewsItem[], cached: false, errors, sample: true });
}
