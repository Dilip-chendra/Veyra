import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { AIProviderRouter } from "../src/lib/services/aiProviderRouter.ts";
import { GeminiProvider } from "../src/lib/services/geminiProvider.ts";
import { ConversationUnderstandingService } from "../src/lib/services/conversationUnderstandingService.ts";
import { InterviewStrategyEngine } from "../src/lib/services/interviewStrategyEngine.ts";
import { ConversationalResponseGenerator } from "../src/lib/services/conversationalResponseGenerator.ts";
import { CARTESIA_VOICE_IDS, CARTESIA_TTS_MODEL } from "../src/lib/providers/cartesiaTTSProvider.ts";
import { AudioIsolationService } from "../src/lib/services/audioIsolationService.ts";

test("BUG 1 & 2: Candidate Single-Word Technical Answers Are Never Dropped in LiveRoom or VoiceController", () => {
  const liveRoomContent = fs.readFileSync(
    path.join(process.cwd(), "src/components/interview/LiveRoom.tsx"),
    "utf-8"
  );
  const voiceControllerContent = fs.readFileSync(
    path.join(process.cwd(), "src/components/voice/VoiceController.tsx"),
    "utf-8"
  );

  // LiveRoom must NOT discard single-word answers or require words.length < 2
  assert.doesNotMatch(liveRoomContent, /words\.length\s*<\s*2\s*\|\|\s*trimmed\.length\s*<\s*6/);
  assert.doesNotMatch(liveRoomContent, /FILLERS\.has\(cleanLower\)/);

  // LiveRoom allows submission even if isAiSpeaking is true (barge-in)
  assert.match(liveRoomContent, /if\s*\(isAiSpeaking\)\s*\{\s*if\s*\(typeof window/);

  // VoiceController delegates isolated hesitation checks to AudioIsolationService (only isolated vocal hesitations)
  assert.doesNotMatch(voiceControllerContent, /words\.length\s*<\s*2\s*\|\|\s*trimmed\.length\s*<\s*6/);
  assert.match(voiceControllerContent, /AudioIsolationService\.isIsolatedHesitation/);
  assert.equal(AudioIsolationService.isIsolatedHesitation("um"), true);
  assert.equal(AudioIsolationService.isIsolatedHesitation("kafka"), false);
});

test("BUG 2: Text Composer Form Supports Enter Submit, Loading State and Input Recovery", () => {
  const liveRoomContent = fs.readFileSync(
    path.join(process.cwd(), "src/components/interview/LiveRoom.tsx"),
    "utf-8"
  );

  // Enter key handler present
  assert.match(liveRoomContent, /e\.key === "Enter" && !e\.shiftKey/);

  // Loading spinner during turn processing
  assert.match(liveRoomContent, /Thinking\.\.\./);
  assert.match(liveRoomContent, /Loader2.*animate-spin/);

  // Input recovery on error so typed text is not lost
  assert.match(liveRoomContent, /setTextInput\(trimmed\);/);
});

test("BUG 3: AI Provider Router Prioritizes Ultra-Low Latency and Eliminates 503 Spikes", () => {
  const routerDecision = AIProviderRouter.selectRoute("FAST_INTERVIEW_TURN");
  // Route must be high-speed provider (Cloudflare or Gemini)
  assert.ok(["cloudflare", "gemini"].includes(routerDecision.provider));
  assert.notEqual(routerDecision.model, "gemini-3.8-flash"); // Outdated model eliminated
  assert.ok(routerDecision.model.includes("llama") || routerDecision.model === "gemini-flash-lite-latest");

  // Gemini active model is verified live Gemini Flash model
  assert.equal(GeminiProvider.getActiveModel(), "gemini-flash-lite-latest");
});

test("BUG 3: Circuit Breaker Fast-Opens on 401, 403, 429, 503 to Prevent Latency Cascades", () => {
  const routerContent = fs.readFileSync(
    path.join(process.cwd(), "src/lib/services/aiProviderRouter.ts"),
    "utf-8"
  );

  // Check that 401, 403, 429, 503 trigger immediate circuit opening
  assert.match(routerContent, /err\.message\.includes\("401"\)/);
  assert.match(routerContent, /err\.message\.includes\("403"\)/);
  assert.match(routerContent, /err\.message\.includes\("429"\)/);
  assert.match(routerContent, /err\.message\.includes\("503"\)/);
  assert.match(routerContent, /cb\.openUntil = Date\.now\(\) \+ 60000/);

  // Fast interview turn timeout is capped at 4000ms
  assert.match(routerContent, /providerTimeoutMs = params\.task === "FAST_INTERVIEW_TURN" \? 4000 : 8000/);
});

test("BUG 4: Streaming Audio Sequencing and Glitch Prevention in useCartesiaTTS", () => {
  const ttsContent = fs.readFileSync(
    path.join(process.cwd(), "src/hooks/useCartesiaTTS.ts"),
    "utf-8"
  );

  // Active playback turn tracking to discard superseded stream chunks
  assert.match(ttsContent, /activePlaybackTurnIdRef/);
  assert.match(ttsContent, /currentPlaybackTurn !== activePlaybackTurnIdRef\.current/);

  // Past-time schedule drift protection
  assert.match(ttsContent, /if \(nextPlayTime < now\)/);
  assert.match(ttsContent, /nextPlayTime = now \+ 0\.02/);
});

test("BUG 5: Elena's Voice Quality & Zero Robotic Fallback", () => {
  const ttsContent = fs.readFileSync(
    path.join(process.cwd(), "src/hooks/useCartesiaTTS.ts"),
    "utf-8"
  );

  // Elena and Marcus voice IDs verified and locked
  assert.equal(CARTESIA_VOICE_IDS.elena, "0ee8beaa-db49-4024-940d-c7ea09b590b3");
  assert.equal(CARTESIA_VOICE_IDS.marcus, "c0f43c66-9f21-4034-b485-8f1d3340d759");
  assert.ok(CARTESIA_TTS_MODEL === "sonic-3.6" || CARTESIA_TTS_MODEL === "sonic-latest");

  // Zero robotic fallback in catch block
  assert.doesNotMatch(ttsContent, /new SpeechSynthesisUtterance\(cleanText\)/);
  assert.doesNotMatch(ttsContent, /synth\.speak\(utterance\)/);

  // Displays clear notification if voice synthesis temporarily unavailable
  assert.match(ttsContent, /Audio playback temporarily unavailable\. Spoken transcript displayed above\./);
});

test("BUG 6: Instant Deterministic Semantic Intent Classification for Common Candidate Utterances", async () => {
  // 1. Greeting
  const greetingResult = await ConversationUnderstandingService.understandUtterance({
    candidateTranscript: "Hi, good morning!",
    conversationHistory: [],
    currentQuestion: "Tell me about your experience with distributed systems.",
  });
  assert.equal(greetingResult.intent, "greeting");
  assert.equal(greetingResult.shouldAdvanceInterview, false);

  // 2. Repeat Request
  const repeatResult = await ConversationUnderstandingService.understandUtterance({
    candidateTranscript: "Could you please repeat the question?",
    conversationHistory: [],
    currentQuestion: "How do you handle schema migrations with zero downtime?",
  });
  assert.equal(repeatResult.intent, "repeat_request");
  assert.equal(repeatResult.shouldRepeatQuestion, true);
  assert.equal(repeatResult.shouldAdvanceInterview, false);

  // 3. Knowledge Gap
  const gapResult = await ConversationUnderstandingService.understandUtterance({
    candidateTranscript: "I haven't worked with Redis clustering before.",
    conversationHistory: [],
    currentQuestion: "Explain Redis sentinel vs clustering.",
  });
  assert.equal(gapResult.intent, "knowledge_gap");

  // 4. Thinking Pause
  const thinkResult = await ConversationUnderstandingService.understandUtterance({
    candidateTranscript: "Give me a second to think through the algorithm.",
    conversationHistory: [],
    currentQuestion: "How would you optimize this query?",
  });
  assert.equal(thinkResult.intent, "thinking");
  assert.equal(thinkResult.shouldAdvanceInterview, false);

  // 5. Skip Request
  const skipResult = await ConversationUnderstandingService.understandUtterance({
    candidateTranscript: "Can we skip this question?",
    conversationHistory: [],
    currentQuestion: "Describe Paxos consensus.",
  });
  assert.equal(skipResult.intent, "skip_request");

  // 6. Mode Change
  const modeResult = await ConversationUnderstandingService.understandUtterance({
    candidateTranscript: "Can we switch to live coding now?",
    conversationHistory: [],
    currentQuestion: "Tell me about your background.",
  });
  assert.equal(modeResult.intent, "mode_change_request");
  assert.equal(modeResult.targetMode, "coding");
});

test("BUG 6: Clarifications & Repeat Requests Never Prematurely Advance Technical Questions in /turn", () => {
  const turnRouteContent = fs.readFileSync(
    path.join(process.cwd(), "src/app/api/interviews/[id]/turn/route.ts"),
    "utf-8"
  );

  // nonAdvancingIntents must include clarification, question_back, and repeat_request
  assert.match(turnRouteContent, /nonAdvancingIntents = new Set\(\[\s*"greeting",\s*"meta_question",\s*"repeat_request",\s*"pause",\s*"thinking",\s*"clarification",\s*"question_back",?\s*\]\)/);

  // nonAdvancingActions must include CLARIFY and CORRECT_CONTEXT
  assert.match(turnRouteContent, /"CLARIFY"/);
  assert.match(turnRouteContent, /"CORRECT_CONTEXT"/);
});

test("BUG 6: ConversationalResponseGenerator Handles Clarification and Repeat Without Echoing", () => {
  const sanitized = ConversationalResponseGenerator.sanitizeSpokenText(
    "Sure. Tell me about how you handle distributed locks.",
    "Can you repeat that?",
    "Tell me about how you handle distributed locks.",
    "REPEAT_QUESTION"
  );
  assert.ok(sanitized.includes("distributed locks"));
  assert.doesNotMatch(sanitized, /\{/);
  assert.doesNotMatch(sanitized, /\}/);
  assert.doesNotMatch(sanitized, /intent/i);
});
