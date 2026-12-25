"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { BTN2 } from "@/lib/crm/stages";

/** Takes a shop back from its owner. Someone can claim it again afterwards. */
export default function ReleaseOwner({ storeId, shop, owner }: { storeId: string; shop: string; owner: string }) {
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function release() {
    if (!window.confirm(`Take ${shop} back from ${owner}? They won't be able to run the page anymore, and someone else can claim it.`)) return;
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.rpc("release_store_owner", { p_store: storeId });
    setBusy(false);
    if (err) setError(err.message);
    else router.refresh();
  }
  return (
    <>
      <button type="button" disabled={busy} onClick={release} className={BTN2}>Remove owner</button>
      {error && <p role="alert" className="mt-1 text-sm text-rose-700">{error}</p>}
    </>
  );
}
