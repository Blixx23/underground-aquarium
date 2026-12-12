import { revalidatePath } from "next/cache";

const TABS = ["posts", "photos", "reviews", "about"];

/**
 * Throw away the saved signed-out copy of a shop page (every tab), so the
 * next signed-out visitor sees the change now instead of within 15 minutes.
 * See src/app/stores-view/[slug]/[tab]/page.tsx.
 */
export function refreshShopCache(slug: string) {
  for (const tab of TABS) {
    try {
      revalidatePath(`/stores-view/${slug}/${tab}`);
    } catch {
      // A failed refresh only means the copy updates on its 15-minute timer.
    }
  }
}
