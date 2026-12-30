"use client";

import React, { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger);
}

interface ScrollWordRevealProps {
  text: string;
  accentText?: string;
  className?: string;
  as?: "div" | "h2" | "span";
}

export const ScrollWordReveal: React.FC<ScrollWordRevealProps> = ({
  text,
  accentText,
  className = "",
  as = "div",
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const words = el.querySelectorAll<HTMLElement>("[data-word-reveal]");
      if (words.length === 0) return;

      gsap.fromTo(
        words,
        { opacity: 0.68, y: 6 },
        {
          opacity: 1,
          y: 0,
          stagger: 0.04,
          duration: 0.45,
          ease: "power2.out",
          immediateRender: false,
          scrollTrigger: {
            trigger: el,
            start: "top 92%",
            end: "top 45%",
            scrub: 0.35,
          },
        }
      );
    });

    mm.add("(prefers-reduced-motion: reduce)", () => {
      const words = el.querySelectorAll<HTMLElement>("[data-word-reveal]");
      gsap.set(words, { opacity: 1, y: 0 });
    });

    return () => mm.revert();
  }, [text, accentText]);

  const primaryWords = text.split(/\s+/).filter(Boolean);
  const accentWords = accentText ? accentText.split(/\s+/).filter(Boolean) : [];

  const Tag = as as any;
  return (
    <Tag ref={containerRef} className={className}>
      {primaryWords.map((w, idx) => (
        <span
          key={`p-${idx}`}
          data-word-reveal
          className="inline-block mr-[0.26em] text-white"
        >
          {w}
        </span>
      ))}
      {accentWords.map((w, idx) => (
        <span
          key={`a-${idx}`}
          data-word-reveal
          className="inline-block mr-[0.26em] font-serif italic font-normal text-transparent bg-clip-text bg-gradient-to-r from-[#FFE57F] via-amber-300 to-amber-100"
        >
          {w}
        </span>
      ))}
    </Tag>
  );
};

interface EditorialRevealProps {
  children: React.ReactNode;
  delay?: number;
  className?: string;
}

export const EditorialReveal: React.FC<EditorialRevealProps> = ({
  children,
  delay = 0,
  className = "",
}) => {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      gsap.fromTo(
        el,
        { opacity: 0.94, y: 12 },
        {
          opacity: 1,
          y: 0,
          duration: 0.6,
          delay,
          ease: "power3.out",
          immediateRender: false,
          scrollTrigger: {
            trigger: el,
            start: "top 95%",
            once: true,
          },
        }
      );
    });

    mm.add("(prefers-reduced-motion: reduce)", () => {
      gsap.set(el, { opacity: 1, y: 0 });
    });

    return () => mm.revert();
  }, [delay]);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
};
