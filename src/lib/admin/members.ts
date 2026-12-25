import "server-only";
import { cache } from "react";
import { supabaseAdmin } from "@/lib/supabase/admin";

/** Everyone with an account, shared by Home and the Sign-ups page so their numbers always agree. */
export type Member = {
  id: string;
  email: string | null;
  created_at: string;
  confirmed: boolean;
  last_sign_in_at: string | null;
};

export const DAY = 86_400_000;

/** Pacific calendar day, so "today" means your today. */
export function pacificDay(iso: string | Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date(iso));
}

export const allMembers = cache(async (): Promise<Member[]> => {
  const out: Member[] = [];
  for (let page = 1; page <= 50; page++) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) break;
    const users = data?.users ?? [];
    for (const u of users) {
      out.push({
        id: u.id,
        email: u.email ?? null,
        created_at: u.created_at,
        confirmed: Boolean(u.email_confirmed_at),
        last_sign_in_at: u.last_sign_in_at ?? null,
      });
    }
    if (users.length < 1000) break;
  }
  return out;
});

/** Sign-ups per day for the last 30 days (Pacific). */
export function signupsByDay(members: Member[]): { day: string; value: number }[] {
  const counts = new Map<string, number>();
  for (const m of members) counts.set(pacificDay(m.created_at), (counts.get(pacificDay(m.created_at)) ?? 0) + 1);
  return Array.from({ length: 30 }, (_, i) => {
    const day = pacificDay(new Date(Date.now() - (29 - i) * DAY));
    return { day, value: counts.get(day) ?? 0 };
  });
}
