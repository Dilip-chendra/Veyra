import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { CameraController } from "../src/lib/services/cameraController.ts";

// Mock MediaStreamTrack implementation for Node environment
class MockMediaStreamTrack {
  constructor() {
    this.kind = "video";
    this.enabled = true;
    this.readyState = "live";
    this.label = "Integrated HD Camera (04f2:b6d9)";
    this.onended = null;
    this.onmute = null;
    this.onunmute = null;
  }

  getSettings() {
    return { deviceId: "mock_cam_device_1" };
  }

  stop() {
    this.readyState = "ended";
    if (typeof this.onended === "function") {
      this.onended(new Event("ended"));
    }
  }
}

// Mock MediaStream implementation for Node environment
class MockMediaStream {
  constructor(tracks = [new MockMediaStreamTrack()]) {
    this.tracks = tracks;
  }
  get active() {
    return this.tracks.some((t) => t.readyState === "live");
  }
  getVideoTracks() {
    return this.tracks.filter((t) => t.kind === "video");
  }
  getTracks() {
    return [...this.tracks];
  }
}

// Mock HTMLVideoElement
class MockHTMLVideoElement {
  constructor() {
    this.srcObject = null;
    this.muted = false;
    this.playsInline = false;
    this.autoplay = false;
    this.played = false;
  }

  async play() {
    this.played = true;
    return Promise.resolve();
  }
}

test("CRITERION 1: CameraController Singleton & Authoritative Initial State", () => {
  const instance1 = CameraController.getInstance();
  const instance2 = CameraController.getInstance();
  assert.equal(instance1, instance2, "CameraController must be a single shared instance");

  const state = instance1.getState();
  assert.ok(state, "Initial state must be defined");
  assert.ok(["unknown", "prompt", "granted", "denied"].includes(state.permissionState));
  assert.ok(["inactive", "initializing", "active", "failed", "stopped"].includes(state.streamState));
  assert.ok(["live", "muted", "ended", "disabled", "none"].includes(state.trackState));
  assert.ok(["enabled", "disabled"].includes(state.broadcastState));
  assert.ok(["active", "inactive", "permission_required", "unavailable"].includes(state.proctoringState));
});

test("CRITERION 2: Preflight Stream Retention & Instant Room Entry Without Re-prompt", async () => {
  const controller = CameraController.getInstance();
  controller.stopAll();

  const mockTrack = new MockMediaStreamTrack();
  const preflightStream = new MockMediaStream([mockTrack]);

  // Global window stream simulation
  globalThis.window = globalThis.window || {};
  globalThis.window.__veyraLocalCameraStream = preflightStream;

  // Initialize with the preflight stream
  const acquiredStream = await controller.initialize({
    stream: preflightStream,
    enablePreview: true,
  });

  assert.equal(acquiredStream, preflightStream, "Must reuse preflight stream without prompting");
  const state = controller.getState();
  assert.equal(state.streamState, "active");
  assert.equal(state.trackState, "live");
  assert.equal(state.permissionState, "granted");
  assert.equal(state.broadcastState, "enabled");
  assert.equal(state.deviceLabel, "Integrated HD Camera (04f2:b6d9)");
  assert.equal(state.deviceId, "mock_cam_device_1");
  assert.equal(state.error, null);
});

test("CRITERION 3: Single MediaStream Instance Shared Between Preview and Proctoring (Zero Duplication)", async () => {
  const controller = CameraController.getInstance();
  const activeStream = controller.getStream();
  assert.ok(activeStream, "Must have active stream from preflight");

  // Proctoring activates
  await controller.setProctoringActive(true);
  const stateAfterProctoring = controller.getState();
  assert.equal(stateAfterProctoring.proctoringState, "active");

  // Stream used by proctoring is the EXACT same instance as preview
  const proctoringStream = controller.getStream();
  assert.equal(proctoringStream, activeStream, "Proctoring and preview must share exact same stream instance");
});

test("CRITERION 4: Candidate Toggling Preview OFF Keeps Proctoring Track Live", async () => {
  const controller = CameraController.getInstance();
  const videoEl = new MockHTMLVideoElement();

  await controller.attachPreview(videoEl);
  assert.equal(videoEl.srcObject, controller.getStream());

  // Candidate turns off camera preview
  controller.disablePreview();

  const state = controller.getState();
  assert.equal(state.broadcastState, "disabled", "Broadcast/preview state must be disabled");
  assert.equal(state.previewState, "unavailable");

  // CRITICAL: Because proctoringState is active, the track MUST NOT be stopped or disabled!
  const track = controller.getVideoTrack();
  assert.ok(track, "Track must remain present");
  assert.equal(track.readyState, "live", "Track must remain live for proctoring");
  assert.equal(track.enabled, true, "Track must remain enabled for proctoring");
});

test("CRITERION 5: Candidate Toggling Preview ON Re-attaches Immediately Without Re-prompt", async () => {
  const controller = CameraController.getInstance();
  const videoEl = new MockHTMLVideoElement();

  await controller.enablePreview();
  await controller.attachPreview(videoEl);

  const state = controller.getState();
  assert.equal(state.broadcastState, "enabled");
  assert.equal(state.streamState, "active");
  assert.equal(state.trackState, "live");
  assert.equal(state.previewState, "playing");
  assert.equal(videoEl.srcObject, controller.getStream());
});

test("CRITERION 6: Detaching Preview Element Does Not Terminate Shared Camera Stream", async () => {
  const controller = CameraController.getInstance();
  const videoEl = new MockHTMLVideoElement();
  await controller.attachPreview(videoEl);

  // Detach preview
  controller.detachPreview(videoEl);
  assert.equal(videoEl.srcObject, null, "Preview element srcObject must be cleared");

  // Shared stream still active
  const stream = controller.getStream();
  assert.ok(stream, "Shared stream must remain active");
  assert.equal(stream.active, true);
});

test("CRITERION 7: Track Ended Event (Camera Disconnected) Transitions State to Failed with Helpful Error", () => {
  const controller = CameraController.getInstance();
  const track = controller.getVideoTrack();
  assert.ok(track);

  // Simulate hardware disconnection
  track.stop();

  const state = controller.getState();
  assert.equal(state.trackState, "ended");
  assert.equal(state.streamState, "failed");
  assert.equal(state.previewState, "unavailable");
  assert.ok(state.error?.includes("Camera disconnected"), "Must display hardware disconnection error");
  assert.equal(controller.getStream(), null, "Stream must be cleared upon disconnection");
});

test("CRITERION 8: Browser Permission Revocation Immediately Halts Streams and Sets Denied", async () => {
  const controller = CameraController.getInstance();
  const mockTrack = new MockMediaStreamTrack();
  const mockStream = new MockMediaStream([mockTrack]);

  await controller.initialize({
    stream: mockStream,
    enablePreview: true,
  });

  // Simulate internal revocation handler
  controller["handlePermissionRevocation"]();

  const state = controller.getState();
  assert.equal(state.permissionState, "denied");
  assert.equal(state.streamState, "stopped");
  assert.ok(state.error?.includes("revoked"), "Must display permission revoked error message");
  assert.equal(mockTrack.readyState, "ended", "All tracks must be stopped on revocation");
});

test("CRITERION 9: Multiple Preview Elements Attach Safely with Autoplay Handling", async () => {
  const controller = CameraController.getInstance();
  const mockTrack = new MockMediaStreamTrack();
  const mockStream = new MockMediaStream([mockTrack]);

  await controller.initialize({
    stream: mockStream,
    enablePreview: true,
  });

  const el1 = new MockHTMLVideoElement();
  const el2 = new MockHTMLVideoElement();

  await controller.attachPreview(el1);
  await controller.attachPreview(el2);

  assert.equal(el1.srcObject, mockStream);
  assert.equal(el2.srcObject, mockStream);
  assert.equal(el1.muted, true);
  assert.equal(el2.muted, true);
  assert.equal(el1.played, true);
  assert.equal(el2.played, true);
});

test("CRITERION 10: Complete Termination with stopAll() Releases All Hardware Resources", () => {
  const controller = CameraController.getInstance();
  controller.stopAll();

  const state = controller.getState();
  assert.equal(state.streamState, "stopped");
  assert.equal(state.trackState, "ended");
  assert.equal(state.broadcastState, "disabled");
  assert.equal(state.previewState, "unavailable");
  assert.equal(state.proctoringState, "inactive");
  assert.equal(controller.getStream(), null);
  assert.equal(globalThis.window?.__veyraLocalCameraStream, undefined);
});

test("CRITERION 11: LiveRoom Source Code Contract Integrity", () => {
  const liveRoomPath = path.join(process.cwd(), "src", "components", "interview", "LiveRoom.tsx");
  const liveRoomCode = fs.readFileSync(liveRoomPath, "utf-8");

  // Must maintain existing test contract strings
  assert.ok(
    liveRoomCode.includes("const [isCameraActive, setIsCameraActive] = useState<boolean>(false);"),
    "Contract: isCameraActive default state declaration must be preserved"
  );
  assert.ok(
    liveRoomCode.includes("Enable Camera Preview"),
    "Contract: 'Enable Camera Preview' text must be present for accessibility and audit assertions"
  );
  assert.ok(
    liveRoomCode.includes("candidateVideoRef.current.srcObject = null"),
    "Contract: candidateVideoRef.current.srcObject = null must be present for cleanup assertions"
  );
  assert.ok(
    liveRoomCode.includes("{isCameraActive && ("),
    "Contract: Candidate PIP must be wrapped in {isCameraActive && ("
  );

  // Must consume unified CameraController
  assert.ok(
    liveRoomCode.includes("useCameraController"),
    "LiveRoom must import and consume useCameraController hook"
  );
  assert.ok(
    liveRoomCode.includes("togglePreview: toggleCameraPreviewController"),
    "LiveRoom must delegate camera toggle to controller"
  );
  assert.ok(
    liveRoomCode.includes("attachPreview: attachCameraPreview"),
    "LiveRoom must delegate video mounting to controller"
  );
});

test("CRITERION 12: SecureAssessmentModal Preflight Retains Camera Stream", () => {
  const modalPath = path.join(process.cwd(), "src", "components", "interview", "SecureAssessmentModal.tsx");
  const modalCode = fs.readFileSync(modalPath, "utf-8");

  assert.ok(
    modalCode.includes("__veyraLocalCameraStream"),
    "SecureAssessmentModal must store acquired camera stream in __veyraLocalCameraStream"
  );
  assert.ok(
    modalCode.includes("CameraController.getInstance().initialize"),
    "SecureAssessmentModal must register stream with CameraController singleton"
  );
  assert.ok(
    !modalCode.includes("stream.getTracks().forEach((t) => t.stop())"),
    "SecureAssessmentModal must NEVER immediately kill the acquired preflight camera stream"
  );
});

test("CRITERION 13: CameraGazeMonitor Consumes Shared CameraController Stream Without Collisions", () => {
  const gazePath = path.join(process.cwd(), "src", "components", "interview", "CameraGazeMonitor.tsx");
  const gazeCode = fs.readFileSync(gazePath, "utf-8");

  assert.ok(
    gazeCode.includes("CameraController.getInstance()"),
    "CameraGazeMonitor must acquire camera stream through CameraController"
  );
  assert.ok(
    gazeCode.includes("controller.setProctoringActive(true)"),
    "CameraGazeMonitor must register proctoring activity with CameraController"
  );
  assert.ok(
    !gazeCode.includes("currentStream.getTracks().forEach((t) => t.stop())"),
    "CameraGazeMonitor must not kill shared tracks on local re-render"
  );
});

test("CRITERION 14: React Strict Mode Idempotency Simulation", async () => {
  const controller = CameraController.getInstance();
  const mockTrack = new MockMediaStreamTrack();
  const stream = new MockMediaStream([mockTrack]);

  // Simulate double-mount
  const p1 = controller.initialize({ stream: stream, enablePreview: true });
  const p2 = controller.initialize({ stream: stream, enablePreview: true });

  const [s1, s2] = await Promise.all([p1, p2]);
  assert.equal(s1, s2, "Concurrent initialization calls must resolve to identical stream");
  assert.equal(s1?.active, true);
  assert.equal(controller.getState().streamState, "active");
});
