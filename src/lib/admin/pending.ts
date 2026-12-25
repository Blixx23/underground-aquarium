import "server-only";
import { cache } from "react";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { SOCIETY_SLUG } from "@/lib/config";
import { ADMIN_SECTIONS, type Queue } from "@/lib/admin/sections";

/**
 * How many things are waiting on an admin. Every queue comes from
 * ADMIN_SECTIONS (lib/admin/sections.ts), so a queue added there is counted
 * here, badged in the menu, shown on the dashboard and handed to the AI
 * team's morning session without touching this file.
 *
 * A table or column that doesn't exist counts as zero rather than breaking
 * the admin area.
 */
export type PendingCounts = Record<string, number>;

export type QueueStatus = {
  label: string;
  /** The menu item it belongs to. */
  section: string;
  /** Where it's handled. */
  href: string;
  count: number;
  /** Hours the oldest waiting item has been waiting, when known. */
  oldestHours: number | null;
};

const societyId = cache(async (): Promise<string | null> => {
  const { data } = await supabaseAdmin.from("clubs").select("id").eq("slug", SOCIETY_SLUG).maybeSingle();
  return (data?.id as string | undefined) ?? null;
});

// Loose typing on purpose: each queue names its own table and columns.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function filtered(q: any, queue: Queue, society: string | null) {
  for (const [col, value] of queue.where ?? []) q = q.eq(col, value);
  if (queue.whereIn) q = q.in(queue.whereIn[0], queue.whereIn[1]);
  for (const col of queue.whereNull ?? []) q = q.is(col, null);
  if (queue.onOrBeforeToday) {
    const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
    q = q.lte(queue.onOrBeforeToday, today);
  }
  if (queue.society) q = q.eq("club_id", society);
  return q;
}

async function measure(queue: Queue, society: string | null, withAge: boolean): Promise<{ count: number; oldestHours: number | null }> {
  if (queue.society && !society) return { count: 0, oldestHours: null };
  try {
    const { count, error } = await filtered(
      supabaseAdmin.from(queue.table).select("id", { count: "exact", head: true }),
      queue,
      society
    );
    if (error) return { count: 0, oldestHours: null };
    const n = count ?? 0;
    if (!withAge || n === 0) return { count: n, oldestHours: null };

    const col = queue.since ?? "created_at";
    const { data } = await filtered(supabaseAdmin.from(queue.table).select(col), queue, society)
      .order(col, { ascending: true, nullsFirst: false })
      .limit(1)
      .maybeSingle();
    const at = data?.[col] as string | null | undefined;
    const oldestHours = at ? Math.max(0, Math.round((Date.now() - new Date(at).getTime()) / 3_600_000)) : null;
    return { count: n, oldestHours };
  } catch {
    return { count: 0, oldestHours: null };
  }
}

async function measureAll(withAge: boolean): Promise<QueueStatus[]> {
  const society = await societyId();
  const jobs = ADMIN_SECTIONS.flatMap((s) =>
    (s.queues ?? []).map(async (q): Promise<QueueStatus> => {
      const m = await measure(q, society, withAge);
      return { label: q.label, section: s.href, href: q.href ?? s.href, ...m };
    })
  );
  return Promise.all(jobs);
}

/** Every queue with its count (and, for the AI team, how long the oldest item has waited). */
export const queueStatus = cache(async (withAge = false): Promise<QueueStatus[]> => measureAll(withAge));

/** Waiting counts keyed by menu item, for badges and the dashboard. */
export const adminPending = cache(async (): Promise<PendingCounts> => {
  const out: PendingCounts = {};
  for (const q of await queueStatus(false)) out[q.section] = (out[q.section] ?? 0) + q.count;
  return out;
});

export type QueueSample = {
  id: string | null;
  title: string;
  at: string | null;
  /** The shop's or club's own page, when the item belongs to one. */
  href?: string;
  /** For queues the Inbox can decide on the spot (glossary terms need their text back). */
  extra?: Record<string, string | null>;
};

// Columns that usually hold something readable, best first. Email is left out on purpose.
const TITLE_COLUMNS = [
  "name", "title", "common_name", "term", "display_name", "label", "subject", "store_name",
  "club_name", "target_label", "reason", "message", "body", "caption", "notes", "description", "species_slug",
];

/**
 * The oldest few items in a queue, with a readable line each, so the Inbox can
 * show what's actually waiting without opening every screen. Best effort: a
 * table it can't read, or a row with nothing readable on it, just shows no preview.
 */
export const queueSamples = cache(async (label: string, limit = 3): Promise<QueueSample[]> => {
  const found = ADMIN_SECTIONS.flatMap((s) => s.queues ?? []).find((q) => q.label === label);
  if (!found) return [];
  const society = await societyId();
  if (found.society && !society) return [];
  const col = found.since ?? "created_at";
  try {
    const { data, error } = await filtered(supabaseAdmin.from(found.table).select("*"), found, society)
      .order(col, { ascending: true, nullsFirst: false })
      .limit(limit);
    if (error || !data) return [];
    // A claim or fix belongs to a shop, so the shop's name says more than anything on the row.
    const shopIds = [...new Set((data as Record<string, unknown>[]).map((r) => r.store_id).filter((v): v is string => typeof v === "string"))];
    const { data: shops } = shopIds.length
      ? await supabaseAdmin.from("fish_stores").select("id, name").in("id", shopIds)
      : { data: [] };
    const shopName = new Map((shops ?? []).map((s) => [s.id as string, s.name as string]));
    return (data as Record<string, unknown>[]).map((row) => {
      const key = TITLE_COLUMNS.find((k) => typeof row[k] === "string" && (row[k] as string).trim());
      const own = key ? String(row[key]).replace(/\s+/g, " ").trim() : "";
      const shop = shopName.get(String(row.store_id ?? ""));
      const plain = key === "species_slug" ? own.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase()) : own;
      const raw = shop ? (plain ? `${shop}: ${plain}` : shop) : plain;
      const str = (k: string) => (typeof row[k] === "string" ? (row[k] as string) : null);
      return {
        id: str("id"),
        title: raw ? (raw.length > 90 ? raw.slice(0, 87) + "..." : raw) : "",
        at: (row[col] as string | null | undefined) ?? null,
        href: shop ? `/admin/crm/shops/${row.store_id}` : found.table === "club_claims" && str("known_club_id") ? `/admin/crm/clubs/${str("known_club_id")}` : undefined,
        extra:
          found.table === "glossary_suggestions"
            ? { term: str("term"), definition: str("definition"), category: str("category") }
            : undefined,
      };
    }).filter((x) => x.title);
  } catch {
    return [];
  }
});
