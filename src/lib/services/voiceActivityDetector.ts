/**
 * VoiceActivityDetector — Production-grade Client Audio Energy & Voice Activity Detection Engine.
 *
 * Capabilities:
 * 1. Dynamic Ambient Noise Calibration (EMA continuous noise-floor estimation).
 * 2. Energy tracking (RMS calculation with normalization).
 * 3. Speech onset detection (sustained energy over dynamic threshold to ignore clicks/bursts).
 * 4. Natural pause handling (allows 1–2 second thinking pauses without premature turn termination).
 * 5. Sustained silence detection (triggers end-of-speech finalization after verified speech).
 * 6. Cartesia turn.eager_end confirmation (shortens required silence when Cartesia predicts turn end).
 * 7. Cartesia turn.resume handling (cancels speculative end if candidate continues speaking).
 * 8. Max answer duration protection (safety cap on continuous speech turns).
 */

export type VADState =
  | "IDLE"
  | "LISTENING"
  | "SPEECH_ONSET"
  | "SPEAKING"
  | "SPEECH_PAUSE"
  | "SPEECH_END_DETECTED"
  | "MAX_DURATION_REACHED";

export interface VADConfig {
  /** Minimum sustained speech duration (ms) to qualify as genuine speech turn (default: 250ms) */
  minSpeechOnsetMs?: number;
  /** Minimum sustained silence duration (ms) to trigger end-of-speech finalization (default: 1800ms) */
  minSilenceDurationMs?: number;
  /** Shortened silence duration (ms) when Cartesia turn.eager_end was emitted (default: 800ms) */
  eagerEndSilenceMs?: number;
  /** Maximum allowed answer duration (ms) before automatic turn finalization (default: 180000ms = 3m) */
  maxAnswerDurationMs?: number;
  /** Initial baseline noise floor estimate (default: 0.005) */
  initialNoiseFloor?: number;
  /** Multiplier above ambient noise floor required to register speech energy (default: 2.8) */
  speechThresholdMultiplier?: number;
  /** Absolute minimum RMS energy to register as speech, regardless of quiet noise floor (default: 0.012) */
  minSpeechEnergy?: number;
  /** Noise floor EMA smoothing factor (default: 0.05) */
  noiseFloorSmoothingAlpha?: number;
}

export interface VADFrameResult {
  energy: number;
  isSpeechFrame: boolean;
  noiseFloor: number;
  speechThreshold: number;
  state: VADState;
  speechDurationMs: number;
  silenceDurationMs: number;
  totalTurnDurationMs: number;
}

export class VoiceActivityDetector {
  private config: Required<VADConfig>;
  private noiseFloor: number;
  private state: VADState = "IDLE";

  private speechStartTime: number = 0;
  private lastSpeechTime: number = 0;
  private silenceStartTime: number = 0;
  private onsetStartTime: number = 0;
  private turnStartTime: number = 0;

  private isEagerEndPredicted: boolean = false;
  private eagerEndTime: number = 0;
  private hasVerifiedSpeech: boolean = false;

  constructor(config: VADConfig = {}) {
    this.config = {
      minSpeechOnsetMs: config.minSpeechOnsetMs ?? 250,
      minSilenceDurationMs: config.minSilenceDurationMs ?? 1800,
      eagerEndSilenceMs: config.eagerEndSilenceMs ?? 800,
      maxAnswerDurationMs: config.maxAnswerDurationMs ?? 180000,
      initialNoiseFloor: config.initialNoiseFloor ?? 0.005,
      speechThresholdMultiplier: config.speechThresholdMultiplier ?? 2.8,
      minSpeechEnergy: config.minSpeechEnergy ?? 0.012,
      noiseFloorSmoothingAlpha: config.noiseFloorSmoothingAlpha ?? 0.05,
    };
    this.noiseFloor = this.config.initialNoiseFloor;
  }

  /**
   * Computes the Root Mean Square (RMS) energy of a PCM audio buffer.
   */
  public static calculateRMS(samples: Float32Array): number {
    if (!samples || samples.length === 0) return 0;
    let sumSquares = 0;
    for (let i = 0; i < samples.length; i++) {
      sumSquares += samples[i] * samples[i];
    }
    return Math.sqrt(sumSquares / samples.length);
  }

  /**
   * Resets the VAD state for a fresh candidate turn while preserving calibrated noise floor.
   */
  public reset(keepNoiseFloor: boolean = true) {
    this.state = "LISTENING";
    this.speechStartTime = 0;
    this.lastSpeechTime = 0;
    this.silenceStartTime = 0;
    this.onsetStartTime = 0;
    this.turnStartTime = 0;
    this.isEagerEndPredicted = false;
    this.eagerEndTime = 0;
    this.hasVerifiedSpeech = false;
    if (!keepNoiseFloor) {
      this.noiseFloor = this.config.initialNoiseFloor;
    }
  }

  /**
   * Informs VAD that Cartesia STT emitted a turn.eager_end event.
   * If speech was active, shortens the required silence window to eagerEndSilenceMs.
   */
  public notifyEagerEnd() {
    this.isEagerEndPredicted = true;
    this.eagerEndTime = Date.now();
  }

  /**
   * Informs VAD that Cartesia STT emitted a turn.resume event.
   * Cancels any speculative eager-end timer because the candidate resumed speaking.
   */
  public notifyResume() {
    this.isEagerEndPredicted = false;
    this.eagerEndTime = 0;
    if (this.state === "SPEECH_PAUSE" || this.state === "SPEECH_END_DETECTED") {
      this.state = "SPEAKING";
      this.lastSpeechTime = Date.now();
      this.silenceStartTime = 0;
    }
  }

  /**
   * Informs VAD that Cartesia STT emitted a turn.update with non-empty transcript.
   * Confirms verified candidate speech.
   */
  public notifyTranscriptUpdate() {
    this.hasVerifiedSpeech = true;
    if (this.state === "LISTENING" || this.state === "SPEECH_ONSET") {
      this.state = "SPEAKING";
      const now = Date.now();
      if (!this.speechStartTime) this.speechStartTime = now;
      if (!this.turnStartTime) this.turnStartTime = now;
      this.lastSpeechTime = now;
    }
  }

  /**
   * Processes a single audio frame and updates internal state machine.
   *
   * @param samples - Float32Array PCM samples for current audio block
   * @param isAiSpeaking - Whether the AI interviewer is actively speaking (suppresses VAD)
   * @param timestamp - Optional mock timestamp for deterministic unit testing
   */
  public processFrame(
    samples: Float32Array,
    isAiSpeaking = false,
    timestamp = Date.now()
  ): VADFrameResult {
    // 1. Calculate Frame RMS Energy
    const energy = VoiceActivityDetector.calculateRMS(samples);

    // Dynamic threshold: speech must exceed calibrated ambient floor by multiplier,
    // bounded by configured minimum speech energy.
    const speechThreshold = Math.max(
      this.config.minSpeechEnergy,
      this.noiseFloor * this.config.speechThresholdMultiplier
    );

    // While AI is speaking, candidate microphone capture is suppressed
    if (isAiSpeaking) {
      return {
        energy,
        isSpeechFrame: false,
        noiseFloor: this.noiseFloor,
        speechThreshold,
        state: "IDLE",
        speechDurationMs: 0,
        silenceDurationMs: 0,
        totalTurnDurationMs: 0,
      };
    }

    const isSpeech = energy >= speechThreshold;

    // 2. Ambient Noise Floor Continuous Calibration
    // When no speech is detected and candidate hasn't verified speech, update ambient floor via EMA
    if (!isSpeech && !this.hasVerifiedSpeech) {
      this.noiseFloor =
        this.noiseFloor * (1 - this.config.noiseFloorSmoothingAlpha) +
        energy * this.config.noiseFloorSmoothingAlpha;
    }

    // 3. State Machine Progression
    switch (this.state) {
      case "IDLE":
      case "LISTENING": {
        if (isSpeech) {
          this.state = "SPEECH_ONSET";
          this.onsetStartTime = timestamp;
          this.turnStartTime = timestamp;
          this.silenceStartTime = 0;
        }
        break;
      }

      case "SPEECH_ONSET": {
        if (isSpeech) {
          const onsetDuration = timestamp - this.onsetStartTime;
          if (onsetDuration >= this.config.minSpeechOnsetMs || this.hasVerifiedSpeech) {
            // Speech onset confirmed: candidate is actively speaking!
            this.state = "SPEAKING";
            this.speechStartTime = this.onsetStartTime;
            this.lastSpeechTime = timestamp;
            this.hasVerifiedSpeech = true;
          }
        } else {
          // False alarm: brief click or background pop (< minSpeechOnsetMs)
          this.state = "LISTENING";
          this.onsetStartTime = 0;
        }
        break;
      }

      case "SPEAKING": {
        if (isSpeech) {
          this.lastSpeechTime = timestamp;
          this.silenceStartTime = 0;
          this.isEagerEndPredicted = false; // Candidate actively talking cancels eager end

          // Check for max answer duration protection (safety cap)
          const totalTurnMs = timestamp - this.speechStartTime;
          if (totalTurnMs >= this.config.maxAnswerDurationMs) {
            this.state = "MAX_DURATION_REACHED";
          }
        } else {
          // Candidate paused to think or finished speaking
          this.state = "SPEECH_PAUSE";
          this.silenceStartTime = timestamp;
        }
        break;
      }

      case "SPEECH_PAUSE": {
        if (isSpeech) {
          // Candidate resumed speaking after natural pause!
          this.state = "SPEAKING";
          this.lastSpeechTime = timestamp;
          this.silenceStartTime = 0;
          this.isEagerEndPredicted = false;
        } else {
          const silenceDuration = timestamp - this.silenceStartTime;

          // Effective silence threshold:
          // If Cartesia's linguistic model predicted turn.eager_end, we use the shortened eagerEndSilenceMs (800ms).
          // Otherwise, we require the full minSilenceDurationMs (1800ms) to respect thinking pauses.
          const effectiveSilenceLimit = this.isEagerEndPredicted
            ? this.config.eagerEndSilenceMs
            : this.config.minSilenceDurationMs;

          if (silenceDuration >= effectiveSilenceLimit) {
            this.state = "SPEECH_END_DETECTED";
          }
        }
        break;
      }

      case "SPEECH_END_DETECTED":
      case "MAX_DURATION_REACHED": {
        // Latched end state until reset()
        break;
      }
    }

    const speechDurationMs =
      this.speechStartTime > 0
        ? Math.max(0, (this.lastSpeechTime || timestamp) - this.speechStartTime)
        : 0;

    const silenceDurationMs =
      this.silenceStartTime > 0 ? Math.max(0, timestamp - this.silenceStartTime) : 0;

    const totalTurnDurationMs =
      this.turnStartTime > 0 ? Math.max(0, timestamp - this.turnStartTime) : 0;

    return {
      energy,
      isSpeechFrame: isSpeech,
      noiseFloor: this.noiseFloor,
      speechThreshold,
      state: this.state,
      speechDurationMs,
      silenceDurationMs,
      totalTurnDurationMs,
    };
  }

  public getState(): VADState {
    return this.state;
  }

  public getNoiseFloor(): number {
    return this.noiseFloor;
  }

  public hasSpoken(): boolean {
    return this.hasVerifiedSpeech;
  }
}
