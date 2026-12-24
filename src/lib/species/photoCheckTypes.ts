/** Shared by the checker (server) and the admin photo queue (browser). */

export type PhotoVerdict = "match" | "unsure" | "mismatch" | "no_animal";
/** Whether the species is what the photo is of. Checks saved before Dec 24, 2026 don't have it. */
export type PhotoSubject = "main" | "shared" | "background";
export type PhotoAdvice = "use" | "look" | "reject";

export type PhotoReview = {
  verdict: PhotoVerdict;
  confidence: "high" | "medium" | "low";
  /** What it called the animal before it was told the species. */
  first_look: string | null;
  /** What it thinks it is, once it compared it with the species page. */
  looks_like: string | null;
  /** What in the photo it went by. */
  why: string;
  /** Similar species it could be mixed up with, and how to tell. */
  lookalikes: string | null;
  subject?: PhotoSubject;
  /** What takes the eye instead, when the species isn't the main subject. */
  main_thing?: string | null;
  quality: "good" | "ok" | "poor";
  quality_notes: string | null;
  /** Watermark, screenshot, stock photo and the like. */
  source_worry: string | null;
  /** A ready reason to send the member if it's turned down. */
  member_reason: string | null;
  advice: PhotoAdvice;
  cents: number;
  checked_at: string;
};

/** The advice is worked out here, not by the AI, so the same findings always give the same answer. */
export function adviceFor(r: Pick<PhotoReview, "verdict" | "confidence" | "quality" | "source_worry" | "subject">): PhotoAdvice {
  if (r.verdict === "no_animal") return "reject";
  if (r.verdict === "mismatch") return r.confidence === "low" ? "look" : "reject";
  // The right fish in the background of a photo of something else isn't a species page photo.
  if (r.subject === "background") return "reject";
  if (r.subject === "shared") return "look";
  if (r.verdict === "unsure" || r.confidence === "low" || r.source_worry || r.quality === "poor") return "look";
  return "use";
}

export function headlineFor(r: PhotoReview, speciesName: string): string {
  if (r.verdict === "no_animal") return "No aquarium animal it can make out";
  if (r.verdict === "mismatch") return `Probably not a ${speciesName}${r.looks_like ? `. Looks like: ${r.looks_like}` : ""}`;
  if (r.subject === "background")
    return `The ${speciesName} isn't the main subject${r.main_thing ? `. This is mostly a photo of: ${r.main_thing}` : ""}`;
  if (r.verdict === "unsure") return `Can't tell for sure if this is a ${speciesName}`;
  if (r.subject === "shared")
    return `Looks like a ${speciesName}, but it shares the photo${r.main_thing ? ` with: ${r.main_thing}` : ""}`;
  if (r.source_worry) return `Looks like a ${speciesName}, but may not be their own photo`;
  if (r.quality === "poor") return `Looks like a ${speciesName}, but the photo is poor`;
  if (r.confidence === "low") return `Might be a ${speciesName}, but it isn't sure`;
  return `Looks like a ${speciesName}`;
}
