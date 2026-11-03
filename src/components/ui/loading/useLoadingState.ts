"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import { useGlobalLoadingContext } from "./GlobalLoadingContext";

export interface UseLoadingStateOptions {
  opId?: string;
  defaultLabel?: string;
  timeoutMs?: number;
  successDurationMs?: number;
}

export function useLoadingState(options?: UseLoadingStateOptions | string) {
  const opts = typeof options === "string" ? { opId: options } : options || {};
  const { opId, defaultLabel, timeoutMs = 15000, successDurationMs = 1800 } = opts;

  const globalContext = useGlobalLoadingContext();
  const [localLoading, setLocalLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [isError, setIsError] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [statusText, setStatusText] = useState<string | null>(defaultLabel || null);

  const sequenceRef = useRef(0);
  const successTimerRef = useRef<NodeJS.Timeout | null>(null);

  const start = useCallback(
    (label?: string, customTimeoutMs?: number) => {
      const activeLabel = label || defaultLabel || null;
      setLocalLoading(true);
      setIsSuccess(false);
      setIsError(false);
      setErrorText(null);
      setStatusText(activeLabel);

      if (opId) {
        globalContext.startOperation(opId, {
          label: activeLabel || undefined,
          timeoutMs: customTimeoutMs || timeoutMs,
        });
      }
    },
    [defaultLabel, opId, globalContext, timeoutMs]
  );

  const stop = useCallback(
    (success = false, errorMsg?: string) => {
      setLocalLoading(false);

      if (opId) {
        globalContext.stopOperation(opId, { success, error: errorMsg });
      }

      if (errorMsg) {
        setIsError(true);
        setErrorText(errorMsg);
        setIsSuccess(false);
      } else if (success) {
        setIsSuccess(true);
        setIsError(false);
        setErrorText(null);

        if (successTimerRef.current) clearTimeout(successTimerRef.current);
        successTimerRef.current = setTimeout(() => {
          setIsSuccess(false);
        }, successDurationMs);
      }
    },
    [opId, globalContext, successDurationMs]
  );

  const execute = useCallback(
    async <T>(
      fn: () => Promise<T>,
      execOptions?: {
        label?: string;
        successMsg?: string;
        onSuccess?: (data: T) => void;
        onError?: (err: any) => void;
        autoSuccessState?: boolean;
      }
    ): Promise<T | null> => {
      const seq = ++sequenceRef.current;
      start(execOptions?.label);

      try {
        const result = await fn();
        // Discard stale responses if a newer request began
        if (seq !== sequenceRef.current) {
          return null;
        }

        const autoSuccess = execOptions?.autoSuccessState ?? true;
        stop(autoSuccess);
        execOptions?.onSuccess?.(result);
        return result;
      } catch (err: any) {
        if (seq !== sequenceRef.current) {
          return null;
        }

        const msg = err?.message || "Operation failed. Please try again.";
        stop(false, msg);
        execOptions?.onError?.(err);
        return null;
      }
    },
    [start, stop]
  );

  useEffect(() => {
    return () => {
      if (successTimerRef.current) clearTimeout(successTimerRef.current);
      if (opId) {
        globalContext.stopOperation(opId);
      }
    };
  }, [opId, globalContext]);

  return {
    isLoading: localLoading,
    isSuccess,
    isError,
    errorText,
    statusText,
    start,
    stop,
    execute,
    reset: () => {
      setLocalLoading(false);
      setIsSuccess(false);
      setIsError(false);
      setErrorText(null);
      setStatusText(defaultLabel || null);
    },
  };
}
