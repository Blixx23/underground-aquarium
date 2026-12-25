"use client";

import { useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import { BTN, BTN2, CARD, FIELD, day, today, type Kind } from "@/lib/crm/stages";
import { formatPhone, telHref } from "@/lib/phone";
import { useCrm } from "./useCrm";

const Err = ({ text }: { text: string | null }) => (text ? <p role="alert" className="mt-2 text-sm text-rose-700">{text}</p> : null);

export function StageButtons({ kind, id, joined, manual, clubStatus, autoOn }: {
  kind: Kind; id: string; joined: boolean; manual: string | null; clubStatus: string | null; autoOn: boolean;
}) {
  const { busy, error, save } = useCrm(kind, id);
  const Toggle = ({ on, label, action, value, sure }: { on: boolean; label: string; action: string; value: string; sure?: string }) => (
    <button
      type="button" disabled={!!busy} aria-pressed={on}
      onClick={() => {
        if (!on && sure && !window.confirm(sure)) return;
        save(action, { value: on ? null : value });
      }}
      className={`${BTN2} ${on ? "!border-sky-700 !bg-sky-50 !text-sky-800" : ""}`}
    >
      {label}
    </button>
  );
  return (
    <div className="mt-3">
      <div className="flex flex-wrap gap-2">
        {kind === "club" && !joined && (
          <>
            <Toggle on={clubStatus === "active"} label="Still active" action="club_status" value="active" />
            <Toggle on={clubStatus === "closed"} label="Closed down" action="club_status" value="closed" />
          </>
        )}
        {!joined && (
          <>
            <Toggle on={manual === "talking"} label="Talking" action="stage" value="talking" />
            <Toggle
              on={manual === "not_interested"} label="Not interested" action="stage" value="not_interested"
              sure={autoOn ? "Mark as not interested? This also stops their automatic emails for good." : undefined}
            />
          </>
        )}
        {autoOn && !joined && (
          <button
            type="button" disabled={!!busy} className={BTN2}
            onClick={() => window.confirm("Stop the automatic emails to this shop for good? You can still write to them yourself.") && save("stop_auto")}
          >
            Stop automatic emails
          </button>
        )}
      </div>
      <Err text={error} />
    </div>
  );
}

export function FollowUp({ kind, id, on, note }: { kind: Kind; id: string; on: string | null; note: string | null }) {
  const { busy, error, save } = useCrm(kind, id);
  const [date, setDate] = useState(on ?? "");
  const [text, setText] = useState(note ?? "");
  useEffect(() => { setDate(on ?? ""); setText(note ?? ""); }, [on, note]);
  const plus = (days: number) => {
    const d = new Date(`${today()}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    setDate(d.toISOString().slice(0, 10));
  };
  return (
    <section className={`${CARD} p-4`}>
      <h2 className="font-semibold">Follow up</h2>
      {on && <p className={`text-sm ${on <= today() ? "font-medium text-rose-700" : "text-slate-600"}`}>{on <= today() ? "Due" : "Set for"} {day(on)}</p>}
      <form className="mt-2 space-y-2" onSubmit={(e) => { e.preventDefault(); if (date) save("follow_up", { on: date, note: text }); }}>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Follow-up date" className={FIELD} />
        <div className="flex gap-3 text-sm">
          {[["Tomorrow", 1], ["1 week", 7], ["1 month", 30]].map(([l, n]) => (
            <button key={l} type="button" onClick={() => plus(n as number)} className="py-1 text-sky-800 underline">{l}</button>
          ))}
        </div>
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={200} placeholder="What to do" aria-label="What to do" className={FIELD} />
        <div className="flex gap-2">
          <button className={BTN} disabled={!date || !!busy}>Save</button>
          {on && <button type="button" disabled={!!busy} className={BTN2} onClick={() => save("follow_up", { on: null })}>Done</button>}
        </div>
      </form>
      <Err text={error} />
    </section>
  );
}

type Values = { contact_name: string; email: string; phone: string; website: string };
export function DetailsForm({ kind, id, values, websiteHref }: { kind: Kind; id: string; values: Values; websiteHref: string | null }) {
  const { busy, error, save } = useCrm(kind, id);
  const [v, setV] = useState(values);
  const [ok, setOk] = useState(false);
  // For shops, phone and website are the ones on their public page, so they're changed there.
  const fields: [keyof Values, string, string][] = [
    ["contact_name", "Contact name", "text"], ["email", "Email", "email"],
    ...(kind === "club" ? ([["phone", "Phone", "tel"], ["website", "Website", "text"]] as [keyof Values, string, string][]) : []),
  ];
  return (
    <section className={`${CARD} p-4`}>
      <h2 className="mb-2 font-semibold">Details</h2>
      <form className="space-y-2" onSubmit={async (e) => { e.preventDefault(); setOk(!!(await save("details", v))); }}>
        {fields.map(([k, label, type]) => (
          <label key={k} className="block text-sm text-slate-700">
            {label}
            <input type={type} value={v[k]} maxLength={200} onChange={(e) => { setV({ ...v, [k]: e.target.value }); setOk(false); }} className={`${FIELD} mt-1`} />
          </label>
        ))}
        {kind === "shop" && v.phone && <p className="text-sm text-slate-700">Phone: <a href={telHref(v.phone)} className="text-sky-800 underline">{formatPhone(v.phone)}</a></p>}
        {websiteHref && (
          <a href={websiteHref} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 text-sm text-sky-800 underline">
            Open their website <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
        <div className="flex items-center gap-3">
          <button className={BTN} disabled={!!busy}>Save details</button>
          {ok && <span className="text-sm text-emerald-700">Saved</span>}
        </div>
      </form>
      <Err text={error} />
    </section>
  );
}
