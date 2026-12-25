"use client";

import { useEffect, useRef } from "react";

/** Slides a sideways strip so the current item is showing, without moving the page. */
export function useKeepInView<T extends HTMLElement>(current: string | undefined) {
  const strip = useRef<T>(null);
  useEffect(() => {
    const box = strip.current;
    const on = box?.querySelector<HTMLElement>('[aria-current="page"]');
    if (box && on) box.scrollLeft = on.offsetLeft - (box.clientWidth - on.offsetWidth) / 2;
  }, [current]);
  return strip;
}
