import { createHmac, timingSafeEqual } from "crypto";
import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * Meeting check-ins. The QR code on the officer's screen holds a code made from the
 * session's secret and the current 30-second window, so a photo of it stops working fast.
 * A scan counts for about 2 minutes (this window and the 3 before), so a slow phone or a
 * quick sign-in still works, but a photo sent home is soon useless.
 */

export const WINDOW_SECONDS = 30;
/** Check-ins from this many different members at one meeting earn the Verified badge. */
export const VERIFY_AT = 10;
/** Accounts newer than this don't count toward Verified, so a pile of new accounts can't fake it. */
export const MIN_ACCOUNT_AGE_DAYS = 7;
/** "Near the meeting" means within this distance of the officer's rough spot. */
export const NEAR_KM = 2;

export function currentWindow(now = Date.now()) {
  return Math.floor(now / 1000 / WINDOW_SECONDS);
}

export function codeFor(secret: string, window: number) {
  return createHmac("sha256", secret).update(String(window)).digest("hex").slice(0, 12);
}

export function codeIsValid(secret: string, code: string, now = Date.now()) {
  const w = currentWindow(now);
  const given = Buffer.from(code.toLowerCase());
  return [w, w - 1, w - 2, w - 3].some((x) => {
    const want = Buffer.from(codeFor(secret, x));
    return want.length === given.length && timingSafeEqual(want, given);
  });
}

/** Seconds until the code on screen changes. */
export function secondsLeft(now = Date.now()) {
  return WINDOW_SECONDS - (Math.floor(now / 1000) % WINDOW_SECONDS);
}

export function distanceKm(aLat: number, aLng: number, bLat: number, bLng: number) {
  const r = (d: number) => (d * Math.PI) / 180;
  const dLat = r(bLat - aLat);
  const dLng = r(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(aLat)) * Math.cos(r(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** Rough spot only: 3 decimals is about 100 m north-south, and we never keep members' spots. */
export function rough(n: unknown): number | null {
  const v = typeof n === "number" ? n : Number(n);
  return Number.isFinite(v) ? Math.round(v * 1000) / 1000 : null;
}

/**
 * After a check-in: if this meeting now has enough members with accounts a week old or more,
 * give the club the Verified badge. Returns true when it was just earned.
 */
export async function maybeVerifyFromCheckins(clubId: string, sessionId: string): Promise<boolean> {
  const { data: club } = await supabaseAdmin.from("clubs").select("verified_at").eq("id", clubId).maybeSingle();
  if (!club || club.verified_at) return false;

  // Only the live screen code counts: a photo of the printed poster works from anywhere.
  const { data: rows } = await supabaseAdmin
    .from("club_checkins")
    .select("user_id")
    .eq("session_id", sessionId)
    .eq("via", "screen");
  const ids = Array.from(new Set((rows ?? []).map((r) => r.user_id as string)));
  if (ids.length < VERIFY_AT) return false;

  const cutoff = new Date(Date.now() - MIN_ACCOUNT_AGE_DAYS * 86400_000).toISOString();
  const { count } = await supabaseAdmin
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .in("id", ids)
    .lte("created_at", cutoff);
  if ((count ?? 0) < VERIFY_AT) return false;

  const { error } = await supabaseAdmin
    .from("clubs")
    .update({ verified_at: new Date().toISOString(), verified_via: "checkins" })
    .eq("id", clubId)
    .is("verified_at", null);
  return !error;
}
