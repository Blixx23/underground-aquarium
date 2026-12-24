"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Clock, Gavel, Loader2, Trophy } from "lucide-react";
import ReportButton from "@/components/ReportButton";
import { createClient } from "@/lib/supabase/client";
import { LOT_COLS, minNextBid, money, type Lot } from "@/lib/auctions/shared";

/**
 * The live auction. Prices arrive the moment they change (Supabase Realtime on
 * auction_lots), with a check every 15 seconds and on returning to the tab in case the
 * live connection dropped. Countdowns use the server's clock, corrected for this phone's.
 */

type Props = {
  auctionId: string;
  initialLots: Lot[];
  increment: number;
  /** Server time when the page was made, to correct a phone set to the wrong time. */
  serverNow: number;
  startsAt: string;
  biddingOpen: boolean;
  canBid: boolean;
  /** Under 18: looks, but doesn't bid. */
  teen: boolean;
  /** This auction's address, for reports. */
  pageUrl: string;
  signedIn: boolean;
  userId: string | null;
  /** Lots this viewer is winning, with their max. */
  myMax: Record<string, number>;
  /** Lots this viewer has bid on at some point. */
  bidOn: string[];
  speciesNames: Record<string, { name: string; slug: string }>;
};

function useClock(serverNow: number) {
  const [offset] = useState(() => serverNow - Date.now());
  const [now, setNow] = useState(() => Date.now() + offset);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now() + offset), 1000);
    return () => clearInterval(t);
  }, [offset]);
  return now;
}

function left(ms: number) {
  if (ms <= 0) return "Ended";
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${sec}s`;
  return `${sec}s`;
}

export default function AuctionLive(p: Props) {
  const supabase = useMemo(() => createClient(), []);
  const [lots, setLots] = useState<Lot[]>(p.initialLots);
  const [myMax, setMyMax] = useState<Record<string, number>>(p.myMax);
  const [bidOn, setBidOn] = useState<Set<string>>(() => new Set(p.bidOn));
  const [filter, setFilter] = useState<"all" | "mine" | "selling" | "open">("all");
  const now = useClock(p.serverNow);

  const refetch = useCallback(async () => {
    const { data } = await supabase
      .from("auction_lots")
      .select(LOT_COLS)
      .eq("auction_id", p.auctionId)
      .neq("status", "withdrawn")
      .order("lot_number");
    if (data) setLots((data as Lot[]).map((l) => ({ ...l, photos: Array.isArray(l.photos) ? l.photos : [] })));
  }, [supabase, p.auctionId]);

  useEffect(() => {
    // Drafts aren't public, so there's nothing live to follow yet.
    if (!p.biddingOpen) return;
    const channel = supabase
      .channel(`auction:${p.auctionId}:${Math.random().toString(36).slice(2, 8)}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "auction_lots", filter: `auction_id=eq.${p.auctionId}` },
        (payload) => {
          const row = payload.new as Lot | undefined;
          if (!row?.id) return;
          setLots((prev) => {
            const i = prev.findIndex((l) => l.id === row.id);
            const next = { ...row, photos: Array.isArray(row.photos) ? row.photos : [] };
            if (row.status === "withdrawn") return prev.filter((l) => l.id !== row.id);
            if (i < 0) return [...prev, next].sort((a, b) => a.lot_number - b.lot_number);
            const copy = prev.slice();
            copy[i] = next;
            return copy;
          });
        }
      )
      .subscribe();
    const poll = setInterval(() => {
      if (document.visibilityState === "visible") refetch();
    }, 15000);
    const onVisible = () => {
      if (document.visibilityState === "visible") refetch();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(poll);
      document.removeEventListener("visibilitychange", onVisible);
      supabase.removeChannel(channel);
    };
  }, [supabase, p.auctionId, p.biddingOpen, refetch]);

  const notStarted = now < Date.parse(p.startsAt);

  if (lots.length === 0) {
    return (
      <div className="rounded-2xl border border-ocean-800/60 bg-ocean-900/40 p-8 text-center text-ocean-400">
        No lots yet.
      </div>
    );
  }

  const shown = lots.filter((l) =>
    filter === "mine"
      ? bidOn.has(l.id) || l.id in myMax
      : filter === "selling"
        ? l.seller_id === p.userId
        : filter === "open"
          ? l.status === "open" && Date.parse(l.ends_at) > now
          : true
  );
  const chips: { key: typeof filter; label: string; show: boolean }[] = [
    { key: "all", label: `All lots (${lots.length})`, show: true },
    { key: "open", label: "Still open", show: true },
    { key: "mine", label: "My bids", show: !!p.userId },
    { key: "selling", label: "My lots", show: lots.some((l) => l.seller_id === p.userId) },
  ];

  return (
    <div className="space-y-4">
      <div className="flex gap-2 overflow-x-auto pb-1">
        {chips
          .filter((c) => c.show)
          .map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={() => setFilter(c.key)}
              className={`min-h-[36px] shrink-0 rounded-xl border px-3.5 text-sm transition-colors ${
                filter === c.key ? "border-emerald-500/60 bg-emerald-500/10 text-white" : "border-ocean-700/60 text-ocean-300 hover:text-white"
              }`}
            >
              {c.label}
            </button>
          ))}
      </div>
      {shown.length === 0 && (
        <p className="rounded-2xl border border-ocean-800/60 bg-ocean-900/40 p-6 text-center text-ocean-400">Nothing here.</p>
      )}
    <ul className="grid gap-4 sm:grid-cols-2">
      {shown.map((l) => (
        <LotCard
          key={l.id}
          lot={l}
          now={now}
          increment={p.increment}
          open={p.biddingOpen && !notStarted}
          canBid={p.canBid && l.seller_id !== p.userId}
          signedIn={p.signedIn}
          teen={p.teen}
          pageUrl={p.pageUrl}
          isSeller={!!p.userId && l.seller_id === p.userId}
          myMax={myMax[l.id] ?? null}
          outbid={bidOn.has(l.id) && !(l.id in myMax)}
          species={l.species_id ? p.speciesNames[l.species_id] ?? null : null}
          onResult={(lead, max) => {
            setBidOn((s) => new Set(s).add(l.id));
            setMyMax((m) => {
              const copy = { ...m };
              if (lead) copy[l.id] = max;
              else delete copy[l.id];
              return copy;
            });
          }}
          onPrice={(price, endsAt) =>
            setLots((prev) =>
              prev.map((x) =>
                x.id === l.id
                  ? { ...x, current_bid_cents: Math.max(x.current_bid_cents, price), ends_at: endsAt ?? x.ends_at }
                  : x
              )
            )
          }
        />
      ))}
    </ul>
    </div>
  );
}

function LotCard({
  lot,
  now,
  increment,
  open,
  canBid,
  teen,
  pageUrl,
  signedIn,
  isSeller,
  myMax,
  outbid,
  species,
  onResult,
  onPrice,
}: {
  lot: Lot;
  now: number;
  increment: number;
  open: boolean;
  canBid: boolean;
  teen: boolean;
  pageUrl: string;
  signedIn: boolean;
  isSeller: boolean;
  myMax: number | null;
  outbid: boolean;
  species: { name: string; slug: string } | null;
  onResult: (leading: boolean, max: number) => void;
  onPrice: (price: number, endsAt?: string) => void;
}) {
  const min = minNextBid(lot, increment);
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [photo, setPhoto] = useState(0);
  const msLeft = Date.parse(lot.ends_at) - now;
  const closed = lot.status !== "open" || msLeft <= 0;
  const winning = myMax !== null;
  const ending = !closed && msLeft < 2 * 60 * 1000;

  async function bid(e: React.FormEvent) {
    e.preventDefault();
    const dollars = Number(amount.replace(/[$,\s]/g, ""));
    if (!Number.isFinite(dollars) || dollars <= 0) {
      setMsg({ ok: false, text: "Enter your max bid in dollars." });
      return;
    }
    // Catch a slipped finger ($500 instead of $5.00) before it counts.
    const cents = Math.round(dollars * 100);
    const now = lot.bid_count ? lot.current_bid_cents : lot.starting_bid_cents;
    if (cents >= 10000 || cents > Math.max(now, 100) * 5) {
      if (!window.confirm(`Your max bid is ${money(cents)}. If someone bids against you, you could pay up to that much. Place it?`)) return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/auctions/bid", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lotId: lot.id, maxCents: Math.round(dollars * 100) }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "Couldn't place that bid.");
      onPrice(j.price, j.endsAt);
      onResult(!!j.leading, Math.round(dollars * 100));
      setAmount("");
      setMsg(
        j.leading
          ? { ok: true, text: `You're winning at ${money(j.price)}. Your max of ${money(Math.round(dollars * 100))} stays hidden.` }
          : { ok: false, text: `Someone else's max is higher. The price is now ${money(j.price)}.` }
      );
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Couldn't place that bid." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <li
      id={`lot-${lot.id}`}
      className={`scroll-mt-36 overflow-hidden rounded-2xl border bg-ocean-900/40 ${
        winning && !closed ? "border-emerald-500/50" : "border-ocean-800/60"
      }`}
    >
      {lot.photos.length > 0 ? (
        <button
          type="button"
          onClick={() => setPhoto((i) => (i + 1) % lot.photos.length)}
          className="relative block w-full"
          aria-label={lot.photos.length > 1 ? "Next photo" : "Photo"}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={lot.photos.at(photo) ?? lot.photos[0]} alt="" loading="lazy" className="aspect-[4/3] w-full object-cover" />
          {lot.photos.length > 1 && (
            <span className="absolute bottom-2 left-1/2 flex -translate-x-1/2 gap-1.5 rounded-full bg-black/50 px-2 py-1">
              {lot.photos.map((_, i) => (
                <span key={i} className={`h-1.5 w-1.5 rounded-full ${i === photo ? "bg-white" : "bg-white/40"}`} />
              ))}
            </span>
          )}
        </button>
      ) : (
        <div className="flex aspect-[4/3] w-full items-center justify-center bg-ocean-950/60 text-ocean-600">
          <Gavel className="h-10 w-10" />
        </div>
      )}
      <div className="space-y-2 p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs text-ocean-500">Lot {lot.lot_number}</p>
            <h3 className="font-medium leading-snug text-white">{lot.title}</h3>
            {species && (
              <a href={`/species/${species.slug}`} className="text-xs text-emerald-300 hover:underline">
                {species.name}
              </a>
            )}
          </div>
          {lot.quantity > 1 && <span className="shrink-0 rounded-lg bg-ocean-800 px-2 py-0.5 text-xs text-ocean-200">x{lot.quantity}</span>}
        </div>
        {lot.description && <p className="line-clamp-3 whitespace-pre-line text-sm text-ocean-300">{lot.description}</p>}

        <div className="flex items-end justify-between gap-2 border-t border-ocean-800/60 pt-2">
          <div>
            <p className="text-xs text-ocean-400">
              {lot.status === "sold" ? "Sold for" : lot.bid_count ? `${lot.bid_count} ${lot.bid_count === 1 ? "bid" : "bids"}` : "Starting bid"}
            </p>
            <p className="font-serif font-semibold text-2xl text-white">
              {money(lot.bid_count ? lot.current_bid_cents : lot.starting_bid_cents)}
            </p>
          </div>
          <p className={`inline-flex items-center gap-1 text-sm ${ending ? "text-coral-400" : "text-ocean-300"}`}>
            <Clock className="h-4 w-4" />
            {lot.status === "sold" ? "Sold" : lot.status === "unsold" ? "No bids" : left(msLeft)}
          </p>
        </div>

        {winning && !closed && (
          <p className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/10 px-2.5 py-1 text-sm text-emerald-300">
            <Trophy className="h-4 w-4" /> You&apos;re winning (your max {money(myMax!)})
          </p>
        )}
        {outbid && !closed && (
          <p className="rounded-lg bg-coral-500/10 px-2.5 py-1 text-sm text-coral-300">You&apos;ve been outbid. Bid again to win it.</p>
        )}
        {winning && closed && lot.status === "sold" && (
          <p className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/10 px-2.5 py-1 text-sm text-emerald-300">
            <Trophy className="h-4 w-4" /> You won this lot
          </p>
        )}

        {!closed && open && canBid && (
          <form onSubmit={bid} className="flex gap-2">
            <input
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder={`${money(winning ? myMax! + 100 : min)} or more`}
              aria-label="Your max bid in dollars"
              className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-ocean-700/60 bg-ocean-950/60 px-3 text-white placeholder:text-ocean-500 focus:border-emerald-500/60 focus:outline-none"
            />
            <button
              type="submit"
              disabled={busy}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Gavel className="h-4 w-4" />} Bid
            </button>
          </form>
        )}
        {!closed && open && !canBid && (
          <p className="text-sm text-ocean-400">
            {isSeller ? "This is your lot." : teen ? "Bidding is 18 and up." : signedIn ? "Join the club to bid." : "Sign in to bid."}
          </p>
        )}
        {!closed && !open && <p className="text-sm text-ocean-400">Bidding hasn&apos;t opened yet.</p>}
        {signedIn && !isSeller && (
          <ReportButton targetType="auction_lot" targetId={lot.id} targetLabel={`Lot ${lot.lot_number}: ${lot.title}`} targetUrl={`${pageUrl}#lot-${lot.id}`} />
        )}
        {msg && <p className={`text-sm ${msg.ok ? "text-emerald-300" : "text-coral-400"}`}>{msg.text}</p>}
      </div>
    </li>
  );
}
