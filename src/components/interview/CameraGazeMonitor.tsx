"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import { Camera, CameraOff, Eye, EyeOff, ShieldAlert, CheckCircle2, Info } from "lucide-react";

interface CameraGazeMonitorProps {
  interviewId: string;
  isActive: boolean;
  onEventLogged?: (eventType: string, context: string) => void;
}

export const CameraGazeMonitor: React.FC<CameraGazeMonitorProps> = ({
  interviewId,
  isActive,
  onEventLogged,
}) => {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [permissionError, setPermissionError] = useState<string | null>(null);
  const [faceDetected, setFaceDetected] = useState<boolean>(true);
  const [multiFaceDetected, setMultiFaceDetected] = useState<boolean>(false);
  const [gazeStatus, setGazeStatus] = useState<"CENTER" | "LOOKING_AWAY" | "ABSENT" | "MULTI_FACE">("CENTER");
  const [anomalyWarning, setAnomalyWarning] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const absentStartTimeRef = useRef<number | null>(null);
  const lookAwayStartTimeRef = useRef<number | null>(null);
  const multiFaceStartTimeRef = useRef<number | null>(null);
  const lastLogTimeRef = useRef<number>(0);

  const logIntegrityEvent = useCallback(
    async (
      eventType: "CAMERA_ANOMALY" | "FACE_ABSENT" | "MULTI_FACE_DETECTED" | "AUDIO_ANOMALY",
      context: string,
      durationMs: number = 0
    ) => {
      const now = Date.now();
      // Throttle event logging to at most once every 10 seconds per category
      if (now - lastLogTimeRef.current < 10000) return;
      lastLogTimeRef.current = now;

      try {
        await fetch(`/api/interviews/${interviewId}/integrity-event`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            eventType,
            durationMs,
            context,
            severity: eventType === "MULTI_FACE_DETECTED" ? "MEDIUM" : eventType === "FACE_ABSENT" ? "MEDIUM" : "LOW",
            timestamp: now,
          }),
        });
        if (onEventLogged) onEventLogged(eventType, context);
      } catch (e) {
        console.warn("[CameraGazeMonitor] Event logging warning:", e);
      }
    },
    [interviewId, onEventLogged]
  );

  // Initialize Camera
  useEffect(() => {
    let currentStream: MediaStream | null = null;

    if (!isActive) {
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
        setStream(null);
      }
      return;
    }

    navigator.mediaDevices
      ?.getUserMedia({
        video: { width: { ideal: 320 }, height: { ideal: 240 }, facingMode: "user" },
        audio: false,
      })
      .then((s) => {
        currentStream = s;
        setStream(s);
        if (videoRef.current) {
          videoRef.current.srcObject = s;
          videoRef.current.play().catch(() => {});
        }
      })
      .catch((err) => {
        console.warn("[CameraGazeMonitor] Camera access not granted:", err.message);
        setPermissionError("Camera access not available. Assessment continues with verbal monitoring.");
      });

    return () => {
      if (currentStream) {
        currentStream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [isActive]);

  // On-Device Lightweight Video Frame Analysis (Every 1.5s)
  useEffect(() => {
    if (!stream || !isActive) return;

    const interval = setInterval(() => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState !== 4) return;

      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;

      ctx.drawImage(video, 0, 0, 80, 60);
      const frame = ctx.getImageData(0, 0, 80, 60);
      const data = frame.data;

      // Calculate luminance & center of mass to detect face presence, gross head orientation, & multi-face presence
      let totalLuminance = 0;
      let weightedX = 0;
      let skinPixels = 0;
      let leftSkin = 0;
      let centerSkin = 0;
      let rightSkin = 0;

      for (let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const lum = (r + g + b) / 3;
        totalLuminance += lum;

        // Simple skin tone heuristic: r > g > b with moderate saturation
        if (r > 60 && g > 40 && b > 20 && r > g && r - b > 15) {
          skinPixels++;
          const pixelIndex = i / 4;
          const x = pixelIndex % 80;
          weightedX += x;

          if (x < 28) leftSkin++;
          else if (x <= 52) centerSkin++;
          else rightSkin++;
        }
      }

      const avgLuminance = totalLuminance / (data.length / 4);
      const hasFace = skinPixels > 120 && avgLuminance > 25; // Skin cluster present and scene not pitch black
      const now = Date.now();

      // Check for dual face profile: substantial skin clusters on both left and right flanks with dip in center
      const isDualFlankSkin = leftSkin >= 70 && rightSkin >= 70 && centerSkin < 45;

      if (isDualFlankSkin) {
        if (!multiFaceStartTimeRef.current) {
          multiFaceStartTimeRef.current = now;
        } else if (now - multiFaceStartTimeRef.current > 6000) {
          setMultiFaceDetected(true);
          setGazeStatus("MULTI_FACE");
          setAnomalyWarning("Multiple faces or persons detected in camera frame. Please ensure you are alone.");
          logIntegrityEvent(
            "MULTI_FACE_DETECTED",
            "Multiple distinct face clusters detected in frame for >6s",
            now - multiFaceStartTimeRef.current
          );
        }
      } else {
        multiFaceStartTimeRef.current = null;
        setMultiFaceDetected(false);

        if (!hasFace) {
          setFaceDetected(false);
          setGazeStatus("ABSENT");

          if (!absentStartTimeRef.current) {
            absentStartTimeRef.current = now;
          } else if (now - absentStartTimeRef.current > 15000) {
            setAnomalyWarning("Candidate face not detected for >15 seconds. Please ensure camera is framed.");
            logIntegrityEvent(
              "FACE_ABSENT",
              "Face not detected in camera frame for 15+ seconds",
              now - absentStartTimeRef.current
            );
          }
        } else {
          setFaceDetected(true);
          absentStartTimeRef.current = null;

          // Estimate head orientation relative to center (80px width -> center is 40)
          const centerOfMassX = weightedX / (skinPixels || 1);
          const deviationFromCenter = Math.abs(centerOfMassX - 40);

          if (deviationFromCenter > 18) {
            // Prolonged look-away / head turned significantly left or right
            setGazeStatus("LOOKING_AWAY");
            if (!lookAwayStartTimeRef.current) {
              lookAwayStartTimeRef.current = now;
            } else if (now - lookAwayStartTimeRef.current > 12000) {
              setAnomalyWarning("Sustained head orientation away from assessment screen recorded.");
              logIntegrityEvent(
                "CAMERA_ANOMALY",
                "Prolonged attention deviation away from center screen (>12s)",
                now - lookAwayStartTimeRef.current
              );
            }
          } else {
            setGazeStatus("CENTER");
            lookAwayStartTimeRef.current = null;
            setAnomalyWarning(null);
          }
        }
      }
    }, 1500);

    return () => clearInterval(interval);
  }, [stream, isActive, logIntegrityEvent]);

  if (!isActive) return null;

  return (
    <div className="relative inline-flex items-center">
      {/* Hidden off-screen processing elements */}
      <video ref={videoRef} playsInline muted className="hidden" />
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
              : gazeStatus === "LOOKING_AWAY"
              ? "bg-amber-950/80 border-amber-500/40 text-amber-300"
              : gazeStatus === "MULTI_FACE"
              ? "bg-purple-950/80 border-purple-500/40 text-purple-300"
              : "bg-rose-950/80 border-rose-500/40 text-rose-300"
          }`}
          title="On-device attention monitoring active. Note: Eye direction is estimated and affected by lighting, screen size, and glasses."
        >
          {gazeStatus === "CENTER" ? (
            <Eye className="w-3.5 h-3.5 text-emerald-400" />
          ) : gazeStatus === "LOOKING_AWAY" ? (
            <Eye className="w-3.5 h-3.5 text-amber-400 animate-pulse" />
          ) : gazeStatus === "MULTI_FACE" ? (
            <ShieldAlert className="w-3.5 h-3.5 text-purple-400 animate-pulse" />
          ) : (
            <EyeOff className="w-3.5 h-3.5 text-rose-400 animate-pulse" />
          )}
          <span>
            {gazeStatus === "CENTER"
              ? "On-Device Proctoring: Active"
              : gazeStatus === "LOOKING_AWAY"
              ? "Attention Shift Detected"
              : gazeStatus === "MULTI_FACE"
              ? "Multiple Persons Detected"
              : "Face Out of Frame"}
          </span>
        </div>
      )}

      {/* Temporary Soft Notification for prolonged anomaly */}
      {anomalyWarning && (
        <div className="absolute top-10 left-0 sm:left-auto sm:right-0 z-30 w-72 p-2.5 rounded-xl bg-amber-950/90 border border-amber-800 text-amber-200 text-[11px] shadow-xl animate-in fade-in">
          <div className="flex items-start gap-2">
            <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <p className="leading-snug">{anomalyWarning}</p>
          </div>
        </div>
      )}
    </div>
  );
};
