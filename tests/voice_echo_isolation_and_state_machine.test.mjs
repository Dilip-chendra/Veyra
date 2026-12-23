import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { AudioIsolationService } from "../src/lib/services/audioIsolationService.ts";
import { VoiceActivityDetector } from "../src/lib/services/voiceActivityDetector.ts";

test("1. No digital loopback: useCartesiaManagedAgent routes ScriptProcessor through 0-gain mute node & tracks AEC constraints", () => {
  const src = fs.readFileSync(path.resolve("src/hooks/useCartesiaManagedAgent.ts"), "utf8");
  assert.match(src, /const muteNode = ctx\.createGain\(\)/);
  assert.match(src, /muteNode\.gain\.setValueAtTime\(0,\s*ctx\.currentTime\)/);
  assert.match(src, /processor\.connect\(muteNode\);\s*muteNode\.connect\(ctx\.destination\)/);
  assert.doesNotMatch(src, /processor\.connect\(ctx\.destination\)/);
  assert.match(src, /echoCancellation:\s*true/);
  assert.match(src, /noiseSuppression:\s*true/);
  assert.match(src, /autoGainControl:\s*true/);
  assert.match(src, /applyConstraints\(/);
  assert.match(src, /AudioIsolationService\.shouldSuppressPlaybackBleed/);
});

test("2. Screen share & mic permission enforce echoCancellation and block system audio capture", () => {
  const liveRoomSrc = fs.readFileSync(path.resolve("src/components/interview/LiveRoom.tsx"), "utf8");
  const modalSrc = fs.readFileSync(path.resolve("src/components/interview/SecureAssessmentModal.tsx"), "utf8");
  assert.match(liveRoomSrc, /getDisplayMedia\(\{[^}]*video:\s*true[^}]*audio:\s*false/);
  assert.match(liveRoomSrc, /stream\.getAudioTracks\(\)/);
  assert.match(liveRoomSrc, /echoCancellation:\s*true/);
  assert.match(modalSrc, /echoCancellation:\s*true/);
  assert.match(liveRoomSrc, /Take your time\. Let me know when you're ready\./);
});

test("3. VoiceController isolates Managed Agent, Replay TTS, and standalone Ink-2 STT behind unified verification", () => {
  const vcSrc = fs.readFileSync(path.resolve("src/components/voice/VoiceController.tsx"), "utf8");
  assert.match(vcSrc, /acceptCandidateUtterance/);
  assert.match(vcSrc, /isExternalPlaybackActive:\s*isTtsPlaying/);
  assert.match(vcSrc, /recentInterviewerTextsRef/);
  assert.match(vcSrc, /lastCandidateAcceptedRef/);
  // Must filter managed agent transcripts through acceptCandidateUtterance rather than raw passthrough
  assert.match(vcSrc, /const verified = acceptCandidateUtterance\(text,\s*"managed_agent"\)/);
  assert.match(vcSrc, /const verified = acceptCandidateUtterance\(finalTranscript,\s*"standalone_stt"\)/);
});

test("4. Short & full speaker echoes are rejected during/near playback while partial question repetition in genuine answers is preserved", () => {
  const questions = [
    "Hi, thanks for joining today. Could you walk me through a complex distributed system you designed and how PostgreSQL indexing helped latency?",
    "What is calibrating in your proctoring pipeline?",
  ];

  // Historical short fragments that previously slipped past 25-char minimum MUST be caught when AI recently spoke
  assert.equal(
    AudioIsolationService.isAcousticEcho("Thanks for joining.", questions, { isAiSpeakingOrCooldown: true }),
    true
  );
  assert.equal(
    AudioIsolationService.isAcousticEcho("Could you describe a complex distributed", ["Could you describe a complex distributed system you designed?"], { isAiSpeakingOrCooldown: true }),
    true
  );
  assert.equal(
    AudioIsolationService.isAcousticEcho("What is calibrating", questions, { isAiSpeakingOrCooldown: true }),
    true
  );

  // Genuine candidate answer repeating topic words AFTER cooldown MUST be accepted!
  const genuineAnswer =
    "To optimize PostgreSQL indexing latency, I added a partial composite B-tree index on tenant_id and created_at and benchmarked P95 dropping from 180ms to 14ms.";
  assert.equal(
    AudioIsolationService.isAcousticEcho(genuineAnswer, questions, { isAiSpeakingOrCooldown: false }),
    false
  );

  // Even during slight overlap, a rich candidate answer with original substance is NOT blocked
  const briefRepeatAnswer =
    "Regarding PostgreSQL indexing, I partitioned hot tables by month and used covering indexes to eliminate heap fetches.";
  assert.equal(
    AudioIsolationService.isAcousticEcho(briefRepeatAnswer, questions, { isAiSpeakingOrCooldown: false }),
    false
  );
});

test("5. Playback bleed suppression blocks ambient/speaker echo yet allows sustained near-end barge-in", () => {
  const now = 1_000_000;

  // Low/medium speaker bleed during active AI speech -> suppress without barge-in
  const echoBleed = AudioIsolationService.shouldSuppressPlaybackBleed({
    frameRms: 0.018,
    noiseFloor: 0.005,
    isAiSpeaking: true,
    lastAiSpeechEndMs: now - 100,
    nowMs: now,
    hasHardwareEchoCancellation: true,
    isWelcomePlaying: false,
    consecutiveNearEndMs: 120,
  });
  assert.equal(echoBleed.suppress, true);
  assert.equal(echoBleed.triggerBargeIn, false);

  // Cooldown bleed 600ms after AI finishes -> suppress
  const cooldownBleed = AudioIsolationService.shouldSuppressPlaybackBleed({
    frameRms: 0.015,
    noiseFloor: 0.005,
    isAiSpeaking: false,
    lastAiSpeechEndMs: now - 600,
    nowMs: now,
    cooldownMs: 1400,
  });
  assert.equal(cooldownBleed.suppress, true);
  assert.equal(cooldownBleed.triggerBargeIn, false);

  // Welcome greeting never self-interrupts
  const welcomeProtected = AudioIsolationService.shouldSuppressPlaybackBleed({
    frameRms: 0.12,
    noiseFloor: 0.005,
    isAiSpeaking: true,
    lastAiSpeechEndMs: now,
    nowMs: now,
    isWelcomePlaying: true,
    consecutiveNearEndMs: 500,
  });
  assert.equal(welcomeProtected.suppress, true);
  assert.equal(welcomeProtected.triggerBargeIn, false);

  // Sustained near-end human interruption during regular AI question -> allow barge-in!
  const genuineBargeIn = AudioIsolationService.shouldSuppressPlaybackBleed({
    frameRms: 0.08,
    noiseFloor: 0.005,
    isAiSpeaking: true,
    lastAiSpeechEndMs: now,
    nowMs: now,
    hasHardwareEchoCancellation: true,
    isWelcomePlaying: false,
    consecutiveNearEndMs: 340,
  });
  assert.equal(genuineBargeIn.suppress, false);
  assert.equal(genuineBargeIn.triggerBargeIn, true);
});

test("6. VAD stays silent on complete silence/background noise and tolerates natural thinking pauses", () => {
  const vad = new VoiceActivityDetector({ minSpeechOnsetMs: 250, minSilenceDurationMs: 1800 });
  const silentBlock = new Float32Array(1024).fill(0.001);
  let t = 10_000;
  for (let i = 0; i < 40; i++) {
    t += 64;
    const r = vad.processFrame(silentBlock, false, t);
    assert.notEqual(r.state, "SPEAKING");
    assert.notEqual(r.state, "SPEECH_END_DETECTED");
  }

  // Simulate speech onset -> 1.2s pause (should stay in SPEECH_PAUSE, NOT end prematurely) -> resume
  const speechBlock = new Float32Array(1024).fill(0.08);
  for (let i = 0; i < 6; i++) {
    t += 64;
    vad.processFrame(speechBlock, false, t);
  }
  const mid = vad.processFrame(speechBlock, false, t + 64);
  assert.equal(mid.state, "SPEAKING");

  t += 1200; // 1.2s thinking pause
  const pauseRes = vad.processFrame(silentBlock, false, t);
  assert.notEqual(pauseRes.state, "SPEECH_END_DETECTED");
});

test("7. Backend scorecard auditor isolates contaminated echoes and preserves historical records intact", () => {
  const questions = [
    "Hi, thanks for joining today. Walk me through a project where you reduced database load.",
    "How would you design a distributed rate limiter?",
  ];
  const answers = [
    { id: "ans_echo_1", transcriptText: "Thanks for joining." },
    { id: "ans_real_1", transcriptText: "We introduced Redis token buckets with Lua atomic scripts and cut RDS CPU by 65 percent." },
  ];
  const audit = AudioIsolationService.auditAnswersForSelfEcho(questions, answers);
  assert.equal(audit.flagged, true);
  assert.equal(audit.contaminatedCount, 1);
  assert.deepEqual(audit.contaminatedIds, ["ans_echo_1"]);
  assert.equal(audit.cleanItems.length, 1);
  assert.equal(audit.cleanItems[0].id, "ans_real_1");

  const edgeIvSrc = fs.readFileSync(path.resolve("src/cloudflare/edgeInterviews.ts"), "utf8");
  assert.match(edgeIvSrc, /AudioIsolationService\.auditAnswersForSelfEcho/);
  assert.match(edgeIvSrc, /interviewerRefsForCompletion/);
});
