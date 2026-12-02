"use client";

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { joinHref, loginHref, trackJoinClick } from "@/lib/analytics/join";
import { track } from "@vercel/analytics";
import {
  Search,
  X,
  Plus,
  Minus,
  AlertTriangle,
  CheckCircle2,
  Info,
  Fish,
  Save,
  Globe,
  ImagePlus,
  Droplets,
  Share2,
  Ruler,
  Sparkles,
  Thermometer,
  Wind,
  Flame,
  RotateCcw,
  ChevronDown,
  ExternalLink,
  Minimize2,
  Maximize2,
  Wrench,
  Gauge,
  Check,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  buildTank,
  galToL,
  gallonsFromInches,
  lToGal,
  scoreLabel,
  suggestTankmates,
  fitOf,
  fitReason,
  type Species,
  type StockItem,
  type Issue,
  type IssueFix,
} from "@/lib/tankBuilder/engine";
import { byPopularity } from "@/lib/tankBuilder/popular";
import { stockPlans } from "@/lib/tankBuilder/plans";
import { thumb } from "@/lib/images/thumb";
import { buildPath, parseBuild, sharePath } from "@/lib/tankBuilder/share";
import { nearestSize } from "@/lib/tankBuilder/sizes";
import { MAX_TANK_PHOTOS } from "@/lib/tanks/showcase";
import { TANK_PHOTO_MAX_MB, uploadTankPhoto } from "@/components/tanks/tankPhotoUpload";
import TankVisual, { speciesColor } from "@/components/tank-builder/TankVisual";
import SuggestSpecies from "@/app/(tools)/species/SuggestSpecies";
import { RangeChart, ScoreDial } from "@/components/tank-builder/Insights";
import WaterTestPanel, { EMPTY_WATER, type WaterInputs } from "@/components/water/WaterTestPanel";
import { tempF } from "@/lib/units";

// Every saved tank is a page worth showing off; most keepers run more than four.
const FREE_TANK_LIMIT = 20;
// Bigger than any home aquarium. Above this the size is ignored and can't be
// saved, so joke sizes ("1e+160 gallons") never reach the database.
const MAX_GALLONS = 10000;
const MAX_PHOTOS = MAX_TANK_PHOTOS;
const DRAFT_KEY = "ua.tankBuilder.draft.v1";
const COMPACT_KEY = "ua.tankBuilder.compact.v1";
const QUICK_SIZES = [5, 10, 20, 29, 40, 55, 75, 125];

type SavedTank = {
  id: string;
  name: string;
  gallons: number | null;
  items: { slug: string; qty: number }[];
  updated_at: string;
  is_public: boolean;
  images: string[];
};

const TANK_COLUMNS = "id,name,gallons,items,updated_at,is_public,images";

function readDraft(): { g?: string; unit?: "gal" | "L"; items?: { slug: string; qty: number }[]; name?: string } | null {
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
// What's on screen right now, for this browser tab only. Tapping a fish and
// coming back puts everything back exactly as it was, even a saved tank being
// edited. Older builds from past visits still go through the "pick up" offer.
const LIVE_KEY = "ua.tankBuilder.live.v1";
type LiveState = { path: string; at: number; g: string; unit: "gal" | "L"; items: { slug: string; qty: number }[]; name: string; tankId: string | null };
function readLive(): LiveState | null {
  try {
    const raw = window.sessionStorage.getItem(LIVE_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as LiveState;
    if (v.path !== window.location.pathname || Date.now() - v.at > 6 * 60 * 60 * 1000) return null;
    return v;
  } catch {
    return null;
  }
}
function writeLive(v: Omit<LiveState, "path" | "at"> | null) {
  try {
    if (v == null) window.sessionStorage.removeItem(LIVE_KEY);
    else window.sessionStorage.setItem(LIVE_KEY, JSON.stringify({ ...v, path: window.location.pathname, at: Date.now() }));
  } catch {}
}

function writeDraft(v: unknown) {
  try {
    if (v == null) window.localStorage.removeItem(DRAFT_KEY);
    else window.localStorage.setItem(DRAFT_KEY, JSON.stringify(v));
  } catch {
    /* private mode or storage full: the build just won't survive a refresh */
  }
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export default function TankBuilder({
  species: speciesProp,
  initialGallons,
  embedded = false,
}: {
  /** Leave out to load the library after the page shows (keeps the page light). */
  species?: Species[];
  /** Size guide pages open the builder already set to their size. */
  initialGallons?: number;
  /** On a guide page the page has its own h1, so the builder's title steps down. */
  embedded?: boolean;
}) {
  const [supabase] = useState(() => createClient());

  // The fish library loads right after the page appears, from a cached file,
  // instead of being written into the page (it was most of the page's weight).
  const [species, setSpecies] = useState<Species[]>(speciesProp ?? []);
  const [speciesReady, setSpeciesReady] = useState(!!speciesProp);
  const [speciesFailed, setSpeciesFailed] = useState(false);
  useEffect(() => {
    if (speciesProp) return;
    let active = true;
    fetch("/api/tank-builder/species")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: { species: Species[] }) => {
        if (!active) return;
        setSpecies(d.species ?? []);
        setSpeciesReady(true);
      })
      .catch(() => active && setSpeciesFailed(true));
    return () => {
      active = false;
    };
  }, [speciesProp]);

  const [gallonsInput, setGallonsInput] = useState(initialGallons ? String(initialGallons) : "");
  const [unit, setUnit] = useState<"gal" | "L">("gal");
  const [stock, setStock] = useState<StockItem[]>([]);
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [showDims, setShowDims] = useState(false);
  const [dims, setDims] = useState({ l: "", w: "", h: "" });
  const [toast, setToast] = useState<string | null>(null);
  // A fish that isn't in the library yet: the request form, prefilled.
  const [requestName, setRequestName] = useState<string | null>(null);
  const searchBox = useRef<HTMLDivElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);

  // Which analysis is showing: fish compatibility or a water test.
  const [view, setView] = useState<"compatibility" | "water">("compatibility");
  // The water test's typed numbers live here so they survive switching tabs.
  const [water, setWater] = useState<WaterInputs>(EMPTY_WATER);
  const [fishless, setFishless] = useState(false);

  // Phones show one panel at a time (build or results) behind a sticky tab
  // bar, so the tools and the score are each one tap away instead of a long
  // scroll. Desktop keeps both columns side by side.
  const [panel, setPanel] = useState<"build" | "results">("build");
  // Compact hides the tank picture and the long explanations; remembered per device.
  const [compact, setCompact] = useState(false);
  const [openIssue, setOpenIssue] = useState<number | null>(null);
  const [showAllIssues, setShowAllIssues] = useState(false);
  const [showAllSuggestions, setShowAllSuggestions] = useState(false);
  const panelTop = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(COMPACT_KEY) === "1") setCompact(true);
    } catch {
      /* storage blocked: start in the full view */
    }
  }, []);

  function toggleCompact() {
    setCompact((c) => {
      const next = !c;
      try {
        window.localStorage.setItem(COMPACT_KEY, next ? "1" : "0");
      } catch {
        /* not remembered, still works for this visit */
      }
      return next;
    });
    setOpenIssue(null);
  }

  // Switch panels and bring the top of the panel into view if we've scrolled past it.
  function showPanel(next: "build" | "results", v?: "compatibility" | "water") {
    setPanel(next);
    if (v) setView(v);
    const el = panelTop.current;
    if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // Saved tanks
  const [authChecked, setAuthChecked] = useState(false);
  const [user, setUser] = useState<{ id: string } | null>(null);
  const [savedTanks, setSavedTanks] = useState<SavedTank[]>([]);
  const [tankListOpen, setTankListOpen] = useState(false);
  const [tankQuery, setTankQuery] = useState("");
  const [tankName, setTankName] = useState("");
  const [currentTankId, setCurrentTankId] = useState<string | null>(null);
  const [isPublic, setIsPublic] = useState(false);
  const [images, setImages] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [photoMsg, setPhotoMsg] = useState<string | null>(null);
  const [saveMsg, setSaveMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [showUpgrade, setShowUpgrade] = useState(false);
  const [busy, setBusy] = useState(false);
  const [savedSnapshot, setSavedSnapshot] = useState<string | null>(null);
  const [restored, setRestored] = useState(false);
  const [pendingDraft, setPendingDraft] = useState<ReturnType<typeof readDraft>>(null);
  const [autoSave, setAutoSave] = useState(false);
  function continueDraft() {
    const d = pendingDraft;
    if (!d) return;
    if (d.g) setGallonsInput(d.g);
    if (d.unit === "L" || d.unit === "gal") setUnit(d.unit);
    if (Array.isArray(d.items)) setStock(toStock(d.items));
    if (d.name) setTankName(d.name);
    setPendingDraft(null);
  }

  const rawSize = parseFloat(gallonsInput);
  const enteredGallons = Number.isFinite(rawSize) && rawSize > 0 ? (unit === "L" ? lToGal(rawSize) : rawSize) : 0;
  const sizeTooBig = enteredGallons > MAX_GALLONS;
  const gallons = sizeTooBig ? 0 : enteredGallons;
  const galShown = round1(gallons);

  const speciesBySlug = useMemo(() => {
    const m = new Map<string, Species>();
    for (const s of species) m.set(s.slug, s);
    return m;
  }, [species]);

  const toStock = useCallback(
    (items: { slug: string; qty: number }[]) =>
      items
        .map((it) => {
          const sp = speciesBySlug.get(it.slug);
          return sp ? { species: sp, qty: Math.max(1, Number(it.qty) || 1) } : null;
        })
        .filter((x): x is StockItem => x !== null),
    [speciesBySlug]
  );

  function flash(text: string) {
    setToast(text);
    window.setTimeout(() => setToast(null), 2200);
  }

  // Only this person's own tanks. Without the user filter the list also
  // pulled in everyone's public tanks, which counted toward the save limit.
  const refreshTanks = useCallback(
    async (uid: string) => {
      const { data, error } = await supabase
        .from("tanks")
        .select(TANK_COLUMNS)
        .eq("user_id", uid)
        .order("updated_at", { ascending: false });
      if (!error) setSavedTanks((data as SavedTank[]) ?? []);
    },
    [supabase]
  );

  // Who's signed in. getUser() alone can come back empty when another part of
  // the page (the navbar) is refreshing the session at the same moment, which
  // showed signed-in people a "Sign in" prompt. So fall back to the stored
  // session, and keep listening for auth changes the way the navbar does.
  const lastUid = useRef<string | null>(null);
  useEffect(() => {
    let active = true;
    const apply = (u: { id: string } | null | undefined) => {
      if (!active) return;
      const id = u?.id ?? null;
      if (id !== lastUid.current) {
        lastUid.current = id;
        setUser(id ? { id } : null);
        if (id) refreshTanks(id);
        else setSavedTanks([]);
      }
      setAuthChecked(true);
    };
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) apply(data.user);
      else supabase.auth.getSession().then(({ data: s }) => apply(s.session?.user ?? null));
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user || _event === "SIGNED_OUT") apply(session?.user ?? null);
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [supabase, refreshTanks]);

  const snapshotOf = useCallback(
    (g: string, u: string, items: { slug: string; qty: number }[], name: string, pub: boolean, imgs: string[]) =>
      JSON.stringify({ g, u, items, name: name.trim(), pub, imgs }),
    []
  );

  const loadTank = useCallback(
    (t: SavedTank) => {
      const g = t.gallons != null ? String(t.gallons) : "";
      const items = Array.isArray(t.items) ? t.items : [];
      setGallonsInput(g);
      setUnit("gal");
      setStock(toStock(items));
      setCurrentTankId(t.id);
      setTankName(t.name);
      setIsPublic(!!t.is_public);
      const imgs = Array.isArray(t.images) ? t.images : [];
      setImages(imgs);
      setSaveMsg(null);
      setPhotoMsg(null);
      setShowUpgrade(false);
      setSavedSnapshot(
        snapshotOf(g, "gal", toStock(items).map((s) => ({ slug: s.species.slug, qty: s.qty })), t.name, !!t.is_public, imgs)
      );
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [toStock, snapshotOf]
  );

  // First load, once we know who's here: a shared link wins, then a saved
  // tank from a profile link, then whatever they were building last time.
  useEffect(() => {
    // Wait for the fish library too: a saved or shared build is a list of fish names.
    if (!authChecked || !speciesReady || restored) return;
    setRestored(true);
    const search = window.location.search;
    const shared = parseBuild(search);
    const tankId = new URLSearchParams(search).get("tank");

    if (shared) {
      if (shared.gallons) setGallonsInput(String(shared.gallons));
      setStock(toStock(shared.items));
      // Tidy the address bar so a refresh keeps their edits instead of
      // reloading the original shared build.
      window.history.replaceState({}, "", window.location.pathname);
      return;
    }
    if (tankId && user) {
      supabase
        .from("tanks")
        .select(TANK_COLUMNS)
        .eq("id", tankId)
        .eq("user_id", user.id)
        .maybeSingle()
        .then(({ data }) => {
          if (data) loadTank(data as SavedTank);
          window.history.replaceState({}, "", window.location.pathname);
        });
      return;
    }
    // Back from a fish page (or any page) in this same tab: put it all back.
    const live = readLive();
    if (live && (live.g || live.items.length > 0 || live.tankId)) {
      const apply = () => {
        setGallonsInput(live.g);
        setUnit(live.unit === "L" ? "L" : "gal");
        setStock(toStock(live.items));
        setTankName(live.name);
      };
      if (live.tankId && user) {
        supabase
          .from("tanks")
          .select(TANK_COLUMNS)
          .eq("id", live.tankId)
          .eq("user_id", user.id)
          .maybeSingle()
          .then(({ data }) => {
            if (data) loadTank(data as SavedTank);
            apply();
            window.scrollTo({ top: 0 });
          });
      } else {
        apply();
      }
      return;
    }
    if (initialGallons) return;
    // Back from "Save this tank, free": load the build they made before signing
    // up and save it to their new account (the effect below does the saving).
    if (new URLSearchParams(search).get("save") === "1") {
      window.history.replaceState({}, "", window.location.pathname);
      const d0 = readDraft();
      if (d0 && Array.isArray(d0.items) && d0.items.length > 0) {
        if (d0.g) setGallonsInput(d0.g);
        if (d0.unit === "L" || d0.unit === "gal") setUnit(d0.unit);
        setStock(toStock(d0.items));
        if (d0.name) setTankName(d0.name);
        if (user) setAutoSave(true);
        return;
      }
    }
    // Last visit's unsaved build is offered, not loaded: opening straight into an
    // old half-finished build (often full of problems) was a poor first sight.
    const d = readDraft();
    if (d && (d.g || (Array.isArray(d.items) && d.items.length > 0))) setPendingDraft(d);
  }, [authChecked, speciesReady, restored, user, supabase, toStock, loadTank, initialGallons]);

  const items = useMemo(() => stock.map((s) => ({ slug: s.species.slug, qty: s.qty })), [stock]);

  // Live ad counts for the "for sale" chips, so people can see which fish are
  // actually listed. Refetched only when the set of fish changes.
  const [adCounts, setAdCounts] = useState<Record<string, number>>({});
  const fishKey = useMemo(() => stock.map((s) => s.species.slug).sort().join(","), [stock]);
  useEffect(() => {
    if (!fishKey) return;
    const t = window.setTimeout(() => {
      fetch(`/api/marketplace/species-ad-counts?slugs=${encodeURIComponent(fishKey)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { counts?: Record<string, number> } | null) => d?.counts && setAdCounts((c) => ({ ...c, ...d.counts })))
        .catch(() => {});
    }, 600);
    return () => window.clearTimeout(t);
  }, [fishKey]);

  // Funnel, once per visit (Vercel Analytics > Events): started a build, then got to 3+ fish.
  // Builds restored from last time don't count; only fish added on this visit.
  const funnel = useRef({ base: -1, started: false, three: false });
  useEffect(() => {
    if (!restored) return;
    const f = funnel.current;
    if (f.base < 0) {
      f.base = stock.length;
      return;
    }
    if (!f.started && stock.length > f.base) {
      f.started = true;
      track("Tank Builder started");
    }
    if (!f.three && f.started && stock.length >= 3) {
      f.three = true;
      track("Tank Builder 3+ fish");
    }
  }, [stock.length, restored]);

  // Signed-out visitors who just reached 3 fish get one friendly "save it free"
  // card. Once per visit; "Not now" or joining closes it for good this visit.
  const [savePrompt, setSavePrompt] = useState(false);
  useEffect(() => {
    if (!authChecked || user || stock.length < 3 || !funnel.current.three) return;
    try {
      if (window.sessionStorage.getItem("ua:tbSavePrompt")) return;
    } catch {
      /* storage blocked */
    }
    const t = window.setTimeout(() => {
      setSavePrompt(true);
      track("Tank Builder save prompt shown");
      try {
        window.sessionStorage.setItem("ua:tbSavePrompt", "1");
      } catch {
        /* storage blocked */
      }
    }, 1200);
    return () => window.clearTimeout(t);
  }, [authChecked, user, stock.length]);
  useEffect(() => {
    if (user) setSavePrompt(false);
  }, [user]);

  useEffect(() => {
    if (!restored) return;
    if (!gallonsInput && items.length === 0 && !currentTankId) writeLive(null);
    else writeLive({ g: gallonsInput, unit, items, name: tankName, tankId: currentTankId });
  }, [restored, gallonsInput, unit, items, tankName, currentTankId]);

  // Keep an unsaved build safe across refreshes and page hops.
  useEffect(() => {
    if (!restored || currentTankId || initialGallons) return;
    // Don't wipe last visit's build while it's still on offer.
    if (!gallonsInput && items.length === 0 && !tankName) {
      if (!pendingDraft) writeDraft(null);
      return;
    }
    setPendingDraft(null);
    writeDraft({ g: gallonsInput, unit, items, name: tankName });
  }, [restored, currentTankId, initialGallons, gallonsInput, unit, items, tankName, pendingDraft]);

  const dirty =
    currentTankId != null && savedSnapshot !== snapshotOf(gallonsInput, unit, items, tankName, isPublic, images);
  // A signed-in member with fish in a build that was never saved also needs the nudge.
  const unsavedNew = !!user && currentTankId == null && items.length > 0;
  const needsSave = !!user && (dirty || unsavedNew);

  // Warn before leaving with edits to a saved tank (new builds are kept as a draft).
  useEffect(() => {
    if (!dirty) return;
    function onLeave(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = "";
    }
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [dirty]);

  // Hide the floating save bar while the save card itself is on screen.
  const saveCard = useRef<HTMLElement>(null);
  const [saveCardVisible, setSaveCardVisible] = useState(false);
  useEffect(() => {
    const el = saveCard.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([entry]) => setSaveCardVisible(entry.isIntersecting), { threshold: 0.3 });
    io.observe(el);
    return () => io.disconnect();
  }, [user, panel]);
  const showSaveBar = needsSave && !saveCardVisible;

  // Close the search list on an outside tap.
  useEffect(() => {
    function onDown(e: MouseEvent | TouchEvent) {
      if (searchBox.current && !searchBox.current.contains(e.target as Node)) setSearchOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
    };
  }, []);

  const popular = useMemo(() => [...species].sort(byPopularity).slice(0, 60), [species]);

  // Once there are fish in the tank, the list under the search shows fish
  // that fit them instead of the same popular picks for everyone.
  // The "what fits" check test-builds the tank with every fish in the library,
  // so it runs once (feeding both lists) and in the background: React lets
  // taps and typing go first and catches the lists up a moment later.
  const lazyGallons = useDeferredValue(gallons);
  const lazyStock = useDeferredValue(stock);
  const tankmates = useMemo(
    () => suggestTankmates(lazyGallons, lazyStock, species, 10),
    [lazyGallons, lazyStock, species]
  );
  const fitting = useMemo(() => {
    if (lazyStock.length === 0) return [];
    if (lazyGallons > 0) return tankmates.map((x) => x.species);
    return popular.filter((s) => fitOf(0, lazyStock, s) === "fits").slice(0, 10);
  }, [lazyGallons, lazyStock, tankmates, popular]);

  // The box shows each letter at once; the result list follows a beat behind.
  const lazyQuery = useDeferredValue(query);
  const matches = useMemo(() => {
    const q = lazyQuery.trim().toLowerCase();
    const chosen = new Set(stock.map((s) => s.species.slug));
    if (!q) return fitting.length > 0 ? fitting : popular.filter((s) => !chosen.has(s.slug)).slice(0, 8);
    const scored: { s: Species; r: number }[] = [];
    for (const s of species) {
      if (chosen.has(s.slug)) continue;
      const name = s.common_name.toLowerCase();
      const sci = (s.scientific_name ?? "").toLowerCase();
      let r = -1;
      if (name === q) r = 0;
      else if (name.startsWith(q)) r = 1;
      else if (name.split(/[\s-]+/).some((w) => w.startsWith(q))) r = 2;
      else if (name.includes(q)) r = 3;
      else if ((s.also_known_as ?? []).some((a) => a.toLowerCase().includes(q))) r = 3;
      else if (sci.includes(q)) r = 4;
      else if ((s.group_name ?? "").toLowerCase().includes(q)) r = 5;
      if (r >= 0) scored.push({ s, r });
    }
    scored.sort((a, b) => a.r - b.r || byPopularity(a.s, b.s));
    return scored.slice(0, 10).map((x) => x.s);
  }, [lazyQuery, species, stock, popular, fitting]);

  // How each search result would fit the fish already chosen.
  const fitBySlug = useMemo(() => {
    const m = new Map<string, "fits" | "watch" | "clash">();
    if (stock.length === 0 || !lazyQuery.trim()) return m;
    for (const sp of matches) {
      const f = fitOf(gallons, stock, sp);
      if (f) m.set(sp.slug, f);
    }
    return m;
  }, [matches, gallons, stock, lazyQuery]);
  // Why a search result is "Watch" or "Clashes", shown under its name.
  const whyBySlug = useMemo(() => {
    const m = new Map<string, string>();
    for (const [slug, f] of fitBySlug) {
      if (f === "fits") continue;
      const sp = matches.find((x) => x.slug === slug);
      const why = sp ? fitReason(gallons, stock, sp) : null;
      if (why) m.set(slug, why);
    }
    return m;
  }, [fitBySlug, matches, gallons, stock]);

  // Ready-made builds for a first visit, checked by the same rules, so one tap shows a real result.
  const starters = useMemo(() => {
    if (!speciesReady || species.length === 0) return [];
    return [10, 29, 55]
      .map((g) => {
        const plan = stockPlans(g, species, 1)[0];
        return plan ? { gallons: g, plan } : null;
      })
      .filter((x): x is { gallons: number; plan: ReturnType<typeof stockPlans>[number] } => x !== null);
  }, [speciesReady, species]);

  const result = useMemo(() => buildTank(gallons, stock), [gallons, stock]);
  const suggestions = useMemo(() => tankmates.slice(0, 6), [tankmates]);

  function addSpecies(s: Species, qty?: number) {
    setStock((prev) =>
      prev.some((p) => p.species.slug === s.slug)
        ? prev
        : [...prev, { species: s, qty: qty ?? Math.max(1, s.min_group_size ?? 1) }]
    );
    setQuery("");
    setActiveIdx(0);
    setSearchOpen(false);
  }
  function setQty(slug: string, qty: number) {
    const n = Math.min(999, Math.max(1, Math.round(qty) || 1));
    setStock((prev) => prev.map((it) => (it.species.slug === slug ? { ...it, qty: n } : it)));
  }
  function remove(slug: string) {
    setStock((prev) => prev.filter((it) => it.species.slug !== slug));
  }
  // The one-tap buttons on a problem ("Make it 6", "Remove Oscar", "Try 55 gallons").
  function applyFix(fix: IssueFix) {
    if (fix.type === "remove") remove(fix.slug);
    else if (fix.type === "qty") setQty(fix.slug, fix.qty);
    else {
      setUnit("gal");
      setGallonsInput(String(fix.gallons));
    }
    flash(`Done: ${fix.label}`);
  }

  function onSearchKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSearchOpen(true);
      setActiveIdx((i) => Math.min(matches.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter") {
      const pick = matches[activeIdx];
      if (pick) {
        e.preventDefault();
        addSpecies(pick);
      }
    } else if (e.key === "Escape") {
      setSearchOpen(false);
      searchInput.current?.blur();
    }
  }

  function switchUnit(next: "gal" | "L") {
    if (next === unit) return;
    const v = parseFloat(gallonsInput);
    if (Number.isFinite(v) && v > 0) setGallonsInput(String(round1(next === "L" ? galToL(v) : lToGal(v))));
    setUnit(next);
  }

  function pickSize(g: number) {
    setUnit("gal");
    setGallonsInput(String(g));
  }

  const dimsGallons = useMemo(() => {
    const l = parseFloat(dims.l);
    const w = parseFloat(dims.w);
    const h = parseFloat(dims.h);
    // Inches for gallons; centimetres when the tank is in litres.
    if (unit === "L") return l > 0 && w > 0 && h > 0 ? lToGal((l * w * h) / 1000) : 0;
    return gallonsFromInches(l, w, h);
  }, [dims, unit]);

  async function shareBuild() {
    track("Tank Builder shared", { fish: stock.length });
    // The picture-card link: Facebook and the rest show the build itself, then it opens the builder.
    const url = `${window.location.origin}${items.length ? sharePath(galShown || null, items) : buildPath(galShown || null, items)}`;
    const title = tankName.trim() || (galShown ? `${galShown} gallon tank build` : "My tank build");
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title, text: "Check out my tank build on Underground Aquarium", url });
        return;
      } catch (e) {
        if ((e as Error)?.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      flash("Link copied. Anyone with it can open this build.");
    } catch {
      flash("Couldn't copy the link.");
    }
  }

  async function handlePhotoSelect(e: React.ChangeEvent<HTMLInputElement>) {
    if (!user) return;
    const files = Array.from(e.target.files ?? []);
    e.target.value = ""; // allow re-selecting the same file later
    if (files.length === 0) return;
    setPhotoMsg(null);
    setUploading(true);
    let count = images.length;
    try {
      for (const file of files) {
        if (count >= MAX_PHOTOS) {
          setPhotoMsg(`Up to ${MAX_PHOTOS} photos per tank.`);
          break;
        }
        // Same checks, HEIC conversion and upload as the tank page's Edit
        // showcase, so both places accept the same photos.
        const result = await uploadTankPhoto(supabase, user.id, file);
        if ("error" in result) {
          setPhotoMsg(result.error);
          continue;
        }
        const url = result.url;
        setImages((prev) => [...prev, url]);
        count++;
      }
      if (currentTankId) setPhotoMsg("Photos added. Save the tank to keep them.");
    } finally {
      setUploading(false);
    }
  }

  function removePhoto(url: string) {
    setImages((prev) => prev.filter((u) => u !== url));
  }

  function ping(source: string) {
    fetch("/api/bubbles/onboarding", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ source }),
    }).catch(() => {});
  }

  // Saves the build they brought with them through sign-up, once.
  useEffect(() => {
    if (!autoSave || !user || stock.length === 0) return;
    setAutoSave(false);
    saveTank().then((id) => {
      if (id) track("Tank Builder saved after sign-up");
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoSave, user, stock.length]);

  async function saveTank(): Promise<string | null> {
    if (!user || busy) return null;
    setSaveMsg(null);
    setShowUpgrade(false);
    if (sizeTooBig) {
      setSaveMsg({ ok: false, text: `Tanks go up to ${MAX_GALLONS.toLocaleString("en-US")} gallons. Fix the size to save.` });
      return null;
    }
    const name = tankName.trim() || (galShown ? `${galShown}-gallon tank` : "My Tank");

    if (!currentTankId && savedTanks.length >= FREE_TANK_LIMIT) {
      setShowUpgrade(true);
      return null;
    }

    setBusy(true);
    let savedId: string | null = currentTankId;
    // Tanks are stored in gallons, whatever unit the builder is showing.
    const g = galShown || null;
    try {
      if (currentTankId) {
        const { error } = await supabase
          .from("tanks")
          .update({ name, gallons: g, items, is_public: isPublic, images, updated_at: new Date().toISOString() })
          .eq("id", currentTankId)
          .eq("user_id", user.id);
        if (error) throw error;
      } else {
        const { data, error } = await supabase
          .from("tanks")
          .insert({ user_id: user.id, name, gallons: g, items, is_public: isPublic, images })
          .select(TANK_COLUMNS)
          .single();
        if (error) throw error;
        savedId = (data as SavedTank).id;
        setCurrentTankId(savedId);
        writeDraft(null);
      }
      setTankName(name);
      setSavedSnapshot(snapshotOf(gallonsInput, unit, items, name, isPublic, images));
      setSaveMsg({ ok: true, text: "All changes saved." });
      flash(currentTankId ? "Tank updated" : "Tank saved");
      if (!currentTankId) track("Tank Builder saved", { fish: stock.length });
      ping("first_tank");
      if (stock.length > 0) ping("first_species");
      if (isPublic) ping("tank_shared");
      await refreshTanks(user.id);
    } catch {
      setSaveMsg({ ok: false, text: "Couldn't save. Please try again." });
      savedId = null;
    } finally {
      setBusy(false);
    }
    return savedId;
  }

  async function deleteTank(t: SavedTank) {
    if (busy || !user) return;
    if (!window.confirm(`Delete "${t.name}"? Its water test history goes with it.`)) return;
    setBusy(true);
    const { error } = await supabase.from("tanks").delete().eq("id", t.id).eq("user_id", user.id);
    if (error) flash("Couldn't delete that tank.");
    else {
      if (t.id === currentTankId) {
        setCurrentTankId(null);
        setSavedSnapshot(null);
      }
      await refreshTanks(user.id);
    }
    setBusy(false);
  }

  function newBuild() {
    if (dirty && !window.confirm("You have unsaved changes. Start a new build anyway?")) return;
    setCurrentTankId(null);
    setSavedSnapshot(null);
    setTankName("");
    setGallonsInput(initialGallons ? String(initialGallons) : "");
    setUnit("gal");
    setStock([]);
    setIsPublic(false);
    setImages([]);
    setSaveMsg(null);
    setPhotoMsg(null);
    setShowUpgrade(false);
    setWater(EMPTY_WATER);
    setFishless(false);
    writeDraft(null);
  }

  const conflicts = result.issues.filter((i) => i.level === "conflict");
  const cautions = result.issues.filter((i) => i.level === "caution");
  const hasStock = stock.length > 0;
  const fishCount = stock.reduce((n, s) => n + s.qty, 0);
  const flagged = useMemo(() => {
    const set = new Set<string>();
    for (const i of result.issues) if (i.level !== "note") for (const s of i.slugs ?? []) set.add(s);
    return set;
  }, [result.issues]);

  const tone: "good" | "warn" | "bad" | "none" = !hasStock
    ? "none"
    : conflicts.length > 0
    ? "bad"
    : cautions.length > 0 || result.score < 75
    ? "warn"
    : "good";
  const verdict = hasStock ? scoreLabel(result.score, conflicts.length) : "Add fish to score it";
  const showResultsBar = hasStock && panel === "build" && !searchOpen && !savePrompt;
  const currentTank = savedTanks.find((t) => t.id === currentTankId) ?? null;
  const shownTanks = tankQuery.trim()
    ? savedTanks.filter((t) => t.name.toLowerCase().includes(tankQuery.trim().toLowerCase()))
    : savedTanks;

  const stockingColor =
    result.stocking.level === "over" ? "bg-red-500" : result.stocking.level === "near" ? "bg-amber-500" : "bg-emerald-500";

  const guide = nearestSize(gallons);
  const guideClose =
    guide && gallons > 0 && Math.abs(guide.gallons - gallons) / guide.gallons <= 0.15 && !(embedded && guide.gallons === initialGallons);

  function issueStyle(level: Issue["level"]) {
    // Neutral cards; only the small icon carries the colour, so a build with
    // several problems doesn't turn the whole column red.
    if (level === "conflict") return { box: "border-white/10 bg-white/[0.03]", icon: "text-red-400", I: AlertTriangle, tag: "Conflict" };
    if (level === "caution") return { box: "border-white/10 bg-white/[0.03]", icon: "text-amber-400", I: AlertTriangle, tag: "Check" };
    return { box: "border-white/10 bg-white/[0.04]", icon: "text-sky-300", I: Info, tag: "Tip" };
  }

  const card = "rounded-2xl border border-white/10 bg-white/[0.03]";
  const label = "text-[11px] font-semibold uppercase tracking-wider text-ocean-400";

  // Built once, shown above the columns on desktop and under the fish list on phones,
  // so on a phone the size and fish tools come first.
  const tankPicture = (
    <div className="relative">
      <TankVisual stock={stock} flagged={flagged} stockingPct={gallons > 0 ? result.stocking.pct : 0} gallons={gallons} />
      <div className="mt-2 flex flex-wrap items-start justify-between gap-2 sm:pointer-events-none sm:absolute sm:inset-x-0 sm:top-0 sm:mt-0 sm:p-4">
        <div className="flex flex-wrap gap-2">
          <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white backdrop-blur sm:bg-black/50">
            {galShown ? `${galShown} gal` : "No size yet"}
            {galShown && unit === "gal" ? ` · ${Math.round(galToL(galShown))} L` : ""}
          </span>
          {hasStock && (
            <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white backdrop-blur sm:bg-black/50">
              {fishCount} {fishCount === 1 ? "animal" : "animals"} · {stock.length} species
            </span>
          )}
          {hasStock && gallons > 0 && (
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold backdrop-blur ${
                result.stocking.level === "over"
                  ? "bg-red-500/80 text-white"
                  : result.stocking.level === "near"
                  ? "bg-amber-400/90 text-ocean-950"
                  : "bg-emerald-500/80 text-ocean-950"
              }`}
            >
              {result.stocking.pct}% stocked
            </span>
          )}
        </div>
        {hasStock && (
          <span
            className={`rounded-full px-3 py-1 text-xs font-bold backdrop-blur ${
              tone === "good" ? "bg-emerald-400 text-ocean-950" : tone === "warn" ? "bg-amber-400 text-ocean-950" : "bg-red-500 text-white"
            }`}
          >
            {result.score}/100 · {verdict}
          </span>
        )}
      </div>
    </div>
  );

  const Root = embedded ? "div" : "main";

  return (
    <Root className="font-sans">
      {/* Header */}
      <div className="mb-4 flex items-end justify-between gap-3 sm:mb-5">
        <div className="min-w-0">
          <p className="hidden text-xs font-semibold uppercase tracking-[0.2em] text-emerald-300/80 sm:block">
            {embedded ? "Try it yourself" : "Free aquarium planner"}
          </p>
          {embedded ? (
            <h2 className="font-display text-2xl text-white sm:mt-1 sm:text-3xl">
              Build your own {initialGallons ? `${initialGallons} gallon ` : ""}tank
            </h2>
          ) : (
            <h1 className="font-display text-2xl text-white sm:mt-1 sm:text-4xl">Tank Builder</h1>
          )}
          <p className="mt-1 hidden max-w-2xl text-[15px] text-ocean-200 sm:block">
            Pick your tank size, add fish, and instantly see if they get along, how full the tank is, and the heater
            and filter you need.
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={toggleCompact}
            aria-pressed={compact}
            title={compact ? "Show all the details again" : "Hide the extra details for a shorter page"}
            className="hidden items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-sm font-medium text-ocean-200 transition-colors hover:bg-white/10 hover:text-white xl:inline-flex"
          >
            {compact ? <Maximize2 className="h-4 w-4" /> : <Minimize2 className="h-4 w-4" />}
            {compact ? "Show more" : "Compact"}
          </button>
          <button
            type="button"
            onClick={shareBuild}
            disabled={!hasStock && !gallons}
            aria-label="Share build"
            title="Copy a link to this build to send to someone"
            className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-sm font-medium text-white transition-colors hover:bg-white/10 disabled:opacity-40 sm:px-3.5"
          >
            <Share2 className="h-4 w-4" /> <span className="hidden sm:inline">Share build</span>
          </button>
          <button
            type="button"
            onClick={newBuild}
            aria-label="New build"
            title="Clear this and start a new build"
            className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-sm font-medium text-ocean-200 transition-colors hover:bg-white/10 hover:text-white sm:px-3.5"
          >
            <RotateCcw className="h-4 w-4" /> <span className="hidden sm:inline">New</span>
          </button>
        </div>
      </div>

      {/* Phone and tablet tab bar: stays under the site menu while scrolling. The ! margins
          beat the tools frame's margin reset so the bar runs edge to edge. */}
      <div ref={panelTop} className="scroll-mt-[65px] xl:hidden" />
      <div className="sticky top-[calc(65px+env(safe-area-inset-top))] z-20 !-mx-4 mb-4 border-b border-white/10 bg-ocean-950/95 px-4 py-2 backdrop-blur-xl sm:!-mx-6 sm:px-6 xl:hidden">
        <div className="flex items-center gap-2">
          <div className="grid flex-1 grid-cols-3 gap-1 rounded-xl border border-white/10 bg-white/5 p-1" role="tablist" aria-label="Tank Builder">
            <button
              type="button"
              role="tab"
              aria-selected={panel === "build"}
              onClick={() => showPanel("build")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-sm font-semibold transition-colors ${
                panel === "build" ? "bg-emerald-500/20 text-emerald-100 ring-1 ring-emerald-400/40" : "text-ocean-200"
              }`}
            >
              <Wrench className="h-4 w-4 shrink-0 text-emerald-300" /> Build
              {hasStock && (
                <span className="rounded-full bg-white/10 px-1.5 text-[11px] font-semibold tabular-nums text-white">{fishCount}</span>
              )}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={panel === "results" && view === "compatibility"}
              onClick={() => showPanel("results", "compatibility")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-sm font-semibold transition-colors ${
                panel === "results" && view === "compatibility" ? "bg-sky-500/20 text-sky-100 ring-1 ring-sky-400/40" : "text-ocean-200"
              }`}
            >
              <Gauge className="h-4 w-4 shrink-0 text-sky-300" /> Results
              {hasStock && (
                <span
                  className={`rounded-full px-1.5 text-[11px] font-bold tabular-nums ${
                    tone === "good" ? "bg-emerald-400 text-ocean-950" : tone === "warn" ? "bg-amber-400 text-ocean-950" : "bg-red-500 text-white"
                  }`}
                >
                  {result.score}
                </span>
              )}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={panel === "results" && view === "water"}
              onClick={() => showPanel("results", "water")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-sm font-semibold transition-colors ${
                panel === "results" && view === "water" ? "bg-cyan-500/20 text-cyan-100 ring-1 ring-cyan-400/40" : "text-ocean-200"
              }`}
            >
              <Droplets className="h-4 w-4 shrink-0 text-cyan-300" /> Water
            </button>
          </div>
          <button
            type="button"
            onClick={toggleCompact}
            aria-pressed={compact}
            aria-label={compact ? "Show more detail" : "Compact view"}
            title={compact ? "Show more detail" : "Compact view"}
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors ${
              compact ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200" : "border-white/10 bg-white/5 text-ocean-300"
            }`}
          >
            {compact ? <Maximize2 className="h-4 w-4" /> : <Minimize2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {pendingDraft && (
        <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm">
          <span className="text-ocean-200">
            Pick up where you left off?{" "}
            <span className="text-ocean-400">
              {[
                pendingDraft.g ? `${pendingDraft.g} ${pendingDraft.unit === "L" ? "L" : "gal"}` : null,
                pendingDraft.items?.length ? `${pendingDraft.items.length} fish` : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </span>
          <span className="ml-auto flex gap-2">
            <button
              type="button"
              onClick={continueDraft}
              className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-ocean-950 hover:bg-emerald-400"
            >
              Continue
            </button>
            <button
              type="button"
              onClick={() => {
                setPendingDraft(null);
                writeDraft(null);
              }}
              className="rounded-lg px-3 py-1.5 text-xs text-ocean-300 hover:bg-white/5 hover:text-white"
            >
              Start fresh
            </button>
          </span>
        </div>
      )}

      {/* Saved-tank picker: one compact row that opens a searchable list, so
          people with lots of tanks aren't scrolling a long sideways strip. */}
      {user && savedTanks.length > 0 && (
        <div className={`mb-5 ${panel !== "build" ? "max-xl:hidden" : ""}`}>
          <button
            type="button"
            onClick={() => setTankListOpen((o) => !o)}
            aria-expanded={tankListOpen}
            className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors ${
              tankListOpen ? "border-sky-400/40 bg-sky-500/10" : "border-white/10 bg-white/5 hover:border-white/25"
            }`}
          >
            {currentTank?.images?.[0] ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={currentTank.images[0]} alt="" className="h-10 w-10 shrink-0 rounded-lg object-cover" />
            ) : (
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/5">
                <Fish className="h-5 w-5 text-ocean-300" />
              </span>
            )}
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block text-[11px] font-semibold uppercase tracking-wide text-ocean-400">
                Your tanks ({savedTanks.length})
              </span>
              <span className="block truncate text-[15px] font-semibold text-white">
                {currentTank ? currentTank.name : "Pick a saved tank"}
              </span>
            </span>
            <ChevronDown className={`h-5 w-5 shrink-0 text-ocean-300 transition-transform ${tankListOpen ? "rotate-180" : ""}`} />
          </button>

          {tankListOpen && (
            <div className="mt-2 overflow-hidden rounded-xl border border-white/10 bg-ocean-950/95">
              {savedTanks.length > 5 && (
                <div className="border-b border-white/10 p-2">
                  <div className="flex items-center gap-2 rounded-lg bg-white/5 px-3">
                    <Search className="h-4 w-4 shrink-0 text-ocean-400" />
                    <input
                      value={tankQuery}
                      onChange={(e) => setTankQuery(e.target.value)}
                      placeholder="Find a tank..."
                      className="h-10 w-full bg-transparent text-base text-white placeholder:text-ocean-500 focus:outline-none"
                    />
                  </div>
                </div>
              )}
              <ul className="max-h-[min(60vh,26rem)] overflow-y-auto overscroll-contain">
                {shownTanks.map((t) => {
                  const active = t.id === currentTankId;
                  return (
                    <li key={t.id} className="flex items-center border-b border-white/5 last:border-0">
                      <button
                        type="button"
                        disabled={!speciesReady}
                        onClick={() => {
                          if (!active) {
                            if (dirty && !window.confirm("You have unsaved changes. Switch tanks anyway?")) return;
                            loadTank(t);
                          }
                          setTankListOpen(false);
                          setTankQuery("");
                        }}
                        className={`flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 text-left transition-colors ${
                          active ? "bg-emerald-500/10" : "hover:bg-white/5"
                        }`}
                      >
                        {t.images?.[0] ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={t.images[0]} alt="" loading="lazy" className="h-11 w-11 shrink-0 rounded-lg object-cover" />
                        ) : (
                          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-white/5">
                            <Fish className="h-5 w-5 text-ocean-400" />
                          </span>
                        )}
                        <span className="min-w-0 flex-1 leading-tight">
                          <span className="flex items-center gap-1.5">
                            <span className="truncate text-[15px] font-semibold text-white">{t.name}</span>
                            {t.is_public && <Globe className="h-3 w-3 shrink-0 text-emerald-300" aria-label="Public" />}
                          </span>
                          <span className="block truncate text-[12px] text-ocean-300">
                            {t.gallons ? `${t.gallons} gal · ` : ""}
                            {t.items?.length ?? 0} species
                          </span>
                        </span>
                        {active && <Check className="h-4 w-4 shrink-0 text-emerald-300" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteTank(t)}
                        aria-label={`Delete ${t.name}`}
                        disabled={busy}
                        className="mr-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ocean-500 transition-colors hover:bg-red-500/10 hover:text-red-300 disabled:opacity-50"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </li>
                  );
                })}
                {shownTanks.length === 0 && (
                  <li className="px-4 py-6 text-center text-sm text-ocean-400">No tanks match that.</li>
                )}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* The tank itself, with the headline numbers on top. Desktop shows it above both columns. */}
      {!compact && <div className="mb-6 hidden xl:block">{tankPicture}</div>}

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] xl:gap-8">
        {/* ---------------- Build column ---------------- */}
        <div className={`min-w-0 space-y-5 ${panel !== "build" ? "max-xl:hidden" : ""}`}>
          {/* Size */}
          <section className={`${card} p-4 sm:p-5`}>
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-white">1. Tank size</h2>
              <div className="flex rounded-lg border border-white/10 bg-white/5 p-0.5 text-xs font-semibold" role="group" aria-label="Units">
                {(["gal", "L"] as const).map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => switchUnit(u)}
                    className={`rounded-md px-2.5 py-1 ${unit === u ? "bg-emerald-500/20 text-emerald-200" : "text-ocean-300 hover:text-white"}`}
                    aria-pressed={unit === u}
                  >
                    {u === "gal" ? "Gallons" : "Litres"}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-40">
                <input
                  type="number"
                  min="0"
                  step="any"
                  inputMode="decimal"
                  value={gallonsInput}
                  onChange={(e) => setGallonsInput(e.target.value)}
                  placeholder={unit === "L" ? "e.g. 110" : "e.g. 29"}
                  aria-label={`Tank size in ${unit === "L" ? "litres" : "gallons"}`}
                  className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 pr-12 text-base text-white placeholder:text-ocean-500 focus:border-emerald-500/50 focus:bg-white/10 focus:outline-none"
                />
                <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm text-ocean-400">
                  {unit === "L" ? "L" : "gal"}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowDims((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 px-3 py-3 text-sm text-ocean-200 hover:bg-white/5 hover:text-white"
                aria-expanded={showDims}
              >
                <Ruler className="h-4 w-4" /> Measure it
              </button>
            </div>
            {sizeTooBig && (
              <p className="mt-2 text-sm text-coral-300">
                That&apos;s bigger than any home aquarium. Enter a size up to {MAX_GALLONS.toLocaleString("en-US")} gallons
                ({Math.round(MAX_GALLONS * 3.785).toLocaleString("en-US")} litres).
              </p>
            )}
            {/* One swipeable row on phones instead of two wrapped rows */}
            <div className="-mx-4 mt-3 flex gap-1.5 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 [&::-webkit-scrollbar]:hidden">
              {QUICK_SIZES.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => pickSize(g)}
                  className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                    unit === "gal" && rawSize === g
                      ? "border-emerald-400/60 bg-emerald-500/15 text-emerald-200"
                      : "border-white/10 text-ocean-300 hover:border-white/25 hover:text-white"
                  }`}
                >
                  {g} gal
                </button>
              ))}
            </div>
            {showDims && (
              <div className="mt-4 rounded-xl border border-white/10 bg-ocean-950/50 p-3">
                <p className="mb-2 text-xs text-ocean-300">
                  Inside length × width × water height, in {unit === "L" ? "centimetres" : "inches"}.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {(["l", "w", "h"] as const).map((k, i) => (
                    <span key={k} className="flex items-center gap-2">
                      {i > 0 && <span className="text-ocean-500">×</span>}
                      <input
                        type="number"
                        min="0"
                        step="any"
                        inputMode="decimal"
                        value={dims[k]}
                        onChange={(e) => setDims((d) => ({ ...d, [k]: e.target.value }))}
                        placeholder={k === "l" ? "L" : k === "w" ? "W" : "H"}
                        aria-label={k === "l" ? "Length" : k === "w" ? "Width" : "Height"}
                        className="w-20 rounded-lg border border-white/10 bg-white/5 px-2.5 py-2 text-base text-white placeholder:text-ocean-500 focus:border-emerald-500/50 focus:outline-none sm:text-sm"
                      />
                    </span>
                  ))}
                  {dimsGallons > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setGallonsInput(String(round1(unit === "L" ? galToL(dimsGallons) : dimsGallons)));
                        setShowDims(false);
                      }}
                      className="rounded-lg bg-emerald-500 px-3 py-2 text-sm font-semibold text-ocean-950 hover:bg-emerald-400"
                    >
                      Use {unit === "L" ? `${Math.round(galToL(dimsGallons))} L` : `${round1(dimsGallons)} gal`}
                    </button>
                  )}
                </div>
              </div>
            )}
            {guideClose && guide && (
              <Link
                href={`/tank-builder/${guide.slug}`}
                className="mt-3 block text-xs font-medium text-emerald-300 hover:text-emerald-200"
              >
                {guide.gallons} gallon tank guide: stocking ideas, heater and filter sizes →
              </Link>
            )}
          </section>

          {/* Fish */}
          <section className={`${card} p-4 sm:p-5`}>
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-white">2. Add fish</h2>
              {hasStock && (
                <button
                  type="button"
                  onClick={() => showPanel("results", "compatibility")}
                  className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-200 xl:hidden"
                >
                  See results · {result.score}/100
                </button>
              )}
            </div>
            <div className="relative" ref={searchBox}>
              <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-ocean-400" />
              <input
                ref={searchInput}
                type="text"
                role="combobox"
                aria-expanded={searchOpen && matches.length > 0}
                aria-controls="tb-search-list"
                aria-autocomplete="list"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIdx(0);
                  setSearchOpen(true);
                }}
                onFocus={() => setSearchOpen(true)}
                onKeyDown={onSearchKey}
                disabled={!speciesReady}
                placeholder={
                  speciesFailed
                    ? "Couldn't load the fish list. Refresh to try again."
                    : speciesReady
                      ? "Search fish, shrimp, snails…"
                      : "Loading fish…"
                }
                className="w-full rounded-xl border border-white/10 bg-white/5 py-3 pl-12 pr-11 text-base text-white placeholder:text-ocean-500 focus:border-emerald-500/50 focus:bg-white/10 focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    searchInput.current?.focus();
                  }}
                  aria-label="Clear search"
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-ocean-400 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
              {searchOpen && (
                <div
                  id="tb-search-list"
                  role="listbox"
                  className="absolute z-30 mt-2 max-h-[22rem] w-full overflow-y-auto rounded-xl border border-ocean-700/70 bg-[#06182b] shadow-2xl shadow-black/70"
                >
                  {!query.trim() && matches.length > 0 && (
                    <p className="px-4 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wider text-ocean-500">
                      {fitting.length > 0 ? "Fits your tank" : "Popular picks"}
                    </p>
                  )}
                  {matches.length === 0 ? (
                    <div className="px-4 py-4">
                      <p className="text-sm text-ocean-200">
                        “{query.trim()}” isn&apos;t in our library yet.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setRequestName(query.trim());
                          setSearchOpen(false);
                        }}
                        className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-sm font-semibold text-ocean-950 hover:bg-emerald-400"
                      >
                        <Plus className="h-4 w-4" /> Request it and earn bubbles
                      </button>
                    </div>
                  ) : (
                    matches.map((sp, i) => {
                      const tooSmall = gallons > 0 && sp.min_tank_gal != null && sp.min_tank_gal > gallons;
                      return (
                        <button
                          type="button"
                          role="option"
                          aria-selected={i === activeIdx}
                          key={sp.slug}
                          onMouseEnter={() => setActiveIdx(i)}
                          onClick={() => addSpecies(sp)}
                          className={`flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors ${
                            i === activeIdx ? "bg-white/[0.07]" : ""
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-3">
                            <FishThumb sp={sp} />
                            <span className="min-w-0">
                              <span className="block truncate text-[15px] text-white">{sp.common_name}</span>
                              <span className={`block truncate text-xs ${whyBySlug.get(sp.slug) ? "text-amber-300/90" : "text-ocean-400"}`}>
                                {whyBySlug.get(sp.slug) ??
                                  [sp.group_name, sp.max_size_in ? `${sp.max_size_in}"` : null, sp.min_tank_gal ? `${sp.min_tank_gal}+ gal` : null]
                                    .filter(Boolean)
                                    .join(" · ")}
                              </span>
                            </span>
                          </span>
                          {tooSmall ? (
                            <span className="shrink-0 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] text-amber-300">
                              Needs {sp.min_tank_gal}+ gal
                            </span>
                          ) : fitBySlug.get(sp.slug) ? (
                            <span
                              className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] ${
                                fitBySlug.get(sp.slug) === "fits"
                                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                                  : fitBySlug.get(sp.slug) === "watch"
                                  ? "border-amber-500/30 bg-amber-500/10 text-amber-300"
                                  : "border-coral-500/40 bg-coral-500/10 text-coral-300"
                              }`}
                            >
                              {fitBySlug.get(sp.slug) === "fits" ? "Fits" : fitBySlug.get(sp.slug) === "watch" ? "Watch" : "Clashes"}
                            </span>
                          ) : (
                            <Plus className="h-4 w-4 shrink-0 text-ocean-400" />
                          )}
                        </button>
                      );
                    })
                  )}
                  {matches.length > 0 && query.trim().length >= 3 && (
                    <button
                      type="button"
                      onClick={() => {
                        setRequestName(query.trim());
                        setSearchOpen(false);
                      }}
                      className="flex w-full items-center gap-2 border-t border-white/10 px-4 py-3 text-left text-sm text-emerald-300 hover:bg-white/[0.05]"
                    >
                      <Plus className="h-4 w-4" /> Not the one? Request “{query.trim()}”
                    </button>
                  )}
                </div>
              )}
            </div>

            {hasStock ? (
              <>
              <ul className="mt-4 space-y-2">
                {stock.map(({ species: sp, qty }, i) => {
                  const hot = flagged.has(sp.slug);
                  const short = sp.min_group_size != null && sp.min_group_size > 1 && qty < sp.min_group_size;
                  return (
                    <li
                      key={sp.slug}
                      className={`flex items-center gap-3 rounded-xl border px-3 sm:px-4 ${compact ? "py-1.5" : "py-2.5"} ${
                        "border-white/10 bg-white/[0.03]"
                      }`}
                    >
                      {sp.photo ? (
                        <FishThumb sp={sp} ring={speciesColor(sp, i)} />
                      ) : (
                        <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: speciesColor(sp, i) }} />
                      )}
                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/species/${sp.slug}`}
                          className="group inline-flex max-w-full items-center gap-1 text-[15px] font-medium text-white hover:underline"
                        >
                          <span className="truncate">{sp.common_name}</span>
                          {hot && <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" aria-label="Has a problem in this build" />}
                          <ExternalLink className="h-3 w-3 shrink-0 text-ocean-500 opacity-0 group-hover:opacity-100" />
                        </Link>
                        {compact ? (
                          short && <p className="truncate text-xs text-amber-300">keep {sp.min_group_size}+</p>
                        ) : (
                          <p className="truncate text-xs text-ocean-400">
                            {[
                              sp.max_size_in != null ? `${sp.max_size_in}" adult` : null,
                              sp.min_tank_gal != null ? `${sp.min_tank_gal}+ gal` : null,
                              short ? `keep ${sp.min_group_size}+` : null,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setQty(sp.slug, qty - 1)}
                          aria-label={`Fewer ${sp.common_name}`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-ocean-200 hover:text-white"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <input
                          type="number"
                          min={1}
                          max={999}
                          inputMode="numeric"
                          value={qty}
                          onChange={(e) => setQty(sp.slug, parseInt(e.target.value, 10))}
                          aria-label={`How many ${sp.common_name}`}
                          className={`h-8 w-11 rounded-lg border bg-transparent text-center text-base text-white focus:border-emerald-500/50 focus:outline-none sm:text-sm ${
                            short ? "border-amber-500/50" : "border-white/10"
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => setQty(sp.slug, qty + 1)}
                          aria-label={`More ${sp.common_name}`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-ocean-200 hover:text-white"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => remove(sp.slug)}
                          aria-label={`Remove ${sp.common_name}`}
                          className="ml-0.5 flex h-8 w-8 items-center justify-center rounded-lg text-ocean-400 hover:bg-white/10 hover:text-white"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
              {/* From planning to buying: each fish's page lists ads near the visitor. */}
              <div className="mt-3 px-1">
                <p className="text-xs font-medium text-ocean-400">Find these fish for sale (nearest first on each fish's page)</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {stock.map(({ species: sp }) => (
                    <Link
                      key={sp.slug}
                      href={`/species/${sp.slug}#for-sale`}
                      onClick={() => track("Tank Builder for sale clicked")}
                      className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-ocean-100 hover:border-emerald-500/40 hover:text-white"
                    >
                      {sp.common_name}
                      {adCounts[sp.slug] ? (
                        <span className="ml-1 rounded-full bg-emerald-500/15 px-1.5 text-[11px] font-semibold text-emerald-300">
                          {adCounts[sp.slug]} for sale
                        </span>
                      ) : null}
                    </Link>
                  ))}
                </div>
              </div>
              </>
            ) : (
              <div className="mt-4 rounded-xl border border-dashed border-white/15 p-5">
                <div className="text-center">
                  <Fish className="mx-auto mb-2 h-7 w-7 text-ocean-600" />
                  <p className="font-medium text-white">Start with the fish you want most</p>
                  <p className="mt-1 text-sm text-ocean-400">
                    Search above, or try a ready-made build and change it from there.
                  </p>
                </div>
                {starters.length > 0 && (
                  <div className="mt-4 grid gap-2 sm:grid-cols-3">
                    {starters.map(({ gallons: g, plan }) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => {
                          setUnit("gal");
                          setGallonsInput(String(g));
                          setStock(plan.items);
                          track("Tank Builder starter", { gallons: g });
                        }}
                        className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] p-3 text-left transition-colors hover:border-emerald-400/50 hover:bg-emerald-500/10"
                      >
                        <span className="block text-sm font-semibold text-emerald-200">{g} gallon</span>
                        <span className="mt-0.5 block text-xs leading-snug text-ocean-300">
                          {plan.items.map((it) => it.species.common_name).slice(0, 3).join(", ")}
                          {plan.items.length > 3 ? ` +${plan.items.length - 3}` : ""}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

          </section>

          {/* Tank picture on phones and tablets, after the tools */}
          {!compact && <div className="xl:hidden">{tankPicture}</div>}

          {/* Suggestions */}
          {suggestions.length > 0 && (
            <section className={`${card} p-4 sm:p-5`}>
              <div className="mb-2 flex items-center justify-between gap-3">
                <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-white">
                  <Sparkles className="h-4 w-4 text-emerald-300" /> Tankmates that fit
                </p>
                {compact && suggestions.length > 2 && (
                  <button
                    type="button"
                    onClick={() => setShowAllSuggestions((v) => !v)}
                    className="text-xs font-medium text-emerald-300 hover:text-emerald-200"
                  >
                    {showAllSuggestions ? "Show fewer" : `Show all ${suggestions.length}`}
                  </button>
                )}
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {(compact && !showAllSuggestions ? suggestions.slice(0, 2) : suggestions).map((s) => (
                  <button
                    type="button"
                    key={s.species.slug}
                    onClick={() => addSpecies(s.species, s.qty)}
                    className="group flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-left transition-colors hover:border-emerald-500/40 hover:bg-emerald-500/[0.06]"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-white">
                        {s.qty > 1 ? `${s.qty} × ` : ""}
                        {s.species.common_name}
                      </span>
                      {!compact && <span className="block truncate text-xs text-ocean-400">{s.why}</span>}
                    </span>
                    <Plus className="h-4 w-4 shrink-0 text-ocean-400 group-hover:text-emerald-300" />
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Save */}
          {user ? (
            <section
              ref={saveCard}
              id="save-tank"
              className={`${card} scroll-mt-24 p-4 transition-colors sm:p-5 ${
                ""
              }`}
            >
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2 className="text-base font-semibold text-white">3. {currentTankId ? "Your saved tank" : "Save your build"}</h2>
                {needsSave ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/15 px-2.5 py-1 text-xs font-semibold text-amber-300">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-amber-400" />
                    {dirty ? "Unsaved changes" : "Not saved yet"}
                  </span>
                ) : (
                  currentTankId && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Saved
                    </span>
                  )
                )}
              </div>
              {needsSave && !dirty && (
                <p className="mb-3 text-sm text-ocean-300">Name it and tap Save tank to keep it.</p>
              )}
              <div className="flex flex-col gap-3 sm:flex-row sm:items-stretch">
                <input
                  type="text"
                  value={tankName}
                  onChange={(e) => setTankName(e.target.value)}
                  maxLength={80}
                  placeholder="Name this tank (e.g. Living room 29)"
                  className="flex-1 rounded-lg border border-white/10 bg-white/5 px-3 py-2.5 text-base text-white placeholder:text-ocean-500 focus:border-emerald-500/50 focus:outline-none sm:text-sm"
                />
                <button
                  type="button"
                  onClick={() => saveTank()}
                  disabled={busy || (currentTankId != null && !dirty)}
                  className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors disabled:opacity-50 ${
                    currentTankId && !dirty
                      ? "border border-white/10 bg-white/5 text-ocean-200 hover:bg-white/10"
                      : "bg-emerald-500 text-ocean-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400"
                  }`}
                >
                  <Save className="h-4 w-4" />
                  {busy ? "Saving…" : currentTankId ? (dirty ? "Save changes" : "Saved") : "Save tank"}
                </button>
              </div>

              <label className="mt-3 flex cursor-pointer select-none items-center gap-2">
                <input
                  type="checkbox"
                  checked={isPublic}
                  onChange={(e) => setIsPublic(e.target.checked)}
                  className="h-4 w-4 rounded accent-emerald-500"
                />
                <span className="flex items-center gap-1.5 text-sm text-ocean-200">
                  <Globe className="h-3.5 w-3.5" /> Show this tank on my profile and in the feed
                </span>
              </label>
              {isPublic && currentTankId && !dirty && (
                <Link
                  href={`/tanks/${currentTankId}`}
                  className="mt-2 inline-block text-xs text-emerald-400 hover:text-emerald-300"
                >
                  View public page →
                </Link>
              )}

              <div className="mt-4">
                <p className={`${label} mb-2`}>Photos</p>
                <div className="flex flex-wrap gap-2">
                  {images.map((url) => (
                    <div key={url} className="relative h-20 w-20 overflow-hidden rounded-lg border border-white/10">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={url} alt="Tank photo" className="h-full w-full object-cover" />
                      <button
                        type="button"
                        onClick={() => removePhoto(url)}
                        aria-label="Remove photo"
                        className="absolute right-1 top-1 rounded-full bg-black/60 p-0.5 text-white hover:bg-black/80"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                  {images.length < MAX_PHOTOS && (
                    <label className="flex h-20 w-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-white/20 text-[11px] text-ocean-400 hover:border-white/40">
                      <input type="file" accept="image/*,image/heic,image/heif,.heic,.heif,.HEIC,.HEIF" multiple className="hidden" onChange={handlePhotoSelect} disabled={uploading} />
                      {uploading ? (
                        <span>Uploading…</span>
                      ) : (
                        <>
                          <ImagePlus className="h-5 w-5" />
                          <span>Add</span>
                        </>
                      )}
                    </label>
                  )}
                </div>
                {photoMsg && <p className="mt-2 text-xs text-ocean-300">{photoMsg}</p>}
                <p className="mt-2 text-xs text-ocean-500">
                  Up to {MAX_PHOTOS} photos, each up to {TANK_PHOTO_MAX_MB} MB. iPhone photos are converted and big photos are resized automatically. They show publicly once the tank is public.
                </p>
              </div>

              {saveMsg && !(saveMsg.ok && needsSave) && <p className={`mt-3 text-sm ${saveMsg.ok ? "text-emerald-400" : "text-red-300"}`}>{saveMsg.text}</p>}
              {showUpgrade && (
                <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2.5">
                  <p className="text-sm font-medium text-amber-300">You&apos;ve saved {FREE_TANK_LIMIT} tanks</p>
                  <p className="mt-0.5 text-xs text-ocean-300">
                    That&apos;s the limit for now. Update or delete one of your tanks above to make room for a new build.
                  </p>
                </div>
              )}
            </section>
          ) : (
            <section className={`${card} flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5`}>
              {/* Once there's a real build, say so: this is the moment people want to keep it. */}
              <p className="text-sm text-ocean-200">
                {fishCount >= 3 ? (
                  <>
                    <span className="font-semibold text-white">Nice build. Keep it?</span> Save it free, add photos, show it on
                    your profile and track water tests. Right now it only lives on this device.
                  </>
                ) : (
                  <>
                    Your build is kept on this device. Sign in to save it, add photos, share it on your profile and track
                    water tests.
                  </>
                )}
              </p>
              {/* Most people here are new, so the main button creates an account; members sign in beside it. */}
              <div className="flex items-center gap-3">
                <Link
                  href={joinHref("tank-builder", "/tank-builder?save=1")}
                  onClick={() => trackJoinClick("tank-builder")}
                  className="rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-ocean-950 hover:bg-emerald-400"
                >
                  {fishCount >= 3 ? "Save this tank, free" : "Join free to save"}
                </Link>
                <Link
                  href={loginHref("tank-builder", "/tank-builder?save=1")}
                  onClick={() => trackJoinClick("tank-builder")}
                  className="text-sm text-ocean-300 hover:text-white"
                >
                  Sign in
                </Link>
              </div>
            </section>
          )}
        </div>

        {/* ---------------- Analysis column ---------------- */}
        <div
          id="tb-results"
          className={`${card} min-w-0 scroll-mt-24 space-y-5 p-4 sm:p-5 xl:sticky xl:top-24 xl:max-h-[calc(100vh-7rem)] xl:overflow-y-auto xl:[scrollbar-width:thin] xl:[scrollbar-color:rgba(255,255,255,0.15)_transparent] ${
            panel !== "results" ? "max-xl:hidden" : ""
          }`}
        >
          {/* Phones use the sticky tab bar above instead */}
          <div className="hidden grid-cols-2 rounded-xl border border-white/10 bg-white/5 p-1 xl:grid" role="tablist">
            {(
              [
                ["compatibility", "Compatibility", Fish],
                ["water", "Water test", Droplets],
              ] as const
            ).map(([key, text, Icon]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={view === key}
                onClick={() => setView(key)}
                className={
                  "inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors " +
                  (view === key ? "bg-emerald-500/15 text-emerald-200" : "text-ocean-300 hover:text-white")
                }
              >
                <Icon className="h-4 w-4" /> {text}
              </button>
            ))}
          </div>

          {view === "compatibility" ? (
            hasStock ? (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <ScoreDial score={result.score} label={verdict} tone={tone} />
                  <div className="flex gap-2 text-center text-xs">
                    <span className="px-3 py-2">
                      <span className={`block text-lg font-semibold ${conflicts.length ? "text-red-300" : "text-white"}`}>{conflicts.length}</span>
                      <span className="text-ocean-400">conflicts</span>
                    </span>
                    <span className="px-3 py-2">
                      <span className={`block text-lg font-semibold ${cautions.length ? "text-amber-300" : "text-white"}`}>{cautions.length}</span>
                      <span className="text-ocean-400">to check</span>
                    </span>
                  </div>
                </div>

                {result.issues.length > 0 ? (
                  <div>
                    {compact && <p className="mb-2 text-xs text-ocean-400">Tap a problem to read why.</p>}
                    <ul className="space-y-2">
                      {(compact && !showAllIssues ? result.issues.slice(0, 3) : result.issues).map((issue, i) => {
                        const st = issueStyle(issue.level);
                        const open = !compact || openIssue === i;
                        return (
                          <li key={i} className={`flex gap-3 rounded-xl border ${compact ? "p-3" : "p-3.5"} ${st.box}`}>
                            <st.I className={"mt-0.5 h-5 w-5 shrink-0 " + st.icon} />
                            <div className="min-w-0 flex-1">
                              {compact ? (
                                <button
                                  type="button"
                                  onClick={() => setOpenIssue(open ? null : i)}
                                  aria-expanded={open}
                                  className="flex w-full items-start justify-between gap-2 text-left"
                                >
                                  <span className="text-[15px] font-semibold text-white">{issue.title}</span>
                                  <ChevronDown className={`mt-1 h-4 w-4 shrink-0 text-ocean-400 transition-transform ${open ? "rotate-180" : ""}`} />
                                </button>
                              ) : (
                                <p className="text-[15px] font-semibold text-white">{issue.title}</p>
                              )}
                              {open && <p className="mt-0.5 text-sm leading-relaxed text-ocean-200">{issue.detail}</p>}
                              {issue.fixes && issue.fixes.length > 0 && (
                                <div className="mt-2.5 flex flex-wrap gap-2">
                                  {issue.fixes.map((fix) => (
                                    <button
                                      key={fix.label}
                                      type="button"
                                      onClick={() => applyFix(fix)}
                                      className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-200 transition-colors hover:bg-emerald-500/20"
                                    >
                                      {fix.label}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                    {compact && result.issues.length > 3 && (
                      <button
                        type="button"
                        onClick={() => setShowAllIssues((v) => !v)}
                        className="mt-2 w-full rounded-xl border border-white/10 bg-white/5 py-2 text-sm font-medium text-emerald-300 hover:bg-white/10"
                      >
                        {showAllIssues ? "Show fewer" : `Show ${result.issues.length - 3} more`}
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="flex gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/[0.07] p-4">
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
                    <p className="text-sm text-ocean-100">
                      No problems found with this combination. Every fish has its own personality, so watch the first few
                      weeks.
                    </p>
                  </div>
                )}

                {gallons > 0 ? (
                  <>
                    <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                      <div className="mb-2 flex items-center justify-between">
                        <h3 className="text-sm font-semibold text-white">How full is it?</h3>
                        <span className="text-sm text-white tabular-nums">
                          {result.stocking.pct}% · {result.stocking.label}
                        </span>
                      </div>
                      <div className="relative mb-3 h-3 w-full overflow-hidden rounded-full bg-white/10">
                        <div
                          className={"h-full rounded-full transition-all duration-500 " + stockingColor}
                          style={{ width: `${Math.min(result.stocking.pct, 100)}%` }}
                        />
                        <span className="absolute inset-y-0 left-[90%] w-px bg-white/30" title="Near capacity" />
                      </div>
                      <p className="text-xs leading-relaxed text-ocean-400">{result.stocking.reasoning}</p>
                    </div>

                    <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                      <h3 className="mb-3 text-sm font-semibold text-white">Gear for {galShown} gallons</h3>
                      <dl className="grid grid-cols-3 gap-2">
                        <div className="rounded-lg border border-white/10 bg-white/5 px-3 py-2.5">
                          <dt className="flex items-center gap-1 text-[11px] uppercase tracking-wide text-ocean-400">
                            <Flame className="h-3 w-3" /> Heater
                          </dt>
                          <dd className="mt-0.5 text-sm font-semibold text-white">
                            {result.equipment.heaterNeeded
                              ? `${result.equipment.heaterWattsLow}-${result.equipment.heaterWattsHigh} W`
                              : "Not needed"}
                          </dd>
                        </div>
                        <div className="rounded-lg border border-white/10 bg-white/5 px-3 py-2.5">
                          <dt className="flex items-center gap-1 text-[11px] uppercase tracking-wide text-ocean-400">
                            <Wind className="h-3 w-3" /> Filter
                          </dt>
                          <dd className="mt-0.5 text-sm font-semibold text-white">
                            {result.equipment.filterGphLow}-{result.equipment.filterGphHigh} GPH
                          </dd>
                        </div>
                        <div className="rounded-lg border border-white/10 bg-white/5 px-3 py-2.5">
                          <dt className="flex items-center gap-1 text-[11px] uppercase tracking-wide text-ocean-400">
                            <Thermometer className="h-3 w-3" /> Set to
                          </dt>
                          <dd className="mt-0.5 text-sm font-semibold text-white">
                            {result.equipment.setPointF ? tempF(result.equipment.setPointF) : "--"}
                          </dd>
                        </div>
                      </dl>
                      {result.equipment.heaterNote && (
                        <p className="mt-3 text-xs leading-relaxed text-ocean-300">{result.equipment.heaterNote}</p>
                      )}
                      {/* Amazon picks sized for this tank (Chris's Associates tag; tracked as "Gear clicked"). */}
                      <div className="mt-3 flex flex-wrap gap-2">
                        {result.equipment.heaterNeeded && (
                          <a
                            href={amazonSearch(`aquarium heater ${gearWatts(result.equipment.heaterWattsHigh)} watt`)}
                            target="_blank"
                            rel="noopener sponsored"
                            onClick={() => track("Gear clicked", { kind: "heater", gallons: Math.round(gallons) })}
                            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-xs font-medium text-ocean-100 hover:border-emerald-400/50 hover:text-white"
                          >
                            <Flame className="h-3.5 w-3.5" /> Heaters that fit <ExternalLink className="h-3 w-3 opacity-60" />
                          </a>
                        )}
                        <a
                          href={amazonSearch(`aquarium filter ${gearGallons(gallons)} gallon`)}
                          target="_blank"
                          rel="noopener sponsored"
                          onClick={() => track("Gear clicked", { kind: "filter", gallons: Math.round(gallons) })}
                          className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-xs font-medium text-ocean-100 hover:border-emerald-400/50 hover:text-white"
                        >
                          <Wind className="h-3.5 w-3.5" /> Filters that fit <ExternalLink className="h-3 w-3 opacity-60" />
                        </a>
                      </div>
                    </div>
                  </>
                ) : (
                  <p className="rounded-xl border border-dashed border-white/15 p-4 text-sm text-ocean-300">
                    Add your tank size to see how full it is and what heater and filter you need.
                  </p>
                )}

                <details
                  key={compact ? "c" : "f"}
                  className="group rounded-xl border border-white/10 bg-white/5 p-4"
                  open={!compact && stock.length > 1}
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold text-white">
                    Water each fish likes
                    <ChevronDown className="h-4 w-4 text-ocean-400 transition-transform group-open:rotate-180" />
                  </summary>
                  <div className="mt-4 space-y-5">
                    <RangeChart
                      title="Temperature"
                      unit="°F"
                      min={60}
                      max={90}
                      stock={stock}
                      lo={(s) => s.temp_min_f}
                      hi={(s) => s.temp_max_f}
                      shared={result.water.temp}
                    />
                    <RangeChart
                      title="pH"
                      unit=""
                      min={5}
                      max={9}
                      step={0.1}
                      stock={stock}
                      lo={(s) => s.ph_min}
                      hi={(s) => s.ph_max}
                      shared={result.water.ph}
                    />
                  </div>
                </details>

                <button
                  type="button"
                  onClick={() => showPanel("build")}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 py-3 text-sm font-semibold text-white hover:bg-white/10 xl:hidden"
                >
                  <Wrench className="h-4 w-4" /> Keep building
                </button>
              </div>
            ) : (
              <div className="rounded-2xl border border-white/10 bg-white/5 p-8 text-center">
                <Fish className="mx-auto mb-3 h-8 w-8 text-ocean-600" />
                <p className="mb-1 font-medium text-white">Add fish to get your score</p>
                <p className="text-sm text-ocean-400">
                  Compatibility, stocking level, heater and filter sizes, and the water each fish likes all show up here as
                  you build.
                </p>
                <button
                  type="button"
                  onClick={() => showPanel("build")}
                  className="mt-4 inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-ocean-950 hover:bg-emerald-400 xl:hidden"
                >
                  <Plus className="h-4 w-4" /> Add fish
                </button>
              </div>
            )
          ) : (
            <WaterTestPanel
              water={water}
              onWaterChange={setWater}
              fishless={fishless}
              onFishlessChange={setFishless}
              stock={stock}
              layout="stack"
              userId={user?.id ?? null}
              tankId={currentTankId}
              tankName={tankName}
              ensureTank={saveTank}
              ensureBusy={busy}
              signInNext="/tank-builder"
              noStockHint="Add fish and the pH and temperature checks will also tell you how well your water suits them."
              idPrefix="tb"
            />
          )}
        </div>
      </div>

      {requestName !== null && (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4"
          onClick={() => setRequestName(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Request a species"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-2xl border border-ocean-700/70 bg-[#06182b] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl shadow-black/80 sm:rounded-2xl"
          >
            <div className="mb-3 flex items-start justify-between gap-3">
              <div>
                <p className="text-lg font-semibold text-white">Request a fish</p>
                <p className="text-sm text-ocean-300">
                  We&apos;ll add it to the library and the Tank Builder. You get bubbles and a trophy when it&apos;s in.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRequestName(null)}
                aria-label="Close"
                className="rounded-lg p-1.5 text-ocean-400 hover:bg-white/5 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <SuggestSpecies key={requestName} initialName={requestName} defaultOpen compact />
          </div>
        </div>
      )}

      {/* Floating save bar: shows whenever there's something to save and the save card is off screen. */}
      {/* Phones: while building, a big "see your results" bar at the bottom, so the
          score is never hidden behind a tab nobody notices. */}
      {showResultsBar && (
        <button
          type="button"
          onClick={() => showPanel("results", "compatibility")}
          aria-label={`See results, score ${result.score} out of 100`}
          className={`fixed right-3 z-40 flex h-14 w-14 flex-col items-center justify-center rounded-full border-2 shadow-xl shadow-black/60 xl:hidden ${
            showSaveBar ? "bottom-[calc(9.5rem+env(safe-area-inset-bottom))]" : "bottom-[calc(5.25rem+env(safe-area-inset-bottom))]"
          } ${
            tone === "good"
              ? "border-emerald-300 bg-emerald-500 text-ocean-950"
              : tone === "warn"
              ? "border-amber-300 bg-amber-400 text-ocean-950"
              : "border-red-300 bg-red-500 text-white"
          }`}
        >
          <span className="text-lg font-bold leading-none tabular-nums">{result.score}</span>
          <span className="mt-0.5 text-[9px] font-semibold uppercase leading-none tracking-wide">Results</span>
        </button>
      )}

      {/* Hidden while the fish search is open (it used to sit right over it); on
          wide screens it tucks into the bottom-right corner, clear of the columns. */}
      {showSaveBar && !searchOpen && (
        <div
          className="fixed inset-x-0 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 flex justify-center px-3 md:inset-x-auto md:bottom-6 md:right-6 md:px-0"
        >
          <div className="flex w-full max-w-xl items-center gap-3 md:w-auto md:max-w-sm rounded-2xl border border-amber-400/50 bg-ocean-950/95 px-4 py-3 shadow-2xl shadow-black/60 backdrop-blur-xl">
            <span className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-amber-400" />
            <p className="min-w-0 flex-1 text-sm font-medium text-amber-100">
              {dirty ? "You have unsaved changes" : "This build isn't saved yet"}
            </p>
            <button
              type="button"
              onClick={() => saveTank()}
              disabled={busy}
              className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-ocean-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {busy ? "Saving…" : dirty ? "Save changes" : "Save tank"}
            </button>
          </div>
        </div>
      )}

      {savePrompt && (
        <div className="fixed inset-x-0 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-50 flex justify-center px-3 md:inset-x-auto md:bottom-6 md:right-6 md:px-0">
          <div className="relative w-full max-w-md rounded-2xl border border-emerald-400/50 bg-ocean-950/95 p-4 shadow-2xl shadow-black/60 backdrop-blur-xl">
            <button
              type="button"
              onClick={() => setSavePrompt(false)}
              aria-label="Close"
              className="absolute right-2 top-2 rounded-full p-1.5 text-ocean-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
            <p className="pr-6 text-base font-semibold text-white">Nice build! Don&apos;t lose it.</p>
            <p className="mt-1 text-sm text-ocean-300">
              Save your {fishCount} fish free. Come back to it anytime, add photos, show it off and track your water tests.
            </p>
            <div className="mt-3 flex items-center gap-3">
              <Link
                href={joinHref("tank-builder-3fish", "/tank-builder?save=1")}
                onClick={() => trackJoinClick("tank-builder-3fish")}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-ocean-950 hover:bg-emerald-400"
              >
                <Save className="h-4 w-4" />
                Save my tank, free
              </Link>
              <Link
                href={loginHref("tank-builder-3fish", "/tank-builder?save=1")}
                onClick={() => trackJoinClick("tank-builder-3fish")}
                className="text-sm text-ocean-300 hover:text-white"
              >
                Sign in
              </Link>
              <button
                type="button"
                onClick={() => setSavePrompt(false)}
                className="ml-auto text-xs text-ocean-500 hover:text-ocean-300"
              >
                Not now
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div
          className={`fixed inset-x-0 z-50 flex justify-center px-4 ${
            showSaveBar ? "bottom-[calc(9.5rem+env(safe-area-inset-bottom))] md:bottom-24" : "bottom-24 md:bottom-8"
          }`}
          role="status"
        >
          <span className="rounded-full bg-ocean-700 px-4 py-2 text-sm font-medium text-white shadow-xl shadow-black/50">
            {toast}
          </span>
        </div>
      )}
    </Root>
  );
}

/** A small round photo of the fish, from members' approved photos. Falls back to a fish icon. */
function FishThumb({ sp, ring }: { sp: Species; ring?: string }) {
  return (
    <span
      className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-ocean-900"
      style={ring ? { boxShadow: `0 0 0 2px ${ring}` } : undefined}
    >
      {sp.photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={thumb(sp.photo, 128)} alt="" loading="lazy" className="h-full w-full object-cover" />
      ) : (
        <Fish className="h-4 w-4 text-ocean-600" />
      )}
    </span>
  );
}

// Chris's Amazon Associates tag, the same one as the Water Check test kits.
const AMAZON_TAG = "undergroundaq-20";
function amazonSearch(q: string): string {
  const u = new URL("https://www.amazon.com/s");
  u.searchParams.set("k", q);
  u.searchParams.set("tag", AMAZON_TAG);
  return u.toString();
}
/** Heaters are sold in standard sizes; round up to the next one. */
function gearWatts(w: number): number {
  return [25, 50, 75, 100, 150, 200, 250, 300, 500].find((x) => x >= w) ?? 500;
}
/** Filters are labeled by tank size; round up to a common label so the tank is covered. */
function gearGallons(g: number): number {
  return [10, 20, 30, 40, 55, 75, 100, 125, 150].find((x) => x >= g) ?? Math.ceil(g / 25) * 25;
}
