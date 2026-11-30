import { Lock } from "lucide-react";
import { TEEN_READ_ONLY } from "@/lib/age/rules";

/** Shown in place of a posting form for members under 18. */
export default function TeenNotice({ className = "" }: { className?: string }) {
  return (
    <div className={`flex items-start gap-3 rounded-2xl border border-sky-500/30 bg-sky-500/10 px-4 py-3 text-sm text-sky-100 ${className}`}>
      <Lock className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" />
      <span>{TEEN_READ_ONLY}</span>
    </div>
  );
}
