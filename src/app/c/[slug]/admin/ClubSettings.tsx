"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Upload, Users, Check } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Club = {
  id: string;
  name: string;
  description: string | null;
  city: string | null;
  state: string | null;
  logo_url: string | null;
  is_public: boolean;
  approved: boolean;
  contact_name: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  public_url: string | null;
  meeting_info: string | null;
  nonprofit_info: string | null;
  dues_amount_cents: number;
  family_dues_amount_cents: number | null;
  family_max: number;
  lifetime_dues_amount_cents: number | null;
};

export default function ClubSettings({ club, hideDues = false }: { club: Club; hideDues?: boolean }) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();

  const [name, setName] = useState(club.name);
  const [description, setDescription] = useState(club.description ?? "");
  const [city, setCity] = useState(club.city ?? "");
  const [state, setState] = useState(club.state ?? "");
  const [meetingInfo, setMeetingInfo] = useState(club.meeting_info ?? "");
  const [dues, setDues] = useState(
    club.dues_amount_cents ? (club.dues_amount_cents / 100).toFixed(2) : ""
  );
  const [lifetimeDues, setLifetimeDues] = useState(
    club.lifetime_dues_amount_cents
      ? (club.lifetime_dues_amount_cents / 100).toFixed(2)
      : ""
  );
  const [logoUrl, setLogoUrl] = useState<string | null>(club.logo_url);

  // The organizer/verification fields and the public-directory switch were
  // for listing many clubs. The Society is the only club now, so they're no
  // longer shown; save() writes their current values back unchanged.

  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function handleLogo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setSaved(false);
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("clubId", club.id);
      const res = await fetch("/api/clubs/logo", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Couldn't upload the logo.");
      setLogoUrl(json.url as string);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't upload the logo.");
    } finally {
      setUploading(false);
    }
  }

  async function save() {
    setError(null);
    setSaved(false);
    if (!name.trim()) {
      setError("Club name can't be empty.");
      return;
    }
    const duesCents = Math.max(0, Math.round((parseFloat(dues) || 0) * 100));
    const lifetimeCents = Math.max(
      0,
      Math.round((parseFloat(lifetimeDues) || 0) * 100)
    );
    setSaving(true);
    try {
      const { error: updErr } = await supabase
        .from("clubs")
        .update({
          name: name.trim(),
          description: description.trim() || null,
          city: city.trim() || null,
          state: state.trim() || null,
          is_public: club.is_public,
          dues_amount_cents: duesCents,
          // Family plans are retired.
          family_dues_amount_cents: null,
          lifetime_dues_amount_cents: lifetimeCents || null,
          logo_url: logoUrl,
          contact_name: club.contact_name,
          contact_email: club.contact_email,
          contact_phone: club.contact_phone,
          public_url: club.public_url,
          meeting_info: meetingInfo.trim() || null,
          nonprofit_info: club.nonprofit_info,
        })
        .eq("id", club.id);
      if (updErr) throw updErr;
      setSaved(true);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save changes.");
    } finally {
      setSaving(false);
    }
  }

  const inputClass =
    "w-full rounded-lg bg-ocean-900/60 border border-ocean-800/60 px-3 py-2 text-sm text-white placeholder-ocean-600 focus:outline-none focus:border-ocean-500";
  const labelClass = "block text-xs text-ocean-400 mb-1";

  return (
    <div className="rounded-2xl border border-ocean-800/60 bg-ocean-900/40 p-5 space-y-4">
      {error && (
        <p className="text-sm text-coral-300 rounded-lg border border-coral-500/30 bg-coral-500/10 px-3 py-2">
          {error}
        </p>
      )}

      <div className="flex items-center gap-4">
        {logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={logoUrl}
            alt="Club logo"
            className="w-16 h-16 rounded-xl object-cover border border-ocean-800/60"
          />
        ) : (
          <div className="w-16 h-16 rounded-xl bg-ocean-800/60 flex items-center justify-center">
            <Users className="w-7 h-7 text-ocean-400" />
          </div>
        )}
        <label className="inline-flex items-center gap-2 rounded-lg border border-ocean-700/60 px-3 py-2 text-sm text-ocean-200 hover:bg-ocean-800/40 cursor-pointer transition-colors">
          {uploading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Upload className="w-4 h-4" />
          )}
          {uploading ? "Uploading…" : "Upload logo"}
          <input
            type="file"
            accept="image/*"
            onChange={handleLogo}
            disabled={uploading}
            className="hidden"
          />
        </label>
      </div>

      <div>
        <label className={labelClass}>Club name</label>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          className={inputClass}
        />
      </div>

      <div>
        <label className={labelClass}>Description</label>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={4}
          className={inputClass}
        />
      </div>

      <div>
        <label className={labelClass}>Meetings</label>
        <textarea
          value={meetingInfo}
          onChange={(e) => setMeetingInfo(e.target.value)}
          rows={2}
          placeholder="Second Thursday of each month, 7 pm, at the community center"
          className={inputClass}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className={labelClass}>City</label>
          <input
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label className={labelClass}>State</label>
          <input
            value={state}
            onChange={(e) => setState(e.target.value)}
            className={inputClass}
          />
        </div>
      </div>

      {!hideDues && (
      <>
      <div>
        <label className={labelClass}>Annual dues (USD)</label>
        <div className="flex items-center gap-1 rounded-lg bg-ocean-900/60 border border-ocean-800/60 px-3 py-2 focus-within:border-ocean-500 max-w-[160px]">
          <span className="text-ocean-500">$</span>
          <input
            type="number"
            min="0"
            step="0.01"
            value={dues}
            onChange={(e) => setDues(e.target.value)}
            placeholder="0.00"
            className="w-full bg-transparent text-sm text-white placeholder-ocean-600 focus:outline-none"
          />
        </div>
        <p className="text-[11px] text-ocean-600 mt-1">
          Leave blank or 0 for a free club. Changing this affects new dues
          payments only.
        </p>
      </div>

      <div>
        <label className={labelClass}>Lifetime membership (one-time)</label>
        <p className="text-[11px] text-ocean-600 mb-2">
          A single one-time price — lifetime members never owe dues again. Leave
          blank to not offer it.
        </p>
        <div className="flex items-center gap-1 rounded-lg bg-ocean-900/60 border border-ocean-800/60 px-3 py-2 focus-within:border-ocean-500 max-w-[160px]">
          <span className="text-ocean-500">$</span>
          <input
            type="number"
            min="0"
            step="0.01"
            value={lifetimeDues}
            onChange={(e) => setLifetimeDues(e.target.value)}
            placeholder="0.00"
            className="w-full bg-transparent text-sm text-white placeholder-ocean-600 focus:outline-none"
          />
        </div>
      </div>
      </>
      )}

      <div className="flex items-center gap-3 pt-1">
        <button
          onClick={save}
          disabled={saving || uploading}
          className="inline-flex items-center gap-2 rounded-full bg-ocean-700 px-5 py-2 text-sm font-medium text-white hover:bg-ocean-600 transition-colors disabled:opacity-60"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
          {saving ? "Saving…" : "Save changes"}
        </button>
        {saved && (
          <span className="inline-flex items-center gap-1 text-sm text-emerald-300">
            <Check className="w-4 h-4" /> Saved
          </span>
        )}
      </div>
    </div>
  );
}
