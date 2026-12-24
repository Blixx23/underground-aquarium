"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import SoldDialog from "@/components/marketplace/SoldDialog";

/** The owner's "it's gone" button. Opens "Who bought it?" before the ad comes down. */
export default function MarkSoldButton({
  listingId,
  isWanted,
  compact = false,
}: {
  listingId: string;
  isWanted: boolean;
  /** Small pill for tight spots like the message thread header. */
  compact?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const label = isWanted ? "Mark as found" : "Mark as sold";
  const dialog = open && (
    <SoldDialog
      listingId={listingId}
      isWanted={isWanted}
      onClose={() => setOpen(false)}
      onDone={() => {
        setOpen(false);
        router.refresh();
      }}
    />
  );

  if (compact) {
    return (
      <span className="inline-flex flex-col">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="mt-1 inline-flex items-center gap-1.5 self-start rounded-full bg-emerald-500/90 px-3 py-1 text-xs font-medium text-ocean-950 transition-colors hover:bg-emerald-400"
        >
          <CheckCircle2 className="h-3 w-3" />
          {label}
        </button>
        {dialog}
      </span>
    );
  }

  return (
    <div className="mt-3">
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500/90 px-5 py-3 font-medium text-ocean-950 transition-colors hover:bg-emerald-400"
      >
        <CheckCircle2 className="h-4 w-4" />
        {label}
      </button>
      {dialog}
    </div>
  );
}
