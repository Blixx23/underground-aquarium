"use client";

import { useState } from "react";
import Link from "next/link";
import PdfPreview from "@/components/stores/PdfPreview";
import { Award, Frame, Loader2, Mail, ShieldCheck } from "lucide-react";
import { PRINT_EDITIONS, formatDollars, type PrintEdition } from "@/lib/certificates/prints";

/**
 * "Put it on the wall." Offered on the Foundations Mastery certificate page
 * once the certificate exists. Checkout is Stripe (a physical item, so this is
 * allowed in the iPhone app too). Photos are Chris's own, dropped into
 * /public/certificates/ (print-printed.jpg, print-framed.jpg); until they exist
 * a simple illustration stands in.
 */
export default function PrintUpsell({
  courseId,
  recipientName,
  previewSrc,
  photos,
  ordered,
}: {
  courseId: string;
  recipientName: string;
  /** Their certificate stamped PREVIEW: what they'd be buying. */
  previewSrc: string;
  photos: Partial<Record<PrintEdition, string>>;
  /** Their most recent order, if any, so we don't upsell what they just bought. */
  ordered: { edition: PrintEdition; status: string } | null;
}) {
  const [busy, setBusy] = useState<PrintEdition | null>(null);
  const [missing, setMissing] = useState<Partial<Record<PrintEdition, boolean>>>({});
  const [error, setError] = useState<string | null>(null);

  async function buy(edition: PrintEdition) {
    setBusy(edition);
    setError(null);
    try {
      const res = await fetch("/api/certificates/print-checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courseId, edition }),
      });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        setError(data.error ?? "Couldn't open checkout. Try again.");
        setBusy(null);
        return;
      }
      window.location.assign(data.url);
    } catch {
      setError("Couldn't reach the site. Check your connection and try again.");
      setBusy(null);
    }
  }

  if (ordered && ordered.status !== "refunded") {
    return (
      <div className="mt-8 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5 text-center">
        <p className="text-emerald-200">
          Your {ordered.edition === "framed" ? "framed" : "printed"} certificate is{" "}
          {ordered.status === "shipped" ? "on its way" : "in the print queue"}.
        </p>
        <Link href="/my/orders" className="mt-2 inline-block text-sm text-emerald-300 underline">
          See your order
        </Link>
      </div>
    );
  }

  return (
    <section className="mt-10 overflow-hidden rounded-3xl border border-amber-400/30 bg-gradient-to-b from-amber-400/10 to-ocean-950/40 p-6 sm:p-8">
      <div className="text-center">
        <h2 className="font-display text-3xl text-white">Put it on the wall</h2>
        <p className="mx-auto mt-2 max-w-lg text-ocean-300">
          You passed the hardest test on Underground Aquarium. Get it printed with your name, <span className="text-white">{recipientName}</span>,
          and its registry number, ready to hang by your tank.
        </p>
      </div>

      {/* Their own certificate, stamped PREVIEW. It's only issued printed. */}
      <div className="mx-auto mt-6 max-w-2xl overflow-hidden rounded-xl border border-amber-400/30 shadow-xl shadow-black/40">
        <PdfPreview src={previewSrc} alt="Your Certificate of Mastery, preview" aspect="aspect-[11/8.5]" className="rounded-none bg-[#faf7ef]" />
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {(["printed", "framed"] as PrintEdition[]).map((ed) => {
          const e = PRINT_EDITIONS[ed];
          const featured = ed === "framed";
          return (
            <div
              key={ed}
              className={`flex flex-col rounded-2xl border p-4 ${featured ? "border-amber-400/60 bg-ocean-900/70" : "border-ocean-700/60 bg-ocean-900/50"}`}
            >
              <div className="relative mb-4 aspect-[4/3] overflow-hidden rounded-xl bg-ocean-950">
                {photos[ed] && !missing[ed] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={photos[ed]}
                    alt={e.label}
                    onError={() => setMissing((m) => ({ ...m, [ed]: true }))}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center">
                    <div className={`flex aspect-[11/8.5] w-3/4 items-center justify-center bg-[#faf7ef] ${featured ? "border-[10px] border-[#1d1d1d] shadow-xl" : "shadow-lg"}`}>
                      <Award className="h-8 w-8 text-amber-600" />
                    </div>
                  </div>
                )}
                {featured && (
                  <span className="absolute left-2 top-2 rounded-full bg-amber-400 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-ocean-950">
                    Ready to hang
                  </span>
                )}
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <p className="font-medium text-white">{e.label}</p>
                <p className="font-display text-2xl text-amber-200">{formatDollars(e.cents)}</p>
              </div>
              <p className="mt-1 flex-1 text-sm text-ocean-400">{e.blurb}</p>
              <button
                type="button"
                onClick={() => buy(ed)}
                disabled={!!busy}
                className={`mt-4 inline-flex items-center justify-center gap-2 rounded-full px-5 py-3 text-sm font-semibold transition-colors disabled:opacity-60 ${
                  featured ? "bg-amber-400 text-ocean-950 hover:bg-amber-300" : "border border-amber-400/60 text-amber-200 hover:bg-amber-400/10"
                }`}
              >
                {busy === ed ? <Loader2 className="h-4 w-4 animate-spin" /> : ed === "framed" ? <Frame className="h-4 w-4" /> : <Mail className="h-4 w-4" />}
                {ed === "framed" ? "Get it framed" : "Get it printed"}
              </button>
            </div>
          );
        })}
      </div>

      {error && <p className="mt-4 text-center text-sm text-coral-300">{error}</p>}
      <p className="mt-5 flex items-center justify-center gap-2 text-center text-xs text-ocean-500">
        <ShieldCheck className="h-4 w-4" /> Shipping included · US addresses · Secure checkout with Stripe · Ships in about a week
      </p>
    </section>
  );
}
