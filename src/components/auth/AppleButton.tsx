"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { nextFromLocation } from "@/lib/safeNext";
import { appAppleSignIn, isCanceled, isInApp } from "@/lib/app/nativeSignIn";

/**
 * Sign in with Apple. Works for both logging in and signing up, exactly like
 * the Google button: Apple hands the person back to /auth/callback, and a
 * brand-new account goes to /welcome to pick a username.
 *
 * Hidden until NEXT_PUBLIC_APPLE_SIGNIN is "on" in Vercel, so the button only
 * appears once the Apple side is set up in Supabase. Apple's rules: the button
 * must be at least as prominent as other sign-in buttons, black or white,
 * with the Apple logo, so it matches the Google button's size here.
 */
export const APPLE_SIGNIN_ON = process.env.NEXT_PUBLIC_APPLE_SIGNIN === "on";

export default function AppleButton({
  label = "Continue with Apple",
  next: nextPath,
}: {
  label?: string;
  /** Where to land after signing in. Defaults to the page's ?next=, then the feed. */
  next?: string;
}) {
  const [loading, setLoading] = useState(false);

  // Coming back without finishing (closed the Apple window, hit back, switched
  // apps) left the button stuck on "Opening Apple…". Reset it when the page is
  // shown again, and after 20 seconds no matter what.
  useEffect(() => {
    if (!loading) return;
    const reset = () => setLoading(false);
    const onShow = () => {
      if (document.visibilityState === "visible") window.setTimeout(reset, 1500);
    };
    window.addEventListener("pageshow", reset);
    document.addEventListener("visibilitychange", onShow);
    const t = window.setTimeout(reset, 20000);
    return () => {
      window.removeEventListener("pageshow", reset);
      document.removeEventListener("visibilitychange", onShow);
      window.clearTimeout(t);
    };
  }, [loading]);
  const [error, setError] = useState<string | null>(null);
  if (!APPLE_SIGNIN_ON) return null;

  async function handleClick() {
    setError(null);
    setLoading(true);
    const supabase = createClient();
    const next = nextPath ?? nextFromLocation("/feed");
    // Inside the iPhone app: the native Apple sheet (Face ID).
    if (isInApp()) {
      try {
        await appAppleSignIn(next);
      } catch (e) {
        if (!isCanceled(e)) setError(e instanceof Error ? e.message : "Couldn't sign in with Apple.");
        setLoading(false);
      }
      return;
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "apple",
      options: {
        redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
      },
    });
    if (error) {
      setError(error.message);
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={handleClick}
        disabled={loading}
        className="flex items-center justify-center gap-3 rounded-lg border border-white/15 bg-black px-4 py-2 font-medium text-white transition hover:bg-neutral-900 disabled:opacity-50"
      >
        <svg className="h-5 w-5" viewBox="0 0 814 1000" fill="currentColor" aria-hidden="true">
          <path d="M788.1 340.9c-5.8 4.5-108.2 62.2-108.2 190.5 0 148.4 130.3 200.9 134.2 202.2-.6 3.2-20.7 71.9-68.7 141.9-42.8 61.6-87.5 123.1-155.5 123.1s-85.5-39.5-164-39.5c-76.5 0-103.7 40.8-165.9 40.8s-105.6-57-155.5-127C46.7 790.7 0 663 0 541.8c0-194.4 126.4-297.5 250.8-297.5 66.1 0 121.2 43.4 162.7 43.4 39.5 0 101.1-46 176.3-46 28.5 0 130.9 2.6 198.3 99.2zm-234-181.5c31.1-36.9 53.1-88.1 53.1-139.3 0-7.1-.6-14.3-1.9-20.1-50.6 1.9-110.8 33.7-147.1 75.8-28.5 32.4-55.1 83.6-55.1 135.5 0 7.8 1.3 15.6 1.9 18.1 3.2.6 8.4 1.3 13.6 1.3 45.4 0 102.5-30.4 135.5-71.3z" />
        </svg>
        {loading ? "Opening Apple…" : label}
      </button>
      {error && <p className="text-sm text-red-400">{error}</p>}
    </div>
  );
}
