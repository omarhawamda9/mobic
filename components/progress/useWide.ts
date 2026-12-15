"use client";

import { useEffect, useState } from "react";

/** True when the window is at least `px` wide (after the first paint, so it never mismatches the server render). */
export function useMinWidth(px: number) {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const q = window.matchMedia(`(min-width: ${px}px)`);
    const on = () => setWide(q.matches);
    on();
    q.addEventListener("change", on);
    return () => q.removeEventListener("change", on);
  }, [px]);
  return wide;
}
