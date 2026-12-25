"use client";

import { useState } from "react";
import { Bot, Loader2, Mail, Pencil, Phone, StickyNote, Trash2 } from "lucide-react";
import { BTN, CARD, FIELD, type Kind } from "@/lib/crm/stages";
import type { Template } from "@/lib/crm/templates";
import { formatPhone, telHref } from "@/lib/phone";
import { useCrm } from "./useCrm";

export type Item = { id: string; type: "note" | "call" | "email" | "change" | "auto"; subject: string | null; body: string; to: string | null; at: string };
const LOOK = {
  note: { Icon: StickyNote, label: "Note", c: "bg-amber-100 text-amber-900" },
  call: { Icon: Phone, label: "Call", c: "bg-violet-100 text-violet-800" },
  email: { Icon: Mail, label: "Email", c: "bg-sky-100 text-sky-800" },
  change: { Icon: Pencil, label: "Change", c: "bg-slate-100 text-slate-700" },
  auto: { Icon: Bot, label: "Automatic", c: "bg-slate-100 text-slate-700" },
} as const;
const when = (iso: string) =>
  new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Los_Angeles" });

/** Write a note, log a call or send an email, with everything that's happened underneath. */
export default function Workspace({ kind, id, name, email, phone, items, cantEmail, templates }: {
  kind: Kind; id: string; name: string; email: string | null; phone: string | null; items: Item[]; cantEmail: string | null; templates: Template[];
}) {
  const { busy, error, save } = useCrm(kind, id);
  const [tab, setTab] = useState<"note" | "call" | "email">("note");
  const [text, setText] = useState("");
  const [pick, setPick] = useState(templates[0]?.key ?? "");
  const [subject, setSubject] = useState(templates[0]?.subject ?? "");
  const [body, setBody] = useState(templates[0]?.body ?? "");
  const [done, setDone] = useState<string | null>(null);

  const use = (key: string) => {
    const t = templates.find((x) => x.key === key);
    setPick(key);
    setSubject(t?.subject ?? "");
    setBody(t?.body ?? "");
  };

  async function submit() {
    setDone(null);
    if (tab === "email") {
      if (!window.confirm(`Send this email to ${name} at ${email}?`)) return;
      const m = await save("email", { subject, body });
      if (m) { setDone(m); use(""); }
    } else {
      const m = await save(tab, { body: text });
      if (m) { setDone(tab === "note" ? "Note saved" : "Call logged"); setText(""); }
    }
  }

  return (
    <section className={`${CARD} min-w-0`}>
      <div className="flex border-b border-slate-200 px-2" role="tablist">
        {(["note", "call", "email"] as const).map((t) => {
          const { Icon, label } = LOOK[t];
          return (
            <button
              key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => { setTab(t); setDone(null); }}
              className={`-mb-px inline-flex min-h-[44px] items-center gap-1.5 border-b-2 px-3 text-sm font-medium ${tab === t ? "border-sky-700 text-sky-800" : "border-transparent text-slate-600 hover:text-slate-900"}`}
            >
              <Icon className="h-4 w-4" /> {t === "call" ? "Log a call" : label}
            </button>
          );
        })}
      </div>
      <form className="space-y-2 border-b border-slate-200 p-4" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        {tab === "email" && cantEmail ? (
          <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">{cantEmail}</p>
        ) : tab === "email" ? (
          <>
            <div className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
              <span className="min-w-0 break-all">To {email}</span>
              <select value={pick} onChange={(e) => use(e.target.value)} aria-label="Starter message" className={`${FIELD} sm:!ml-auto sm:!w-64`}>
                {templates.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
                <option value="">Blank</option>
              </select>
            </div>
            <input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={150} placeholder="Subject" aria-label="Subject" className={FIELD} />
            <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={14} maxLength={8000} aria-label="Message" placeholder="Write your message" className={FIELD} />
            <p className="text-xs text-slate-600">Your address and an unsubscribe link are added at the bottom. Replies go to your regular inbox.</p>
          </>
        ) : (
          <>
            {tab === "call" && phone && <a href={telHref(phone)} className="text-sm text-sky-800 underline">Call {formatPhone(phone)}</a>}
            <textarea
              value={text} onChange={(e) => setText(e.target.value)} rows={4} maxLength={5000} aria-label={tab === "note" ? "Note" : "What happened on the call"}
              placeholder={tab === "note" ? "Write a note. Only admins see it." : "Who you talked to and what they said"} className={FIELD}
            />
          </>
        )}
        {!(tab === "email" && cantEmail) && (
          <div className="flex items-center gap-3">
            <button className={BTN} disabled={!!busy || (tab === "email" ? !subject.trim() || !body.trim() : !text.trim())}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />} {tab === "note" ? "Save note" : tab === "call" ? "Log call" : "Send email"}
            </button>
            {done && <span role="status" className="text-sm text-emerald-700">{done}</span>}
          </div>
        )}
        {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      </form>

      <div className="p-4">
        <h2 className="mb-3 font-semibold">History</h2>
        {items.length === 0 ? (
          <p className="text-sm text-slate-600">Nothing yet. Notes, calls and emails show up here.</p>
        ) : (
          <ul className="space-y-4">
            {items.map((i) => {
              const { Icon, label, c } = LOOK[i.type];
              return (
                <li key={i.id} className="flex gap-3">
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${c}`}><Icon className="h-4 w-4" /></span>
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="text-slate-600">
                      <span className="font-medium text-slate-900">{label}</span> · {when(i.at)}
                      {i.to ? ` · to ${i.to}` : ""}
                    </p>
                    {i.subject && <p className="font-medium">{i.subject}</p>}
                    {i.type === "email" ? (
                      <details><summary className="cursor-pointer text-sky-800">Read it</summary><p className="mt-1 whitespace-pre-wrap break-words">{i.body}</p></details>
                    ) : (
                      <p className="whitespace-pre-wrap break-words">{i.body}</p>
                    )}
                  </div>
                  {(i.type === "note" || i.type === "call") && (
                    <button type="button" aria-label={`Delete this ${label.toLowerCase()}`} disabled={!!busy} className="self-start p-1.5 text-slate-500 hover:text-rose-700"
                      onClick={() => window.confirm(`Delete this ${label.toLowerCase()}?`) && save("delete", { entry: i.id })}>
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
