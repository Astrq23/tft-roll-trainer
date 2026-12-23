import { useEffect, useState, type CSSProperties } from "react";

/** Phones and tablets: a touch screen without a precise pointer. */
export function isTouchDevice(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
}

let enteredFullscreen = false;

/**
 * Asks the browser for fullscreen + landscape lock. Must run inside a user gesture
 * (a tap on "Start"). Works on Android Chrome; iOS ignores it, so the game screen
 * also rotates itself with CSS (see useLandscapeStage).
 */
export async function requestLandscape(): Promise<void> {
  if (!isTouchDevice()) return;
  try {
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen({ navigationUI: "hide" });
      enteredFullscreen = true;
    }
    const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
    await o.lock?.("landscape");
  } catch {
    // Not supported (iOS, desktop) — the CSS fallback handles it.
  }
}

export function releaseLandscape(): void {
  try {
    screen.orientation?.unlock?.();
  } catch {
    /* ignore */
  }
  if (enteredFullscreen && document.fullscreenElement) document.exitFullscreen().catch(() => {});
  enteredFullscreen = false;
}

/** The game is laid out for at least this logical size; smaller screens scale it down. */
const MIN_W = 1280;
const MIN_H = 800;

function compute(): CSSProperties | undefined {
  if (typeof window === "undefined") return undefined;
  const w = window.innerWidth;
  const h = window.innerHeight;
  const rotate = isTouchDevice() && h > w;
  // Logical (landscape) screen size.
  const lw = rotate ? h : w;
  const lh = rotate ? w : h;
  const s = Math.min(1, lw / MIN_W, lh / MIN_H);
  if (!rotate && s === 1) return undefined;
  const base: CSSProperties = {
    position: "fixed",
    top: 0,
    left: 0,
    width: lw / s,
    height: lh / s,
    transformOrigin: "0 0",
  };
  return {
    ...base,
    // Applied right to left: scale to fit, then (portrait phones) turn a quarter clockwise.
    transform: rotate ? `rotate(90deg) translate(0, ${-lh}px) scale(${s})` : `scale(${s})`,
  };
}

/** Inline style for the game root: scales to small screens and turns portrait phones sideways. */
export function useLandscapeStage(): CSSProperties | undefined {
  const [style, setStyle] = useState(compute);
  useEffect(() => {
    const update = () => setStyle(compute());
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
      releaseLandscape();
    };
  }, []);
  return style;
}
