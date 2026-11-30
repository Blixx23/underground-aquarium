import "server-only";
import { buildTank, scoreLabel, type StockItem } from "@/lib/tankBuilder/engine";
import { loadBuilderSpeciesShared } from "@/lib/tankBuilder/species";
import { parseShareCode } from "@/lib/tankBuilder/share";

export type ShareSummary = {
  gallons: number | null;
  fish: { name: string; qty: number }[];
  score: number | null;
  label: string | null;
  stockingPct: number | null;
  /** The ordinary builder link that opens this build. */
  query: string;
};

/** What a shared build link says about itself: the fish, the size and the score. */
export async function shareSummary(code: string): Promise<ShareSummary | null> {
  const build = parseShareCode(code);
  if (!build) return null;
  const all = await loadBuilderSpeciesShared();
  const bySlug = new Map(all.map((s) => [s.slug, s]));
  const stock: StockItem[] = build.items
    .map((it) => {
      const sp = bySlug.get(it.slug);
      return sp ? { species: sp, qty: it.qty } : null;
    })
    .filter((x): x is StockItem => x !== null);
  const g = build.gallons ?? 0;
  const r = g > 0 && stock.length ? buildTank(g, stock) : null;
  const conflicts = r ? r.issues.filter((i) => i.level === "conflict").length : 0;
  const params = new URLSearchParams();
  if (build.gallons) params.set("g", String(build.gallons));
  if (build.items.length) params.set("f", build.items.map((i) => `${i.slug}:${i.qty}`).join(","));
  return {
    gallons: build.gallons,
    fish: stock.map((s) => ({ name: s.species.common_name, qty: s.qty })),
    score: r ? r.score : null,
    label: r ? scoreLabel(r.score, conflicts) : null,
    stockingPct: r ? Math.round(r.stocking.pct) : null,
    query: params.toString().replace(/%3A/g, ":").replace(/%2C/g, ","),
  };
}
