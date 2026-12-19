/** Shared by server and browser code: nothing here touches the database. */

const WINDOW_MS = 12 * 60 * 60 * 1000;

/** Check-in opens the day of a meeting, so nobody lands on the wrong month's list. */
export function checkinAllowed(startsAt: string, now = Date.now()): boolean {
  return Math.abs(Date.parse(startsAt) - now) <= WINDOW_MS;
}

/** "Thu, Jan 14, 7:00 PM PST", in the meeting's own time zone. */
export function meetingWhen(iso: string, tz: string | null): string {
  const opts = { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" } as const;
  try {
    return new Date(iso).toLocaleString("en-US", { ...opts, timeZone: tz || "America/Los_Angeles" });
  } catch {
    return new Date(iso).toLocaleString("en-US", { ...opts, timeZone: "America/Los_Angeles" });
  }
}
