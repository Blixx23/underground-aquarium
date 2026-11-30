import {
  PDFDocument,
  rgb,
  degrees,
  type PDFFont,
  type PDFPage,
  type RGB,
} from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import QRCode from "qrcode";
import { SIGNATURE_FONT_BASE64 } from "./signatureFont";
import {
  CINZEL_600,
  GARAMOND_400,
  GARAMOND_400_ITALIC,
  GARAMOND_600,
  GARAMOND_600_EXT,
  GARAMOND_500_ITALIC,
} from "./certificateFonts";

/**
 * The Society's certificates.
 *
 * Ivory stock, black ink, brass detail, made to be printed and framed.
 * Engraved capitals (Cinzel) for the institution and headings, EB Garamond
 * for everything a person reads. Every line sits on a fixed grid so the
 * three bottom columns (date, seal, signature) share one baseline, and
 * nothing overlaps at any name length.
 *
 * US Letter landscape, all vectors, sharp at any size.
 */

export type CertificateInput = {
  kind: "membership" | "title" | "species" | "course";
  recipientName: string;
  memberNumber: number | null;
  /** The title earned. Title certificates only. */
  title?: string | null;
  /**
   * Species certificates: the scientific name. Course certificates: the
   * badge the course awards.
   */
  detail?: string | null;
  /** Points held when the title was issued, or awarded for the spawn. */
  points?: number | null;
  issuedAt: Date;
  /** Year the member joined, for the membership certificate. */
  memberSince?: number | null;
  code: string;
  verifyUrl: string;
  /** PNG bytes of the founder's signature. Falls back to a typeset name. */
  signaturePng?: Uint8Array | null;
  signerName?: string;
  signerRole?: string;
  /** A mastery exam: gold foil frame, "Certificate of Mastery" and a medal instead of the seal. */
  mastery?: boolean;
  /** Stamped across the page (e.g. "PREVIEW") so an on-screen sample isn't a usable certificate. */
  watermark?: string;
  /**
   * "print": for paid printed and framed copies, printed onto store-bought
   * gold foil border certificate paper. Same words, name, number, date, seal
   * and QR as the free PDF, with no background or frame of its own. Works for
   * every certificate type.
   */
  edition?: "digital" | "print";
};

const W = 792;
const H = 612;

const INK: RGB = rgb(0.09, 0.1, 0.12);
const SOFT: RGB = rgb(0.27, 0.27, 0.29);
const BRASS: RGB = rgb(0.6, 0.43, 0.14);
const BRASS_DEEP: RGB = rgb(0.5, 0.35, 0.1);
const BRASS_LIGHT: RGB = rgb(0.78, 0.63, 0.33);
const IVORY: RGB = rgb(0.985, 0.97, 0.935);
/** Underground Aquarium blue, a touch deeper like fountain-pen ink. */
const PEN: RGB = rgb(0.05, 0.25, 0.42);
/** Gold leaf, for mastery certificates. */
const GOLD: RGB = rgb(0.85, 0.66, 0.2);
const GOLD_DEEP: RGB = rgb(0.58, 0.4, 0.07);
const GOLD_LIGHT: RGB = rgb(0.98, 0.87, 0.5);
const RIBBON: RGB = rgb(0.05, 0.2, 0.36);

function b64(s: string): Uint8Array {
  return Uint8Array.from(Buffer.from(s, "base64"));
}

/** Letters the embedded fonts can't draw are swapped for their plain form (é stays, ł becomes l). */
function printable(font: PDFFont, text: string): string {
  try {
    font.encodeText(text);
    return text;
  } catch {
    return [...text]
      .map((c) => {
        try {
          font.encodeText(c);
          return c;
        } catch {
          const plain = c.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
          try {
            font.encodeText(plain);
            return plain;
          } catch {
            return "";
          }
        }
      })
      .join("");
  }
}

/** Does this font actually have a drawing for the character (not just an empty box)? */
function hasGlyph(font: PDFFont, ch: string): boolean {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const fk = (font as any).embedder?.font;
  const cp = ch.codePointAt(0);
  return fk && cp !== undefined ? Boolean(fk.hasGlyphForCodePoint(cp)) : true;
}

/**
 * The recipient's name, drawn letter by letter from whichever face has the
 * letter: the main face first, then its Latin Extended companion, then the
 * plain letter without its accent.
 */
function drawName(page: PDFPage, name: string, cx: number, y: number, fonts: PDFFont[], size: number, color: RGB) {
  const runs: { ch: string; font: PDFFont }[] = [];
  for (const ch of name) {
    const f = fonts.find((ft) => hasGlyph(ft, ch));
    if (f) {
      runs.push({ ch, font: f });
      continue;
    }
    const plain = ch.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const pf = fonts.find((ft) => plain && hasGlyph(ft, plain));
    if (pf) runs.push({ ch: plain, font: pf });
  }
  const width = runs.reduce((n, r) => n + r.font.widthOfTextAtSize(r.ch, size), 0);
  let x = cx - width / 2;
  for (const r of runs) {
    page.drawText(r.ch, { x, y, size, font: r.font, color });
    x += r.font.widthOfTextAtSize(r.ch, size);
  }
  return width;
}

function nameWidth(name: string, fonts: PDFFont[], size: number) {
  let w = 0;
  for (const ch of name) {
    const f = fonts.find((ft) => hasGlyph(ft, ch)) ?? fonts[0];
    try {
      w += f.widthOfTextAtSize(ch, size);
    } catch {
      /* skipped when drawn */
    }
  }
  return w;
}

function spacedWidth(font: PDFFont, text: string, size: number, spacing: number) {
  const chars = [...text];
  return chars.reduce((n, c) => n + font.widthOfTextAtSize(c, size), 0) + spacing * Math.max(0, chars.length - 1);
}

/** Draw text centred on cx. With spacing, drawn a letter at a time (for engraved caps). */
function text(
  page: PDFPage,
  str: string,
  cx: number,
  y: number,
  font: PDFFont,
  size: number,
  color: RGB,
  spacing = 0
) {
  const s = printable(font, str);
  if (!spacing) {
    page.drawText(s, { x: cx - font.widthOfTextAtSize(s, size) / 2, y, size, font, color });
    return;
  }
  let x = cx - spacedWidth(font, s, size, spacing) / 2;
  for (const c of s) {
    page.drawText(c, { x, y, size, font, color });
    x += font.widthOfTextAtSize(c, size) + spacing;
  }
}

/** Largest size (down to min) at which the line fits the width. */
function fit(font: PDFFont, str: string, max: number, width: number, min: number, spacing = 0) {
  const s = printable(font, str);
  let size = max;
  while (size > min && spacedWidth(font, s, size, spacing * (size / max)) > width) size -= 0.5;
  return size;
}

/** Text set around a circle. Top arc reads left to right; bottom arc reads upright. */
function arcText(
  page: PDFPage,
  text: string,
  cx: number,
  cy: number,
  r: number,
  font: PDFFont,
  size: number,
  color: RGB,
  spacing: number,
  bottom = false
) {
  const chars = [...text];
  const widths = chars.map((c) => font.widthOfTextAtSize(c, size) + spacing);
  const total = widths.reduce((a, b) => a + b, 0) - spacing;
  const span = total / r; // radians the whole string occupies

  let angle = bottom ? -Math.PI / 2 - span / 2 : Math.PI / 2 + span / 2;
  chars.forEach((c, i) => {
    const half = (widths[i] - spacing) / 2 / r;
    const a = bottom ? angle + half : angle - half;
    const rot = bottom ? a + Math.PI / 2 : a - Math.PI / 2;
    // Position the glyph so its centre sits on the arc.
    const gx = cx + r * Math.cos(a) - Math.cos(rot) * (widths[i] - spacing) / 2;
    const gy = cy + r * Math.sin(a) - Math.sin(rot) * (widths[i] - spacing) / 2;
    page.drawText(c, { x: gx, y: gy, size, font, color, rotate: degrees((rot * 180) / Math.PI) });
    angle = bottom ? angle + widths[i] / r : angle - widths[i] / r;
  });
}

/** The Society seal, the same design as on the website, in brass. */
function seal(page: PDFPage, cx: number, cy: number, r: number, fonts: { caps: PDFFont }, bottomText = "SOCIETY · EST. 2026") {
  const k = r / 96; // the web seal is drawn on a 96-radius circle

  page.drawCircle({ x: cx, y: cy, size: 96 * k, borderColor: BRASS_LIGHT, borderWidth: 0.9 });
  page.drawCircle({ x: cx, y: cy, size: 90 * k, borderColor: BRASS, borderWidth: 2.2 * k });
  page.drawCircle({ x: cx, y: cy, size: 60 * k, borderColor: BRASS, borderWidth: 0.9 });

  arcText(page, "UNDERGROUND AQUARIUM", cx, cy, 71 * k, fonts.caps, 11 * k, BRASS, 1.4 * k, false);
  arcText(page, bottomText, cx, cy, 79 * k, fonts.caps, 10.5 * k, BRASS, 1.8 * k, true);

  for (const side of [-1, 1]) {
    diamond(page, cx + side * 75 * k, cy, 6 * k, BRASS);
  }

  // Fish and waves. The fish is the site icon, on its own 24-unit grid,
  // scaled into the seal; borderWidth is in path units.
  const origin = { x: cx - 100 * k, y: cy + 100 * k, scale: k };
  const stroke = { borderColor: BRASS, borderWidth: 2.2 };
  const fishK = k * 2.3;
  const fishOrigin = { x: cx - 12 * fishK, y: cy + 10 * k + 12 * fishK, scale: fishK };
  for (const d of [
    "M6.5 12c.94-3.46 4.94-6 8.5-6 3.56 0 6.06 2.54 7 6-.94 3.47-3.44 6-7 6s-7.56-2.53-8.5-6Z",
    "M18 12v.5",
    "M16 17.93a9.77 9.77 0 0 1 0-11.86",
    "M7 10.67C7 8 5.58 5.97 2.73 5.5c-1 1.5-1 5 .23 6.5-1.24 1.5-1.24 5-.23 6.5C5.58 18.03 7 16 7 13.33",
    "M10.46 7.26C10.2 5.88 9.17 4.24 8 3h5.8a2 2 0 0 1 1.98 1.67l.23 1.4",
    "m16.01 17.93-.23 1.4A2 2 0 0 1 13.8 21H9.5a5.96 5.96 0 0 0 1.49-3.98",
  ]) {
    page.drawSvgPath(d, { ...fishOrigin, borderColor: BRASS, borderWidth: 2 });
  }
  page.drawSvgPath("M 74,130 Q 82,124 90,130 Q 98,136 106,130 Q 114,124 122,130", { ...origin, ...stroke });
  page.drawSvgPath("M 80,140 Q 87,134.5 94,140 Q 101,145.5 108,140", { ...origin, borderColor: BRASS_LIGHT, borderWidth: 1.8 });
}

/**
 * A diamond centred exactly on (cx, cy). Drawn as a path because pdf-lib
 * rotates squares around their corner, which pushes each one off-centre
 * in a different direction.
 */
function diamond(page: PDFPage, cx: number, cy: number, r: number, color: RGB) {
  const Y = (v: number) => -v; // drawSvgPath's y axis points down
  page.drawSvgPath(
    `M ${cx} ${Y(cy + r)} L ${cx + r} ${Y(cy)} L ${cx} ${Y(cy - r)} L ${cx - r} ${Y(cy)} Z`,
    { x: 0, y: 0, color }
  );
}

function frame(page: PDFPage) {
  page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: IVORY });
  page.drawRectangle({ x: 20, y: 20, width: W - 40, height: H - 40, borderColor: BRASS, borderWidth: 2.6 });
  page.drawRectangle({ x: 27, y: 27, width: W - 54, height: H - 54, borderColor: BRASS_LIGHT, borderWidth: 0.8 });
  page.drawRectangle({ x: 33, y: 33, width: W - 66, height: H - 66, borderColor: BRASS_LIGHT, borderWidth: 0.35, borderOpacity: 0.7 });
}

function rule(page: PDFPage, y: number, half: number) {
  // A plain line; Chris asked for no diamonds on the certificates.
  page.drawLine({ start: { x: W / 2 - half, y }, end: { x: W / 2 + half, y }, thickness: 0.8, color: BRASS_LIGHT });
}

/** Gold-leaf frame for mastery: a wide foil band with a light sheen line through it. */
function goldFrame(page: PDFPage) {
  page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: IVORY });
  page.drawRectangle({ x: 16, y: 16, width: W - 32, height: H - 32, borderColor: GOLD_DEEP, borderWidth: 12 });
  page.drawRectangle({ x: 16, y: 16, width: W - 32, height: H - 32, borderColor: GOLD, borderWidth: 8 });
  page.drawRectangle({ x: 16, y: 16, width: W - 32, height: H - 32, borderColor: GOLD_LIGHT, borderWidth: 2 });
  page.drawRectangle({ x: 30, y: 30, width: W - 60, height: H - 60, borderColor: GOLD_DEEP, borderWidth: 1.2 });
  page.drawRectangle({ x: 35, y: 35, width: W - 70, height: H - 70, borderColor: GOLD, borderWidth: 0.5, borderOpacity: 0.8 });
}

/**
 * The mastery medal: a gold sunburst disc on two ribbon tails, with a laurel
 * wreath, the fish and a star. Takes the seal's place on mastery certificates.
 */
function medal(page: PDFPage, cx: number, cy: number, r: number, fonts: { caps: PDFFont }) {
  const Y = (v: number) => -v; // drawSvgPath's y axis points down

  // Ribbon tails, behind the disc.
  for (const side of [-1, 1]) {
    const x0 = cx + side * r * 0.32;
    const x1 = cx + side * r * 0.95;
    const yTop = cy - r * 0.35;
    const yBot = cy - r * 1.32;
    const w = r * 0.42;
    const pts = [
      [x0 - w / 2, yTop],
      [x0 + w / 2, yTop],
      [x1 + w / 2, yBot],
      [x1, yBot + r * 0.16],
      [x1 - w / 2, yBot],
    ];
    const d = pts.map(([x, y], i) => `${i ? "L" : "M"} ${x} ${Y(y)}`).join(" ") + " Z";
    page.drawSvgPath(d, { x: 0, y: 0, color: RIBBON, borderColor: GOLD, borderWidth: 1.2 });
  }

  // Sunburst rays.
  const rays = 36;
  for (let i = 0; i < rays; i++) {
    const a0 = (i / rays) * Math.PI * 2;
    const a1 = ((i + 0.5) / rays) * Math.PI * 2;
    const a2 = ((i + 1) / rays) * Math.PI * 2;
    const p = (a: number, rr: number) => `${cx + rr * Math.cos(a)} ${Y(cy + rr * Math.sin(a))}`;
    page.drawSvgPath(`M ${p(a0, r * 0.95)} L ${p(a1, r * 1.12)} L ${p(a2, r * 0.95)} Z`, { x: 0, y: 0, color: GOLD_DEEP });
  }

  // The disc, layered for a struck-metal look.
  page.drawCircle({ x: cx, y: cy, size: r, color: GOLD_DEEP });
  page.drawCircle({ x: cx, y: cy, size: r * 0.95, color: GOLD });
  page.drawCircle({ x: cx, y: cy, size: r * 0.9, borderColor: GOLD_LIGHT, borderWidth: 1.4 });
  page.drawCircle({ x: cx, y: cy, size: r * 0.66, color: GOLD_LIGHT, borderColor: GOLD_DEEP, borderWidth: 1.6 });
  page.drawCircle({ x: cx, y: cy, size: r * 0.6, color: GOLD });

  arcText(page, "FOUNDATIONS MASTER", cx, cy, r * 0.76, fonts.caps, r * 0.13, GOLD_DEEP, r * 0.02, false);
  arcText(page, "UNDERGROUND AQUARIUM", cx, cy, r * 0.84, fonts.caps, r * 0.105, GOLD_DEEP, r * 0.015, true);

  // Laurel wreath curving up both sides from the bottom, leaves angled outward.
  for (const deg of [206, 222, 238, 254]) {
    for (const side of [-1, 1]) {
      const d = side < 0 ? deg : 540 - deg;
      const a = (d * Math.PI) / 180;
      page.drawEllipse({
        x: cx + r * 0.48 * Math.cos(a),
        y: cy + r * 0.48 * Math.sin(a),
        xScale: r * 0.035,
        yScale: r * 0.08,
        color: GOLD_DEEP,
        rotate: degrees(side < 0 ? d + 28 : d - 28),
      });
    }
  }

  // Fish (the site icon) in the middle.
  const fishK = (r * 0.5) / 24;
  for (const d of [
    "M6.5 12c.94-3.46 4.94-6 8.5-6 3.56 0 6.06 2.54 7 6-.94 3.47-3.44 6-7 6s-7.56-2.53-8.5-6Z",
    "M18 12v.5",
    "M16 17.93a9.77 9.77 0 0 1 0-11.86",
    "M7 10.67C7 8 5.58 5.97 2.73 5.5c-1 1.5-1 5 .23 6.5-1.24 1.5-1.24 5-.23 6.5C5.58 18.03 7 16 7 13.33",
    "M10.46 7.26C10.2 5.88 9.17 4.24 8 3h5.8a2 2 0 0 1 1.98 1.67l.23 1.4",
    "m16.01 17.93-.23 1.4A2 2 0 0 1 13.8 21H9.5a5.96 5.96 0 0 0 1.49-3.98",
  ]) {
    page.drawSvgPath(d, { x: cx - 12 * fishK, y: cy + 12 * fishK - r * 0.04, scale: fishK, borderColor: GOLD_DEEP, borderWidth: 2.2 });
  }

  // Star above the fish.
  const star: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r * 0.11 : r * 0.045;
    star.push(`${i ? "L" : "M"} ${cx + rr * Math.cos(a)} ${Y(cy + r * 0.34 - rr * Math.sin(a))}`);
  }
  page.drawSvgPath(star.join(" ") + " Z", { x: 0, y: 0, color: GOLD_DEEP });
}

/**
 * The print edition goes on store-bought gold foil border certificate paper
 * (US Letter, landscape). The paper brings the border, so we print no
 * background and no frame, and shrink the words a little toward the middle so
 * they sit inside the foil border with room to spare. Change PRINT_SCALE if a
 * different paper's border is wider or narrower.
 */
const PRINT_SCALE = 0.86;

export async function buildCertificatePdf(input: CertificateInput): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const isCourse = input.kind === "course";
  pdf.setTitle(
    input.kind === "membership"
      ? `Certificate of Membership, ${input.recipientName}`
      : input.kind === "species"
        ? `Certified ${input.title} Breeder, ${input.recipientName}`
        : input.kind === "course"
          ? `${input.title} (course), ${input.recipientName}`
          : `${input.title}, ${input.recipientName}`
  );
  pdf.setAuthor(isCourse ? "Underground Aquarium" : "Underground Aquarium Society");
  pdf.setSubject(`Certificate ${input.code}`);
  pdf.setCreator("undergroundaquarium.com");
  pdf.registerFontkit(fontkit);

  const page = pdf.addPage([W, H]);
  const caps = await pdf.embedFont(b64(CINZEL_600), { subset: true });
  const serif = await pdf.embedFont(b64(GARAMOND_400), { subset: true });
  const italic = await pdf.embedFont(b64(GARAMOND_400_ITALIC), { subset: true });
  const bold = await pdf.embedFont(b64(GARAMOND_600), { subset: true });
  const boldExt = await pdf.embedFont(b64(GARAMOND_600_EXT), { subset: true });
  const titleFace = await pdf.embedFont(b64(GARAMOND_500_ITALIC), { subset: true });

  const mastery = isCourse && !!input.mastery;
  if (input.edition === "print") {
    // Nothing: the gold foil paper is the frame.
  } else if (mastery) goldFrame(page);
  else frame(page);
  const C = W / 2;

  // ---- Heading ----
  text(page, isCourse ? "UNDERGROUND AQUARIUM" : "UNDERGROUND AQUARIUM SOCIETY", C, 532, caps, 13, BRASS_DEEP, 4);
  rule(page, 516, 130);

  const heading =
    input.kind === "membership"
      ? "CERTIFICATE OF MEMBERSHIP"
      : input.kind === "species"
        ? "BREEDER CERTIFICATION"
        : input.kind === "course"
          ? mastery
            ? "CERTIFICATE OF MASTERY"
            : "CERTIFICATE OF COMPLETION"
          : "CERTIFICATE OF ACHIEVEMENT";
  const hSize = fit(caps, heading, 31, W - 200, 22, 2);
  text(page, heading, C, 462, caps, hSize, mastery ? GOLD_DEEP : INK, 2 * (hSize / 31));

  // ---- Recipient ----
  text(page, "This is to certify that", C, 424, italic, 17, SOFT);

  const name = input.recipientName.trim() || "Member";
  const nameFonts = [bold, boldExt];
  let nSize = 48;
  while (nSize > 26 && nameWidth(name, nameFonts, nSize) > W - 220) nSize -= 0.5;
  const drawnW = drawName(page, name, C, 372, nameFonts, nSize, INK);
  const nameW = Math.min(drawnW + 80, W - 200);
  page.drawLine({ start: { x: C - nameW / 2, y: 358 }, end: { x: C + nameW / 2, y: 358 }, thickness: 0.7, color: BRASS_LIGHT });

  const memberNo =
    input.memberNumber !== null && input.memberNumber !== undefined
      ? `UAS-${String(input.memberNumber).padStart(4, "0")}`
      : null;

  if (input.kind === "membership") {
    text(page, "is a member in good standing of the", C, 328, serif, 16, SOFT);
    text(page, "UNDERGROUND AQUARIUM SOCIETY", C, 294, caps, 19, BRASS_DEEP, 2);
    const detail = [
      input.memberSince ? `Admitted ${input.memberSince}` : null,
      memberNo ? `Member No. ${memberNo}` : null,
    ].filter(Boolean).join("   ·   ");
    if (detail) text(page, detail, C, 264, serif, 14, SOFT);
  } else if (input.kind === "species") {
    text(page, "has spawned and raised this species under Society peer review and is a", C, 330, serif, 15, SOFT);
    const t = `Certified ${input.title ?? ""} Breeder`;
    const tSize = fit(titleFace, t, 36, W - 220, 22);
    text(page, t, C, 293, titleFace, tSize, BRASS_DEEP);
    if (input.detail) text(page, input.detail, C, 268, italic, 16, SOFT);
    const detail = [
      "Breeder Award Program",
      input.points ? `${input.points} points` : null,
      memberNo ? `Member No. ${memberNo}` : null,
    ].filter(Boolean).join("   ·   ");
    text(page, detail, C, input.detail ? 246 : 262, serif, 13, SOFT);
  } else if (input.kind === "course" && mastery) {
    text(page, "has completed every beginner course and passed the Foundations Mastery exam,", C, 332, serif, 14.5, SOFT);
    text(page, "and is hereby recognized as a", C, 313, serif, 14.5, SOFT);
    const t = input.detail ?? input.title ?? "";
    const tSize = fit(titleFace, t, 40, W - 220, 24);
    text(page, t, C, 277, titleFace, tSize, GOLD_DEEP);
    text(page, "100-question mastery exam   ·   Underground Aquarium Courses", C, 254, serif, 12.5, SOFT);
  } else if (input.kind === "course") {
    text(page, "has successfully completed the course", C, 328, serif, 16, SOFT);
    const title = input.title ?? "";
    const tSize = fit(titleFace, title, 36, W - 220, 22);
    text(page, title, C, 290, titleFace, tSize, BRASS_DEEP);
    const detail = [input.detail, "Underground Aquarium Courses"].filter(Boolean).join("   ·   ");
    text(page, detail, C, 262, serif, 14, SOFT);
  } else {
    text(page, "has been awarded the title of", C, 328, serif, 16, SOFT);
    const title = input.title ?? "";
    const tSize = fit(titleFace, title, 36, W - 240, 22);
    text(page, title, C, 290, titleFace, tSize, BRASS_DEEP);
    const detail = [
      "Breeder Award Program",
      input.points ? `${input.points} points` : null,
      memberNo ? `Member No. ${memberNo}` : null,
    ].filter(Boolean).join("   ·   ");
    text(page, detail, C, 262, serif, 14, SOFT);
  }

  // ---- Bottom row: date | seal | signature, one shared baseline ----
  const LINE_Y = 150;
  const colW = 196;
  const leftC = 96 + colW / 2;
  const rightC = W - 96 - colW / 2;

  if (mastery) medal(page, C, 170, 54, { caps });
  else seal(page, C, 168, 60, { caps }, isCourse ? "COURSES · EST. 2026" : "SOCIETY · EST. 2026");

  const dateStr = input.issuedAt.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  text(page, dateStr, leftC, LINE_Y + 9, italic, 19, INK);
  page.drawLine({ start: { x: leftC - colW / 2, y: LINE_Y }, end: { x: leftC + colW / 2, y: LINE_Y }, thickness: 0.8, color: INK });
  text(page, "DATE OF ISSUE", leftC, LINE_Y - 17, caps, 9, SOFT, 1.5);

  const signer = input.signerName ?? "Christopher M. Lewis";
  const role = input.signerRole ?? (isCourse ? "Founder" : "Founder & Judge");
  if (input.signaturePng) {
    const img = await pdf.embedPng(input.signaturePng);
    const s = Math.min((colW - 16) / img.width, 50 / img.height);
    page.drawImage(img, { x: rightC - (img.width * s) / 2, y: LINE_Y + 3, width: img.width * s, height: img.height * s });
  } else {
    await penSignature(pdf, page, signer, rightC, colW, LINE_Y);
  }
  page.drawLine({ start: { x: rightC - colW / 2, y: LINE_Y }, end: { x: rightC + colW / 2, y: LINE_Y }, thickness: 0.8, color: INK });
  text(page, signer.toUpperCase(), rightC, LINE_Y - 17, caps, 9, SOFT, 1.5);
  text(page, role, rightC, LINE_Y - 31, italic, 12, SOFT);

  // ---- Footer: registry number, where to check it, and a QR code ----
  text(page, "REGISTRY NO.", C, 80, caps, 8, SOFT, 2);
  text(page, input.code, C, 63, bold, 14, INK, 1.2);
  const site = input.verifyUrl.replace(/^https?:\/\//, "").replace(/\/verify\/.*$/, "/verify");
  text(page, `Verify at ${site}`, C, 49, italic, 10.5, SOFT);

  const qrSize = 50;
  const qrX = W - 56 - qrSize;
  const qrY = 50;
  qr(page, input.verifyUrl, qrX, qrY, qrSize);
  text(page, "SCAN TO VERIFY", qrX + qrSize / 2, qrY + qrSize + 6, caps, 6, SOFT, 0.8);

  if (input.watermark) stamp(page, input.watermark, caps, W, H);

  if (input.edition === "print") {
    // Shrink everything toward the centre, clear of the paper's foil border.
    page.scaleContent(PRINT_SCALE, PRINT_SCALE);
    page.translateContent((W / 2) * (1 - PRINT_SCALE), (H / 2) * (1 - PRINT_SCALE));
  }

  return pdf.save();
}

/**
 * The typeset signature: a script hand in pen blue, rising slightly and
 * sitting on the line with a light underline flourish that stays above it.
 */
async function penSignature(pdf: PDFDocument, page: PDFPage, name: string, cx: number, colW: number, lineY: number) {
  const font = await pdf.embedFont(b64(SIGNATURE_FONT_BASE64), { subset: true });
  let size = 32;
  while (size > 18 && font.widthOfTextAtSize(name, size) > colW - 24) size -= 1;
  const w = font.widthOfTextAtSize(name, size);
  const tilt = 3;
  const sx = cx - w / 2;
  const sy = lineY + 8;
  page.drawText(name, { x: sx, y: sy, size, font, color: PEN, rotate: degrees(tilt) });

  const rise = Math.tan((tilt * Math.PI) / 180) * w;
  const x0 = sx + w * 0.18;
  const x1 = sx + w * 0.86;
  const y0 = sy - 1;
  const y1 = sy + 2 + rise * 0.8;
  const dip = sy - 4;
  const t = 1.1;
  const Y = (v: number) => -v;
  const sliver =
    `M ${x0} ${Y(y0)} ` +
    `C ${x0 + w * 0.2} ${Y(dip - t)}, ${x0 + w * 0.46} ${Y(dip + rise * 0.35 - t * 0.6)}, ${x1} ${Y(y1)} ` +
    `C ${x0 + w * 0.46} ${Y(dip + rise * 0.35 + t * 0.2)}, ${x0 + w * 0.2} ${Y(dip + t * 0.4)}, ${x0} ${Y(y0)} Z`;
  page.drawSvgPath(sliver, { x: 0, y: 0, color: PEN, opacity: 0.9 });
}

/** A big, faint diagonal word across the middle of the page. */
function stamp(page: PDFPage, word: string, font: PDFFont, w: number, h: number) {
  const size = 104;
  const tw = spacedWidth(font, word, size, 10);
  for (const [cx, cy] of [[w * 0.5, h * 0.5]]) {
    // Rotated 30 degrees about its own centre.
    const a = (30 * Math.PI) / 180;
    let x = cx - (Math.cos(a) * tw) / 2;
    let y = cy - (Math.sin(a) * tw) / 2;
    for (const c of word) {
      page.drawText(c, { x, y, size, font, color: rgb(0.55, 0.1, 0.1), opacity: 0.14, rotate: degrees(30) });
      const step = font.widthOfTextAtSize(c, size) + 10;
      x += Math.cos(a) * step;
      y += Math.sin(a) * step;
    }
  }
}

export type MasteryRecordInput = {
  recipientName: string;
  code: string;
  verifyUrl: string;
  passedAt: Date;
  /** Exam score in percent, when it's on file. */
  score: number | null;
  courses: { title: string; completedAt: Date | null }[];
};

/**
 * The free Foundations Mastery download: a plain one-page record, not a
 * certificate. It proves the achievement (courses, exam, registry number,
 * QR) while the gold certificate is only sold printed or framed.
 * US Letter portrait.
 */
export async function buildMasteryRecordPdf(input: MasteryRecordInput): Promise<Uint8Array> {
  const PW = 612;
  const PH = 792;
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Foundations Mastery Record, ${input.recipientName}`);
  pdf.setAuthor("Underground Aquarium");
  pdf.setSubject(`Record ${input.code}`);
  pdf.setCreator("undergroundaquarium.com");
  pdf.registerFontkit(fontkit);
  const page = pdf.addPage([PW, PH]);
  const caps = await pdf.embedFont(b64(CINZEL_600), { subset: true });
  const serif = await pdf.embedFont(b64(GARAMOND_400), { subset: true });
  const italic = await pdf.embedFont(b64(GARAMOND_400_ITALIC), { subset: true });
  const bold = await pdf.embedFont(b64(GARAMOND_600), { subset: true });
  const boldExt = await pdf.embedFont(b64(GARAMOND_600_EXT), { subset: true });

  const C = PW / 2;
  const L = 72;
  const R = PW - 72;
  const fmt = (d: Date) => d.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
  const line = (y: number, color: RGB = BRASS_LIGHT, t = 0.7) =>
    page.drawLine({ start: { x: L, y }, end: { x: R, y }, thickness: t, color });

  // Header
  text(page, "UNDERGROUND AQUARIUM", C, 716, caps, 12, BRASS_DEEP, 3.5);
  line(702);
  text(page, "FOUNDATIONS MASTERY RECORD", C, 664, caps, 20, INK, 1.5);
  text(page, "Official record of achievement", C, 642, italic, 13, SOFT);

  // Who and what
  const nameSize = Math.min(30, Math.max(18, 30 * (380 / Math.max(380, nameWidth(input.recipientName, [bold, boldExt], 30)))));
  drawName(page, input.recipientName, C, 594, [bold, boldExt], nameSize, INK);
  text(page, "Foundations Master", C, 568, italic, 16, BRASS_DEEP);
  const exam = input.score != null
    ? `Passed the 100-question Foundations Mastery exam on ${fmt(input.passedAt)} with a score of ${input.score}%.`
    : `Passed the 100-question Foundations Mastery exam on ${fmt(input.passedAt)}.`;
  const examSize = fit(serif, exam, 12, R - L, 9.5);
  text(page, exam, C, 544, serif, examSize, SOFT);

  // Courses
  let y = 500;
  page.drawText("COURSES COMPLETED", { x: L, y, size: 9, font: caps, color: SOFT });
  const dateHead = "COMPLETED";
  page.drawText(dateHead, { x: R - caps.widthOfTextAtSize(dateHead, 9), y, size: 9, font: caps, color: SOFT });
  y -= 9;
  line(y, BRASS, 0.9);
  const rows = input.courses;
  const rowH = rows.length > 14 ? Math.max(15, 300 / rows.length) : 22;
  const rowSize = rowH < 20 ? 10.5 : 12;
  for (const r of rows) {
    y -= rowH;
    const date = r.completedAt ? fmt(r.completedAt) : "";
    const dw = serif.widthOfTextAtSize(date, rowSize);
    let title = printable(serif, r.title);
    while (title.length > 4 && serif.widthOfTextAtSize(title, rowSize) > R - L - dw - 24) title = title.slice(0, -2).trimEnd() + "…";
    page.drawText(title, { x: L, y: y + 6, size: rowSize, font: serif, color: INK });
    if (date) page.drawText(date, { x: R - dw, y: y + 6, size: rowSize, font: serif, color: SOFT });
    page.drawLine({ start: { x: L, y }, end: { x: R, y }, thickness: 0.35, color: BRASS_LIGHT, opacity: 0.8 });
  }
  // The exam itself, set apart in bold.
  y -= rowH;
  const examTitle = "Foundations Mastery exam";
  const examDate = fmt(input.passedAt);
  page.drawText(printable(bold, examTitle), { x: L, y: y + 6, size: rowSize, font: bold, color: INK });
  page.drawText(examDate, { x: R - bold.widthOfTextAtSize(examDate, rowSize), y: y + 6, size: rowSize, font: bold, color: INK });
  line(y, BRASS, 0.9);

  // Footer: registry number, verify link and QR
  const qrSize = 62;
  qr(page, input.verifyUrl, R - qrSize, 92, qrSize);
  text(page, "SCAN TO VERIFY", R - qrSize / 2, 92 + qrSize + 6, caps, 6, SOFT, 0.8);
  page.drawText("REGISTRY NO.", { x: L, y: 140, size: 8, font: caps, color: SOFT });
  page.drawText(input.code, { x: L, y: 120, size: 15, font: bold, color: INK });
  const site = input.verifyUrl.replace(/^https?:\/\//, "");
  page.drawText(printable(italic, `Verify at ${site}`), { x: L, y: 102, size: 10.5, font: italic, color: SOFT });
  line(74, BRASS_LIGHT, 0.5);
  text(page, "Printed and framed certificates are available from your certificate page on undergroundaquarium.com.", C, 58, italic, 9.5, SOFT);

  return pdf.save();
}

/** A QR code drawn as vectors: one path, crisp at any print size. */
function qr(page: PDFPage, text: string, x: number, y: number, size: number) {
  const { modules } = QRCode.create(text, { errorCorrectionLevel: "M" });
  const n = modules.size;
  const cell = size / n;
  let d = "";
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (modules.get(r, c)) d += `M ${c} ${r} h 1 v 1 h -1 Z `;
    }
  }
  // drawSvgPath's y axis points down, which is exactly how QR rows run.
  page.drawSvgPath(d, { x, y: y + size, scale: cell, color: INK });
}

/**
 * Letters in a name that the certificate can't print (the name is drawn in
 * Garamond, with accents falling back to the plain letter). Checked before a
 * certificate is issued, so a name never prints with letters silently missing.
 */
export async function unprintableNameChars(name: string): Promise<string[]> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const fonts = [
    await pdf.embedFont(b64(GARAMOND_600), { subset: true }),
    await pdf.embedFont(b64(GARAMOND_600_EXT), { subset: true }),
  ];
  const bad = new Set<string>();
  for (const ch of name) {
    if (ch === " ") continue;
    if (fonts.some((f) => hasGlyph(f, ch))) continue;
    const plain = ch.normalize("NFD").replace(/[̀-ͯ]/g, "");
    if (plain && fonts.some((f) => hasGlyph(f, plain))) continue;
    bad.add(ch);
  }
  return [...bad];
}
