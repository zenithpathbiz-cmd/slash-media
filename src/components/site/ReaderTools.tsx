"use client";
import { useEffect, useState } from "react";

const SIZES = [1, 1.125, 1.25, 1.4];

/** Font size and dark mode, remembered on this device. */
export function ReaderTools() {
  const [size, setSize] = useState(1);
  const [dark, setDark] = useState(false);
  useEffect(() => {
    // Read saved preferences after hydration (browser storage is an external system)
    const id = requestAnimationFrame(() => {
      try {
        const s = Number(localStorage.getItem("slash_fs")); if (s) setSize(s);
        setDark(localStorage.getItem("slash_dark") === "1");
      } catch {}
    });
    return () => cancelAnimationFrame(id);
  }, []);
  useEffect(() => {
    document.documentElement.style.setProperty("--article-size", `${SIZES[size] ?? 1.125}rem`);
    document.documentElement.classList.toggle("dark", dark);
    try { localStorage.setItem("slash_fs", String(size)); localStorage.setItem("slash_dark", dark ? "1" : "0"); } catch {}
  }, [size, dark]);
  const b = "min-h-10 min-w-10 rounded-full border-2 border-ink px-2 text-sm font-bold hover:border-red hover:text-red disabled:opacity-30";
  return (
    <div className="flex items-center gap-2" aria-label="Reading options">
      <button type="button" className={b} onClick={() => setSize((s) => Math.max(0, s - 1))} disabled={size === 0} aria-label="Smaller text">A−</button>
      <button type="button" className={b} onClick={() => setSize((s) => Math.min(SIZES.length - 1, s + 1))} disabled={size === SIZES.length - 1} aria-label="Larger text">A+</button>
      <button type="button" className={b} onClick={() => setDark((d) => !d)} aria-label="Toggle dark mode">{dark ? "☀" : "☾"}</button>
    </div>
  );
}
