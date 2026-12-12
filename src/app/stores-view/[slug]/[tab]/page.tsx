import type { Metadata } from "next";
import { notFound } from "next/navigation";
import StoreDetail, { storeMetadata, TABS, type Tab } from "@/app/stores/[slug]/StoreDetail";

/**
 * The signed-out copy of a shop page. Visitors never see this address:
 * src/proxy.ts quietly serves it at /stores/<slug> (and ?tab=...) when
 * there's no session, and sends anyone who types /stores-view back there.
 *
 * Each shop and tab is built once and saved for 15 minutes, so crawlers
 * sweeping thousands of shop pages, and signed-out visitors, get the saved
 * copy instead of starting a server function every time (Vercel's
 * "Function Invocations increased" alerts). A new shop post refreshes it
 * straight away (src/lib/stores/cache.ts); reviews show within 15 minutes.
 */
export const revalidate = 900;
export const dynamicParams = true;

// None built ahead of time; each is built on its first visit, then saved.
export function generateStaticParams() {
  return [];
}

type Params = { params: Promise<{ slug: string; tab: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  return storeMetadata(slug, "cached");
}

export default async function CachedStorePage({ params }: Params) {
  const { slug, tab } = await params;
  if (!TABS.includes(tab as Tab)) notFound();
  return <StoreDetail slug={slug} tab={tab as Tab} mode="cached" />;
}
