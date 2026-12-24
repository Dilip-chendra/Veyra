"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import { Camera, CameraOff, Eye, EyeOff, ShieldAlert, CheckCircle2, Info, Smartphone } from "lucide-react";
import { CameraController } from "@/lib/services/cameraController";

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
  const [faceDetected, setFaceDetected] = useState<boolean>(true);
  const [multiFaceDetected, setMultiFaceDetected] = useState<boolean>(false);
  const [phoneDetected, setPhoneDetected] = useState<boolean>(false);
  const [gazeStatus, setGazeStatus] = useState<
    "CENTER" | "LOOKING_AWAY" | "DOWNWARD_READING" | "ABSENT" | "MULTI_FACE" | "PHONE"
  >("CENTER");
  const [anomalyWarning, setAnomalyWarning] = useState<string | null>(null);
  const [isCalibrated, setIsCalibrated] = useState<boolean>(false);
  const [calibrationMode, setCalibrationMode] = useState<"active" | "low_light">("active");

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const absentStartTimeRef = useRef<number | null>(null);
  const lookAwayStartTimeRef = useRef<number | null>(null);
  const downwardStartTimeRef = useRef<number | null>(null);
  const multiFaceStartTimeRef = useRef<number | null>(null);
  const calibrationStartTimeRef = useRef<number | null>(null);
  const phoneDetectionFramesRef = useRef<number>(0);
  const lastLogTimeRef = useRef<Record<string, number>>({});

  // Baseline posture calibration values
  const baselineSamplesRef = useRef<{ x: number; y: number }[]>([]);
  const baselineRef = useRef<{ x: number; y: number }>({ x: 40, y: 30 });
  const isCalibratedRef = useRef<boolean>(false);

  // Keep volatile callbacks/state in refs so camera/calibration effects never reset on parent timer ticks
  const onEventLoggedRef = useRef(onEventLogged);
  const onDeviceDetectedRef = useRef(onDeviceDetected);
  const onBaselineCalibratedRef = useRef(onBaselineCalibrated);
  const phoneDetectedRef = useRef(phoneDetected);

  useEffect(() => {
    onEventLoggedRef.current = onEventLogged;
    onDeviceDetectedRef.current = onDeviceDetected;
    onBaselineCalibratedRef.current = onBaselineCalibrated;
    phoneDetectedRef.current = phoneDetected;
  }, [onEventLogged, onDeviceDetected, onBaselineCalibrated, phoneDetected]);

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
      // Throttle event logging to at most once every 10 seconds per category
      if (now - last < 10000) return;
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

  // Initialize Camera via unified CameraController
  useEffect(() => {
    let active = true;
    const controller = CameraController.getInstance();

    if (!isActive) {
      controller.setProctoringActive(false);
      setStream(null);
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
      return;
    }

    controller.setProctoringActive(true);

    const initStream = async () => {
      let s = controller.getStream();
      if (!s) {
        s = await controller.initialize({ forProctoring: true });
      }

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
          setPermissionError("Camera access not available. Assessment continues with verbal monitoring.");
          logIntegrityEvent(
            "PROCTORING_PERMISSION_DENIED",
            "Camera access denied or device unavailable. Proceeding with audio & behavioral monitoring.",
            0,
            "LOW"
          );
        }
      }
    };

    initStream();

    // Subscribe to stream changes from CameraController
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
        if (videoRef.current) {
          videoRef.current.srcObject = null;
        }
      }
    });

    return () => {
      active = false;
      unsubscribe();
      // Unhook only the video element. Shared camera tracks remain managed by CameraController.
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
    };
  }, [isActive, logIntegrityEvent]);

  // On-Device Lightweight Video Frame Analysis (Every 1.1s)
  useEffect(() => {
    if (!stream || !isActive) return;

    calibrationStartTimeRef.current = Date.now();
    baselineSamplesRef.current = [];
    isCalibratedRef.current = false;
    setIsCalibrated(false);
    setCalibrationMode("active");

    const interval = setInterval(() => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      const now = Date.now();
      const elapsedSinceStart = now - (calibrationStartTimeRef.current || now);

      if (!video || !canvas || video.readyState < 2 || video.videoWidth === 0) {
        // Ensure active video element begins playing & never remains stuck on "Calibrating..."
        if (video && stream && video.srcObject !== stream) {
          video.srcObject = stream;
          video.play().catch(() => {});
        }
        const hasLiveTrack = Boolean(
          stream && typeof stream.getVideoTracks === "function" && stream.getVideoTracks().some((t) => t.readyState === "live")
        );
        if (!isCalibratedRef.current && hasLiveTrack && elapsedSinceStart >= 3500) {
          baselineRef.current = { x: 40, y: 28 };
          isCalibratedRef.current = true;
          setIsCalibrated(true);
          setCalibrationMode("low_light");
          setFaceDetected(true);
          setGazeStatus("CENTER");
          logIntegrityEvent(
            "PROCTORING_BASELINE_SET",
            "Baseline posture calibrated (stream-ready adaptive): Center (40, 28)",
            0,
            "INFO"
          );
          onBaselineCalibratedRef.current?.(baselineRef.current);
        }
        return;
      }

      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;

      ctx.drawImage(video, 0, 0, 80, 60);
      const frame = ctx.getImageData(0, 0, 80, 60);
      const data = frame.data;

      let totalLuminance = 0;
      let totalLumSq = 0;
      let weightedX = 0;
      let weightedY = 0;
      let skinPixels = 0;
      let centerForegroundX = 0;
      let centerForegroundY = 0;
      let centerForegroundCount = 0;
      let leftSkin = 0;
      let centerSkin = 0;
      let rightSkin = 0;

      // Lower quadrant high-contrast edge counter (for handheld mobile phone detection)
      let lowerQuadrantEdges = 0;
      let darkRectangularCluster = 0;

      for (let y = 0; y < 60; y++) {
        for (let x = 0; x < 80; x++) {
          const idx = (y * 80 + x) * 4;
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];
          const lum = (r + g + b) / 3;
          totalLuminance += lum;
          totalLumSq += lum * lum;

          // Inclusive human skin & indoor warm/cool tone heuristic
          const maxCh = Math.max(r, g, b);
          const minCh = Math.min(r, g, b);
          const isSkin =
            r > 42 &&
            g > 28 &&
            b > 16 &&
            r >= g - 4 &&
            r > b + 6 &&
            maxCh - minCh > 8;
          if (isSkin) {
            skinPixels++;
            weightedX += x;
            weightedY += y;

            if (x < 28) leftSkin++;
            else if (x <= 52) centerSkin++;
            else rightSkin++;
          }

          if (x >= 18 && x <= 62 && y >= 8 && y <= 50 && lum > 14) {
            centerForegroundX += x * lum;
            centerForegroundY += y * lum;
            centerForegroundCount += lum;
          }

          // Check lower quadrant (y > 34) for dark rectangular handheld device or bright screen
          if (y > 34 && x >= 15 && x <= 65) {
            if (x < 79) {
              const nextIdx = (y * 80 + (x + 1)) * 4;
              const nextLum = (data[nextIdx] + data[nextIdx + 1] + data[nextIdx + 2]) / 3;
              if (Math.abs(lum - nextLum) > 45) {
                lowerQuadrantEdges++;
              }
            }
            if (lum < 28 && !isSkin) {
              darkRectangularCluster++;
            }
          }
        }
      }

      const pixelCount = data.length / 4;
      const avgLuminance = totalLuminance / pixelCount;
      const variance = Math.max(0, totalLumSq / pixelCount - avgLuminance * avgLuminance);
      const hasSkinFace = skinPixels >= 55 && avgLuminance > 14;
      const hasContrastPresence = variance > 35 && avgLuminance > 10 && centerForegroundCount > 0;
      const hasFace = hasSkinFace || hasContrastPresence;

      // Dual face flank check (requires confident skin clusters)
      const isDualFlankSkin = leftSkin >= 70 && rightSkin >= 70 && centerSkin < 40;

      if (isDualFlankSkin) {
        if (!multiFaceStartTimeRef.current) {
          multiFaceStartTimeRef.current = now;
        } else if (now - multiFaceStartTimeRef.current > 5000) {
          setMultiFaceDetected(true);
          setGazeStatus("MULTI_FACE");
          setAnomalyWarning("Multiple individuals detected in camera frame. Please ensure you are alone.");
          logIntegrityEvent(
            "MULTI_FACE_DETECTED",
            "Multiple distinct face profiles observed in camera frame for >5s",
            now - multiFaceStartTimeRef.current,
            "HIGH"
          );
        }
        return;
      }

      multiFaceStartTimeRef.current = null;
      setMultiFaceDetected(false);

      // Guarantee calibration never hangs indefinitely if camera stream is active
      if (!isCalibratedRef.current && elapsedSinceStart >= 3800) {
        const samples = baselineSamplesRef.current;
        if (samples.length > 0) {
          const avgX = samples.reduce((acc, p) => acc + p.x, 0) / samples.length;
          const avgY = samples.reduce((acc, p) => acc + p.y, 0) / samples.length;
          baselineRef.current = { x: Math.round(avgX), y: Math.round(avgY) };
          setCalibrationMode(hasSkinFace ? "active" : "low_light");
        } else {
          baselineRef.current = { x: 40, y: 28 };
          setCalibrationMode("low_light");
        }
        isCalibratedRef.current = true;
        setIsCalibrated(true);
        setFaceDetected(true);
        setGazeStatus("CENTER");
        logIntegrityEvent(
          "PROCTORING_BASELINE_SET",
          `Baseline posture calibrated (${hasSkinFace ? "standard" : "low-light adaptive"}): Center (${baselineRef.current.x}, ${baselineRef.current.y})`,
          0,
          "INFO"
        );
        onBaselineCalibrated?.(baselineRef.current);
      }

      if (!hasFace) {
        setFaceDetected(false);
        setGazeStatus("ABSENT");
        downwardStartTimeRef.current = null;
        lookAwayStartTimeRef.current = null;

        if (!absentStartTimeRef.current) {
          absentStartTimeRef.current = now;
        } else if (now - absentStartTimeRef.current > 12000) {
          setAnomalyWarning("Face not detected in camera frame. Please keep camera centered.");
          logIntegrityEvent(
            "FACE_ABSENT",
            "Candidate face not detected for >12 seconds",
            now - absentStartTimeRef.current,
            "MEDIUM"
          );
        }
        return;
      }

      setFaceDetected(true);
      absentStartTimeRef.current = null;

      const centerOfMassX = hasSkinFace
        ? weightedX / (skinPixels || 1)
        : centerForegroundX / (centerForegroundCount || 1);
      const centerOfMassY = hasSkinFace
        ? weightedY / (skinPixels || 1)
        : centerForegroundY / (centerForegroundCount || 1);

      // Posture Baseline Calibration (first 3 stable frames -> ~3.3s)
      if (!isCalibratedRef.current && baselineSamplesRef.current.length < 3) {
        baselineSamplesRef.current.push({ x: centerOfMassX, y: centerOfMassY });
        if (baselineSamplesRef.current.length === 3) {
          const avgX =
            baselineSamplesRef.current.reduce((acc, p) => acc + p.x, 0) / 3;
          const avgY =
            baselineSamplesRef.current.reduce((acc, p) => acc + p.y, 0) / 3;
          baselineRef.current = { x: Math.round(avgX), y: Math.round(avgY) };
          setCalibrationMode(hasSkinFace ? "active" : "low_light");
          isCalibratedRef.current = true;
          setIsCalibrated(true);
          setGazeStatus("CENTER");
          logIntegrityEvent(
            "PROCTORING_BASELINE_SET",
            `Baseline posture calibrated: Center (${baselineRef.current.x}, ${baselineRef.current.y})`,
            0,
            "INFO"
          );
          onBaselineCalibratedRef.current?.(baselineRef.current);
        }
        return;
      }

      // 1. Mobile Phone / Handheld Device In-Frame Analysis
      if (detectPhones) {
        // High density of sharp rectangular edges and dark/screen cluster in lower frame
        const phoneHeuristicScore =
          (lowerQuadrantEdges > 75 ? 0.4 : 0) +
          (darkRectangularCluster > 85 ? 0.35 : 0) +
          (centerOfMassY > baselineRef.current.y + 6 ? 0.15 : 0);

        if (phoneHeuristicScore >= 0.55) {
          phoneDetectionFramesRef.current++;
          if (phoneDetectionFramesRef.current >= 2) {
            setPhoneDetected(true);
            setGazeStatus("PHONE");
            setAnomalyWarning(
              "Potential secondary electronic device observed. Please keep mobile devices out of view."
            );
            logIntegrityEvent(
              "PHONE_DETECTED",
              "Secondary mobile device detected in camera field of view across consecutive frames",
              0,
              "HIGH",
              { confidence: phoneHeuristicScore, edges: lowerQuadrantEdges }
            );
            onDeviceDetectedRef.current?.("mobile_phone", phoneHeuristicScore);
          }
        } else {
          phoneDetectionFramesRef.current = Math.max(0, phoneDetectionFramesRef.current - 1);
          if (phoneDetectionFramesRef.current === 0) {
            setPhoneDetected(false);
          }
        }
      }

      // 2. Downward Reading Glances (looking down at phone/desk while facing screen)
      const verticalDownwardShift = centerOfMassY - baselineRef.current.y;
      const horizontalShift = Math.abs(centerOfMassX - baselineRef.current.x);

      if (verticalDownwardShift > 9 && horizontalShift < 14) {
        // Looking down towards desk or lap
        if (!downwardStartTimeRef.current) {
          downwardStartTimeRef.current = now;
        } else if (now - downwardStartTimeRef.current > 4000) {
          setGazeStatus("DOWNWARD_READING");
          logIntegrityEvent(
            "DOWNWARD_READING_DETECTED",
            "Sustained downward reading glance (>4s) detected during technical session",
            now - downwardStartTimeRef.current,
            "LOW",
            { verticalShift: Math.round(verticalDownwardShift) }
          );
        }
        return;
      } else {
        downwardStartTimeRef.current = null;
      }

      // 3. Horizontal Gaze / Look-Away Deviation
      if (horizontalShift > 18) {
        setGazeStatus("LOOKING_AWAY");
        if (!lookAwayStartTimeRef.current) {
          lookAwayStartTimeRef.current = now;
        } else if (now - lookAwayStartTimeRef.current > 10000) {
          setAnomalyWarning("Sustained head orientation away from assessment screen recorded.");
          logIntegrityEvent(
            "CAMERA_ANOMALY",
            "Prolonged attention deviation away from center screen (>10s)",
            now - lookAwayStartTimeRef.current,
            "LOW"
          );
        }
      } else {
        if (!phoneDetectedRef.current) {
          setGazeStatus("CENTER");
          lookAwayStartTimeRef.current = null;
          setAnomalyWarning(null);
        }
      }
    }, 1100);

    return () => clearInterval(interval);
  }, [stream, isActive, detectPhones, logIntegrityEvent]);

  if (!isActive) return null;

  return (
    <div className="relative inline-flex items-center">
      {/* Offscreen non-hidden processing canvas & video so Chromium continuously decodes frames */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        aria-hidden="true"
        className="w-[2px] h-[2px] opacity-0 pointer-events-none fixed bottom-0 right-0"
      />
      <canvas ref={canvasRef} width={80} height={60} className="hidden" />

      {/* Proctoring Status Pill */}
      {permissionError ? (
        <div
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-900 border border-slate-800 text-[11px] text-slate-400"
          title={permissionError}
        >
          <CameraOff className="w-3.5 h-3.5 text-slate-500" />
          <span>Camera: Disabled</span>
        </div>
      ) : (
        <div
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-medium backdrop-blur-md transition-colors ${
            gazeStatus === "CENTER"
              ? "bg-slate-950/80 border-emerald-500/40 text-emerald-300"
              : gazeStatus === "DOWNWARD_READING"
              ? "bg-amber-950/80 border-amber-500/40 text-amber-300"
              : gazeStatus === "LOOKING_AWAY"
              ? "bg-amber-950/80 border-amber-500/40 text-amber-300"
              : gazeStatus === "PHONE"
              ? "bg-rose-950/80 border-rose-500/60 text-rose-300 shadow-sm shadow-rose-900/50"
              : gazeStatus === "MULTI_FACE"
              ? "bg-purple-950/80 border-purple-500/40 text-purple-300"
              : "bg-rose-950/80 border-rose-500/40 text-rose-300"
          }`}
          title="On-device attention monitoring active. Note: Eye direction is estimated and affected by lighting, screen size, and glasses."
        >
          {gazeStatus === "CENTER" ? (
            <Eye className="w-3.5 h-3.5 text-emerald-400" />
          ) : gazeStatus === "PHONE" ? (
            <Smartphone className="w-3.5 h-3.5 text-rose-400 animate-bounce" />
          ) : gazeStatus === "DOWNWARD_READING" ? (
            <Eye className="w-3.5 h-3.5 text-amber-400" />
          ) : gazeStatus === "LOOKING_AWAY" ? (
            <Eye className="w-3.5 h-3.5 text-amber-400 animate-pulse" />
          ) : gazeStatus === "MULTI_FACE" ? (
            <ShieldAlert className="w-3.5 h-3.5 text-purple-400 animate-pulse" />
          ) : (
            <EyeOff className="w-3.5 h-3.5 text-rose-400 animate-pulse" />
          )}
          <span>
            {gazeStatus === "CENTER"
              ? isCalibrated
                ? calibrationMode === "low_light"
                  ? "Proctoring: Low-Light Mode"
                  : "Face & Gaze Active"
                : "Calibrating..."
              : gazeStatus === "PHONE"
              ? "Secondary Device Alert"
              : gazeStatus === "DOWNWARD_READING"
              ? "Downward Focus Noted"
              : gazeStatus === "LOOKING_AWAY"
              ? "Attention Shift Detected"
              : gazeStatus === "MULTI_FACE"
              ? "Multiple Persons Detected"
              : "Face Out of Frame"}
          </span>
        </div>
      )}

      {/* Temporary Notification for anomaly */}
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
