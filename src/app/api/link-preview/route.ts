import { NextResponse } from "next/server";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { createClient } from "@/lib/supabase/server";
import { hostOf, normalizeUrl, type LinkPreview } from "@/lib/links/types";

/**
 * Builds the preview card for a link someone attaches to a feed post:
 * title, short description and picture, read from the page's share tags
 * (the same ones Facebook uses). Signed-in members only, public web
 * addresses only, small pages only, and it gives up after a few seconds.
 */

const MAX_BYTES = 600_000;

function privateAddress(ip: string): boolean {
  if (isIP(ip) === 6) {
    const v = ip.toLowerCase();
    if (v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80")) return true;
    const m = v.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    return m ? privateAddress(m[1]) : false;
  }
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224
  );
}

async function safeHost(url: URL): Promise<boolean> {
  const host = url.hostname;
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) return false;
  if (isIP(host)) return !privateAddress(host);
  try {
    const all = await lookup(host, { all: true });
    return all.length > 0 && all.every((r) => !privateAddress(r.address));
  } catch {
    return false;
  }
}

function decode(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, " ")
    .trim();
}

function meta(html: string, names: string[]): string | null {
  for (const name of names) {
    const esc = name.replace(/[:.]/g, "\\$&");
    const a = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${esc}["'][^>]*content=["']([^"']*)["']`, "i"));
    const b = html.match(new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${esc}["']`, "i"));
    const v = (a ?? b)?.[1];
    if (v && v.trim()) return decode(v);
  }
  return null;
}

async function fetchPage(start: string): Promise<{ html: string; finalUrl: string } | null> {
  let url = start;
  for (let hop = 0; hop < 4; hop++) {
    const u = new URL(url);
    if (!/^https?:$/.test(u.protocol) || !(await safeHost(u))) return null;
    const res = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(5000),
      headers: {
        "user-agent": "Mozilla/5.0 (compatible; UndergroundAquariumBot/1.0; +https://www.undergroundaquarium.com)",
        accept: "text/html,application/xhtml+xml",
      },
    });
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (!loc) return null;
      url = new URL(loc, url).toString();
      continue;
    }
    if (!res.ok || !(res.headers.get("content-type") ?? "").includes("html") || !res.body) return null;
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (size < MAX_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      size += value.length;
      // Share tags live in <head>; stop once it's over.
      if (new TextDecoder().decode(value).includes("</head>")) break;
    }
    reader.cancel().catch(() => {});
    return { html: new TextDecoder().decode(Buffer.concat(chunks)), finalUrl: url };
  }
  return null;
}

export async function GET(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const url = normalizeUrl(new URL(req.url).searchParams.get("url") ?? "");
  if (!url || url.length > 2000) return NextResponse.json({ error: "That doesn't look like a web address." }, { status: 400 });

  const fallback: LinkPreview = { url, title: null, description: null, image: null, site: hostOf(url) };
  try {
    const page = await fetchPage(url);
    if (!page) return NextResponse.json(fallback);
    const { html, finalUrl } = page;
    const title =
      meta(html, ["og:title", "twitter:title"]) ?? (html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] ? decode(html.match(/<title[^>]*>([^<]*)<\/title>/i)![1]) : null);
    const description = meta(html, ["og:description", "twitter:description", "description"]);
    let image = meta(html, ["og:image:secure_url", "og:image", "twitter:image", "twitter:image:src"]);
    if (image) {
      try {
        image = new URL(image, finalUrl).toString();
        if (!image.startsWith("https://")) image = null;
      } catch {
        image = null;
      }
    }
    const preview: LinkPreview = {
      url,
      title: title ? title.slice(0, 200) : null,
      description: description ? description.slice(0, 300) : null,
      image: image && image.length <= 2000 ? image : null,
      site: (meta(html, ["og:site_name"]) ?? hostOf(finalUrl)).slice(0, 80),
    };
    return NextResponse.json(preview, { headers: { "cache-control": "private, max-age=600" } });
  } catch {
    return NextResponse.json(fallback);
  }
}
