import { useState, useEffect, useCallback } from "react";

/**
 * CameraController — Centralized Single Source of Truth for Video Media Lifecycle.
 *
 * Synchronizes:
 * 1. Browser permission state
 * 2. MediaStream creation and single-instance reuse
 * 3. MediaStreamTrack lifecycle (live, muted, ended, disabled)
 * 4. Candidate video preview elements
 * 5. On-device proctoring and integrity inspection
 * 6. Device change and permission revocation recovery
 */

export type CameraPermissionState = "unknown" | "prompt" | "granted" | "denied";
export type CameraStreamState = "inactive" | "initializing" | "active" | "failed" | "stopped";
export type CameraTrackState = "live" | "muted" | "ended" | "disabled" | "none";
export type CameraPreviewState = "connected" | "playing" | "unavailable";
export type CameraBroadcastState = "enabled" | "disabled";
export type CameraProctoringState = "active" | "inactive" | "permission_required" | "unavailable";

export interface CameraState {
  // Authoritative Separate Statuses (Section 3 Requirement)
  permissionGranted: boolean;
  streamAvailable: boolean;
  videoTrackLive: boolean;
  previewConnected: boolean;
  previewPlaying: boolean;
  candidateCameraEnabled: boolean;
  proctoringCaptureActive: boolean;

  permissionState: CameraPermissionState;
  streamState: CameraStreamState;
  trackState: CameraTrackState;
  previewState: CameraPreviewState;
  broadcastState: CameraBroadcastState;
  proctoringState: CameraProctoringState;
  deviceLabel: string;
  deviceId: string | null;
  error: string | null;
}

export type CameraStateListener = (state: CameraState) => void;

export class CameraController {
  private static instance: CameraController | null = null;

  private state: CameraState = {
    permissionGranted: false,
    streamAvailable: false,
    videoTrackLive: false,
    previewConnected: false,
    previewPlaying: false,
    candidateCameraEnabled: false,
    proctoringCaptureActive: false,
    permissionState: "unknown",
    streamState: "inactive",
    trackState: "none",
    previewState: "unavailable",
    broadcastState: "disabled",
    proctoringState: "inactive",
    deviceLabel: "",
    deviceId: null,
    error: null,
  };

  private stream: MediaStream | null = null;
  private listeners: Set<CameraStateListener> = new Set();
  private initPromise: Promise<MediaStream | null> | null = null;
  private previewElements: Set<HTMLVideoElement> = new Set();
  private permissionStatus: PermissionStatus | null = null;

  private constructor() {
    this.inspectInitialPermission();
    this.bindDeviceChange();
  }

  public static getInstance(): CameraController {
    if (!CameraController.instance) {
      if (typeof window !== "undefined") {
        const w = window as unknown as { __veyraCameraController?: CameraController };
        if (!w.__veyraCameraController) {
          w.__veyraCameraController = new CameraController();
        }
        CameraController.instance = w.__veyraCameraController;
      } else {
        CameraController.instance = new CameraController();
      }
    }
    return CameraController.instance;
  }

  public getState(): CameraState {
    const streamAvailable = Boolean(this.stream && this.stream.active);
    const videoTrack = this.stream?.getVideoTracks()[0];
    const videoTrackLive = Boolean(
      videoTrack && videoTrack.readyState === "live" && videoTrack.enabled !== false
    );
    const permissionGranted = this.state.permissionState === "granted";
    const previewConnected =
      this.previewElements.size > 0 &&
      (this.state.previewState === "connected" || this.state.previewState === "playing");
    const previewPlaying = this.state.previewState === "playing";
    const candidateCameraEnabled = this.state.broadcastState === "enabled";
    const proctoringCaptureActive = this.state.proctoringState === "active";

    return {
      ...this.state,
      permissionGranted,
      streamAvailable,
      videoTrackLive,
      previewConnected,
      previewPlaying,
      candidateCameraEnabled,
      proctoringCaptureActive,
    };
  }

  public subscribe(listener: CameraStateListener): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    const currentState = this.getState();
    for (const listener of this.listeners) {
      try {
        listener(currentState);
      } catch (err) {
        console.warn("[CameraController] Listener error:", err);
      }
    }
  }

  private inspectInitialPermission() {
    if (typeof navigator === "undefined" || !navigator.permissions?.query) return;

    try {
      navigator.permissions
        .query({ name: "camera" as PermissionName })
        .then((status) => {
          this.permissionStatus = status;
          this.updatePermissionState(status.state as "granted" | "denied" | "prompt");

          status.onchange = () => {
            this.updatePermissionState(status.state as "granted" | "denied" | "prompt");
            if (status.state === "denied") {
              this.handlePermissionRevocation();
            }
          };
        })
        .catch(() => {
          // Camera permission query not supported in some browsers
        });
    } catch {
      // Ignore permission query failure
    }
  }

  private updatePermissionState(perm: "granted" | "denied" | "prompt") {
    let next: CameraPermissionState = "unknown";
    if (perm === "granted") next = "granted";
    else if (perm === "denied") next = "denied";
    else if (perm === "prompt") next = "prompt";

    if (this.state.permissionState !== next) {
      this.state.permissionState = next;
      this.notify();
    }
  }

  private bindDeviceChange() {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.addEventListener) return;

    try {
      navigator.mediaDevices.addEventListener("devicechange", async () => {
        console.log("[CameraController] Device change detected");
        // Verify if active camera was disconnected
        if (this.stream) {
          const track = this.stream.getVideoTracks()[0];
          if (!track || track.readyState === "ended") {
            this.handleDeviceDisconnected();
          } else {
            // Check if track's device still exists in enumerateDevices
            const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
            const videoDevices = devices.filter((d) => d.kind === "videoinput");
            if (videoDevices.length === 0) {
              this.handleDeviceDisconnected();
            }
          }
        }
      });
    } catch {
      // Ignore listener error
    }
  }

  private bindTrackEvents(track: MediaStreamTrack) {
    track.onended = () => {
      console.warn("[CameraController] Video track ended unexpectedly");
      this.handleDeviceDisconnected();
    };

    track.onmute = () => {
      console.log("[CameraController] Video track muted");
      this.state.trackState = "muted";
      this.notify();
    };

    track.onunmute = () => {
      console.log("[CameraController] Video track unmuted (live)");
      this.state.trackState = "live";
      this.notify();
    };
  }

  private handleDeviceDisconnected() {
    this.state.trackState = "ended";
    this.state.streamState = "failed";
    this.state.previewState = "unavailable";
    this.state.error = "Camera disconnected. Please reconnect your video device.";
    this.stream = null;
    if (typeof window !== "undefined") {
      delete (window as unknown as { __veyraLocalCameraStream?: MediaStream }).__veyraLocalCameraStream;
    }
    this.notify();
  }

  private handlePermissionRevocation() {
    const revocationError = "Camera permission was revoked. Please allow camera access in browser settings.";
    this.stopAll();
    this.state.permissionState = "denied";
    this.state.error = revocationError;
    this.notify();
  }

  /**
   * Initializes or reuses the authoritative camera stream.
   * Exactly one initialization runs at any moment, avoiding concurrent device lock conflicts.
   */
  public async initialize(options: {
    enablePreview?: boolean;
    forProctoring?: boolean;
    stream?: MediaStream;
  } = {}): Promise<MediaStream | null> {
    // 1. Check if provided stream is live and valid
    if (options.stream && options.stream.active) {
      const track = options.stream.getVideoTracks()[0];
      if (track && track.readyState === "live") {
        this.stream = options.stream;
        this.bindTrackEvents(track);
        this.state.permissionState = "granted";
        this.state.streamState = "active";
        this.state.trackState = "live";
        this.state.deviceLabel = track.label || "Connected Camera";
        this.state.deviceId = (typeof track.getSettings === "function" ? track.getSettings().deviceId : null) || null;
        this.state.error = null;
        if (options.enablePreview !== false) {
          this.state.broadcastState = "enabled";
        }
        if (options.forProctoring) {
          this.state.proctoringState = "active";
        }
        if (typeof window !== "undefined") {
          (window as unknown as { __veyraLocalCameraStream?: MediaStream }).__veyraLocalCameraStream = this.stream;
        }
        this.notify();
        return this.stream;
      }
    }

    // 2. Check existing active stream
    if (this.stream && this.stream.active) {
      const track = this.stream.getVideoTracks()[0];
      if (track && track.readyState === "live") {
        track.enabled = true;
        this.state.permissionState = "granted";
        this.state.streamState = "active";
        this.state.trackState = "live";
        this.state.deviceLabel = track.label || "Connected Camera";
        this.state.deviceId = (typeof track.getSettings === "function" ? track.getSettings().deviceId : null) || null;
        this.state.error = null;
        if (options.enablePreview !== false) {
          this.state.broadcastState = "enabled";
        }
        if (options.forProctoring) {
          this.state.proctoringState = "active";
        }
        this.notify();
        return this.stream;
      }
    }

    // 3. Check globally preserved stream (e.g. from preflight)
    if (typeof window !== "undefined") {
      const globalStream = (window as unknown as { __veyraLocalCameraStream?: MediaStream }).__veyraLocalCameraStream;
      if (globalStream && globalStream.active) {
        const track = globalStream.getVideoTracks()[0];
        if (track && track.readyState === "live") {
          this.stream = globalStream;
          this.bindTrackEvents(track);
          this.state.permissionState = "granted";
          this.state.streamState = "active";
          this.state.trackState = "live";
          this.state.deviceLabel = track.label || "Connected Camera";
          this.state.deviceId = (typeof track.getSettings === "function" ? track.getSettings().deviceId : null) || null;
          this.state.error = null;
          if (options.enablePreview !== false) {
            this.state.broadcastState = "enabled";
          }
          if (options.forProctoring) {
            this.state.proctoringState = "active";
          }
          this.notify();
          return this.stream;
        }
      }
    }

    // 4. Return in-flight promise if already initializing
    if (this.initPromise) {
      return this.initPromise;
    }

    this.state.streamState = "initializing";
    this.state.error = null;
    this.notify();

    this.initPromise = (async () => {
      try {
        if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
          throw new Error("getUserMedia is not supported on this platform.");
        }

        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 640 },
            height: { ideal: 480 },
            facingMode: "user",
          },
          audio: false,
        });

        const track = stream.getVideoTracks()[0];
        if (!track || track.readyState !== "live") {
          throw new Error("Acquired camera track is not live.");
        }

        this.stream = stream;
        this.bindTrackEvents(track);

        this.state.permissionState = "granted";
        this.state.streamState = "active";
        this.state.trackState = "live";
        this.state.deviceLabel = track.label || "Connected Camera";
        this.state.deviceId = (typeof track.getSettings === "function" ? track.getSettings().deviceId : null) || null;
        this.state.error = null;

        if (options.enablePreview !== false) {
          this.state.broadcastState = "enabled";
        }
        if (options.forProctoring) {
          this.state.proctoringState = "active";
        }

        if (typeof window !== "undefined") {
          (window as unknown as { __veyraLocalCameraStream?: MediaStream }).__veyraLocalCameraStream = stream;
        }

        // Re-attach to any mounted preview elements
        for (const el of this.previewElements) {
          this.attachPreview(el);
        }

        this.notify();
        return stream;
      } catch (err: any) {
        const errName = err?.name || "";
        console.warn("[CameraController] getUserMedia error:", errName, err.message);

        if (errName === "NotAllowedError" || errName === "PermissionDeniedError") {
          this.state.permissionState = "denied";
          this.state.error = "Camera permission was denied. Please allow camera permissions in your browser.";
        } else if (errName === "NotFoundError" || errName === "DevicesNotFoundError") {
          this.state.error = "No camera found on your system. Please connect a camera and try again.";
        } else if (errName === "NotReadableError" || errName === "TrackStartError") {
          this.state.error = "Camera is currently in use by another application. Please close other video tools.";
        } else {
          this.state.error = err.message || "Failed to initialize camera.";
        }

        this.state.streamState = "failed";
        this.state.trackState = "none";
        this.state.previewState = "unavailable";
        this.notify();
        return null;
      } finally {
        this.initPromise = null;
      }
    })();

    return this.initPromise;
  }

  /**
   * Safely mounts an HTMLVideoElement to the active camera stream.
   * Handles autoplay policies, playsInline, muting, and video.play() promises.
   */
  public async attachPreview(videoElement: HTMLVideoElement): Promise<void> {
    if (!videoElement) return;

    this.previewElements.add(videoElement);

    if (!this.stream || !this.stream.active) {
      this.state.previewState = "unavailable";
      this.notify();
      return;
    }

    try {
      videoElement.muted = true;
      videoElement.playsInline = true;
      videoElement.autoplay = true;

      if (videoElement.srcObject !== this.stream) {
        videoElement.srcObject = this.stream;
      }

      const playPromise = videoElement.play();
      if (playPromise !== undefined) {
        await playPromise.catch((err) => {
          console.warn("[CameraController] Preview play() error:", err.message);
        });
      }

      this.state.previewState = "playing";
      this.notify();
    } catch (err: any) {
      console.warn("[CameraController] Failed to attach preview to video element:", err);
      this.state.previewState = "unavailable";
      this.notify();
    }
  }

  /**
   * Detaches preview video elements without stopping shared proctoring streams.
   */
  public detachPreview(videoElement?: HTMLVideoElement) {
    if (videoElement) {
      try {
        videoElement.srcObject = null;
      } catch {}
      this.previewElements.delete(videoElement);
    } else {
      for (const el of this.previewElements) {
        try {
          el.srcObject = null;
        } catch {}
      }
      this.previewElements.clear();
    }

    this.state.previewState = "unavailable";
    this.notify();
  }

  /**
   * Toggles Candidate Video Preview visibility.
   * Does NOT kill proctoring streams if assessment monitoring is active.
   */
  public async togglePreview(): Promise<void> {
    if (this.state.broadcastState === "enabled" && this.state.streamState === "active") {
      this.disablePreview();
    } else {
      await this.enablePreview();
    }
  }

  public async enablePreview(): Promise<void> {
    this.state.broadcastState = "enabled";
    if (this.state.streamState !== "active" || !this.stream?.active) {
      await this.initialize({ enablePreview: true });
    } else {
      const track = this.stream.getVideoTracks()[0];
      if (track) track.enabled = true;
      this.state.trackState = "live";
      for (const el of this.previewElements) {
        this.attachPreview(el);
      }
      this.notify();
    }
  }

  public disablePreview(): void {
    this.state.broadcastState = "disabled";
    this.state.previewState = "unavailable";

    // If proctoring is NOT active, we can disable the track
    if (this.state.proctoringState !== "active") {
      if (this.stream) {
        const track = this.stream.getVideoTracks()[0];
        if (track) track.enabled = false;
        this.state.trackState = "disabled";
      }
    }

    this.notify();
  }

  public async setProctoringActive(active: boolean): Promise<void> {
    this.state.proctoringState = active ? "active" : "inactive";
    if (active && (!this.stream || !this.stream.active)) {
      await this.initialize({ forProctoring: true });
    }
    this.notify();
  }

  public async recoverDevice(): Promise<MediaStream | null> {
    this.stopAll();
    this.state.error = null;
    return this.initialize({ enablePreview: true });
  }

  public getStream(): MediaStream | null {
    return this.stream && this.stream.active ? this.stream : null;
  }

  public getVideoTrack(): MediaStreamTrack | null {
    if (!this.stream || !this.stream.active) return null;
    const track = this.stream.getVideoTracks()[0];
    return track || null;
  }

  /**
   * Complete termination on session end. Releases all camera hardware.
   */
  public stopAll(): void {
    this.detachPreview();

    if (this.stream) {
      this.stream.getTracks().forEach((track) => {
        try {
          track.onended = null;
          track.onmute = null;
          track.onunmute = null;
          track.stop();
        } catch {}
      });
      this.stream = null;
    }

    if (typeof window !== "undefined") {
      delete (window as unknown as { __veyraLocalCameraStream?: MediaStream }).__veyraLocalCameraStream;
    }

    this.state.streamState = "stopped";
    this.state.trackState = "ended";
    this.state.broadcastState = "disabled";
    this.state.previewState = "unavailable";
    this.state.proctoringState = "inactive";
    this.notify();
  }
}

/**
 * React Hook for consuming the unified CameraController state and actions.
 */
export function useCameraController() {
  const controller = CameraController.getInstance();
  const [cameraState, setCameraState] = useState<CameraState>(() => controller.getState());

  useEffect(() => {
    return controller.subscribe((next) => {
      setCameraState(next);
    });
  }, [controller]);

  const initialize = useCallback(
    (options?: { enablePreview?: boolean; forProctoring?: boolean; stream?: MediaStream }) => {
      return controller.initialize(options);
    },
    [controller]
  );

  const togglePreview = useCallback(() => controller.togglePreview(), [controller]);
  const enablePreview = useCallback(() => controller.enablePreview(), [controller]);
  const disablePreview = useCallback(() => controller.disablePreview(), [controller]);
  const attachPreview = useCallback((el: HTMLVideoElement) => controller.attachPreview(el), [controller]);
  const detachPreview = useCallback((el?: HTMLVideoElement) => controller.detachPreview(el), [controller]);
  const recoverDevice = useCallback(() => controller.recoverDevice(), [controller]);
  const setProctoringActive = useCallback((active: boolean) => controller.setProctoringActive(active), [controller]);
  const getStream = useCallback(() => controller.getStream(), [controller]);
  const stopAll = useCallback(() => controller.stopAll(), [controller]);

  const isCameraActive =
    cameraState.candidateCameraEnabled &&
    cameraState.streamAvailable &&
    cameraState.videoTrackLive;

  return {
    cameraState,
    isCameraActive,
    permissionGranted: cameraState.permissionGranted,
    streamAvailable: cameraState.streamAvailable,
    videoTrackLive: cameraState.videoTrackLive,
    previewConnected: cameraState.previewConnected,
    previewPlaying: cameraState.previewPlaying,
    candidateCameraEnabled: cameraState.candidateCameraEnabled,
    proctoringCaptureActive: cameraState.proctoringCaptureActive,
    controller,
    initialize,
    togglePreview,
    enablePreview,
    disablePreview,
    attachPreview,
    detachPreview,
    recoverDevice,
    setProctoringActive,
    getStream,
    stopAll,
  };
}
