import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { AiIntegrityAuditor } from "../src/lib/services/aiIntegrityAuditor.ts";

test("AiIntegrityAuditor: Normal typed conversational answers with filler words are NOT falsely flagged", async () => {
  const humanAnswer =
    "In my experience, when we had to scale the payment service, like, we noticed that our PostgreSQL database was bottlenecking on IOPS because every write was synchronous. So we actually introduced Redis as a write-back cache, which pretty much solved the latency spike.";

  const result = AiIntegrityAuditor.auditResponse(humanAnswer, 45000, false);
  assert.equal(result.flagged, false);
  assert.equal(result.riskLevel, "LOW");
  assert.equal(result.evidence.length, 0);
});

test("AiIntegrityAuditor: Direct clipboard paste of large text is recorded with evidence", async () => {
  const pastedLlmAnswer =
    "To structure the database schema for storing patient records and imaging, I recommend a multi-tenant partitioned architecture. Table 1: patients (id UUID, demographics JSONB). Table 2: medical_records (id UUID, patient_id UUID, encounter_date TIMESTAMPTZ). Table 3: dicom_series (id UUID, record_id UUID, s3_bucket_uri TEXT, metadata JSONB). For versioning, implement schema evolution with temporal tables and proto-reflection.";

  const result = AiIntegrityAuditor.auditResponse(pastedLlmAnswer, 200, true);
  assert.equal(result.flagged, true);
  assert.equal(result.evidence.some((e) => e.type === "PASTE_DETECTED"), true);
  assert.equal(result.evidence.some((e) => e.type === "RAPID_TEXT_INSERTION"), true);
  assert.equal(result.riskLevel, "ELEVATED");
});

test("AiIntegrityAuditor: Rapid text injection (> 220 WPM sustained) is flagged for manual evaluator review", async () => {
  const rapidText =
    "We configured horizontal pod autoscalers based on custom Prometheus metrics rather than standard CPU thresholds. When ingress request volume surpassed 10000 requests per second, additional replica pods were provisioned across three separate availability zones to guarantee high availability.";

  // 38 words in 5 seconds = ~456 WPM
  const result = AiIntegrityAuditor.auditResponse(rapidText, 5000, false);
  assert.equal(result.flagged, true);
  assert.equal(result.riskLevel, "LOW"); // Typed rapid cadence is flagged as low risk for verification, not instant cheating
  assert.equal(result.evidence.some((e) => e.type === "UNUSUAL_CADENCE"), true);
});

test("Mobile Layout Contracts: CodeEditorPane has dedicated mobile tabs and symbol bar", () => {
  const codeEditorContent = fs.readFileSync(
    path.join(process.cwd(), "src/components/coding/CodeEditorPane.tsx"),
    "utf-8"
  );
  assert.match(codeEditorContent, /MOBILE_SYMBOLS/);
  assert.match(codeEditorContent, /mobileTab === "editor"/);
  assert.match(codeEditorContent, /mobileTab === "output"/);
  assert.match(codeEditorContent, /insertSymbol/);
  assert.match(codeEditorContent, /Back to Code Editor/);
});

test("Mobile Layout Contracts: SystemDesignCanvas has mobile zoom controls and touch-none", () => {
  const canvasContent = fs.readFileSync(
    path.join(process.cwd(), "src/components/whiteboard/SystemDesignCanvas.tsx"),
    "utf-8"
  );
  assert.match(canvasContent, /zoomLevel/);
  assert.match(canvasContent, /setZoomLevel/);
  assert.match(canvasContent, /touch-none/);
  assert.match(canvasContent, /Architecture Component Palette/);
  assert.match(canvasContent, /Tap target component to complete connection/);
});

test("Mock Interview Contracts: Candidate PIP is 0px when camera is off", () => {
  const liveRoomContent = fs.readFileSync(
    path.join(process.cwd(), "src/components/interview/LiveRoom.tsx"),
    "utf-8"
  );
  // Ensure PIP only renders when isCameraActive is true
  assert.match(liveRoomContent, /\{isCameraActive && \(/);
  // Ensure HumanTakeoverBar is hidden on mobile
  assert.match(liveRoomContent, /hidden md:block/);
  // Ensure no floating personaNotice banner
  assert.doesNotMatch(liveRoomContent, /personaNotice/);
  // Ensure PIP corner cycle function and 4 positions exist
  assert.match(liveRoomContent, /cyclePipPosition/);
  assert.match(liveRoomContent, /top-right/);
  assert.match(liveRoomContent, /bottom-right/);
  // Ensure End Interview confirmation modal is mounted in JSX
  assert.match(liveRoomContent, /\{showEndModal && \(/);
  assert.match(liveRoomContent, /handleConfirmEnd/);
  assert.match(liveRoomContent, /End Interview Session\?/);
});

test("Voice Interruption & Acoustic Bleed Contracts: Self-interruption and echo bleed protection", () => {
  const voiceControllerContent = fs.readFileSync(
    path.join(process.cwd(), "src/components/voice/VoiceController.tsx"),
    "utf-8"
  );
  const cartesiaSttContent = fs.readFileSync(
    path.join(process.cwd(), "src/hooks/useCartesiaSTT.ts"),
    "utf-8"
  );
  const cartesiaTtsContent = fs.readFileSync(
    path.join(process.cwd(), "src/hooks/useCartesiaTTS.ts"),
    "utf-8"
  );

  // VoiceController & AudioIsolationService acoustic bleed check
  const audioIsolationContent = fs.readFileSync(
    path.join(process.cwd(), "src/lib/services/audioIsolationService.ts"),
    "utf-8"
  );
  assert.match(voiceControllerContent, /isInterviewerAcousticBleed/);
  assert.match(voiceControllerContent, /interviewerSpokenText/);
  assert.match(voiceControllerContent, /AudioIsolationService\.isAcousticEcho/);
  assert.match(audioIsolationContent, /shouldSuppressPlaybackBleed/);

  // Cartesia STT echo filter
  assert.match(cartesiaSttContent, /isAcousticEchoBleed/);
  assert.match(cartesiaSttContent, /!isAcousticEchoBleed\(trimmed\)/);

  // Cartesia TTS 6-second timeout and Web Speech fallback
  assert.match(cartesiaTtsContent, /setTimeout\(\(\) => \{\s*controller\.abort\(\);/);
  assert.match(cartesiaTtsContent, /speechSynthesis/);
  assert.match(cartesiaTtsContent, /synth\.resume\(\)/);
});

test("Compiler Contracts: Language alias normalization in CodeExecutionService", () => {
  const codeExecContent = fs.readFileSync(
    path.join(process.cwd(), "src/lib/services/codeExecutionService.ts"),
    "utf-8"
  );
  assert.match(codeExecContent, /normalizeLanguage/);
  assert.match(codeExecContent, /c\+\+/);
  assert.match(codeExecContent, /golang/);
});

test("Subtitle Role Contracts: Clearly labels Candidate Response vs Interviewer Question", () => {
  const avatarContent = fs.readFileSync(
    path.join(process.cwd(), "src/components/avatar/ProfessionalHumanInterviewer.tsx"),
    "utf-8"
  );
  const liveRoomContent = fs.readFileSync(
    path.join(process.cwd(), "src/components/interview/LiveRoom.tsx"),
    "utf-8"
  );

  // ProfessionalHumanInterviewer has distinct candidate and interviewer badges
  assert.match(avatarContent, /subtitleRole/);
  assert.match(avatarContent, /Candidate Response/);
  assert.match(avatarContent, /Interviewer Question/);
  assert.match(avatarContent, /Show Candidate Answer/);

  // LiveRoom passes subtitleRole based on transcript role
  assert.match(liveRoomContent, /subtitleRole/);
  assert.match(liveRoomContent, /lastTurn\?\.role === "candidate"/);
});

test("Interviewer Circular Badge Contracts: Compact circle by default, expands full card on click for Elena and Marcus", () => {
  const avatarContent = fs.readFileSync(
    path.join(process.cwd(), "src/components/avatar/ProfessionalHumanInterviewer.tsx"),
    "utf-8"
  );

  // Ensures compact circular button toggle exists
  assert.match(avatarContent, /isPersonaExpanded/);
  assert.match(avatarContent, /setIsPersonaExpanded/);
  assert.match(avatarContent, /rounded-full overflow-hidden border-2/);

  // Ensures persona display and zero mid-interview persona switch button
  assert.match(avatarContent, /Marcus Vance/);
  assert.match(avatarContent, /Elena Rostova/);
  assert.ok(!avatarContent.includes("Switch to "), "Mid-interview persona switcher must remain disabled");
});
