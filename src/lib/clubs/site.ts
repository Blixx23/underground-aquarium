import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * The new club page (club website with a feed). Hidden while we test: only clubs with
 * features.beta = true get it, and only admins and that club's own members can see it.
 * Everyone else is sent to /society exactly like before, so the page doesn't exist for them.
 */

/**
 * The one switch for going public. While false, club pages are only for admins, a club's own
 * members (and lapsed ones, to renew), and anyone on the pretend test club (so a second account
 * can try joining). Flip to true when Chris says the club pages go public.
 */
export const CLUB_PAGES_PUBLIC = false;

export type ClubFeatures = {
  beta?: boolean;
  test?: boolean;
  /** Member posts wait for an officer before anyone else sees them. */
  post_approval?: boolean;
  /** Only officers can start posts (members can still comment). */
  officers_post_only?: boolean;
  /** New members wait for an officer's OK before they're in. */
  join_approval?: boolean;
};

export type ClubRole = "owner" | "admin" | "officer" | "member" | null;

export type ClubViewer = {
  userId: string | null;
  isAdmin: boolean;
  role: ClubRole;
  status: string | null;
  /** Active member of this club (sees members-only posts, can post and comment). */
  isMember: boolean;
  /** Can approve, pin and hide. Site admins count, so Chris can moderate any club. */
  isOfficer: boolean;
};

export const OFFICER_ROLES = ["owner", "admin", "officer"];
export const MAX_PINNED = 3;

export function readFeatures(raw: unknown): ClubFeatures {
  return raw && typeof raw === "object" ? (raw as ClubFeatures) : {};
}

/** Who is looking at a club, worked out on the server. */
export async function getClubViewer(clubId: string, userId: string | null): Promise<ClubViewer> {
  if (!userId) {
    return { userId: null, isAdmin: false, role: null, status: null, isMember: false, isOfficer: false };
  }
  const [{ data: profile }, { data: me }] = await Promise.all([
    supabaseAdmin.from("profiles").select("is_admin").eq("id", userId).maybeSingle(),
    supabaseAdmin
      .from("club_members")
      .select("role, status")
      .eq("club_id", clubId)
      .eq("user_id", userId)
      .maybeSingle(),
  ]);
  const isAdmin = !!profile?.is_admin;
  const role = (me?.role ?? null) as ClubRole;
  const status = (me?.status as string | null) ?? null;
  const isMember = status === "active";
  const isOfficer = isAdmin || (isMember && OFFICER_ROLES.includes(role ?? ""));
  return { userId, isAdmin, role, status, isMember, isOfficer };
}

/** The new page is only shown for beta clubs, and only to admins and members. */
export function canSeeClubSite(features: ClubFeatures, viewer: ClubViewer): boolean {
  if (!features.beta) return false;
  if (CLUB_PAGES_PUBLIC || features.test) return true;
  // Lapsed members still get in, so they can see the club and renew. Members-only posts,
  // bidding and the Members tab stay for active members.
  return viewer.isAdmin || viewer.isMember || viewer.status === "lapsed" || viewer.status === "pending";
}
