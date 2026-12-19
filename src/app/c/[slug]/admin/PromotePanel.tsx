"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Check, Copy, Download, Loader2, Printer } from "lucide-react";

/**
 * Club HQ → Promote: ready-to-print posters with a QR code, the Underground Aquarium
 * fish in the middle. Drawn in the browser at letter size (8.5 x 11 at 150 dpi).
 *   Sign-up poster: opens the club page, where people tap Join.
 *   Check-in poster: tape it by the door. Works while an officer has check-in open,
 *   but doesn't count toward Verified (the live screen code does).
 */

const SITE = "https://www.undergroundaquarium.com";
const W = 1275;
const H = 1650;
const NAVY = "#06121f";
const INK = "#0b2033";
const GREEN = "#10b981";

type Kind = "join" | "checkin";

function fontStack(name: "--font-serif" | "--font-body") {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || (name === "--font-body" ? "Helvetica, Arial, sans-serif" : "Georgia, serif");
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Shrinks text until it fits the width, so long club names never run off the page. */
function fitText(ctx: CanvasRenderingContext2D, text: string, font: (px: number) => string, start: number, maxW: number) {
  let px = start;
  ctx.font = font(px);
  while (ctx.measureText(text).width > maxW && px > 28) {
    px -= 2;
    ctx.font = font(px);
  }
  return px;
}

async function drawPoster(kind: Kind, clubName: string, url: string, shortUrl: string): Promise<string> {
  const serif = fontStack("--font-serif");
  const body = fontStack("--font-body");
  try {
    await Promise.all([document.fonts.load(`600 64px ${serif}`), document.fonts.ready]);
  } catch {
    /* fall back to the stack's next font */
  }

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  // Paper.
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);

  // Top band with the club's name.
  const bandH = 330;
  const grad = ctx.createLinearGradient(0, 0, W, bandH);
  grad.addColorStop(0, NAVY);
  grad.addColorStop(1, "#0c3b4a");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, bandH);
  ctx.fillStyle = GREEN;
  ctx.fillRect(0, bandH, W, 10);

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#7dd3c0";
  const name = clubName.toUpperCase();
  const namePx = fitText(ctx, name, (px) => `600 ${px}px ${serif}`, 84, W - 160);
  // Center the two lines in the band, whatever size the name ends up.
  const capK = 22;
  const capN = namePx * 0.66;
  const top = (bandH - (capK + 44 + capN)) / 2;
  ctx.font = `600 30px ${body}`;
  ctx.fillText(kind === "join" ? "AQUARIUM CLUB" : "MEETING CHECK-IN", W / 2, top + capK);
  ctx.fillStyle = "#ffffff";
  ctx.font = `600 ${namePx}px ${serif}`;
  ctx.fillText(name, W / 2, top + capK + 44 + capN);

  // Headline.
  ctx.fillStyle = INK;
  // Every heading on the poster is the same plain serif as the club pages.
  ctx.font = `600 100px ${serif}`;
  ctx.fillText(kind === "join" ? "Join the club" : "Check in here", W / 2, bandH + 150);
  ctx.fillStyle = "#4b6478";
  ctx.font = `400 36px ${body}`;
  ctx.fillText(
    kind === "join" ? "Scan with your phone camera to see our page and sign up" : "Scan with your phone camera when you arrive",
    W / 2,
    bandH + 215
  );

  // QR code, high error correction so the fish in the middle doesn't stop it scanning.
  const qrSize = 680;
  const qrX = (W - qrSize) / 2;
  const qrY = bandH + 295;
  const qrUrl = await QRCode.toDataURL(url, {
    errorCorrectionLevel: "H",
    margin: 0,
    width: qrSize,
    color: { dark: INK, light: "#ffffff" },
  });
  // Soft frame around the code.
  ctx.fillStyle = "#f1f6f9";
  roundRect(ctx, qrX - 40, qrY - 40, qrSize + 80, qrSize + 80, 40);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  roundRect(ctx, qrX - 24, qrY - 24, qrSize + 48, qrSize + 48, 28);
  ctx.fill();
  ctx.drawImage(await loadImage(qrUrl), qrX, qrY, qrSize, qrSize);

  // The fish in the middle: about 22% of the code, on a white rounded square.
  const logo = await loadImage("/icon-512.png");
  const lSize = Math.round(qrSize * 0.22);
  const pad = 16;
  const lX = qrX + (qrSize - lSize) / 2;
  const lY = qrY + (qrSize - lSize) / 2;
  ctx.fillStyle = "#ffffff";
  roundRect(ctx, lX - pad, lY - pad, lSize + pad * 2, lSize + pad * 2, 32);
  ctx.fill();
  ctx.save();
  roundRect(ctx, lX, lY, lSize, lSize, 26);
  ctx.clip();
  ctx.drawImage(logo, lX, lY, lSize, lSize);
  ctx.restore();

  // Address under the code, for anyone whose camera won't scan.
  const belowY = qrY + qrSize + 108;
  ctx.fillStyle = INK;
  fitText(ctx, shortUrl, (px) => `600 ${px}px ${body}`, 40, W - 200);
  ctx.fillText(shortUrl, W / 2, belowY);
  if (kind === "checkin") {
    ctx.fillStyle = "#4b6478";
    ctx.font = `400 30px ${body}`;
    ctx.fillText("Works while check-in is open at the meeting. Members only.", W / 2, belowY + 50);
  }

  // Footer: small fish and the site's name.
  const footY = H - 62;
  ctx.fillStyle = "#e6edf2";
  ctx.fillRect(120, footY - 74, W - 240, 2);
  const fSize = 56;
  ctx.font = `600 32px ${serif}`;
  const label = "UNDERGROUND AQUARIUM";
  const labelW = ctx.measureText(label).width;
  const startX = (W - (fSize + 20 + labelW)) / 2;
  ctx.save();
  roundRect(ctx, startX, footY - fSize + 12, fSize, fSize, 12);
  ctx.clip();
  ctx.drawImage(logo, startX, footY - fSize + 12, fSize, fSize);
  ctx.restore();
  ctx.textAlign = "left";
  ctx.fillStyle = "#4b6478";
  ctx.fillText(label, startX + fSize + 20, footY);

  return canvas.toDataURL("image/png");
}

function Poster({ kind, clubName, clubSlug }: { kind: Kind; clubName: string; clubSlug: string }) {
  const path = kind === "join" ? `/c/${clubSlug}` : `/c/${clubSlug}/checkin`;
  const url = `${SITE}${path}`;
  const shortUrl = `undergroundaquarium.com${path}`;
  const [png, setPng] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let live = true;
    drawPoster(kind, clubName, url, shortUrl)
      .then((d) => live && setPng(d))
      .catch(() => live && setError("Couldn't draw the poster. Refresh and try again."));
    return () => {
      live = false;
    };
  }, [kind, clubName, url, shortUrl]);

  const fileName = `${clubSlug}-${kind === "join" ? "sign-up" : "check-in"}-poster.png`;

  function print() {
    if (!png) return;
    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(
      `<!doctype html><title>${fileName}</title><style>@page{size:letter;margin:0}html,body{margin:0}img{width:100%;height:auto;display:block}</style><img src="${png}" onload="setTimeout(function(){window.print()},200)">`
    );
    w.document.close();
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked; the link is printed on the poster anyway */
    }
  }

  return (
    // The text grows to fill, so both posters line up even when one description is longer.
    <div className="flex h-full flex-col rounded-2xl border border-ocean-800/60 bg-ocean-900/40 p-4">
      <h3 className="font-serif font-semibold text-white">{kind === "join" ? "Sign-up poster" : "Check-in poster"}</h3>
      <p className="mt-0.5 flex-1 text-sm text-ocean-400">
        {kind === "join"
          ? "For your meeting table, the local fish store or a swap. Scans open your club page with the Join button."
          : "Tape it by the door at every meeting. It checks members in to whichever meeting you have open. Only the live code on your screen counts toward Verified."}
      </p>
      <div className="mt-3 overflow-hidden rounded-xl bg-white">
        {png ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={png} alt={`${kind === "join" ? "Sign-up" : "Check-in"} poster for ${clubName}`} className="block w-full" />
        ) : (
          <div className="flex aspect-[1275/1650] items-center justify-center">
            {error ? <p className="px-4 text-center text-sm text-coral-500">{error}</p> : <Loader2 className="h-6 w-6 animate-spin text-ocean-400" />}
          </div>
        )}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <a
          href={png ?? undefined}
          download={fileName}
          aria-disabled={!png}
          className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-sm font-medium text-white hover:bg-emerald-500 ${png ? "" : "pointer-events-none opacity-50"}`}
        >
          <Download className="h-4 w-4" /> Download
        </a>
        <button
          type="button"
          onClick={print}
          disabled={!png}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-ocean-700 px-3 text-sm text-white hover:bg-ocean-600 disabled:opacity-50"
        >
          <Printer className="h-4 w-4" /> Print
        </button>
        <button
          type="button"
          onClick={copy}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-sm text-ocean-300 hover:bg-ocean-800/60 hover:text-white"
        >
          {copied ? <Check className="h-4 w-4 text-emerald-300" /> : <Copy className="h-4 w-4" />} {copied ? "Copied" : "Copy link"}
        </button>
      </div>
    </div>
  );
}

export default function PromotePanel({ clubName, clubSlug }: { clubName: string; clubSlug: string }) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Poster kind="join" clubName={clubName} clubSlug={clubSlug} />
      <Poster kind="checkin" clubName={clubName} clubSlug={clubSlug} />
    </div>
  );
}
