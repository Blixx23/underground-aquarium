"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { nextFromLocation } from "@/lib/safeNext";
import { appWebSignIn, isCanceled, isInApp } from "@/lib/app/nativeSignIn";

/**
 * "Continue with Google". Works for both logging in and signing up:
 * Google hands the person back to /auth/callback, which signs them in and,
 * for a brand-new account, sends them to /welcome to pick a username and
 * accept the terms before going on to wherever they were headed.
 */
export default function GoogleButton({
  label = "Continue with Google",
  next: nextPath,
}: {
  label?: string;
  /** Where to land after signing in. Defaults to the page's ?next=, then the feed. */
  next?: string;
}) {
  const [loading, setLoading] = useState(false);

  // Coming back without finishing (closed the Google window, hit back, switched
  // apps) left the button stuck on "Opening Google…". Reset it when the page is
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

  async function handleClick() {
    setError(null);
    setLoading(true);
    const supabase = createClient();
    const next = nextPath ?? nextFromLocation("/feed");
    // Inside the iPhone app Google won't sign in from the web view, so it
    // opens the secure sign-in sheet instead.
    if (isInApp()) {
      try {
        await appWebSignIn("google", next);
      } catch (e) {
        if (!isCanceled(e)) setError(e instanceof Error ? e.message : "Couldn't sign in with Google.");
        setLoading(false);
      }
      return;
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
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
        className="flex items-center justify-center gap-3 rounded-lg border border-white/15 bg-white px-4 py-2 font-medium text-gray-800 transition hover:bg-gray-100 disabled:opacity-50"
      >
        <svg className="h-5 w-5" viewBox="0 0 48 48" aria-hidden="true">
          <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
          <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
          <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
          <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
        </svg>
        {loading ? "Opening Google…" : label}
      </button>
      {error && <p className="text-sm text-red-400">{error}</p>}
    </div>
  );
}
