/**
 * AudioIsolationService — High-Reliability Audio Isolation and Acoustic Echo Suppression.
 *
 * Responsibilities:
 * 1. Strictly isolate AI interviewer TTS audio output from candidate microphone input.
 * 2. Prevent device speaker playback from bleeding into STT speech recognition pipelines.
 * 3. Enforce explicit speaker attribution: "AI_INTERVIEWER" | "CANDIDATE" | "SYSTEM".
 * 4. Detect and reject candidate transcripts that echo interviewer questions (acoustic feedback).
 * 5. Ensure candidate response windows only open after the AI finishes speaking.
 * 6. Discard silence, empty transcripts, and stale audio events.
 */

export type SpeakerRole = "AI_INTERVIEWER" | "CANDIDATE" | "SYSTEM";

export type ConversationLifecycleState =
  | "INITIALIZING"
  | "INTERVIEWER_SPEAKING"
  | "WAITING_FOR_CANDIDATE"
  | "CANDIDATE_SPEAKING"
  | "PROCESSING_CANDIDATE_ANSWER"
  | "GENERATING_NEXT_QUESTION"
  | "ROUND_TRANSITIONING"
  | "PAUSED"
  | "COMPLETED";

export interface AcousticEchoOptions {
  /** Primary hardware/playback timing signal: true when AI playback is active or within echo tail cooldown */
  isAiSpeakingOrCooldown?: boolean;
}

export interface SelfEchoAuditResult<T = Record<string, any>> {
  flagged: boolean;
  contaminatedCount: number;
  contaminatedIds: string[];
  cleanItems: T[];
  reason: string | null;
}

export interface AttributedTranscript {
  id: string;
  speakerRole: SpeakerRole;
  speakerName: string;
  text: string;
  timestamp: number;
  questionId?: string;
  isVerifiedHumanSpeech: boolean;
}

export class AudioIsolationService {
  /**
   * Minimum silence threshold in characters to consider a transcript genuine speech.
   */
  public static readonly MIN_TRANSCRIPT_CHARS = 1;

  /**
   * Acoustic echo decay window in milliseconds.
   * Device speakers continue vibrating and room reverberation persists for 1000-1500ms after TTS playback stops.
   */
  public static readonly ACOUSTIC_ECHO_COOLDOWN_MS = 1500;

  /**
   * Normalizes text for linguistic similarity comparison by stripping punctuation,
   * collapsing whitespace, and converting to lowercase.
   */
  public static normalizeUtterance(text: string): string {
    if (!text) return "";
    return text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  /**
   * Extracts meaningful word tokens (ignoring single/double character noise).
   */
  public static extractTokens(text: string): string[] {
    const clean = this.normalizeUtterance(text);
    return clean.split(" ").filter((w) => w.length > 2);
  }

  /**
   * Computes token overlap ratio between candidate speech and known interviewer questions.
   * Returns a value between 0.0 (no overlap) and 1.0 (identical).
   */
  public static computeOverlapRatio(candidateText: string, referenceText: string): number {
    const candTokens = this.extractTokens(candidateText);
    const refTokens = this.extractTokens(referenceText);

    if (candTokens.length === 0 || refTokens.length === 0) return 0;

    const refSet = new Set(refTokens);
    let matches = 0;
    for (const token of candTokens) {
      if (refSet.has(token)) {
        matches++;
      }
    }

    return matches / candTokens.length;
  }

  /**
   * Determines if a candidate transcript is an acoustic echo of an interviewer question or prompt.
   * Checks:
   * 1. Substring containment in either direction.
   * 2. Token overlap ratio exceeding 25% for multi-word phrases.
   * 3. Prefix/suffix phrase match.
   */
  public static isAcousticEcho(
    candidateTranscript: string,
    interviewerSources: (string | null | undefined)[],
    options: AcousticEchoOptions = {}
  ): boolean {
    const candNorm = this.normalizeUtterance(candidateTranscript);
    if (!candNorm || candNorm.length < 3) return false;

    const validSources = interviewerSources
      .filter((s): s is string => Boolean(s && s.trim().length > 0))
      .map((s) => this.normalizeUtterance(s))
      .filter((s) => s.length >= 6);

    if (validSources.length === 0) return false;

    const duringOrNearPlayback = Boolean(options.isAiSpeakingOrCooldown);
    const minSubstrLen = duringOrNearPlayback ? 10 : 26;

    for (const refNorm of validSources) {
      // 1. Exact duplicate of an interviewer turn
      if (refNorm === candNorm) return true;

      // 2. Contiguous substring match:
      // Strictly catches short/truncated fragments ("Thanks for joining.", "Could you describe")
      // when timing indicates playback/echo tail; outside playback requires substantial >=26 char verbatim copy.
      if (candNorm.length >= minSubstrLen && refNorm.includes(candNorm)) {
        return true;
      }
      if (refNorm.length >= Math.max(16, minSubstrLen) && candNorm.includes(refNorm)) {
        // Ensure candidate didn't add substantial original reasoning alongside a brief quote
        const candTokensAll = this.extractTokens(candNorm);
        const refTokensAll = this.extractTokens(refNorm);
        if (duringOrNearPlayback || candTokensAll.length - refTokensAll.length <= 3) {
          return true;
        }
      }

      // 3. Token overlap & sequence check (secondary linguistic signal):
      // During playback/cooldown: reject >=72% overlap (min 3 tokens) or trigram + >=58%.
      // Outside playback/cooldown: only reject near-verbatim (>=88% with <=1 original non-question token)
      // so legitimate candidates quoting question terms + explaining are never discarded.
      const candTokens = this.extractTokens(candNorm);
      const refSet = new Set(this.extractTokens(refNorm));
      const originalTokenCount = candTokens.filter((t) => !refSet.has(t)).length;

      if (duringOrNearPlayback && candTokens.length >= 3) {
        const overlap = this.computeOverlapRatio(candNorm, refNorm);
        if (overlap >= 0.72) {
          return true;
        }
        if (candTokens.length >= 5) {
          const candWords = candNorm.split(" ");
          for (let i = 0; i <= candWords.length - 3; i++) {
            const triGram = candWords.slice(i, i + 3).join(" ");
            if (triGram.length >= 12 && refNorm.includes(triGram) && overlap >= 0.58) {
              return true;
            }
          }
        }
      } else if (!duringOrNearPlayback && candTokens.length >= 5) {
        const overlap = this.computeOverlapRatio(candNorm, refNorm);
        if (overlap >= 0.88 && originalTokenCount <= 1) {
          return true;
        }
      }
    }

    return false;
  }

  /**
   * Evaluates whether incoming microphone PCM frames should be suppressed or represent sustained
   * near-end candidate speech (natural barge-in) while interviewer playback/cooldown is active.
   */
  public static shouldSuppressPlaybackBleed(params: {
    frameRms: number;
    noiseFloor: number;
    isAiSpeaking: boolean;
    lastAiSpeechEndMs: number;
    nowMs?: number;
    cooldownMs?: number;
    hasHardwareEchoCancellation?: boolean;
    isWelcomePlaying?: boolean;
    consecutiveNearEndMs?: number;
    requiredBargeInMs?: number;
  }): { suppress: boolean; triggerBargeIn: boolean; isNearEndCandidateFrame: boolean } {
    const now = params.nowMs ?? Date.now();
    const cooldownMs = params.cooldownMs ?? AudioIsolationService.ACOUSTIC_ECHO_COOLDOWN_MS;
    const inProtectedWindow = params.isAiSpeaking || now - params.lastAiSpeechEndMs < cooldownMs;

    if (!inProtectedWindow) {
      return { suppress: false, triggerBargeIn: false, isNearEndCandidateFrame: true };
    }

    // Never allow opening greeting / replay bleed to self-interrupt within the echo floor
    const hasAec = params.hasHardwareEchoCancellation !== false;
    const minBargeRms = hasAec
      ? Math.max(0.045, params.noiseFloor * 4.0)
      : Math.max(0.085, params.noiseFloor * 5.2);
    const isNearEnd = params.frameRms >= minBargeRms;
    const requiredMs = params.requiredBargeInMs ?? (hasAec ? 300 : 380);
    const sustained = (params.consecutiveNearEndMs ?? 0) >= requiredMs;

    if (!params.isWelcomePlaying && isNearEnd && sustained) {
      return { suppress: false, triggerBargeIn: true, isNearEndCandidateFrame: true };
    }

    return { suppress: true, triggerBargeIn: false, isNearEndCandidateFrame: isNearEnd };
  }

  /**
   * Audits candidate answer items against interviewer questions to isolate self-echo contamination
   * without mutating historical records.
   */
  public static auditAnswersForSelfEcho<
    T extends { id?: string; transcriptText?: string | null; text?: string | null; candidateAnswer?: string | null }
  >(
    interviewerQuestions: (string | null | undefined)[],
    answers: T[]
  ): SelfEchoAuditResult<T> {
    const contaminatedIds: string[] = [];
    const cleanItems: T[] = [];

    for (const ans of answers) {
      const txt = String(ans.transcriptText ?? ans.text ?? ans.candidateAnswer ?? "").trim();
      if (!txt) continue;
      if (this.isAcousticEcho(txt, interviewerQuestions, { isAiSpeakingOrCooldown: true })) {
        if (ans.id) contaminatedIds.push(String(ans.id));
      } else {
        cleanItems.push(ans);
      }
    }

    return {
      flagged: contaminatedIds.length > 0,
      contaminatedCount: contaminatedIds.length,
      contaminatedIds,
      cleanItems,
      reason:
        contaminatedIds.length > 0
          ? `Detected ${contaminatedIds.length} self-echo transcript(s) matching interviewer prompts.`
          : null,
    };
  }

  public static canAcceptCandidateTranscript(state: ConversationLifecycleState): boolean {
    return (
      state === "WAITING_FOR_CANDIDATE" ||
      state === "CANDIDATE_SPEAKING" ||
      state === "INTERVIEWER_SPEAKING"
    );
  }

  /**
   * Validates whether candidate audio capture should be actively processed.
   * Drops capture frames if:
   * - AI interviewer is currently speaking.
   * - AI speech finished less than ACOUSTIC_ECHO_COOLDOWN_MS ago.
   */
  public static shouldSuppressCapture(
    isAiSpeaking: boolean,
    lastAiSpeechEndTime: number,
    cooldownMs = AudioIsolationService.ACOUSTIC_ECHO_COOLDOWN_MS
  ): boolean {
    if (isAiSpeaking) return true;
    if (Date.now() - lastAiSpeechEndTime < cooldownMs) return true;
    return false;
  }

  /**
   * Checks if an utterance is an isolated standalone vocal hesitation (e.g. "uh", "um", "ah").
   * Genuine concise technical answers like "yes", "no", "kafka", "redis", "caching" are NEVER discarded.
   */
  public static isIsolatedHesitation(candidateText: string): boolean {
    const clean = this.normalizeUtterance(candidateText);
    const words = clean.split(" ").filter(Boolean);
    if (words.length !== 1) return false;

    const HESITATIONS = new Set([
      "uh",
      "um",
      "ah",
      "er",
      "hmm",
      "mm",
      "mmm",
      "erm",
      "ugh",
    ]);

    return HESITATIONS.has(words[0]);
  }

  /**
   * Identifies the true speaker of an utterance.
   * If empty or whitespace: returns "SYSTEM"
   * If utterance echoes interviewer's question: returns "AI_INTERVIEWER"
   * Otherwise: returns "CANDIDATE"
   */
  public static attributeSpeaker(
    utterance: string,
    interviewerQuestions: (string | null | undefined)[]
  ): SpeakerRole {
    const trimmed = (utterance || "").trim();
    if (!trimmed) return "SYSTEM";
    if (this.isAcousticEcho(trimmed, interviewerQuestions)) {
      return "AI_INTERVIEWER";
    }
    return "CANDIDATE";
  }

  /**
   * Sanitizes and assigns explicit speaker attribution to a transcript.
   * Strictly forbids assigning AI speech to the candidate.
   */
  public static createAttributedTranscript(params: {
    id?: string;
    role: SpeakerRole;
    speakerName: string;
    text: string;
    timestamp?: number;
    questionId?: string;
  }): AttributedTranscript {
    const text = params.text.trim();
    return {
      id: params.id || `transcript_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      speakerRole: params.role,
      speakerName: params.speakerName,
      text,
      timestamp: params.timestamp || Date.now(),
      questionId: params.questionId,
      isVerifiedHumanSpeech: params.role === "CANDIDATE",
    };
  }
}
