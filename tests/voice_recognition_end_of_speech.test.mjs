import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { VoiceActivityDetector } from "../src/lib/services/voiceActivityDetector.ts";

// Helper to generate synthetic audio buffers
function createBuffer(length, fillValue = 0) {
  const buf = new Float32Array(length);
  for (let i = 0; i < length; i++) buf[i] = fillValue;
  return buf;
}

function createSineBuffer(length, amplitude = 0.2, freq = 0.2) {
  const buf = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    buf[i] = Math.sin(i * freq) * amplitude;
  }
  return buf;
}

test("CRITERION 1: VAD RMS Calculation on Silence vs. Speech", () => {
  // Pure silence
  const silence = createBuffer(512, 0);
  const rmsSilence = VoiceActivityDetector.calculateRMS(silence);
  assert.equal(rmsSilence, 0, "Silence RMS must be exactly 0");

  // Empty buffer
  assert.equal(VoiceActivityDetector.calculateRMS(new Float32Array(0)), 0);

  // Very quiet ambient noise (peak 0.002)
  const quietAmbient = new Float32Array(512);
  for (let i = 0; i < 512; i++) {
    quietAmbient[i] = (i % 2 === 0 ? 1 : -1) * 0.002;
  }
  const rmsQuiet = VoiceActivityDetector.calculateRMS(quietAmbient);
  assert.ok(rmsQuiet < 0.003, `Quiet RMS (${rmsQuiet}) must be < 0.003`);

  // Active speech (peak 0.2 sine)
  const speech = createSineBuffer(512, 0.2);
  const rmsSpeech = VoiceActivityDetector.calculateRMS(speech);
  // RMS of sine wave with peak A is A / sqrt(2) ≈ 0.2 / 1.4142 ≈ 0.1414
  assert.ok(rmsSpeech > 0.13 && rmsSpeech < 0.15, `Speech RMS (${rmsSpeech}) should be ~0.1414`);
});

test("CRITERION 2: Dynamic Ambient Noise Calibration with Continuous EMA", () => {
  const vad = new VoiceActivityDetector({
    initialNoiseFloor: 0.005,
    noiseFloorSmoothingAlpha: 0.1, // 10% smoothing for test speed
    speechThresholdMultiplier: 2.8,
    minSpeechEnergy: 0.012,
  });

  vad.reset();
  assert.equal(vad.getNoiseFloor(), 0.005);

  // Feed ambient frames with RMS 0.008 (below speech threshold)
  const ambientBuffer = createBuffer(512, 0.008);
  let timestamp = 1000;

  for (let i = 0; i < 20; i++) {
    timestamp += 50;
    vad.processFrame(ambientBuffer, false, timestamp);
  }

  // Noise floor should have smoothly adapted upwards towards 0.008
  const adaptedFloor = vad.getNoiseFloor();
  assert.ok(
    adaptedFloor > 0.007 && adaptedFloor <= 0.0081,
    `Noise floor (${adaptedFloor}) should adapt close to ambient 0.008`
  );

  // Speech threshold should scale with adapted noise floor: max(0.012, 0.008 * 2.8 = 0.0224)
  const result = vad.processFrame(ambientBuffer, false, timestamp + 50);
  assert.ok(
    result.speechThreshold >= 0.019,
    `Speech threshold (${result.speechThreshold}) should be dynamic based on floor`
  );
  assert.equal(result.isSpeechFrame, false, "Ambient frame must not be classified as speech");
});

test("CRITERION 3: Speech Onset Detection & Rejection of Short Audio Clicks", () => {
  const vad = new VoiceActivityDetector({
    minSpeechOnsetMs: 250,
    initialNoiseFloor: 0.005,
    minSpeechEnergy: 0.012,
  });
  vad.reset();

  const speechFrame = createSineBuffer(512, 0.2);
  const quietFrame = createBuffer(512, 0.002);

  let t = 10000;

  // 1. Candidate is idle/listening
  let res = vad.processFrame(quietFrame, false, t);
  assert.equal(res.state, "LISTENING");

  // 2. Short noise burst (e.g. microphone click lasting only 100ms)
  t += 50;
  res = vad.processFrame(speechFrame, false, t);
  assert.equal(res.state, "SPEECH_ONSET", "First speech frame enters SPEECH_ONSET");

  t += 50; // total 50ms into onset
  res = vad.processFrame(speechFrame, false, t);
  assert.equal(res.state, "SPEECH_ONSET", "Still in onset window (< 250ms)");

  // Sound drops back to quiet before 250ms elapsed
  t += 50;
  res = vad.processFrame(quietFrame, false, t);
  assert.equal(res.state, "LISTENING", "False alarm click resets back to LISTENING");
  assert.equal(vad.hasSpoken(), false, "Short click was not classified as verified speech");

  // 3. Genuine speech sustained for > 250ms
  t += 100;
  res = vad.processFrame(speechFrame, false, t);
  assert.equal(res.state, "SPEECH_ONSET");

  t += 100; // 100ms
  res = vad.processFrame(speechFrame, false, t);
  assert.equal(res.state, "SPEECH_ONSET");

  t += 160; // 260ms total sustained speech >= 250ms onset
  res = vad.processFrame(speechFrame, false, t);
  assert.equal(res.state, "SPEAKING", "Sustained energy >= 250ms confirms SPEAKING state");
  assert.equal(vad.hasSpoken(), true, "Speech is now verified");
});

test("CRITERION 4: Natural Pause Handling (1–2s Thinking Pauses Preserved)", () => {
  const vad = new VoiceActivityDetector({
    minSpeechOnsetMs: 200,
    minSilenceDurationMs: 1800,
    initialNoiseFloor: 0.005,
  });
  vad.reset();

  const speechFrame = createSineBuffer(512, 0.2);
  const quietFrame = createBuffer(512, 0.002);

  let t = 20000;

  // Speak for 500ms to establish active speech
  vad.processFrame(speechFrame, false, t);
  t += 250;
  let res = vad.processFrame(speechFrame, false, t);
  assert.equal(res.state, "SPEAKING");

  // Candidate pauses naturally to think (1200ms pause)
  t += 50;
  res = vad.processFrame(quietFrame, false, t);
  assert.equal(res.state, "SPEECH_PAUSE", "Silence after speech enters SPEECH_PAUSE");

  t += 500; // 550ms silence
  res = vad.processFrame(quietFrame, false, t);
  assert.equal(res.state, "SPEECH_PAUSE", "Still in natural pause at 550ms");

  t += 600; // 1150ms silence (less than 1800ms)
  res = vad.processFrame(quietFrame, false, t);
  assert.equal(res.state, "SPEECH_PAUSE", "Still in natural pause at 1150ms");

  // Candidate resumes speaking!
  t += 50; // at 1200ms pause, candidate speaks
  res = vad.processFrame(speechFrame, false, t);
  assert.equal(res.state, "SPEAKING", "Candidate resumed speaking; state returns to SPEAKING");
  assert.equal(res.silenceDurationMs, 0, "Silence timer reset on speech continuation");
});

test("CRITERION 5: Sustained Silence Detection (1800ms Default Threshold)", () => {
  const vad = new VoiceActivityDetector({
    minSpeechOnsetMs: 200,
    minSilenceDurationMs: 1800,
    initialNoiseFloor: 0.005,
  });
  vad.reset();

  const speechFrame = createSineBuffer(512, 0.2);
  const quietFrame = createBuffer(512, 0.002);

  let t = 30000;

  // Establish speech
  vad.processFrame(speechFrame, false, t);
  t += 250;
  vad.processFrame(speechFrame, false, t);
  assert.equal(vad.getState(), "SPEAKING");

  // Candidate finishes their answer and stops speaking
  t += 50;
  let res = vad.processFrame(quietFrame, false, t);
  assert.equal(res.state, "SPEECH_PAUSE");

  // Silence reaches 1700ms (< 1800ms)
  t += 1650;
  res = vad.processFrame(quietFrame, false, t);
  assert.equal(res.state, "SPEECH_PAUSE", "1700ms silence should still be in pause");

  // Silence reaches 1850ms (>= 1800ms)
  t += 150;
  res = vad.processFrame(quietFrame, false, t);
  assert.equal(res.state, "SPEECH_END_DETECTED", "1850ms silence triggers SPEECH_END_DETECTED");
});

test("CRITERION 6: Cartesia turn.eager_end Acceleration & turn.resume Cancellation", () => {
  const vad = new VoiceActivityDetector({
    minSpeechOnsetMs: 200,
    minSilenceDurationMs: 1800,
    eagerEndSilenceMs: 800,
  });
  vad.reset();

  const speechFrame = createSineBuffer(512, 0.2);
  const quietFrame = createBuffer(512, 0.002);

  let t = 40000;

  // Establish speech
  vad.processFrame(speechFrame, false, t);
  t += 250;
  vad.processFrame(speechFrame, false, t);
  assert.equal(vad.getState(), "SPEAKING");

  // Silence begins
  t += 50;
  vad.processFrame(quietFrame, false, t);
  assert.equal(vad.getState(), "SPEECH_PAUSE");

  // Cartesia STT emits turn.eager_end (e.g. grammatically complete sentence detected)
  vad.notifyEagerEnd();

  // Silence reaches 850ms (exceeds eagerEndSilenceMs = 800ms, but well below 1800ms)
  t += 800;
  let res = vad.processFrame(quietFrame, false, t);
  assert.equal(
    res.state,
    "SPEECH_END_DETECTED",
    "turn.eager_end accelerates silence threshold to 800ms"
  );

  // Now test turn.resume cancellation
  vad.reset();
  t = 50000;
  vad.processFrame(speechFrame, false, t);
  t += 250;
  vad.processFrame(speechFrame, false, t);
  t += 50;
  vad.processFrame(quietFrame, false, t); // PAUSE
  vad.notifyEagerEnd();

  // Candidate starts talking again after 400ms (< 800ms)
  t += 400;
  vad.notifyResume();
  res = vad.processFrame(speechFrame, false, t);
  assert.equal(res.state, "SPEAKING", "turn.resume clears eager end and restores SPEAKING");

  // Candidate pauses again without eager end; must require full 1800ms
  t += 50;
  vad.processFrame(quietFrame, false, t);
  t += 1000; // 1000ms silence
  res = vad.processFrame(quietFrame, false, t);
  assert.equal(
    res.state,
    "SPEECH_PAUSE",
    "Without eager end, 1000ms pause must NOT trigger turn end"
  );
});

test("CRITERION 7: Maximum Answer Duration Safety Cap (180s)", () => {
  const vad = new VoiceActivityDetector({
    minSpeechOnsetMs: 200,
    maxAnswerDurationMs: 180000, // 3 minutes
  });
  vad.reset();

  const speechFrame = createSineBuffer(512, 0.2);

  let t = 60000;
  vad.processFrame(speechFrame, false, t);
  t += 250;
  vad.processFrame(speechFrame, false, t);
  assert.equal(vad.getState(), "SPEAKING");

  // Speech continues for 179 seconds
  t += 179000;
  let res = vad.processFrame(speechFrame, false, t);
  assert.equal(res.state, "SPEAKING", "At 179s speech is still allowed");

  // Speech hits 181 seconds (exceeds 180s cap)
  t += 2000;
  res = vad.processFrame(speechFrame, false, t);
  assert.equal(
    res.state,
    "MAX_DURATION_REACHED",
    "Max duration cap triggers turn finalization to prevent stuck recording"
  );
});

test("CRITERION 8: Manual finishAnswer Control Flushes and Finalizes Immediately", () => {
  const useCartesiaSTTSrc = fs.readFileSync(
    path.join(process.cwd(), "src/hooks/useCartesiaSTT.ts"),
    "utf8"
  );

  // Check finishAnswer implemented in useCartesiaSTT
  assert.ok(
    useCartesiaSTTSrc.includes("const finishAnswer = useCallback("),
    "useCartesiaSTT must implement finishAnswer callback"
  );
  assert.ok(
    useCartesiaSTTSrc.includes("finishAnswer,"),
    "useCartesiaSTT must export finishAnswer in return object"
  );

  // Verify VoiceController binds finishAnswer to window and forwards to parent ref
  const voiceControllerSrc = fs.readFileSync(
    path.join(process.cwd(), "src/components/voice/VoiceController.tsx"),
    "utf8"
  );
  assert.ok(
    voiceControllerSrc.includes("onFinishAnswerRef.current = finishAnswer;"),
    "VoiceController must attach finishAnswer to onFinishAnswerRef"
  );
  assert.ok(
    voiceControllerSrc.includes("onFinishAnswerRef?: React.MutableRefObject<(() => void) | null>;"),
    "VoiceController props must type onFinishAnswerRef"
  );
  assert.ok(
    voiceControllerSrc.includes("w.__veyraFinishAnswer = finishAnswer;"),
    "VoiceController must bind finishAnswer to window for global coordination"
  );
});

test("CRITERION 9: Hesitation Discard ('uh', 'um') Calls onCandidateSpeechReset", () => {
  const voiceControllerSrc = fs.readFileSync(
    path.join(process.cwd(), "src/components/voice/VoiceController.tsx"),
    "utf8"
  );

  // When a hesitation is discarded, it must notify onCandidateSpeechReset
  assert.ok(
    voiceControllerSrc.includes("onCandidateSpeechResetRef.current?.()"),
    "VoiceController must call onCandidateSpeechReset when discarding isolated hesitations"
  );

  // Check that LiveRoom defines handleCandidateSpeechReset
  const liveRoomSrc = fs.readFileSync(
    path.join(process.cwd(), "src/components/interview/LiveRoom.tsx"),
    "utf8"
  );
  assert.ok(
    liveRoomSrc.includes("handleCandidateSpeechReset"),
    "LiveRoom must define handleCandidateSpeechReset handler"
  );
  assert.ok(
    liveRoomSrc.includes('setConversationState("WAITING_FOR_CANDIDATE")'),
    "Speech reset must restore conversationState to WAITING_FOR_CANDIDATE"
  );
  assert.ok(
    liveRoomSrc.includes('setPipelineState("WAITING_FOR_CANDIDATE")'),
    "Speech reset must restore pipelineState to WAITING_FOR_CANDIDATE"
  );
});

test("CRITERION 10: Empty and Acoustic Echo Answers Reset UI Cleanly", () => {
  const liveRoomSrc = fs.readFileSync(
    path.join(process.cwd(), "src/components/interview/LiveRoom.tsx"),
    "utf8"
  );
  const useCartesiaSTTSrc = fs.readFileSync(
    path.join(process.cwd(), "src/hooks/useCartesiaSTT.ts"),
    "utf8"
  );

  // Check handleCandidateAnswer handles empty or echo returns by calling speech reset
  assert.ok(
    liveRoomSrc.includes("handleCandidateSpeechReset()"),
    "handleCandidateAnswer must call handleCandidateSpeechReset on discarded candidate answer"
  );
  assert.ok(
    useCartesiaSTTSrc.includes("We couldn't recognize your response. Please try again."),
    "Must inform candidate when answer is unrecognized"
  );
});

test("CRITERION 11: Real-Time Live Transcript Preview and Finish Answer Button in UI", () => {
  const liveRoomSrc = fs.readFileSync(
    path.join(process.cwd(), "src/components/interview/LiveRoom.tsx"),
    "utf8"
  );

  // Check for the Finish Answer button in the Voice Dock
  assert.ok(
    liveRoomSrc.includes("Finish Answer"),
    "LiveRoom must render a visible 'Finish Answer' button"
  );
  assert.ok(
    liveRoomSrc.includes("finishAnswerRef.current"),
    "Finish Answer button must invoke finishAnswerRef.current"
  );

  // Check for real-time live preview
  assert.ok(
    liveRoomSrc.includes("livePartialTranscript"),
    "LiveRoom must track livePartialTranscript state"
  );
  assert.ok(
    liveRoomSrc.includes("Live:</span>"),
    "LiveRoom must render live transcript feedback preview"
  );
  assert.ok(
    liveRoomSrc.includes("{livePartialTranscript}"),
    "LiveRoom must render livePartialTranscript in JSX"
  );

  // Check for recording state indicators
  assert.ok(
    liveRoomSrc.includes("FINALIZING_TRANSCRIPT"),
    "LiveRoom must handle FINALIZING_TRANSCRIPT state"
  );
  assert.ok(
    liveRoomSrc.includes("Finalizing your answer..."),
    "LiveRoom must display finalizing feedback to candidate"
  );
});

test("CRITERION 12: Source Contract Integrity", () => {
  const useCartesiaSTTSrc = fs.readFileSync(
    path.join(process.cwd(), "src/hooks/useCartesiaSTT.ts"),
    "utf8"
  );
  const voiceControllerSrc = fs.readFileSync(
    path.join(process.cwd(), "src/components/voice/VoiceController.tsx"),
    "utf8"
  );

  // Zero browser SpeechSynthesis
  assert.ok(
    !voiceControllerSrc.includes("window.speechSynthesis"),
    "VoiceController must NEVER use browser speechSynthesis"
  );

  // Cartesia STT turns websocket endpoint
  assert.ok(
    useCartesiaSTTSrc.includes("/stt/turns/websocket"),
    "useCartesiaSTT must connect to Cartesia turn-based WebSocket"
  );

  // The automatic-turn endpoint rejects manual finalize commands.
  assert.doesNotMatch(useCartesiaSTTSrc, /send\(JSON\.stringify\(\{ type: "finalize" \}\)\)/);

  // AudioIsolationService capture gating
  assert.ok(
    useCartesiaSTTSrc.includes("AudioIsolationService.shouldSuppressCapture"),
    "useCartesiaSTT must suppress capture when AI is speaking"
  );
});
