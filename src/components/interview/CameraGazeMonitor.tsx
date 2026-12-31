"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import { Camera, CameraOff, Eye, EyeOff, ShieldAlert, Info, Smartphone, Loader2, ShieldCheck } from "lucide-react";
import { CameraController } from "@/lib/services/cameraController";
import {
  evaluateObjectPredictions,
  loadBrowserObjectDetector,
  type DetectorHealthState,
  type RawObjectPrediction,
} from "@/lib/vision/deviceObjectDetector";

interface CameraGazeMonitorProps {
  interviewId: string;
  isActive: boolean;
  detectPhones?: boolean;
  onEventLogged?: (eventType: string, context: string, severity?: string) => void;
  onDeviceDetected?: (deviceType: string, confidence: number) => void;
  onBaselineCalibrated?: (baseline: { x: number; y: number }) => void;
}

export const CameraGazeMonitor: React.FC<CameraGazeMonitorProps> = ({
  interviewId,
  isActive,
  detectPhones = true,
  onEventLogged,
  onDeviceDetected,
  onBaselineCalibrated,
}) => {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [permissionError, setPermissionError] = useState<string | null>(null);
  const [facePresence, setFacePresence] = useState<"AVAILABLE" | "LIMITED">("AVAILABLE");
  const [detectorStatus, setDetectorStatus] = useState<DetectorHealthState>(
    detectPhones ? "LOADING" : "UNAVAILABLE"
  );
  const [integritySummary, setIntegritySummary] = useState<"NORMAL" | "REVIEW_REQUIRED" | "LIMITED_EVIDENCE">("NORMAL");
  const [gazeStatus, setGazeStatus] = useState<
    "CENTER" | "LOOKING_AWAY" | "DOWNWARD_READING" | "ABSENT" | "MULTI_FACE" | "PHONE"
  >("CENTER");
  const [anomalyWarning, setAnomalyWarning] = useState<string | null>(null);
  const [isCalibrated, setIsCalibrated] = useState<boolean>(false);
  const [calibrationMode, setCalibrationMode] = useState<"active" | "low_light">("active");
  const [lastInferenceLatencyMs, setLastInferenceLatencyMs] = useState<number | null>(null);
  const [detectorNote, setDetectorNote] = useState<string>("Initializing on-device object model (COCO-SSD)...");

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const flippedCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const modelRef = useRef<any>(null);

  const absentStartTimeRef = useRef<number | null>(null);
  const lookAwayStartTimeRef = useRef<number | null>(null);
  const downwardStartTimeRef = useRef<number | null>(null);
  const multiFaceCountRef = useRef<number>(0);
  const calibrationStartTimeRef = useRef<number | null>(null);
  const phoneHistoryRef = useRef<boolean[]>([]);
  const lastLogTimeRef = useRef<Record<string, number>>({});
  const lastHealthReportAtRef = useRef<number>(0);

  const baselineSamplesRef = useRef<{ x: number; y: number }[]>([]);
  const baselineRef = useRef<{ x: number; y: number }>({ x: 50, y: 42 });
  const isCalibratedRef = useRef<boolean>(false);

  const onEventLoggedRef = useRef(onEventLogged);
  const onDeviceDetectedRef = useRef(onDeviceDetected);
  const onBaselineCalibratedRef = useRef(onBaselineCalibrated);

  useEffect(() => {
    onEventLoggedRef.current = onEventLogged;
    onDeviceDetectedRef.current = onDeviceDetected;
    onBaselineCalibratedRef.current = onBaselineCalibrated;
  }, [onEventLogged, onDeviceDetected, onBaselineCalibrated]);

  const logIntegrityEvent = useCallback(
    async (
      eventType: string,
      context: string,
      durationMs: number = 0,
      severity: string = "LOW",
      details?: Record<string, any>
    ) => {
      const now = Date.now();
      const last = lastLogTimeRef.current[eventType] || 0;
      if (now - last < 12000) return;
      lastLogTimeRef.current[eventType] = now;

      try {
        await fetch(`/api/interviews/${interviewId}/integrity-event`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            eventType,
            durationMs,
            context,
            severity,
            timestamp: now,
            details,
          }),
        });
        if (onEventLoggedRef.current) onEventLoggedRef.current(eventType, context, severity);
      } catch (e) {
        console.warn("[CameraGazeMonitor] Event logging warning:", e);
      }
    },
    [interviewId]
  );

  // Initialize real COCO-SSD model on the candidate's browser (strictly zero upload)
  useEffect(() => {
    if (!isActive || !detectPhones) {
      setDetectorStatus("UNAVAILABLE");
      setDetectorNote("Secondary device detection disabled for this policy mode.");
      return;
    }

    let cancelled = false;
    setDetectorStatus("LOADING");
    loadBrowserObjectDetector().then((res) => {
      if (cancelled) return;
      if (res.ok && res.model) {
        modelRef.current = res.model;
        setDetectorStatus("ACTIVE");
        setDetectorNote(`On-device COCO-SSD active (loaded in ${res.loadTimeMs}ms, zero raw frames uploaded)`);
        logIntegrityEvent(
          "DEVICE_DETECTOR_HEALTH",
          `COCO-SSD MobileNetV2 loaded in ${res.loadTimeMs}ms`,
          res.loadTimeMs,
          "INFO",
          { status: "ACTIVE", model: "coco-ssd:mobilenet_v2", loadTimeMs: res.loadTimeMs }
        );
      } else {
        modelRef.current = null;
        setDetectorStatus("UNAVAILABLE");
        setIntegritySummary((prev) => (prev === "NORMAL" ? "LIMITED_EVIDENCE" : prev));
        setDetectorNote(res.error || "On-device object detector unavailable; device presence outside browser cannot be observed.");
        logIntegrityEvent(
          "DEVICE_DETECTOR_HEALTH",
          `On-device object detector unavailable: ${res.error || "load failed"}`,
          res.loadTimeMs,
          "LOW",
          { status: "UNAVAILABLE", error: res.error || "load_failed" }
        );
      }
    });

    return () => {
      cancelled = true;
    };
  }, [isActive, detectPhones, logIntegrityEvent]);

  // Initialize Camera via unified CameraController
  useEffect(() => {
    let active = true;
    const controller = CameraController.getInstance();

    if (!isActive) {
      controller.setProctoringActive(false);
      setStream(null);
      if (videoRef.current) videoRef.current.srcObject = null;
      return;
    }

    controller.setProctoringActive(true);

    const initStream = async () => {
      let s = controller.getStream();
      if (!s) s = await controller.initialize({ forProctoring: true });
      if (!active) return;

      if (s) {
        setStream(s);
        if (videoRef.current) {
          videoRef.current.srcObject = s;
          videoRef.current.play().catch(() => {});
        }
      } else {
        const state = controller.getState();
        if (state.permissionState === "denied" || state.error) {
          setPermissionError("Camera unavailable. Assessment continues with verbal/text evidence.");
          setFacePresence("LIMITED");
          setIntegritySummary("LIMITED_EVIDENCE");
          logIntegrityEvent(
            "PROCTORING_PERMISSION_DENIED",
            "Camera access denied or unavailable.",
            0,
            "LOW"
          );
        }
      }
    };

    initStream();

    const unsubscribe = controller.subscribe((cState) => {
      if (!active) return;
      if (cState.streamState === "active") {
        const liveStream = controller.getStream();
        if (liveStream) {
          setStream(liveStream);
          if (videoRef.current && videoRef.current.srcObject !== liveStream) {
            videoRef.current.srcObject = liveStream;
            videoRef.current.play().catch(() => {});
          }
        }
      } else if (cState.streamState === "failed" || cState.streamState === "stopped") {
        setStream(null);
        setFacePresence("LIMITED");
        if (videoRef.current) videoRef.current.srcObject = null;
      }
    });

    return () => {
      active = false;
      unsubscribe();
      if (videoRef.current) videoRef.current.srcObject = null;
    };
  }, [isActive, logIntegrityEvent]);

  // Real Camera Frame Object Detection & Attention Estimation Loop (Every 1.6s, strictly local)
  useEffect(() => {
    if (!stream || !isActive) return;

    calibrationStartTimeRef.current = Date.now();
    baselineSamplesRef.current = [];
    isCalibratedRef.current = false;
    setIsCalibrated(false);
    setCalibrationMode("active");

    let runningInference = false;

    const tick = async () => {
      if (runningInference) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      const now = Date.now();
      const elapsedSinceStart = now - (calibrationStartTimeRef.current || now);

      if (!video || !canvas || video.readyState < 2 || video.videoWidth === 0) {
        if (video && stream && video.srcObject !== stream) {
          video.srcObject = stream;
          video.play().catch(() => {});
        }
        const hasLiveTrack = Boolean(
          stream && typeof stream.getVideoTracks === "function" && stream.getVideoTracks().some((t) => t.readyState === "live")
        );
        if (!isCalibratedRef.current && hasLiveTrack && elapsedSinceStart >= 3500) {
          baselineRef.current = { x: 50, y: 42 };
          isCalibratedRef.current = true;
          setIsCalibrated(true);
          setCalibrationMode("low_light");
          setFacePresence("LIMITED");
          onBaselineCalibratedRef.current?.(baselineRef.current);
        }
        return;
      }

      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;

      const frameW = 640;
      const frameH = 480;
      canvas.width = frameW;
      canvas.height = frameH;
      // Draw strictly the candidate's raw video feed (never mirrored UI or avatar)
      ctx.drawImage(video, 0, 0, frameW, frameH);

      // 1. Run trained COCO-SSD detector if loaded (replaces all naive rectangle/edge heuristics)
      const model = modelRef.current;
      if (model && detectPhones) {
        runningInference = true;
        try {
          const t0 = performance.now();
          let preds: RawObjectPrediction[] = await model.detect(canvas, 15, 0.3);
          let evaluated = evaluateObjectPredictions(preds, frameW, frameH);

          // Webcams/OS drivers occasionally mirror raw frames horizontally; if no phone found on native pass,
          // check an unmirrored canvas orientation cleanly so phones/logos aren't missed due to horizontal flip.
          if (!evaluated.confirmedPhone) {
            if (!flippedCanvasRef.current && typeof document !== "undefined") {
              flippedCanvasRef.current = document.createElement("canvas");
              flippedCanvasRef.current.width = frameW;
              flippedCanvasRef.current.height = frameH;
            }
            const fCanvas = flippedCanvasRef.current;
            const fCtx = fCanvas?.getContext("2d");
            if (fCanvas && fCtx) {
              fCtx.save();
              fCtx.setTransform(-1, 0, 0, 1, frameW, 0);
              fCtx.drawImage(canvas, 0, 0);
              fCtx.restore();
              const flipPreds: RawObjectPrediction[] = await model.detect(fCanvas, 15, 0.3);
              const flipEval = evaluateObjectPredictions(flipPreds, frameW, frameH);
              if (flipEval.confirmedPhone || (!evaluated.uncertainPhone && flipEval.uncertainPhone)) {
                evaluated = flipEval;
              }
            }
          }

          const detMs = Math.round(performance.now() - t0);
          setLastInferenceLatencyMs(detMs);

          // Periodic anonymized detector health ping every 30s
          if (now - lastHealthReportAtRef.current > 30000) {
            lastHealthReportAtRef.current = now;
            logIntegrityEvent(
              "DEVICE_DETECTOR_HEALTH",
              `Active COCO-SSD scan (${detMs}ms)`,
              detMs,
              "INFO",
              { status: "ACTIVE", latencyMs: detMs, classes: evaluated.detectedClasses.slice(0, 6) }
            );
          }

          // Multi-person presence via COCO-SSD "person" class (temporal consistency >= 2 scans)
          if (evaluated.personCount > 1) {
            multiFaceCountRef.current += 1;
            if (multiFaceCountRef.current >= 2) {
              setGazeStatus("MULTI_FACE");
              setIntegritySummary("REVIEW_REQUIRED");
              setAnomalyWarning("Multiple people detected in camera view; flagged for context review.");
              logIntegrityEvent(
                "MULTI_FACE_DETECTED",
                `Detected ${evaluated.personCount} person objects across consecutive scans`,
                0,
                "HIGH",
                { personCount: evaluated.personCount }
              );
            }
          } else {
            multiFaceCountRef.current = 0;
          }

          // Face / person presence and posture estimate using real person bounding box + luminance
          if (evaluated.personCount >= 1 && evaluated.primaryPersonBox) {
            setFacePresence("AVAILABLE");
            absentStartTimeRef.current = null;
            const [bx, by, bw, bh] = evaluated.primaryPersonBox;
            const cxPct = Math.round(((bx + bw / 2) / frameW) * 100);
            const cyPct = Math.round(((by + bh * 0.25) / frameH) * 100);

            if (!isCalibratedRef.current) {
              baselineSamplesRef.current.push({ x: cxPct, y: cyPct });
              if (baselineSamplesRef.current.length >= 2) {
                const ax = Math.round(baselineSamplesRef.current.reduce((a, b) => a + b.x, 0) / baselineSamplesRef.current.length);
                const ay = Math.round(baselineSamplesRef.current.reduce((a, b) => a + b.y, 0) / baselineSamplesRef.current.length);
                baselineRef.current = { x: ax, y: ay };
                isCalibratedRef.current = true;
                setIsCalibrated(true);
                setCalibrationMode("active");
                onBaselineCalibratedRef.current?.(baselineRef.current);
              }
            } else {
              const vShift = cyPct - baselineRef.current.y;
              const hShift = Math.abs(cxPct - baselineRef.current.x);
              if (vShift > 14 && hShift < 18) {
                if (!downwardStartTimeRef.current) downwardStartTimeRef.current = now;
                else if (now - downwardStartTimeRef.current > 4500) {
                  setGazeStatus("DOWNWARD_READING");
                  logIntegrityEvent("DOWNWARD_READING_DETECTED", "Sustained downward head posture (>4.5s)", now - downwardStartTimeRef.current, "LOW");
                }
              } else {
                downwardStartTimeRef.current = null;
              }
              if (hShift > 22) {
                if (!lookAwayStartTimeRef.current) lookAwayStartTimeRef.current = now;
                else if (now - lookAwayStartTimeRef.current > 10000) {
                  setGazeStatus("LOOKING_AWAY");
                }
              } else {
                lookAwayStartTimeRef.current = null;
              }
            }
          } else {
            setFacePresence("LIMITED");
            if (!absentStartTimeRef.current) absentStartTimeRef.current = now;
            else if (now - absentStartTimeRef.current > 12000) {
              setGazeStatus("ABSENT");
              setAnomalyWarning("Candidate presence not detected in frame (>12s).");
              logIntegrityEvent("FACE_ABSENT", "Person not detected in camera view for >12s", now - absentStartTimeRef.current, "MEDIUM");
            }
          }

          // Secondary Device Detection ("cell phone" class ONLY — zero geometric window/door guesses)
          const confirmedHit = evaluated.confirmedPhone;
          const history = phoneHistoryRef.current;
          history.push(Boolean(confirmedHit));
          if (history.length > 3) history.shift();
          const positiveInWindow = history.filter(Boolean).length;

          if (confirmedHit && (positiveInWindow >= 2 || confirmedHit.confidence >= 0.65)) {
            setGazeStatus("PHONE");
            setIntegritySummary("REVIEW_REQUIRED");
            setAnomalyWarning("Secondary mobile device observed in camera view (logged for human review; session continues).");
            logIntegrityEvent(
              "PHONE_DETECTED",
              `Mobile phone detected (class=cell phone, confidence=${confirmedHit.confidence})`,
              0,
              "HIGH",
              { confidence: confirmedHit.confidence, bbox: confirmedHit.bbox, latencyMs: detMs }
            );
            onDeviceDetectedRef.current?.("mobile_phone", confirmedHit.confidence);
          } else if (evaluated.uncertainPhone) {
            logIntegrityEvent(
              "POTENTIAL_DEVICE_UNCERTAIN",
              `Uncertain handheld electronics cue (${evaluated.uncertainPhone.confidence}) — insufficient for confirmed phone flag`,
              0,
              "LOW",
              { confidence: evaluated.uncertainPhone.confidence, bbox: evaluated.uncertainPhone.bbox }
            );
          } else if (evaluated.personCount === 1 && !downwardStartTimeRef.current && !lookAwayStartTimeRef.current) {
            setGazeStatus("CENTER");
            setAnomalyWarning(null);
          }
        } catch (err: any) {
          console.warn("[CameraGazeMonitor] Inference error:", err?.message || err);
        } finally {
          runningInference = false;
        }
      } else {
        // Model unavailable/loading: only run simple stream-readiness check, NEVER pretend phone detection works!
        if (!isCalibratedRef.current && elapsedSinceStart >= 3000) {
          isCalibratedRef.current = true;
          setIsCalibrated(true);
          setCalibrationMode("low_light");
        }
      }
    };

    const interval = setInterval(tick, 1600);
    return () => clearInterval(interval);
  }, [stream, isActive, detectPhones, logIntegrityEvent]);

  if (!isActive) return null;

  const cameraAvailable = Boolean(stream && !permissionError);

  return (
    <div className="relative inline-flex items-center gap-1.5 flex-wrap">
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        aria-hidden="true"
        className="w-[2px] h-[2px] opacity-0 pointer-events-none fixed bottom-0 right-0"
      />
      <canvas ref={canvasRef} width={480} height={360} className="hidden" />

      {/* 1. Camera Status */}
      <div
        className={`flex items-center gap-1 px-2 py-1 rounded-full border text-[10px] font-medium ${
          cameraAvailable
            ? "bg-slate-950/80 border-emerald-500/40 text-emerald-300"
            : "bg-slate-900 border-slate-700 text-slate-400"
        }`}
        title={permissionError || "Camera status"}
      >
        {cameraAvailable ? <Camera className="w-3 h-3 text-emerald-400" /> : <CameraOff className="w-3 h-3 text-slate-500" />}
        <span>Camera: {cameraAvailable ? "Active" : "Unavailable"}</span>
      </div>

      {/* 2. Face Presence Status */}
      <div
        className={`flex items-center gap-1 px-2 py-1 rounded-full border text-[10px] font-medium ${
          gazeStatus === "MULTI_FACE"
            ? "bg-purple-950/80 border-purple-500/40 text-purple-200"
            : facePresence === "AVAILABLE" && cameraAvailable
              ? "bg-slate-950/80 border-emerald-500/40 text-emerald-300"
              : "bg-amber-950/70 border-amber-500/40 text-amber-300"
        }`}
        title={isCalibrated ? `Posture baseline (${calibrationMode})` : "Calibrating presence..."}
      >
        {gazeStatus === "MULTI_FACE" ? (
          <ShieldAlert className="w-3 h-3 text-purple-400" />
        ) : facePresence === "AVAILABLE" && cameraAvailable ? (
          <Eye className="w-3 h-3 text-emerald-400" />
        ) : (
          <EyeOff className="w-3 h-3 text-amber-400" />
        )}
        <span>
          Face:{" "}
          {gazeStatus === "MULTI_FACE"
            ? "Multiple"
            : facePresence === "AVAILABLE" && cameraAvailable
              ? "Available"
              : "Limited"}
        </span>
      </div>

      {/* 3. Honest Secondary Device Detection Status (NEVER claims Active if model unavailable!) */}
      <div
        className={`flex items-center gap-1 px-2 py-1 rounded-full border text-[10px] font-medium ${
          gazeStatus === "PHONE"
            ? "bg-rose-950/90 border-rose-500/60 text-rose-200"
            : detectorStatus === "ACTIVE"
              ? "bg-slate-950/80 border-emerald-500/40 text-emerald-300"
              : detectorStatus === "LOADING"
                ? "bg-indigo-950/70 border-indigo-500/40 text-indigo-200"
                : "bg-slate-900 border-slate-700 text-slate-400"
        }`}
        title={`${detectorNote}${lastInferenceLatencyMs ? ` (${lastInferenceLatencyMs}ms/frame)` : ""}`}
      >
        {detectorStatus === "LOADING" ? (
          <Loader2 className="w-3 h-3 animate-spin text-indigo-400" />
        ) : (
          <Smartphone className={`w-3 h-3 ${gazeStatus === "PHONE" ? "text-rose-400 animate-bounce" : detectorStatus === "ACTIVE" ? "text-emerald-400" : "text-slate-500"}`} />
        )}
        <span>
          Device Detector:{" "}
          {gazeStatus === "PHONE"
            ? "Phone Observed"
            : detectorStatus === "ACTIVE"
              ? "Active"
              : detectorStatus === "LOADING"
                ? "Loading"
                : "Unavailable"}
        </span>
      </div>

      {/* 4. Assessment Integrity Status */}
      <div
        className={`hidden md:flex items-center gap-1 px-2 py-1 rounded-full border text-[10px] font-medium ${
          integritySummary === "REVIEW_REQUIRED"
            ? "bg-amber-950/80 border-amber-500/50 text-amber-200"
            : integritySummary === "LIMITED_EVIDENCE"
              ? "bg-slate-900 border-slate-700 text-slate-300"
              : "bg-slate-950/80 border-slate-800 text-slate-300"
        }`}
      >
        <ShieldCheck className="w-3 h-3 text-indigo-400" />
        <span>
          Integrity:{" "}
          {integritySummary === "REVIEW_REQUIRED"
            ? "Review required"
            : integritySummary === "LIMITED_EVIDENCE"
              ? "Limited evidence"
              : "Normal"}
        </span>
      </div>

      {anomalyWarning && (
        <div className="absolute top-10 left-0 sm:left-auto sm:right-0 z-30 w-72 p-2.5 rounded-xl bg-amber-950/95 border border-amber-800 text-amber-200 text-[11px] shadow-xl animate-in fade-in">
          <div className="flex items-start gap-2">
            <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <p className="leading-snug">{anomalyWarning}</p>
          </div>
        </div>
      )}
    </div>
  );
};
