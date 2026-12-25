import type { ReactNode } from "react";
import CrmTabs from "./CrmTabs";

/** A light work area inside the dark admin. The .crm class undoes the dark form styles in globals.css. */
export default function CrmLayout({ children }: { children: ReactNode }) {
  return (
    <div className="crm -mx-4 overflow-hidden bg-slate-50 font-body text-[15px] leading-normal text-slate-900 sm:mx-0 sm:rounded-xl sm:ring-1 sm:ring-slate-200">
      <CrmTabs />
      <div className="p-4 sm:p-6">{children}</div>
    </div>
  );
}
