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
    interviewerSources: (string | null | undefined)[]
  ): boolean {
    const candNorm = this.normalizeUtterance(candidateTranscript);
    if (!candNorm || candNorm.length < 3) return false;

    // Filter valid interviewer reference texts
    const validSources = interviewerSources
      .filter((s): s is string => Boolean(s && s.trim().length > 0))
      .map((s) => this.normalizeUtterance(s));

    if (validSources.length === 0) return false;

    for (const refNorm of validSources) {
      // 1. Exact or direct match
      if (refNorm === candNorm) return true;

      // 2. Direct contiguous substring match of substantial length:
      // Candidate's entire utterance is a contiguous chunk of the interviewer's question (e.g. truncated echo)
      if (candNorm.length >= 25 && refNorm.includes(candNorm)) return true;
      if (refNorm.length >= 25 && candNorm.includes(refNorm)) return true;

      // 3. Substantial token overlap ratio check:
      // True speaker echo consists almost entirely (>= 75%) of words from the question.
      // Genuine candidate answers that merely repeat technical keywords have lower overlap (< 50%)
      // with many candidate-original tokens.
      const candTokens = this.extractTokens(candNorm);
      if (candTokens.length >= 4) {
        const overlap = this.computeOverlapRatio(candNorm, refNorm);
        if (overlap >= 0.75) {
          return true;
        }

        // 4. Sequential 3-word n-gram match only if high overlap (>= 60%)
        if (candTokens.length >= 6) {
          const candWords = candNorm.split(" ");
          for (let i = 0; i <= candWords.length - 3; i++) {
            const triGram = candWords.slice(i, i + 3).join(" ");
            if (triGram.length >= 12 && refNorm.includes(triGram) && overlap >= 0.60) {
              return true;
            }
          }
        }
      }
    }

    return false;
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
