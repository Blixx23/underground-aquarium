import type { Metadata } from "next";
import StoreDetail, { storeMetadata, toTab } from "./StoreDetail";

// Members' own view, read fresh every visit. Signed-out visitors never reach
// this page: src/proxy.ts sends them to the saved copy in /stores-view.
export const dynamic = "force-dynamic";

type Params = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ tab?: string }>;
};

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  return storeMetadata(slug, "live");
}

export default async function StoreDetailPage({ params, searchParams }: Params) {
  const { slug } = await params;
  const tab = toTab((await searchParams).tab);
  return <StoreDetail slug={slug} tab={tab} mode="live" />;
}
