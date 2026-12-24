import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * AI the site itself uses, outside the AI team's runs: checks on member photos
 * and species requests, and breeding guide drafts. Each saves its own cost;
 * this adds them up so the month's total isn't missing them.
 */
export type SiteAiSpend = { label: string; cents: number; count: number }[];

export async function siteAiSpend(sinceIso: string): Promise<SiteAiSpend> {
  const [photos, requests, guides] = await Promise.all([
    supabaseAdmin.from("species_photo_checks").select("review").gte("checked_at", sinceIso).limit(1000),
    supabaseAdmin.from("species_suggestions").select("ai_review").gte("ai_reviewed_at", sinceIso).limit(1000),
    supabaseAdmin.from("breeding_guides").select("draft_cost_cents").gte("drafted_at", sinceIso).gt("draft_cost_cents", 0).limit(1000),
  ]);
  const add = (label: string, costs: unknown[]) => ({
    label,
    cents: costs.reduce((sum: number, c) => sum + (Number(c) || 0), 0),
    count: costs.length,
  });
  return [
    add("Photo checks", (photos.data ?? []).map((r) => (r.review as { cents?: number } | null)?.cents)),
    add("Species request checks", (requests.data ?? []).map((r) => (r.ai_review as { cost_cents?: number } | null)?.cost_cents)),
    add("Breeding guide drafts", (guides.data ?? []).map((r) => r.draft_cost_cents)),
  ];
}
