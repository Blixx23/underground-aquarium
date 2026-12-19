"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  MapPin,
  Plus,
  Pencil,
  Trash2,
  Loader2,
  Globe,
  Lock,
  QrCode,
  CalendarClock,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import EventCoverUpload from "@/app/events/EventCoverUpload";
import { CLUB_INPUT } from "@/lib/clubs/ui";
import { checkinAllowed } from "@/lib/clubs/meetings";

export type ClubEvent = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  starts_at: string;
  venue_name: string | null;
  city: string | null;
  state: string | null;
  is_online: boolean | null;
  online_url: string | null;
  show_in_directory: boolean | null;
  event_type: string | null;
  cover_image: string | null;
  /** Shared by every meeting in a repeating series. */
  series_id?: string | null;
};

/** The nth weekday (e.g. 2nd Thursday) of the month `monthsAhead` after `start`, same clock time. */
function sameWeekdayMonthsAhead(start: Date, monthsAhead: number): Date {
  const weekday = start.getDay();
  const nth = Math.ceil(start.getDate() / 7); // 1 to 5
  const y = start.getFullYear();
  const m = start.getMonth() + monthsAhead;
  const first = new Date(y, m, 1, start.getHours(), start.getMinutes());
  const offset = (weekday - first.getDay() + 7) % 7;
  let day = 1 + offset + (nth - 1) * 7;
  const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  if (day > daysInMonth) day -= 7; // a "5th" weekday that doesn't exist becomes the last one
  return new Date(first.getFullYear(), first.getMonth(), day, start.getHours(), start.getMinutes());
}

function ordinal(n: number) {
  return ["1st", "2nd", "3rd", "4th", "last"].at(Math.min(n, 5) - 1) ?? `${n}th`;
}

function slugify(text: string) {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export function formatWhen(iso: string) {
  return new Date(iso).toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function toLocalInput(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

const inputClass = CLUB_INPUT;

export default function ClubEvents({
  clubId,
  isOfficer,
  userId,
  initialEvents,
  isTest = false,
  addLabel = "Add event",
  onCheckIn,
  checkInBusy = false,
}: {
  clubId: string;
  isOfficer: boolean;
  userId: string | null;
  initialEvents: ClubEvent[];
  /** A pretend club for testing: its events never go on the public Events page. */
  isTest?: boolean;
  addLabel?: string;
  /** Club HQ: adds a Start check-in button to each meeting. */
  onCheckIn?: (event: ClubEvent) => void;
  checkInBusy?: boolean;
}) {
  const [supabase] = useState(() => createClient());
  const router = useRouter();

  const [events, setEvents] = useState<ClubEvent[]>(initialEvents);
  const [mode, setMode] = useState<null | "new" | string>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  const [kind, setKind] = useState<"meeting" | "event">("meeting");
  const [title, setTitle] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [isOnline, setIsOnline] = useState(false);
  const [onlineUrl, setOnlineUrl] = useState("");
  const [venue, setVenue] = useState("");
  const [city, setCity] = useState("");
  const [stateVal, setStateVal] = useState("");
  const [description, setDescription] = useState("");
  const [coverImage, setCoverImage] = useState<string | null>(null);
  const [listPublic, setListPublic] = useState(true);
  // 0 = a one-off. Otherwise how many monthly meetings to make in total.
  const [repeatCount, setRepeatCount] = useState(0);

  function openNew() {
    setError(null);
    setKind("meeting");
    setTitle("");
    setStartsAt("");
    setIsOnline(false);
    setOnlineUrl("");
    setVenue("");
    setCity("");
    setStateVal("");
    setDescription("");
    setCoverImage(null);
    setListPublic(true);
    setRepeatCount(0);
    setMode("new");
  }

  function openEdit(e: ClubEvent) {
    setError(null);
    setKind(e.event_type === "event" ? "event" : "meeting");
    setTitle(e.title);
    setStartsAt(toLocalInput(e.starts_at));
    setIsOnline(!!e.is_online);
    setOnlineUrl(e.online_url ?? "");
    setVenue(e.venue_name ?? "");
    setCity(e.city ?? "");
    setStateVal(e.state ?? "");
    setDescription(e.description ?? "");
    setCoverImage(e.cover_image ?? null);
    setListPublic(e.show_in_directory !== false);
    setMode(e.id);
  }

  function sortByDate(list: ClubEvent[]) {
    return [...list].sort(
      (a, b) =>
        new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime()
    );
  }

  async function save() {
    if (busy) return;
    if (!title.trim() || !startsAt) {
      setError("A title and date/time are required.");
      return;
    }
    setBusy(true);
    setError(null);
    const payload = {
      title: title.trim(),
      description: description.trim() || null,
      starts_at: new Date(startsAt).toISOString(),
      is_online: isOnline,
      online_url: isOnline ? onlineUrl.trim() || null : null,
      venue_name: isOnline ? null : venue.trim() || null,
      city: isOnline ? null : city.trim() || null,
      state: isOnline ? null : stateVal.trim() || null,
      show_in_directory: listPublic && !isTest,
      event_type: kind,
      cover_image: kind === "event" ? coverImage : null,
    };
    try {
      if (mode === "new") {
        const first = new Date(startsAt);
        const repeating = kind === "meeting" && repeatCount > 1;
        const seriesId = repeating ? crypto.randomUUID() : null;
        const rows = Array.from({ length: repeating ? repeatCount : 1 }, (_, i) => ({
          ...payload,
          starts_at: (i === 0 ? first : sameWeekdayMonthsAhead(first, i)).toISOString(),
          slug: `${slugify(title) || "event"}-${Math.random().toString(36).slice(2, 7)}`,
          created_by: userId,
          host_kind: "club",
          host_club_id: clubId,
          status: "published",
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          ...(seriesId ? { series_id: seriesId } : {}),
        }));
        const { data, error: e } = await supabase
          .from("events")
          .insert(rows)
          .select(
            "id, slug, title, description, starts_at, venue_name, city, state, is_online, online_url, show_in_directory, event_type, cover_image, series_id"
          );
        if (e) throw e;
        setEvents((prev) => sortByDate([...prev, ...((data ?? []) as ClubEvent[])]));
      } else {
        const id = mode as string;
        const { error: e } = await supabase
          .from("events")
          .update(payload)
          .eq("id", id);
        if (e) throw e;
        setEvents((prev) =>
          sortByDate(
            prev.map((ev) => (ev.id === id ? { ...ev, ...payload } : ev))
          )
        );
      }
      setMode(null);
      router.refresh();
    } catch {
      setError("Couldn't save the event. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    setBusy(true);
    setError(null);
    const { error: e } = await supabase.from("events").delete().eq("id", id);
    if (e) {
      setError("Couldn't delete the event.");
      setBusy(false);
      setConfirmingId(null);
      return;
    }
    setEvents((prev) => prev.filter((ev) => ev.id !== id));
    setBusy(false);
    setConfirmingId(null);
    router.refresh();
  }

  // This meeting and every later one in its series.
  async function removeSeries(ev: ClubEvent) {
    if (!ev.series_id) return remove(ev.id);
    setBusy(true);
    setError(null);
    const { error: e } = await supabase
      .from("events")
      .delete()
      .eq("series_id", ev.series_id)
      .eq("host_club_id", clubId)
      .gte("starts_at", ev.starts_at);
    if (e) {
      setError("Couldn't delete those meetings.");
      setBusy(false);
      setConfirmingId(null);
      return;
    }
    setEvents((prev) =>
      prev.filter((x) => !(x.series_id === ev.series_id && new Date(x.starts_at) >= new Date(ev.starts_at)))
    );
    setBusy(false);
    setConfirmingId(null);
    router.refresh();
  }

  // Group the (already date-sorted) events under a simple month heading.
  const groups: { label: string; items: ClubEvent[] }[] = [];
  for (const e of events) {
    const label = new Date(e.starts_at).toLocaleString(undefined, {
      month: "long",
      year: "numeric",
    });
    const last = groups[groups.length - 1];
    if (last && last.label === label) {
      last.items.push(e);
    } else {
      groups.push({ label, items: [e] });
    }
  }

  function eventCard(e: ClubEvent) {
    const place = e.is_online
      ? "Online"
      : [e.venue_name, [e.city, e.state].filter(Boolean).join(", ")]
          .filter(Boolean)
          .join(" · ");
    const confirming = confirmingId === e.id;
    const cover = e.event_type === "event" ? e.cover_image : null;
    return (
      <div
        key={e.id}
        className="overflow-hidden rounded-2xl border border-ocean-800/60 bg-ocean-900/40"
      >
        {cover && (
          <Link href={`/events/${e.slug}`} className="block">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={cover}
              alt={e.title}
              className="h-40 w-full object-cover"
            />
          </Link>
        )}
        <div className="flex flex-wrap items-start gap-3 p-4 sm:flex-nowrap">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-emerald-300">
              {formatWhen(e.starts_at)}
            </p>
            <Link
              href={`/events/${e.slug}`}
              className="mt-0.5 block font-medium text-white transition-colors hover:text-emerald-300"
            >
              {e.title}
            </Link>
            {place && (
              <p className="mt-1 flex items-center gap-1.5 text-xs text-ocean-400">
                {e.is_online ? (
                  <Globe className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <MapPin className="h-3.5 w-3.5 shrink-0" />
                )}{" "}
                {place}
              </p>
            )}
            {isOfficer && (
              <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-ocean-500">
                {e.show_in_directory !== false ? (
                  <>
                    <Globe className="h-3 w-3" /> On Events tab
                  </>
                ) : (
                  <>
                    <Lock className="h-3 w-3" /> Club only
                  </>
                )}
              </p>
            )}
          </div>

          {onCheckIn && !confirming && checkinAllowed(e.starts_at) && (
            <button
              type="button"
              onClick={() => onCheckIn(e)}
              disabled={checkInBusy}
              className="order-last inline-flex min-h-[44px] w-full shrink-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 sm:order-none sm:min-h-[40px] sm:w-auto px-3 text-sm font-medium text-white transition-colors hover:bg-emerald-500 disabled:opacity-50"
            >
              <QrCode className="h-4 w-4" /> Start check-in
            </button>
          )}

          {isOfficer &&
            (confirming ? (
              <div className="flex shrink-0 items-center gap-2">
                <button
                  onClick={() => remove(e.id)}
                  disabled={busy}
                  className="rounded-lg bg-coral-500/90 px-3 py-1.5 text-xs text-white transition-colors hover:bg-coral-500 disabled:opacity-60"
                >
                  {e.series_id ? "Just this one" : "Delete"}
                </button>
                {e.series_id && (
                  <button
                    onClick={() => removeSeries(e)}
                    disabled={busy}
                    className="rounded-lg bg-coral-500/90 px-3 py-1.5 text-xs text-white transition-colors hover:bg-coral-500 disabled:opacity-60"
                  >
                    This and later
                  </button>
                )}
                <button
                  onClick={() => setConfirmingId(null)}
                  disabled={busy}
                  className="rounded-lg bg-ocean-800 px-3 py-1.5 text-xs text-ocean-200 transition-colors hover:bg-ocean-700 disabled:opacity-60"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  onClick={() => openEdit(e)}
                  title="Edit"
                  className="grid h-8 w-8 place-items-center rounded-lg border border-ocean-700/60 bg-ocean-950/80 text-ocean-200 transition-colors hover:border-ocean-600 hover:text-white"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  onClick={() => setConfirmingId(e.id)}
                  title="Delete"
                  className="grid h-8 w-8 place-items-center rounded-lg border border-ocean-700/60 bg-ocean-950/80 text-ocean-200 transition-colors hover:border-coral-500/50 hover:text-coral-200"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
        </div>
      </div>
    );
  }

  return (
    <div>
      {isOfficer && mode === null && (
        <button
          onClick={openNew}
          className="mb-5 inline-flex items-center gap-1.5 rounded-xl bg-ocean-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-ocean-600"
        >
          <Plus className="h-4 w-4" /> {addLabel}
        </button>
      )}

      {error && (
        <p className="mb-4 rounded-lg border border-coral-500/30 bg-coral-500/10 px-4 py-2 text-sm text-coral-300">
          {error}
        </p>
      )}

      {isOfficer && mode !== null && (
        <div className="mb-6 rounded-2xl border border-ocean-800/60 bg-ocean-900/40 p-4">
          {/* Meeting / Event selector */}
          <div className="mb-3">
            <div className="inline-flex rounded-xl border border-ocean-800/60 bg-ocean-950/60 p-1">
              <button
                type="button"
                onClick={() => setKind("meeting")}
                className={`rounded-xl px-4 py-1.5 text-sm font-medium transition-colors ${
                  kind === "meeting"
                    ? "bg-ocean-600 text-white"
                    : "text-ocean-300 hover:text-white"
                }`}
              >
                Meeting
              </button>
              <button
                type="button"
                onClick={() => setKind("event")}
                className={`rounded-xl px-4 py-1.5 text-sm font-medium transition-colors ${
                  kind === "event"
                    ? "bg-ocean-600 text-white"
                    : "text-ocean-300 hover:text-white"
                }`}
              >
                Event
              </button>
            </div>
            <p className="mt-1.5 text-xs text-ocean-500">
              {kind === "meeting"
                ? "Simple: just the title, time and place."
                : "Full: adds a cover image and shows as a rich card."}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                kind === "meeting"
                  ? "Title (e.g. Monthly Meeting)"
                  : "Title (e.g. Spring Fish Auction)"
              }
              className={inputClass}
            />
            <div>
              <label className="mb-1 block text-xs text-ocean-400">
                Date &amp; time
              </label>
              <input
                type="datetime-local"
                value={startsAt}
                onChange={(e) => setStartsAt(e.target.value)}
                className={inputClass}
              />
            </div>

            {mode === "new" && kind === "meeting" && (
              <div>
                <label className="mb-1 block text-xs text-ocean-400">Repeats</label>
                <select
                  value={repeatCount}
                  onChange={(e) => setRepeatCount(Number(e.target.value))}
                  className={inputClass}
                >
                  <option value={0}>Just once</option>
                  <option value={6}>Every month, next 6 meetings</option>
                  <option value={12}>Every month, next 12 meetings</option>
                </select>
                {repeatCount > 1 && startsAt && (
                  <p className="mt-1 text-xs text-ocean-400">
                    On the {ordinal(Math.ceil(new Date(startsAt).getDate() / 7))}{" "}
                    {new Date(startsAt).toLocaleDateString(undefined, { weekday: "long" })} of each month. Each one can
                    be edited or deleted on its own.
                  </p>
                )}
              </div>
            )}

            <label className="flex items-center gap-2 text-sm text-ocean-200">
              <input
                type="checkbox"
                checked={isOnline}
                onChange={(e) => setIsOnline(e.target.checked)}
                className="h-4 w-4 rounded border-ocean-700 bg-ocean-900 accent-ocean-500"
              />
              This is an online event
            </label>

            {isOnline ? (
              <input
                value={onlineUrl}
                onChange={(e) => setOnlineUrl(e.target.value)}
                placeholder="Event link, like a Zoom or Meet link (optional)"
                className={inputClass}
              />
            ) : (
              <>
                <input
                  value={venue}
                  onChange={(e) => setVenue(e.target.value)}
                  placeholder="Location / venue (e.g. Roseville Library, Room B)"
                  className={inputClass}
                />
                <div className="grid grid-cols-2 gap-3">
                  <input
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="City"
                    className={inputClass}
                  />
                  <input
                    value={stateVal}
                    onChange={(e) => setStateVal(e.target.value)}
                    placeholder="State"
                    className={inputClass}
                  />
                </div>
              </>
            )}

            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              placeholder="Details: agenda, what to bring, parking (optional)"
              className={`${inputClass} resize-none`}
            />
            {kind === "event" && (
              <div>
                <label className="mb-1.5 block text-xs text-ocean-400">
                  Cover image
                </label>
                <EventCoverUpload value={coverImage} onChange={setCoverImage} />
              </div>
            )}
            {!isTest && (
              <label className="flex items-center gap-2 text-sm text-ocean-200">
                <input
                  type="checkbox"
                  checked={listPublic}
                  onChange={(e) => setListPublic(e.target.checked)}
                  className="h-4 w-4 rounded border-ocean-700 bg-ocean-900 accent-ocean-500"
                />
                Also list this on the public Events tab
              </label>
            )}
          </div>
          <div className="mt-4 flex items-center gap-2">
            <button
              onClick={save}
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-xl bg-ocean-700 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-ocean-600 disabled:opacity-60"
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {mode === "new" ? "Add" : "Save changes"}
            </button>
            <button
              onClick={() => setMode(null)}
              disabled={busy}
              className="rounded-xl bg-ocean-800 px-4 py-2 text-sm text-ocean-200 transition-colors hover:bg-ocean-700 disabled:opacity-60"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {events.length === 0 ? (
        <div className="rounded-2xl border border-ocean-800/60 bg-ocean-900/40 px-6 py-10 text-center">
          <CalendarClock className="mx-auto mb-3 h-8 w-8 text-ocean-600" />
          <p className="text-sm text-ocean-400">
            No upcoming events
            {isOfficer ? ". Add your next meeting above." : " yet."}
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {groups.map((group) => (
            <div key={group.label}>
              <h3 className="mb-2 text-xs font-medium uppercase tracking-widest text-ocean-500">
                {group.label}
              </h3>
              <div className="space-y-3">
                {group.items.map((e) => eventCard(e))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
