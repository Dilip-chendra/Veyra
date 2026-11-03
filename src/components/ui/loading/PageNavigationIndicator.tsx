"use client";

import React, { useEffect, useState, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";

export function PageNavigationIndicator() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(0);

  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const finishTimerRef = useRef<NodeJS.Timeout | null>(null);
  const safetyTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const startProgress = () => {
    if (finishTimerRef.current) clearTimeout(finishTimerRef.current);
    if (safetyTimeoutRef.current) clearTimeout(safetyTimeoutRef.current);

    setVisible(true);
    setProgress(15);

    // Initial rapid jump
    timerRef.current = setTimeout(() => {
      setProgress(45);
      timerRef.current = setTimeout(() => {
        setProgress(75);
        timerRef.current = setTimeout(() => {
          setProgress(88);
        }, 300);
      }, 200);
    }, 80);

    // Safety timeout: auto-finish if navigation takes longer than 4s or was cancelled
    safetyTimeoutRef.current = setTimeout(() => {
      completeProgress();
    }, 4000);
  };

  const completeProgress = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (safetyTimeoutRef.current) clearTimeout(safetyTimeoutRef.current);

    setProgress(100);

    finishTimerRef.current = setTimeout(() => {
      setVisible(false);
      setProgress(0);
    }, 250);
  };

  // Complete progress whenever the active route updates
  useEffect(() => {
    completeProgress();
  }, [pathname, searchParams]);

  // Intercept client-side link navigation
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      const target = (e.target as HTMLElement)?.closest("a");
      if (!target || !target.href) return;

      const href = target.getAttribute("href");
      if (!href) return;

      // Ignore external links, downloads, new tabs, hash-only anchors, or mailto/tel
      if (
        target.target === "_blank" ||
        target.hasAttribute("download") ||
        href.startsWith("#") ||
        href.startsWith("mailto:") ||
        href.startsWith("tel:")
      ) {
        return;
      }

      const url = new URL(target.href, window.location.href);
      const isInternal = url.origin === window.location.origin;

      if (isInternal) {
        // If navigating to the exact same URL, don't trigger progress
        const isSamePage =
          url.pathname === window.location.pathname &&
          url.search === window.location.search &&
          url.hash === window.location.hash;

        if (!isSamePage) {
          startProgress();
        }
      }
    };

    const handleCustomStart = () => startProgress();
    const handleCustomDone = () => completeProgress();

    document.addEventListener("click", handleClick, { capture: true });
    window.addEventListener("veyra_nav_start", handleCustomStart);
    window.addEventListener("veyra_nav_done", handleCustomDone);

    return () => {
      document.removeEventListener("click", handleClick, { capture: true });
      window.removeEventListener("veyra_nav_start", handleCustomStart);
      window.removeEventListener("veyra_nav_done", handleCustomDone);
      if (timerRef.current) clearTimeout(timerRef.current);
      if (finishTimerRef.current) clearTimeout(finishTimerRef.current);
      if (safetyTimeoutRef.current) clearTimeout(safetyTimeoutRef.current);
    };
  }, []);

  if (!visible && progress === 0) return null;

  return (
    <div
      aria-hidden="true"
      className="fixed top-0 left-0 right-0 h-[2.5px] z-[9999] pointer-events-none transition-opacity duration-200"
      style={{ opacity: visible ? 1 : 0 }}
    >
      <div
        className="h-full bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 shadow-[0_0_8px_rgba(99,102,241,0.6)] transition-all duration-200 ease-out"
        style={{ width: `${progress}%` }}
      />
    </div>
  );
}
