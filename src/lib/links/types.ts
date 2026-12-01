/** A link attached to a feed post, with the preview saved when it was posted. */
export type LinkPreview = {
  url: string;
  title: string | null;
  description: string | null;
  image: string | null;
  site: string | null;
};

const URL_RE = /\bhttps?:\/\/[^\s<>"')\]]+[^\s<>"')\].,!?;:]/gi;

/** First web address in some text, if any. */
export function firstUrl(text: string): string | null {
  const m = text.match(URL_RE);
  return m ? m[0] : null;
}

export type LinkPart = { text: string } | { url: string };

/** Text split into plain runs and web addresses, for rendering clickable links. */
export function splitLinks(text: string): LinkPart[] {
  const parts: LinkPart[] = [];
  let last = 0;
  for (const m of text.matchAll(URL_RE)) {
    const at = m.index ?? 0;
    if (at > last) parts.push({ text: text.slice(last, at) });
    parts.push({ url: m[0] });
    last = at + m[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}

/** Turns "undergroundaquarium.com/water" or a full address into a clean https URL. */
export function normalizeUrl(raw: string): string | null {
  const t = raw.trim();
  if (!t) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`);
    if (!/^https?:$/.test(u.protocol) || !u.hostname.includes(".")) return null;
    return u.toString();
  } catch {
    return null;
  }
}

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}
