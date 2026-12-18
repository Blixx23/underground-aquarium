/**
 * One look for every club screen (club pages, Club HQ, auctions, check-in, the directory).
 * Use these instead of writing new card, input or button classes, so things stay uniform.
 */

/** The box most things sit in. */
export const CLUB_CARD = "rounded-2xl border border-ocean-800/60 bg-ocean-900/40";

/** Every text box, dropdown and number box. */
export const CLUB_INPUT =
  "w-full min-h-[44px] rounded-xl border border-ocean-700/60 bg-ocean-950/60 px-3 text-sm text-white placeholder:text-ocean-500 focus:border-emerald-500/60 focus:outline-none";

/** The main action on a screen: Save, Post, Join, Pay. */
export const CLUB_BTN =
  "inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-sm font-medium text-white transition-colors hover:bg-emerald-500 disabled:opacity-50";

/** A second action next to the main one. */
export const CLUB_BTN_SECONDARY =
  "inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-ocean-700 px-4 text-sm font-medium text-white transition-colors hover:bg-ocean-600 disabled:opacity-50";
