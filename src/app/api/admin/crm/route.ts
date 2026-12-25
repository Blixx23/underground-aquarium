import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { checkEmail } from "@/lib/email/address";
import { dispatchOne } from "@/lib/email/queue";
import { replyTo } from "@/lib/email/optOut";
import { stopShopOutreach } from "@/lib/email/stopShopOutreach";
import { previewLine, renderBody, type CampaignVars } from "@/lib/campaigns/render";
import { CLUB_DIRECTORY_PUBLIC } from "@/lib/clubs/flags";
import { STAGES } from "@/lib/crm/stages";

/**
 * Everything the CRM saves. Admin only. Body: { kind: "shop" | "club", id, action, ... }
 *   note, call { body }      email { subject, body }      delete { entry }
 *   stage { value }          club_status { value }        stop_auto
 *   follow_up { on, note }   details { contact_name, email, phone, website }
 * Emails go to one contact at a time, on purpose. There's no "send to all" here.
 */
const err = (message: string, status = 400) => NextResponse.json({ error: message }, { status });
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return err("Not signed in.", 401);
  const { data: me } = await supabaseAdmin.from("profiles").select("is_admin").eq("id", user.id).maybeSingle();
  if (!me?.is_admin) return err("Admins only.", 403);

  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const shop = b.kind === "shop";
  if (!shop && b.kind !== "club") return err("Unknown contact.");
  const key = shop ? "store_id" : "known_club_id";
  const { data: c } = await supabaseAdmin.from(shop ? "crm_shops" : "crm_clubs").select("*").eq("id", String(b.id ?? "")).maybeSingle();
  if (!c) return err("That contact is gone.", 404);
  const id = c.id as string;

  const record = async (patch: Record<string, unknown>) => {
    const { error } = await supabaseAdmin
      .from("crm_records")
      .upsert({ [key]: id, ...patch, updated_at: new Date().toISOString() }, { onConflict: key });
    return error;
  };
  const log = async (type: string, body: string, extra: Record<string, unknown> = {}) => {
    const { error } = await supabaseAdmin.from("crm_log").insert({ [key]: id, type, body, created_by: user.id, ...extra });
    return error;
  };
  const done = (error: { message: string } | null, message?: string) =>
    error ? err(error.message, 500) : NextResponse.json({ ok: true, message });

  switch (b.action) {
    case "note":
    case "call": {
      const body = text(b.body, 5000);
      if (!body) return err("Write something first.");
      return done(await log(b.action, body));
    }

    case "delete": {
      const { error } = await supabaseAdmin.from("crm_log").delete().eq("id", String(b.entry ?? "")).eq(key, id).in("type", ["note", "call"]);
      return done(error);
    }

    case "stage": {
      const value = b.value === "talking" || b.value === "not_interested" ? b.value : null;
      const error = await record({ stage: value });
      if (error) return err(error.message, 500);
      // They said no, so the automatic invites stop too.
      if (shop && value === "not_interested" && c.auto_on) await stopShopOutreach([id], "Marked not interested in the CRM");
      const label = STAGES[shop ? "shop" : "club"].find((s) => s.key === value)?.label;
      return done(await log("change", label ? `Marked as ${label}` : "Step mark removed"));
    }

    case "club_status": {
      if (shop) return err("That's only for clubs.");
      const value = b.value === "active" || b.value === "closed" ? b.value : null;
      const error = await record({ club_status: value });
      if (error) return err(error.message, 500);
      return done(await log("change", value === "active" ? "Checked: still active" : value === "closed" ? "Marked as closed down" : "Active check cleared"));
    }

    case "stop_auto": {
      if (!shop) return err("That's only for shops.");
      await stopShopOutreach([id], "Stopped in the CRM");
      return done(await log("change", "Automatic emails stopped"));
    }

    case "follow_up": {
      const on = typeof b.on === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.on) ? b.on : null;
      if (b.on && !on) return err("Pick a date.");
      return done(await record({ follow_up_on: on, follow_up_note: on ? text(b.note, 200) || null : null }));
    }

    case "details": {
      const patch: Record<string, unknown> = { contact_name: text(b.contact_name, 200) || null };
      // Only check and store an address that changed, so a shop's published one stays live.
      const typed = text(b.email, 200).toLowerCase();
      if (typed !== ((c.email as string | null)?.toLowerCase() ?? "")) {
        const check = checkEmail(typed);
        if (!check.ok) return err(check.reason ?? "That email doesn't look right.");
        patch.email = typed || null;
      }
      if (!shop) {
        patch.phone = text(b.phone, 40) || null;
        patch.website = text(b.website, 200) || null;
      }
      return done(await record(patch));
    }

    case "email": {
      const subject = text(b.subject, 150);
      const body = text(b.body, 8000);
      const to = c.email as string | null;
      if (!to) return err("Add an email address first.");
      if (!subject || !body) return err("Add a subject and a message.");
      if (/\{\{/.test(subject + body)) return err("There's a blank placeholder like {{this}} in the message. Fill it in first.");
      if (shop && c.unsubscribed) return err("They unsubscribed, so this can't be sent.");
      if (!shop && !c.claimed && !CLUB_DIRECTORY_PUBLIC) return err("Club pages are still hidden, so the invite link won't open for them yet.");
      let sent: { sent: boolean; queued: boolean };
      try {
        // Bulk, though it's one person: that adds the address and unsubscribe link and respects the
        // do-not-email list, which cold outreach needs even one at a time.
        sent = await dispatchOne({
          kind: shop ? "crm:shop" : "crm:club",
          to,
          subject,
          html: renderBody(body, {} as CampaignVars),
          bulk: true,
          preheader: previewLine(body, {} as CampaignVars),
          reason: shop ? undefined : "You're getting this because your club is listed in our free directory.",
          replyTo: (await replyTo()) ?? "support@undergroundaquarium.com",
          context: { [key]: id, by: user.id },
        });
      } catch (e) {
        return err(e instanceof Error ? e.message : "That email couldn't be sent.");
      }
      const logged = await log("email", body, { subject, to_email: to });
      if (logged) console.error("[crm] email sent but not logged:", logged.message);
      return NextResponse.json({ ok: true, message: sent.sent ? "Email sent" : "Email is paused right now, so it's waiting in the outbox" });
    }

    default:
      return err("Unknown action.");
  }
}
