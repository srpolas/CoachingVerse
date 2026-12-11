"use client";

import { useEffect } from "react";

/** Opens the print dialog once the page has settled, for print-only pages. */
export function AutoPrint({ delay = 800 }: { delay?: number }) {
  useEffect(() => {
    const timer = setTimeout(() => window.print(), delay);
    return () => clearTimeout(timer);
  }, [delay]);
  return null;
}
