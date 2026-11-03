"use client";

import React, { createContext, useContext, useState, useCallback, useRef, useEffect, ReactNode } from "react";

export interface ActiveOperation {
  opId: string;
  label?: string;
  startedAt: number;
  timeoutMs: number;
  meta?: any;
}

export interface GlobalLoadingContextValue {
  activeOperations: Record<string, ActiveOperation>;
  startOperation: (opId: string, options?: { label?: string; timeoutMs?: number; meta?: any }) => void;
  stopOperation: (opId: string, result?: { success?: boolean; error?: string }) => void;
  isOperationLoading: (opId: string) => boolean;
  getOperation: (opId: string) => ActiveOperation | undefined;
  anyLoading: boolean;
  activeCount: number;
}

const GlobalLoadingContext = createContext<GlobalLoadingContextValue | null>(null);

const DEFAULT_OPERATION_TIMEOUT_MS = 15000; // Auto-fail/release after 15s to never freeze UI

export function GlobalLoadingProvider({ children }: { children: ReactNode }) {
  const [operations, setOperations] = useState<Record<string, ActiveOperation>>({});
  const timeoutRefs = useRef<Record<string, NodeJS.Timeout>>({});
  const [announcement, setAnnouncement] = useState<string>("");

  const stopOperation = useCallback((opId: string, result?: { success?: boolean; error?: string }) => {
    if (timeoutRefs.current[opId]) {
      clearTimeout(timeoutRefs.current[opId]);
      delete timeoutRefs.current[opId];
    }

    setOperations((prev) => {
      if (!prev[opId]) return prev;
      const next = { ...prev };
      delete next[opId];
      return next;
    });

    if (result?.error) {
      setAnnouncement(`Operation failed: ${result.error}`);
    } else if (result?.success) {
      setAnnouncement("Operation completed successfully");
    }
  }, []);

  const startOperation = useCallback(
    (opId: string, options?: { label?: string; timeoutMs?: number; meta?: any }) => {
      const timeoutMs = options?.timeoutMs || DEFAULT_OPERATION_TIMEOUT_MS;

      // Clear any prior timer for this opId
      if (timeoutRefs.current[opId]) {
        clearTimeout(timeoutRefs.current[opId]);
      }

      const op: ActiveOperation = {
        opId,
        label: options?.label,
        startedAt: Date.now(),
        timeoutMs,
        meta: options?.meta,
      };

      setOperations((prev) => ({
        ...prev,
        [opId]: op,
      }));

      if (options?.label) {
        setAnnouncement(options.label);
      }

      // Safety timer: auto-release stuck operations
      timeoutRefs.current[opId] = setTimeout(() => {
        console.warn(`[GlobalLoading] Operation '${opId}' reached timeout (${timeoutMs}ms) and was auto-released.`);
        stopOperation(opId, { error: "Operation timed out." });
      }, timeoutMs);
    },
    [stopOperation]
  );

  const isOperationLoading = useCallback(
    (opId: string) => {
      return Boolean(operations[opId]);
    },
    [operations]
  );

  const getOperation = useCallback(
    (opId: string) => {
      return operations[opId];
    },
    [operations]
  );

  // Clean up all timers on unmount
  useEffect(() => {
    return () => {
      Object.values(timeoutRefs.current).forEach((t) => clearTimeout(t));
      timeoutRefs.current = {};
    };
  }, []);

  const activeCount = Object.keys(operations).length;
  const anyLoading = activeCount > 0;

  return (
    <GlobalLoadingContext.Provider
      value={{
        activeOperations: operations,
        startOperation,
        stopOperation,
        isOperationLoading,
        getOperation,
        anyLoading,
        activeCount,
      }}
    >
      {children}
      {/* Hidden ARIA Live region for screen-reader announcements */}
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
        style={{ position: "absolute", width: "1px", height: "1px", padding: 0, margin: "-1px", overflow: "hidden", clip: "rect(0, 0, 0, 0)", border: 0 }}
      >
        {announcement}
      </div>
    </GlobalLoadingContext.Provider>
  );
}

export function useGlobalLoadingContext() {
  const context = useContext(GlobalLoadingContext);
  if (!context) {
    // Graceful fallback if used outside provider (e.g. in isolated tests)
    return {
      activeOperations: {},
      startOperation: () => {},
      stopOperation: () => {},
      isOperationLoading: () => false,
      getOperation: () => undefined,
      anyLoading: false,
      activeCount: 0,
    };
  }
  return context;
}
