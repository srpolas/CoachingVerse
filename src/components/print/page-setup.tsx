"use client";

import { useEffect } from "react";

/**
 * Sets the paper size and margins used when this page is printed. Mount one
 * per page; the rule is removed when the user leaves the page.
 */
export function PageSetup({
  size = "A4 portrait",
  margin = "12mm",
}: {
  size?: string;
  margin?: string;
}) {
  useEffect(() => {
    const style = document.createElement("style");
    style.setAttribute("data-page-setup", "");
    style.textContent = `@page { size: ${size}; margin: ${margin}; }`;
    document.head.appendChild(style);
    return () => {
      style.remove();
    };
  }, [size, margin]);

  return null;
}
