import { NextResponse } from "next/server";
import { APP_STORE_URL } from "@/lib/config";

export const dynamic = "force-dynamic";

/**
 * One link for stickers, flyers and QR codes: iPhones and iPads go to the App
 * Store, everyone else to the website. ?src= says where the scan came from
 * (sticker, flyer...) so Vercel Analytics can count it on the website side.
 */
export function GET(req: Request) {
  const url = new URL(req.url);
  const src = (url.searchParams.get("src") || "qr").replace(/[^a-z0-9-]/gi, "").slice(0, 30) || "qr";
  const ua = req.headers.get("user-agent") || "";
  const apple = /iPhone|iPad|iPod/i.test(ua);
  const dest = apple && APP_STORE_URL ? APP_STORE_URL : `${url.origin}/ig?utm_source=${src}&utm_medium=qr`;
  return NextResponse.redirect(dest, 302);
}
