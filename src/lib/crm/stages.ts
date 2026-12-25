/**
 * The two pipelines. Shops and clubs join in different ways, so they never share stages:
 *   Shops: we have their public email, automatic invites go out, the owner claims, Chris approves.
 *   Clubs: check it still exists, write to it personally, it claims and is in right away, then needs
 *   help setting up.
 * The stage itself is worked out in the database (crm_shops, crm_clubs in 0129_crm.sql).
 */
export type Kind = "shop" | "club";
export type Stage = { key: string; label: string; hint: string; tone: string; side?: boolean };

const T = {
  gray: "bg-slate-100 text-slate-700 ring-slate-200",
  blue: "bg-sky-100 text-sky-800 ring-sky-200",
  violet: "bg-violet-100 text-violet-800 ring-violet-200",
  amber: "bg-amber-100 text-amber-900 ring-amber-200",
  green: "bg-emerald-100 text-emerald-800 ring-emerald-200",
  red: "bg-rose-100 text-rose-800 ring-rose-200",
};

/** `side` stages sit apart from the main steps. */
export const STAGES: Record<Kind, Stage[]> = {
  shop: [
    { key: "new", label: "New", hint: "Has an email, not contacted yet", tone: T.gray },
    { key: "contacted", label: "Contacted", hint: "Emailed or called", tone: T.blue },
    { key: "talking", label: "Talking", hint: "They answered", tone: T.violet },
    { key: "claim_waiting", label: "Claim waiting", hint: "Needs your approval", tone: T.amber },
    { key: "joined", label: "Joined", hint: "Owner runs the page", tone: T.green },
    { key: "no_email", label: "No email", hint: "Call or find an address", tone: T.gray, side: true },
    { key: "not_interested", label: "Not interested", hint: "Said no or unsubscribed", tone: T.red, side: true },
  ],
  club: [
    { key: "to_check", label: "To check", hint: "Is this club still active?", tone: T.gray },
    { key: "ready", label: "Ready", hint: "Active, not contacted yet", tone: T.blue },
    { key: "contacted", label: "Contacted", hint: "Emailed or called", tone: T.blue },
    { key: "talking", label: "Talking", hint: "They answered", tone: T.violet },
    { key: "setting_up", label: "Setting up", hint: "Has its page, needs a meeting and members", tone: T.amber },
    { key: "running", label: "Running", hint: "Meetings posted and members in", tone: T.green },
    { key: "closed", label: "Closed", hint: "Club no longer exists", tone: T.red, side: true },
    { key: "not_interested", label: "Not interested", hint: "Said no", tone: T.red, side: true },
  ],
};
export const stageOf = (kind: Kind, key: string): Stage => STAGES[kind].find((s) => s.key === key) ?? STAGES[kind][0];

/** Shared light-theme classes, so every CRM screen matches. */
export const CARD = "rounded-lg border border-slate-200 bg-white shadow-sm";
export const FIELD =
  "w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-600 focus:outline-none focus:ring-1 focus:ring-sky-600";
export const BTN =
  "inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-md bg-sky-700 px-3.5 text-sm font-medium text-white hover:bg-sky-800 disabled:opacity-50";
export const BTN2 =
  "inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50";

export const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
/** A plain date (2027-01-04) or a full timestamp, as "Jan 4, 2027". */
export function day(v: string | null | undefined): string {
  if (!v) return "";
  const plain = v.length === 10;
  return new Date(plain ? `${v}T12:00:00Z` : v).toLocaleDateString("en-US", {
    month: "short", day: "numeric", year: "numeric", timeZone: plain ? "UTC" : "America/Los_Angeles",
  });
}
