"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Kind } from "@/lib/crm/stages";

/** One way to save anything on a contact. Returns the server's message, or null if it failed. */
export function useCrm(kind: Kind, id: string) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function save(action: string, data: Record<string, unknown> = {}): Promise<string | null> {
    setBusy(action);
    setError(null);
    try {
      const res = await fetch("/api/admin/crm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, id, action, ...data }),
      });
      const j = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
      if (!res.ok) throw new Error(j.error || "Couldn't save that. Try again.");
      router.refresh();
      return j.message ?? "Saved";
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save that. Try again.");
      return null;
    } finally {
      setBusy(null);
    }
  }
  return { busy, error, save };
}
