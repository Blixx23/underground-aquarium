import type { Metadata } from "next";
import { fitDescription, pageTitle } from "@/lib/seo/meta";
import { HELP_CANONICAL } from "@/lib/help/canonical";
import { notFound } from "next/navigation";
import HelpArticleView from "@/components/help/HelpArticleView";
import { getHelpArticle, getHelpArticles } from "@/lib/help/content";
import { breadcrumbJsonLd, ldJson, SITE } from "@/lib/marketplace/seo";
import { shareMeta } from "@/lib/seo/share";

export const dynamicParams = false;

export function generateStaticParams() {
  return getHelpArticles("member").map((a) => ({ slug: a.slug }));
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const a = getHelpArticle(slug, "member");
  if (!a) notFound();
  // A help article that repeats a main page points search engines at the
  // main page, so the two don't split the credit (Bing cited both, Dec 2026).
  const canonical = HELP_CANONICAL[a.slug] ?? `/help/${a.slug}`;
  return {
    title: pageTitle(`${a.title} | Help`),
    description: a.summary ? fitDescription(a.summary) : undefined,
    alternates: { canonical },
    ...shareMeta({ path: `/help/${a.slug}`, alt: a.title, type: "article" }),
  };
}

export default async function HelpArticlePage({ params }: Props) {
  const { slug } = await params;
  const a = getHelpArticle(slug, "member");
  if (!a) notFound();

  const related = getHelpArticles("member").filter((x) => x.category === a.category && x.slug !== a.slug);

  return (
    <main className="min-h-screen px-4 pb-20 pt-24 sm:px-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: ldJson(
            breadcrumbJsonLd([
              { name: "Help Center", path: "/help" },
              { name: a.title, path: `/help/${a.slug}` },
            ])
          ),
        }}
      />
      <HelpArticleView
        article={a}
        related={related}
        base="/help"
        indexUrl="/help/search-index.json"
        backLabel="Help Center"
      />
    </main>
  );
}
