"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { ChevronDown, Headphones, Pause, Play, Square } from "lucide-react";
import { track } from "@vercel/analytics";

const SPEEDS = [0.75, 0.85, 1, 1.25, 1.5, 1.75, 2];

/** Picks the nicest voice the device has: a natural English one if it can. */
function pickVoice(): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith("en"));
  if (!voices.length) return null;
  const score = (v: SpeechSynthesisVoice) =>
    (/premium|enhanced|natural|neural/i.test(v.name) ? 4 : 0) +
    (/samantha|ava|allison|google us english|aria|jenny|daniel/i.test(v.name) ? 2 : 0) +
    (v.lang === "en-US" ? 1 : 0) +
    (v.localService ? 1 : 0);
  return [...voices].sort((a, b) => score(b) - score(a))[0];
}

/**
 * Reads a lesson out loud with the device's own voice. Free, no audio files:
 * it reads whatever is on screen, one paragraph at a time, highlighting the
 * paragraph being read so people can follow along.
 */
export default function ListenButton({
  title,
  contentRef,
  course,
}: {
  title: string;
  contentRef: RefObject<HTMLElement | null>;
  course: string;
}) {
  const [supported, setSupported] = useState(false);
  const [state, setState] = useState<"idle" | "playing" | "paused">("idle");
  const [speed, setSpeed] = useState(0.85);
  const idx = useRef(0);
  const blocks = useRef<HTMLElement[]>([]);
  const run = useRef(0); // bumps on every stop, so old utterances can't carry on

  useEffect(() => {
    setSupported(typeof window !== "undefined" && "speechSynthesis" in window);
    try {
      const saved = Number(localStorage.getItem("ua-listen-speed"));
      if (SPEEDS.includes(saved)) setSpeed(saved);
    } catch {}
    // Some browsers load the voice list late.
    if ("speechSynthesis" in window) window.speechSynthesis.getVoices();
    return () => {
      run.current++;
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
      clearMark();
    };
  }, []);

  function clearMark() {
    blocks.current.forEach((b) => b.removeAttribute("data-reading"));
  }

  function collect(): HTMLElement[] {
    const root = contentRef.current;
    if (!root) return [];
    return Array.from(root.querySelectorAll<HTMLElement>("h2,h3,h4,p,li,blockquote")).filter(
      (el) => el.innerText.trim().length > 1 && !el.querySelector("p,li"),
    );
  }

  function speakFrom(i: number, rate = speed) {
    const synth = window.speechSynthesis;
    synth.cancel();
    const myRun = ++run.current;
    const voice = pickVoice();
    const say = (n: number) => {
      if (myRun !== run.current) return;
      clearMark();
      if (n >= blocks.current.length) {
        setState("idle");
        idx.current = 0;
        return;
      }
      idx.current = n;
      const el = n < 0 ? null : blocks.current[n];
      const text = n < 0 ? title : el!.innerText;
      if (el) {
        el.setAttribute("data-reading", "");
        const r = el.getBoundingClientRect();
        if (r.top < 80 || r.bottom > window.innerHeight - 120) el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      const u = new SpeechSynthesisUtterance(text);
      if (voice) u.voice = voice;
      u.rate = rate;
      u.onend = () => say(n + 1);
      u.onerror = (e) => {
        if (e.error !== "interrupted" && e.error !== "canceled") say(n + 1);
      };
      synth.speak(u);
    };
    setState("playing");
    say(i);
  }

  function start() {
    blocks.current = collect();
    track("Lesson listen", { course });
    speakFrom(-1); // the title first
  }

  function pause() {
    // Stop and remember the paragraph: real pause is unreliable on phones.
    run.current++;
    window.speechSynthesis.cancel();
    setState("paused");
  }

  function stop() {
    run.current++;
    window.speechSynthesis.cancel();
    clearMark();
    idx.current = 0;
    setState("idle");
  }

  function changeSpeed(next: number) {
    setSpeed(next);
    try {
      localStorage.setItem("ua-listen-speed", String(next));
    } catch {}
    if (state === "playing") speakFrom(idx.current, next);
  }

  if (!supported) return null;

  return (
    <div className="mb-6 flex flex-wrap items-center gap-2">
      {state === "idle" ? (
        <button
          type="button"
          onClick={start}
          className="inline-flex items-center gap-2 rounded-full border border-sky-400/40 bg-sky-500/15 px-4 py-2 text-sm font-medium text-sky-100 hover:bg-sky-500/25"
        >
          <Headphones className="h-4 w-4" /> Listen to this lesson
        </button>
      ) : (
        <>
          <button
            type="button"
            onClick={state === "playing" ? pause : () => speakFrom(idx.current)}
            className="inline-flex items-center gap-2 rounded-full border border-sky-400/40 bg-sky-500/20 px-4 py-2 text-sm font-medium text-sky-100 hover:bg-sky-500/30"
          >
            {state === "playing" ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            {state === "playing" ? "Pause" : "Resume"}
          </button>
          <button
            type="button"
            onClick={stop}
            aria-label="Stop reading"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-ocean-700 text-ocean-200 hover:bg-ocean-800/60"
          >
            <Square className="h-3.5 w-3.5" />
          </button>
        </>
      )}
      <label className="relative inline-flex h-9 items-center">
        <span className="sr-only">Reading speed</span>
        <select
          value={speed}
          onChange={(e) => changeSpeed(Number(e.target.value))}
          className="h-9 appearance-none rounded-full border border-ocean-700 bg-ocean-900/60 pl-3 pr-7 text-xs font-semibold tabular-nums text-ocean-100 hover:bg-ocean-800/60 focus:outline-none focus:ring-1 focus:ring-sky-400/60"
        >
          {SPEEDS.map((v) => (
            <option key={v} value={v} className="bg-ocean-950">
              {v}x
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-ocean-300" />
      </label>
    </div>
  );
}
