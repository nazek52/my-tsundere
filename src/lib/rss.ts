import type { NewsItem } from "./types";

const decode = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, "")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&laquo;/g, "«")
    .replace(/&raquo;/g, "»")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .trim();

function tag(block: string, name: string): string | undefined {
  const m = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i"));
  return m ? decode(m[1]) : undefined;
}

export function parseFeed(xml: string, source: string): NewsItem[] {
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>|<entry[\s>][\s\S]*?<\/entry>/gi) || [];
  return blocks
    .map((b) => {
      const title = tag(b, "title") ?? "";
      let url = tag(b, "link") ?? "";
      if (!url) url = b.match(/<link[^>]*href="([^"]+)"/i)?.[1] ?? "";
      const published = tag(b, "pubDate") ?? tag(b, "published") ?? tag(b, "updated");
      return { id: url || title, title, url, source, published };
    })
    .filter((n) => n.title && /^https?:\/\//.test(n.url));
}

