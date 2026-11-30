import { ImageResponse } from "next/og";
import { OG_W, OG_H, OG_LETTERS, loadCinzel, Backdrop, BrandMark, ogCache } from "@/lib/og/card";
import { shareSummary } from "@/lib/tankBuilder/shareSummary";

export const dynamic = "force-dynamic";

/**
 * The picture on a shared Tank Builder link: the tank size, the fish with
 * their counts, and the compatibility score, so the post itself shows the build.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const s = await shareSummary(code);
  if (!s) return new Response("Not found", { status: 404 });

  const heading = s.gallons ? `${s.gallons} GALLON TANK` : "TANK BUILD";
  const shown = s.fish.slice(0, 6);
  const more = s.fish.length - shown.length;
  const tone = s.score == null ? "#7dd3fc" : s.score >= 75 ? "#34d399" : s.score >= 55 ? "#fbbf24" : "#fb7185";
  const scoreText = s.score != null ? String(s.score) : "";
  const label = (s.label ?? "").toUpperCase();
  const lines = shown.map((f) => `${f.qty} × ${f.name}`);

  const font = await loadCinzel(`${heading}${lines.join("")}${label}${scoreText}/100% STOCKEDTANK BUILDERmore${OG_LETTERS}`);
  const display = font ? "Cinzel" : "sans-serif";

  return new ImageResponse(
    (
      <div
        style={{
          width: OG_W,
          height: OG_H,
          display: "flex",
          position: "relative",
          overflow: "hidden",
          background: "#020b18",
          fontFamily: display,
          color: "white",
        }}
      >
        <Backdrop cx={930} cy={315} />
        <BrandMark />

        <div style={{ position: "absolute", left: 80, top: 120, width: 640, display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 22, letterSpacing: 5, color: "#5eead4" }}>TANK BUILDER</div>
          <div style={{ display: "flex", marginTop: 10, fontSize: 60, lineHeight: 1.05 }}>{heading}</div>
          <div
            style={{
              display: "flex",
              marginTop: 22,
              width: 72,
              height: 3,
              borderRadius: 3,
              background: "linear-gradient(90deg, #2dd4bf 0%, #38bdf8 100%)",
            }}
          />
          <div style={{ display: "flex", flexDirection: "column", marginTop: 22, gap: 8 }}>
            {lines.map((l) => (
              <div key={l} style={{ display: "flex", fontSize: 28, color: "#e0f2fe" }}>
                {l}
              </div>
            ))}
            {more > 0 && (
              <div style={{ display: "flex", fontSize: 24, color: "rgba(194,228,250,0.6)" }}>+{more} more</div>
            )}
            {lines.length === 0 && (
              <div style={{ display: "flex", fontSize: 28, color: "rgba(194,228,250,0.7)" }}>No fish yet</div>
            )}
          </div>
        </div>

        {s.score != null && (
          <div
            style={{
              position: "absolute",
              left: 790,
              top: 165,
              width: 300,
              height: 300,
              borderRadius: 300,
              border: `10px solid ${tone}`,
              background: "rgba(2,11,24,0.75)",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <div style={{ display: "flex", alignItems: "baseline" }}>
              <div style={{ display: "flex", fontSize: 104, lineHeight: 1 }}>{scoreText}</div>
              <div style={{ display: "flex", fontSize: 32, color: "rgba(194,228,250,0.7)", marginLeft: 4 }}>/100</div>
            </div>
            <div style={{ display: "flex", marginTop: 10, fontSize: 22, letterSpacing: 2, color: tone }}>{label}</div>
            {s.stockingPct != null && (
              <div style={{ display: "flex", marginTop: 8, fontSize: 18, letterSpacing: 2, color: "rgba(194,228,250,0.6)" }}>
                {`${s.stockingPct}% STOCKED`}
              </div>
            )}
          </div>
        )}

        <div
          style={{
            position: "absolute",
            left: 80,
            bottom: 60,
            display: "flex",
            fontSize: 17,
            letterSpacing: 4,
            color: "rgba(194,228,250,0.5)",
          }}
        >
          undergroundaquarium.com
        </div>
      </div>
    ),
    {
      width: OG_W,
      height: OG_H,
      fonts: font ? [{ name: "Cinzel", data: font, weight: 700 as const, style: "normal" as const }] : [],
      headers: { "Cache-Control": ogCache },
    }
  );
}
