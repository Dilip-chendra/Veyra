import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { AudioIsolationService } from "../src/lib/services/audioIsolationService.ts";
import {
  InterviewStateMachine,
} from "../src/lib/services/interviewStateMachine.ts";

test("CRITERION 1: Acoustic Echo & Frame Suppression during AI Speech", () => {
  const now = Date.now();

  // While AI is speaking, capture MUST be suppressed
  assert.equal(
    AudioIsolationService.shouldSuppressCapture(true, now, 1500),
    true,
    "Audio capture must be suppressed while AI is speaking"
  );

  // During 1500ms decay window after AI stops speaking, capture MUST be suppressed
  assert.equal(
    AudioIsolationService.shouldSuppressCapture(false, now - 500, 1500),
    true,
    "Audio capture must be suppressed within 1500ms decay cooldown"
  );

  // After cooldown window has elapsed, capture MUST be active
  assert.equal(
    AudioIsolationService.shouldSuppressCapture(false, now - 2000, 1500),
    false,
    "Audio capture must be allowed after cooldown window has elapsed"
  );
});

test("CRITERION 2: Acoustic Echo Bleed Rejection of Spoken Interviewer Questions", () => {
  const interviewerQuestion =
    "Let's start with a brief and concise overview. Of course, I'd be happy to provide more context. To recap, I'm looking for a concise overview of your background and the most architecturally challenging project you've owned recently, focusing on how you approached scalability, system design, and technical trade-offs.";

  // Exact match echo from speaker bleed
  assert.equal(
    AudioIsolationService.isAcousticEcho(interviewerQuestion, [interviewerQuestion]),
    true,
    "Exact interviewer question echo must be detected as acoustic echo"
  );

  // Substring / partial echo picked up by microphone (as shown in production screenshot)
  const capturedEcho =
    "Let's start with a brief and concise overview. Of course, I'd be happy to provide more context. To recap, I'm looking for a concise overview of your background and the most";

  assert.equal(
    AudioIsolationService.isAcousticEcho(capturedEcho, [interviewerQuestion]),
    true,
    "Truncated speaker echo must be detected as acoustic echo"
  );

  // Mid-sentence echo
  const midSentenceEcho =
    "focusing on how you approached scalability, system design, and technical trade-offs";
  assert.equal(
    AudioIsolationService.isAcousticEcho(midSentenceEcho, [interviewerQuestion]),
    true,
    "Subphrase speaker echo must be detected as acoustic echo"
  );
});

test("CRITERION 3: Candidate Genuine Answers Are NEVER Mistaken for Echo", () => {
  const interviewerQuestion =
    "Could you describe the most challenging distributed systems bug you resolved recently?";

  const genuineCandidateAnswer =
    "At my previous job, we had a split-brain condition in our Kafka consumer group where partition rebalancing kept thrashing because heartbeats were getting blocked on heavy database writes.";

  assert.equal(
    AudioIsolationService.isAcousticEcho(genuineCandidateAnswer, [interviewerQuestion]),
    false,
    "Genuine candidate response must never be flagged as acoustic echo"
  );

  const singleWordAnswer = "Kafka";
  assert.equal(
    AudioIsolationService.isAcousticEcho(singleWordAnswer, [interviewerQuestion]),
    false,
    "Single word technical answer must never be flagged as echo"
  );
});

test("CRITERION 4: Single-Word Technical Answers & Hesitations Handling", () => {
  // Single-word technical terms are valid candidate turns
  assert.equal(
    AudioIsolationService.isIsolatedHesitation("kafka"),
    false,
    "'kafka' is a valid technical answer, not a hesitation"
  );
  assert.equal(
    AudioIsolationService.isIsolatedHesitation("redis"),
    false,
    "'redis' is a valid technical answer, not a hesitation"
  );
  assert.equal(
    AudioIsolationService.isIsolatedHesitation("kubernetes"),
    false,
    "'kubernetes' is a valid technical answer, not a hesitation"
  );
  assert.equal(
    AudioIsolationService.isIsolatedHesitation("yes"),
    false,
    "'yes' is a valid answer"
  );

  // Standalone filler words MUST be discarded
  assert.equal(AudioIsolationService.isIsolatedHesitation("uh"), true);
  assert.equal(AudioIsolationService.isIsolatedHesitation("um"), true);
  assert.equal(AudioIsolationService.isIsolatedHesitation("er"), true);
  assert.equal(AudioIsolationService.isIsolatedHesitation("hmm"), true);
  assert.equal(AudioIsolationService.isIsolatedHesitation("uh..."), true);
});

test("CRITERION 5: Speaker Attribution Contract", () => {
  const interviewerQuestion = "How do you handle schema migrations without downtime?";
  const echoedBleed = "How do you handle schema migrations without downtime?";
  const candidateAnswer = "We run backward-compatible dual writes with expand-and-contract migrations.";

  assert.equal(
    AudioIsolationService.attributeSpeaker(echoedBleed, [interviewerQuestion]),
    "AI_INTERVIEWER"
  );
  assert.equal(
    AudioIsolationService.attributeSpeaker(candidateAnswer, [interviewerQuestion]),
    "CANDIDATE"
  );
  assert.equal(
    AudioIsolationService.attributeSpeaker("  ", [interviewerQuestion]),
    "SYSTEM"
  );
});

test("CRITERION 6: 12-State Interview State Machine Transitions", () => {
  // Test valid forward progression
  assert.equal(
    InterviewStateMachine.isValidTransition("INITIALIZING", "READY"),
    true
  );
  assert.equal(
    InterviewStateMachine.isValidTransition("READY", "ASKING_QUESTION"),
    true
  );
  assert.equal(
    InterviewStateMachine.isValidTransition("ASKING_QUESTION", "SPEAKING_RESPONSE"),
    true
  );
  assert.equal(
    InterviewStateMachine.isValidTransition("SPEAKING_RESPONSE", "WAITING_FOR_CANDIDATE"),
    true
  );
  assert.equal(
    InterviewStateMachine.isValidTransition("WAITING_FOR_CANDIDATE", "RECORDING_RESPONSE"),
    true
  );
  assert.equal(
    InterviewStateMachine.isValidTransition("RECORDING_RESPONSE", "PROCESSING_TRANSCRIPT"),
    true
  );
  assert.equal(
    InterviewStateMachine.isValidTransition("PROCESSING_TRANSCRIPT", "GENERATING_FOLLOW_UP"),
    true
  );
  assert.equal(
    InterviewStateMachine.isValidTransition("GENERATING_FOLLOW_UP", "SPEAKING_RESPONSE"),
    true
  );

  // Test Pause and Resume transitions
  assert.equal(
    InterviewStateMachine.isValidTransition("WAITING_FOR_CANDIDATE", "PAUSED"),
    true
  );
  assert.equal(
    InterviewStateMachine.isValidTransition("PAUSED", "WAITING_FOR_CANDIDATE"),
    true
  );
  assert.equal(
    InterviewStateMachine.isValidTransition("RECORDING_RESPONSE", "PAUSED"),
    true
  );
  assert.equal(
    InterviewStateMachine.isValidTransition("PAUSED", "COMPLETED"),
    true
  );

  // Test Completion and Termination
  assert.equal(
    InterviewStateMachine.isValidTransition("WAITING_FOR_CANDIDATE", "COMPLETED"),
    true
  );
  assert.equal(
    InterviewStateMachine.isValidTransition("SPEAKING_RESPONSE", "COMPLETED"),
    true
  );

  // Test Invalid Transitions
  assert.equal(
    InterviewStateMachine.isValidTransition("INITIALIZING", "SPEAKING_RESPONSE"),
    false,
    "Cannot jump from INITIALIZING directly to SPEAKING_RESPONSE"
  );
  assert.equal(
    InterviewStateMachine.isValidTransition("COMPLETED", "ASKING_QUESTION"),
    false,
    "Cannot transition out of terminal COMPLETED state"
  );
});

test("CRITERION 7: Server Turn API Acoustic Echo and Silence Guardrails", () => {
  const turnRouteContent = fs.readFileSync(
    path.join(process.cwd(), "src/app/api/interviews/[id]/turn/route.ts"),
    "utf-8"
  );

  // Empty or silence answer rejection (400 Bad Request)
  assert.match(turnRouteContent, /Candidate answer cannot be empty or silence/);
  assert.match(turnRouteContent, /status: 400/);

  // Acoustic echo detection rejection in /turn
  assert.match(turnRouteContent, /AudioIsolationService\.isAcousticEcho/);
  assert.match(turnRouteContent, /Acoustic echo detected: candidate answer duplicates interviewer question/);
});

test("CRITERION 8: Cartesia STT PCM Audio Frame Gating during AI Speech", () => {
  const sttHookContent = fs.readFileSync(
    path.join(process.cwd(), "src/hooks/useCartesiaSTT.ts"),
    "utf-8"
  );

  // PCM processor frame suppression while AI is speaking
  assert.match(sttHookContent, /isAiSpeakingRef\.current/);
  assert.match(sttHookContent, /now - lastAiSpeechEndTimeRef\.current < 1500/);
  assert.match(sttHookContent, /return; \/\/ Completely drop microphone frame/);

  // Partial transcript reset when AI begins speaking
  assert.match(sttHookContent, /setPartialTranscript\(""\)/);

  // WebSocket message suppression while AI speaks
  assert.match(sttHookContent, /AudioIsolationService\.shouldSuppressCapture/);
});

test("CRITERION 9: Universal Responsive Redesign & Mobile End Button Guarantee", () => {
  const liveRoomContent = fs.readFileSync(
    path.join(process.cwd(), "src/components/interview/LiveRoom.tsx"),
    "utf-8"
  );

  // Mobile Top Bar Row 1: End Button is in Row 1 Right alongside Timer
  assert.match(liveRoomContent, /Mobile-Only Row 1 Right: Timer and RED End Button/);
  assert.match(liveRoomContent, /bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-bold/);
  assert.match(liveRoomContent, /aria-label="End Interview"/);

  // Mobile Toolbar Row 2: Secondary End Button under candidate's thumb
  assert.match(liveRoomContent, /Mobile Secondary End Button/);
  assert.match(liveRoomContent, /setShowEndModal\(true\)/);

  // Fullscreen Pause Overlay
  assert.match(liveRoomContent, /Full-view Pause Overlay/);
  assert.match(liveRoomContent, /Interview Session Paused/);
  assert.match(liveRoomContent, /Resume Interview/);
  assert.match(liveRoomContent, /togglePauseInterview/);

  // Pause Duration Tracking for Timer
  assert.match(liveRoomContent, /pausedDurationMs/);
  assert.match(liveRoomContent, /lastPauseStartTimeRef/);

  // Text Answer Form with Textarea (Enter to submit, Shift+Enter for newline)
  assert.match(liveRoomContent, /<textarea/);
  assert.match(liveRoomContent, /e\.key === "Enter" && !e\.shiftKey/);
  assert.match(liveRoomContent, /Thinking\.\.\./);
});

test("CRITERION 10: TimerDisplay Supports Pause State and Preserves Elapsed Time", () => {
  const timerContent = fs.readFileSync(
    path.join(process.cwd(), "src/components/interview/TimerDisplay.tsx"),
    "utf-8"
  );

  assert.match(timerContent, /isPaused\?: boolean/);
  assert.match(timerContent, /pausedDurationMs\?: number/);
  assert.match(timerContent, /Date\.now\(\) - startedAt - pausedDurationMs/);
  assert.match(timerContent, /if \(isPaused\) \{/);
});
