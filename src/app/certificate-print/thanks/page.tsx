import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";

export const metadata: Metadata = { title: "Order received", robots: { index: false, follow: false } };

/** After Stripe checkout for a printed certificate. Public on purpose: it may open in a browser that isn't signed in. */
export default function PrintThanksPage() {
  return (
    <main className="min-h-screen px-6 pb-20 pt-28">
      <div className="mx-auto max-w-md text-center">
        <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-400" />
        <h1 className="mt-4 font-display text-3xl text-white">Order received</h1>
        <p className="mt-3 text-ocean-300">
          Thanks! Your certificate is in the print queue. We&apos;ve emailed your receipt, and we&apos;ll email you again
          when it ships.
        </p>
        <div className="mt-8 flex flex-col gap-3">
          <Link href="/my/orders" className="rounded-xl bg-ocean-600 px-5 py-3 text-white transition-colors hover:bg-ocean-500">
            See your order
          </Link>
          <Link href="/feed" className="text-sm text-ocean-400 hover:text-white">
            Back to Underground Aquarium
          </Link>
        </div>
        <p className="mt-8 text-xs text-ocean-500">
          Ordered from the iPhone app? You can close this page and go back to the app.
        </p>
      </div>
    </main>
  );
}
