import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { shareSummary } from "@/lib/tankBuilder/shareSummary";
import OpenBuild from "./OpenBuild";

/**
 * A shared Tank Builder link. Facebook, Reddit and iMessage read this page's
 * title and picture (a card of the build); people are sent straight on to
 * the builder with the build loaded.
 */
export const revalidate = 86400;

type Props = { params: Promise<{ code: string }> };

function names(fish: { name: string; qty: number }[]) {
  const list = fish.slice(0, 3).map((f) => f.name);
  return fish.length > 3 ? `${list.join(", ")} and ${fish.length - 3} more` : list.join(", ");
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await params;
  const s = await shareSummary(code);
  if (!s) return { title: "Tank build", robots: { index: false } };
  const size = s.gallons ? `${s.gallons} gallon` : "Aquarium";
  const title = `${size} tank build: ${names(s.fish) || "no fish yet"}`;
  const description =
    s.score != null
      ? `Compatibility ${s.score}/100 (${s.label}), ${s.stockingPct}% stocked. Open it in the free Tank Builder and make it your own.`
      : "Open this build in the free Tank Builder and make it your own.";
  const image = `/api/tank-builder/share-image/${code}`;
  return {
    title,
    description,
    robots: { index: false, follow: true },
    alternates: { canonical: "/tank-builder" },
    openGraph: {
      title,
      description,
      url: `/tank-builder/b/${code}`,
      siteName: "Underground Aquarium",
      type: "website",
      images: [{ url: image, width: 1200, height: 630, alt: title }],
    },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export default async function SharedBuildPage({ params }: Props) {
  const { code } = await params;
  const s = await shareSummary(code);
  if (!s) notFound();
  const href = `/tank-builder${s.query ? `?${s.query}` : ""}`;
  return (
    <div className="py-16 text-center font-sans">
      <OpenBuild href={href} />
      <p className="text-ocean-200">Opening this tank build…</p>
      <Link href={href} className="mt-3 inline-block text-emerald-300 underline">
        Open it in the Tank Builder
      </Link>
    </div>
  );
}
