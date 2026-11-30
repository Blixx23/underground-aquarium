import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { buildCertificatePdf } from "@/lib/society/certificatePdf";
import { isMasterySlug } from "@/lib/courses/mastery";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SITE = "https://www.undergroundaquarium.com";

/**
 * Admin only. GET ?order=<id>: the print edition of the certificate for an
 * order, drawn from the locked registry record (same name, number and date as
 * the member's free PDF, on the premium print border).
 */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL("/login", request.url));
  const { data: me } = await supabase.from("profiles").select("is_admin").eq("id", user.id).maybeSingle();
  if (!me?.is_admin) return NextResponse.json({ error: "Admins only." }, { status: 403 });

  const orderId = request.nextUrl.searchParams.get("order");
  const { data: order } = await supabaseAdmin
    .from("certificate_print_orders")
    .select("certificate_id")
    .eq("id", orderId ?? "")
    .maybeSingle();
  if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });

  const { data: cert } = await supabaseAdmin
    .from("society_certificates")
    .select("kind, title, detail, recipient_name, member_number, points, code, issued_at, course_id, status")
    .eq("id", order.certificate_id)
    .maybeSingle();
  if (!cert) return NextResponse.json({ error: "Certificate not found." }, { status: 404 });
  if (cert.status !== "valid") return NextResponse.json({ error: "This certificate was revoked. Don't print it." }, { status: 409 });

  let mastery = false;
  if (cert.course_id) {
    const { data: c } = await supabaseAdmin.from("courses").select("slug").eq("id", cert.course_id).maybeSingle();
    mastery = isMasterySlug(c?.slug as string | undefined);
  }

  let signaturePng: Uint8Array | null = null;
  try {
    const res = await fetch(`${request.nextUrl.origin}/society/signature.png`, { cache: "force-cache" });
    if (res.ok && res.headers.get("content-type")?.includes("png")) signaturePng = new Uint8Array(await res.arrayBuffer());
  } catch {
    signaturePng = null;
  }

  // The print edition: the premium border made for paid printed and framed copies.
  const pdf = await buildCertificatePdf({
    edition: "print",
    mastery,
    kind: cert.kind,
    recipientName: cert.recipient_name,
    memberNumber: cert.member_number,
    title: cert.title,
    detail: cert.detail,
    points: cert.points,
    issuedAt: new Date(cert.issued_at),
    memberSince: null,
    code: cert.code,
    verifyUrl: `${SITE}/verify/${cert.code}`,
    signaturePng,
  });

  return new NextResponse(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="PRINT-${cert.code}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
