/**
 * tests/emergency_production_recovery.test.mjs
 *
 * Emergency Production Recovery Test Suite
 * Validates:
 * 1. Camera preview & authoritative boolean states (permissionGranted, streamAvailable, videoTrackLive, previewConnected, previewPlaying, candidateCameraEnabled, proctoringCaptureActive)
 * 2. Microphone diagnostic telemetry service (audio context, track status, RMS energy, chunks)
 * 3. High-precision acoustic echo rejection (no false positives when candidate repeats question keywords while AI is silent)
 * 4. Finish Answer grace period for in-flight audio packets
 * 5. Authoritative 15-state interview lifecycle machine & dynamic avatar badge synchronization
 * 6. Turn-scoped error clearing (no conflicting "Speaking • Welcome" and "We couldn't recognize your response")
 * 7. Developer Diagnostics Drawer integration & source contracts
 */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { AudioIsolationService } from "../src/lib/services/audioIsolationService.ts";
import { CameraController } from "../src/lib/services/cameraController.ts";
import { MicrophoneDiagnosticService } from "../src/lib/services/microphoneDiagnosticService.ts";

test("PHASE P0.1: CameraController Authoritative Boolean States & Preview Activation", async () => {
  const controller = CameraController.getInstance();

  // Mock navigator and mediaDevices in Node environment
  const mockTrack = {
    id: "mock_camera_track_001",
    kind: "video",
    readyState: "live",
    enabled: true,
    stop: () => { mockTrack.readyState = "ended"; },
    addEventListener: () => {},
    removeEventListener: () => {},
  };

  const mockStream = {
    active: true,
    getTracks: () => [mockTrack],
    getVideoTracks: () => [mockTrack],
    addTrack: () => {},
    removeTrack: () => {},
  };

  await controller.initialize({
    stream: mockStream,
    enablePreview: true,
  });

  const state = controller.getState();
  assert.equal(state.permissionGranted, true, "permissionGranted must be true");
  assert.equal(state.streamAvailable, true, "streamAvailable must be true");
  assert.equal(state.videoTrackLive, true, "videoTrackLive must be true");
  assert.equal(state.candidateCameraEnabled, true, "candidateCameraEnabled must be true when enablePreview is true");

  // Verify preview attachment
  const mockVideoEl = {
    srcObject: null,
    play: async () => {},
    pause: () => {},
    setAttribute: () => {},
  };

  await controller.attachPreview(mockVideoEl);
  const attachedState = controller.getState();
  assert.equal(attachedState.previewConnected, true, "previewConnected must be true after attachPreview");

  // Detaching preview element must NOT kill the video track
  controller.detachPreview(mockVideoEl);
  assert.equal(mockTrack.readyState, "live", "Detaching preview must NOT end the shared video track");
  assert.equal(controller.getState().streamAvailable, true, "Stream remains available after preview detach");

  controller.stopAll();
});

test("PHASE P0.2: MicrophoneDiagnosticService Telemetry & State Tracking", () => {
  const micService = MicrophoneDiagnosticService.getInstance();
  const initial = micService.getDiagnostics();

  assert.ok(typeof initial.permission === "string", "permission must be string");
  assert.ok(typeof initial.inputAudioLevel === "number", "inputAudioLevel must be number");
  assert.ok(typeof initial.chunksTransmitted === "number", "chunksTransmitted must be number");

  // Simulate audio track update
  const mockAudioTrack = {
    id: "mock_mic_track_001",
    label: "Studio USB Microphone",
    kind: "audio",
    readyState: "live",
    muted: false,
    enabled: true,
  };

  micService.updateTrack(mockAudioTrack);
  micService.updateAudioContextState("running", 16000);
  micService.recordAudioFrame(0.45, 4096, true);

  const updated = micService.getDiagnostics();
  assert.equal(updated.deviceLabel, "Studio USB Microphone");
  assert.equal(updated.trackActive, true);
  assert.equal(updated.trackMuted, false);
  assert.equal(updated.audioContextState, "running");
  assert.equal(updated.sampleRate, 16000);
  assert.equal(updated.chunksTransmitted >= 1, true);
  assert.equal(updated.bytesTransmitted >= 4096, true);
  assert.equal(updated.inputAudioLevel, 0.45);
});

test("PHASE P0.3: High-Precision Acoustic Echo Model Never Drops Genuine Answers", () => {
  const question = "Can you describe your experience designing fault-tolerant distributed systems with Kafka and Cassandra?";
  const sources = [question];

  // Exact question repeated by laptop speaker echo
  assert.equal(
    AudioIsolationService.isAcousticEcho(
      "Can you describe your experience designing fault-tolerant distributed systems with Kafka and Cassandra?",
      sources
    ),
    true,
    "Exact question echo should be flagged"
  );

  // Substantial contiguous echo chunk (>= 25 characters)
  assert.equal(
    AudioIsolationService.isAcousticEcho(
      "experience designing fault-tolerant distributed systems",
      sources
    ),
    true,
    "Long contiguous phrase from question should be flagged as echo"
  );

  // Genuine candidate answer repeating technical keywords from question
  const candidateAnswer = "Sure, regarding fault-tolerant distributed systems, in my previous role I architected a Kafka pipeline with Cassandra for event sourcing.";
  assert.equal(
    AudioIsolationService.isAcousticEcho(candidateAnswer, sources),
    false,
    "Genuine candidate response repeating question keywords must NEVER be flagged as echo"
  );

  // Short single-word or technical answers
  assert.equal(AudioIsolationService.isAcousticEcho("Kafka", sources), false);
  assert.equal(AudioIsolationService.isAcousticEcho("Cassandra", sources), false);
  assert.equal(AudioIsolationService.isAcousticEcho("Yes, absolutely.", sources), false);
});

test("PHASE P0.4: Audio Isolation Gating When AI Interviewer is Silent", () => {
  // When AI is not speaking and cooldown has expired, capture should NOT be suppressed
  const isAiSpeaking = false;
  const lastAiSpeechEndTime = Date.now() - 5000; // 5 seconds ago
  const cooldownMs = 1500;

  assert.equal(
    AudioIsolationService.shouldSuppressCapture(isAiSpeaking, lastAiSpeechEndTime, cooldownMs),
    false,
    "Microphone capture must NOT be suppressed when AI has been silent for 5 seconds"
  );

  // When AI is actively speaking, capture MUST be suppressed
  assert.equal(
    AudioIsolationService.shouldSuppressCapture(true, lastAiSpeechEndTime, cooldownMs),
    true,
    "Microphone capture must be suppressed while AI is speaking"
  );

  // When AI just stopped speaking within cooldown (decay window), capture MUST be suppressed
  assert.equal(
    AudioIsolationService.shouldSuppressCapture(false, Date.now() - 200, cooldownMs),
    true,
    "Microphone capture must be suppressed during acoustic decay cooldown"
  );
});

test("PHASE P0.5, P0.6, P0.7: Authoritative State Transitions & Avatar Synchronization Contract in LiveRoom", () => {
  const liveRoomPath = path.resolve(process.cwd(), "src/components/interview/LiveRoom.tsx");
  const liveRoomContent = fs.readFileSync(liveRoomPath, "utf-8");

  // 1. Authoritative state declaration
  assert.match(
    liveRoomContent,
    /const\s*\[authoritativeState,\s*setAuthoritativeState\]\s*=\s*useState<AuthoritativeInterviewState>/,
    "LiveRoom must declare authoritativeState state"
  );

  // 2. Authoritative state synchronization effect
  assert.match(
    liveRoomContent,
    /setAuthoritativeState\(nextState\)/,
    "LiveRoom must synchronize authoritativeState"
  );

  // 3. Avatar behaviorState synchronization preventing stuck "Speaking • Welcome"
  assert.match(
    liveRoomContent,
    /case\s*"INTERVIEWER_SPEAKING":\s*setBehaviorState\(isWelcomePlaying\s*\?\s*"INTRODUCING"\s*:\s*"QUESTIONING"\)/,
    "Elena badge must transition to QUESTIONING if isWelcomePlaying is false"
  );

  assert.match(
    liveRoomContent,
    /case\s*"WAITING_FOR_CANDIDATE":\s*case\s*"CANDIDATE_SPEAKING":\s*case\s*"TRANSCRIBING":\s*setBehaviorState\("LISTENING"\)/,
    "Elena badge must transition to LISTENING while waiting or candidate speaking"
  );

  assert.match(
    liveRoomContent,
    /case\s*"PROCESSING_RESPONSE":\s*setBehaviorState\("THINKING"\)/,
    "Elena badge must transition to THINKING while evaluating response"
  );

  // 4. Turn-scoped error clearing in useCartesiaSTT
  const useCartesiaPath = path.resolve(process.cwd(), "src/hooks/useCartesiaSTT.ts");
  const useCartesiaContent = fs.readFileSync(useCartesiaPath, "utf-8");

  assert.match(
    useCartesiaContent,
    /if\s*\(isAiSpeaking\)\s*\{\s*setError\(null\)/,
    "useCartesiaSTT must automatically clear stale errors when AI speaks"
  );

  assert.match(
    useCartesiaContent,
    /case\s*"turn\.start":[\s\S]*?setError\(null\)/,
    "useCartesiaSTT must clear errors when new turn starts"
  );

  // 5. Finish Answer grace period in useCartesiaSTT
  assert.match(
    useCartesiaContent,
    /if\s*\(vadRef\.current\.hasSpoken\(\)\)\s*\{[\s\S]*?setTimeout\(/,
    "finishAnswer must provide grace period for in-flight audio when VAD detected speech"
  );
});

test("PHASE P0.8 & SECTION 12: Developer Diagnostics Drawer Integration", () => {
  const drawerPath = path.resolve(process.cwd(), "src/components/interview/DeveloperDiagnosticsDrawer.tsx");
  assert.equal(fs.existsSync(drawerPath), true, "DeveloperDiagnosticsDrawer.tsx must exist");

  const drawerContent = fs.readFileSync(drawerPath, "utf-8");

  // Verify all 6 mandatory diagnostic sections from prompt
  assert.match(drawerContent, /1\.\s*CAMERA\s*SUBSYSTEM/, "Must display CAMERA section");
  assert.match(drawerContent, /2\.\s*MICROPHONE\s*SUBSYSTEM/, "Must display MICROPHONE section");
  assert.match(drawerContent, /3\.\s*SPEECH\s*RECOGNITION/, "Must display SPEECH RECOGNITION section");
  assert.match(drawerContent, /4\.\s*AI\s*INTERVIEW\s*BRAIN/, "Must display AI section");
  assert.match(drawerContent, /5\.\s*TEXT-TO-SPEECH/, "Must display TTS section");
  assert.match(drawerContent, /6\.\s*CONVERSATION\s*&\s*INTEGRITY/, "Must display CONVERSATION section");

  // Verify LiveRoom embeds DeveloperDiagnosticsDrawer
  const liveRoomPath = path.resolve(process.cwd(), "src/components/interview/LiveRoom.tsx");
  const liveRoomContent = fs.readFileSync(liveRoomPath, "utf-8");

  assert.match(
    liveRoomContent,
    /<DeveloperDiagnosticsDrawer[\s\S]*?isOpen=\{isDiagnosticsOpen\}/,
    "LiveRoom must render DeveloperDiagnosticsDrawer"
  );

  assert.match(
    liveRoomContent,
    /Ctrl\+Shift\+D/,
    "LiveRoom must support Ctrl+Shift+D keyboard shortcut for Diagnostics"
  );
});
