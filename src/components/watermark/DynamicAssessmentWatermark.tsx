"use client";

import React, { useEffect, useState, useRef } from "react";
import type { AssessmentPolicyTier } from "@/types";

interface DynamicAssessmentWatermarkProps {
  candidateId?: string;
  candidateEmail?: string;
  assessmentId: string;
  policyTier?: AssessmentPolicyTier;
  onTamperDetected?: (details: string) => void;
}

export function DynamicAssessmentWatermark({
  candidateId = "anon_candidate",
  candidateEmail,
  assessmentId,
  policyTier = "CONTROLLED",
  onTamperDetected,
}: DynamicAssessmentWatermarkProps) {
  const [timestamp, setTimestamp] = useState<string>("");
  const containerRef = useRef<HTMLDivElement>(null);

  // Simple deterministic hash for candidate privacy
  const getCandidateHash = (id: string, email?: string): string => {
    const raw = `${id}:${email || "anonymous"}`;
    let hash = 0;
    for (let i = 0; i < raw.length; i++) {
      hash = (hash << 5) - hash + raw.charCodeAt(i);
      hash |= 0;
    }
    return Math.abs(hash).toString(16).padStart(8, "0").toUpperCase();
  };

  const candidateHash = getCandidateHash(candidateId, candidateEmail);
  const sessionSnippet = assessmentId.slice(0, 8);

  // Update timestamp every 30 seconds for dynamic forensic tracking
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setTimestamp(
        `${now.toISOString().replace("T", " ").slice(0, 19)} UTC`
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 30000);
    return () => clearInterval(interval);
  }, []);

  // MutationObserver to detect if the candidate or an extension inspects and removes/hides the watermark
  useEffect(() => {
    const node = containerRef.current;
    if (!node || typeof MutationObserver === "undefined") return;

    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === "attributes" && m.attributeName === "style") {
          const style = window.getComputedStyle(node);
          if (
            style.display === "none" ||
            style.visibility === "hidden" ||
            parseFloat(style.opacity || "1") < 0.01
          ) {
            onTamperDetected?.("Watermark element visibility or display tampered");
          }
        }
      }
    });

    observer.observe(node, { attributes: true, attributeFilter: ["style", "class"] });

    // Also watch parent if the node is removed
    const parent = node.parentElement;
    let parentObserver: MutationObserver | null = null;
    if (parent) {
      parentObserver = new MutationObserver((mutations) => {
        for (const m of mutations) {
          if (m.removedNodes) {
            for (let i = 0; i < m.removedNodes.length; i++) {
              if (m.removedNodes[i] === node) {
                onTamperDetected?.("Watermark DOM node removed from assessment container");
              }
            }
          }
        }
      });
      parentObserver.observe(parent, { childList: true });
    }

    return () => {
      observer.disconnect();
      parentObserver?.disconnect();
    };
  }, [onTamperDetected]);

  // Construct watermark repetitive pattern line
  const watermarkText = `VEYRAI SECURE • ${policyTier} • ID: ${sessionSnippet} • CND: ${candidateHash} • ${timestamp}`;

  return (
    <div
      ref={containerRef}
      id="veyrai-dynamic-watermark"
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-40 select-none overflow-hidden opacity-[0.055] transition-opacity"
      style={{
        pointerEvents: "none",
        userSelect: "none",
      }}
    >
      <div className="absolute inset-[-50%] flex flex-wrap gap-x-24 gap-y-28 -rotate-12 transform items-center justify-center text-xs font-mono font-bold tracking-widest text-slate-900 dark:text-slate-100">
        {Array.from({ length: 48 }).map((_, idx) => (
          <div key={idx} className="whitespace-nowrap">
            {watermarkText}
          </div>
        ))}
      </div>
    </div>
  );
}
