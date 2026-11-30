import { isMasterySlug } from "@/lib/courses/mastery";

/**
 * Printed certificates. A physical item mailed to the member, so it's paid
 * with Stripe (Apple's rules require that for physical goods, in the app too).
 * Prices include shipping. US addresses only for now.
 */
export type PrintEdition = "printed" | "framed";

export const PRINT_EDITIONS: Record<PrintEdition, { label: string; cents: number; blurb: string; stripeName: string }> = {
  printed: {
    label: "Printed and mailed",
    cents: 2000,
    blurb: "Printed on heavy gold foil border certificate paper. Shipped flat in a rigid mailer so it arrives crisp.",
    stripeName: "Foundations Mastery certificate, printed",
  },
  framed: {
    label: "Framed and ready to hang",
    cents: 5000,
    blurb: "The gold foil certificate in a black frame with a white mat, ready for the wall by your tank.",
    stripeName: "Foundations Mastery certificate, framed",
  },
};

/** Which course certificates can be ordered in print. Foundations Mastery only, for now. */
export function canOrderPrint(courseSlug: string | null | undefined): boolean {
  return isMasterySlug(courseSlug);
}

export function formatDollars(cents: number): string {
  return `$${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`;
}
