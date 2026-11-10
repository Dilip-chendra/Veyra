import type { CodeEvolutionSnapshot } from "../../types/index.ts";

export interface CodeGrowthMetrics {
  totalEdits: number;
  totalCharactersAdded: number;
  totalCharactersDeleted: number;
  largestSingleInsertion: number;
  suspiciousLargeInsertionsCount: number;
  averageTypingBurstSize: number;
  pasteEventsLogged: number;
  growthProfile: "INCREMENTAL_ORGANIC" | "MIXED_INCREMENTAL" | "STEP_JUMP_SUSPICIOUS";
  evolutionTimeline: CodeEvolutionSnapshot[];
}

export class CodeEvolutionService {
  private snapshots: CodeEvolutionSnapshot[] = [];
  private lastSnapshotTime: number = 0;
  private lastCodeLength: number = 0;

  constructor(initialCode: string = "", startTime: number = Date.now()) {
    this.lastSnapshotTime = startTime;
    this.lastCodeLength = initialCode.length;
    this.recordSnapshot({
      id: "snap_init",
      timestamp: startTime,
      codeLength: initialCode.length,
      lineCount: initialCode ? initialCode.split("\n").length : 0,
      deltaCharacters: initialCode.length,
      source: "init",
      timeSinceStartSeconds: 0,
    });
  }

  /**
   * Records a snapshot of code state.
   */
  public recordSnapshot(snapshot: CodeEvolutionSnapshot): void {
    this.snapshots.push(snapshot);
    this.lastSnapshotTime = snapshot.timestamp;
    this.lastCodeLength = snapshot.codeLength;
  }

  /**
   * Evaluates an edit event for rapid large insertion or burst anomalies.
   * Typical human typing speed rarely exceeds 15-20 characters per second sustained,
   * or a single burst > 80-100 characters in < 300ms unless using symbol autocompletion or paste.
   */
  public static evaluateCodeDelta(
    currentCode: string,
    previousCode: string,
    timeDeltaMs: number,
    sourceHint: "typing" | "paste_logged" | "symbol_bar" = "typing"
  ): {
    deltaLength: number;
    isSuspiciousBurst: boolean;
    reason?: string;
  } {
    const deltaLength = currentCode.length - previousCode.length;

    // Only additions can be suspicious insertions
    if (deltaLength <= 0) {
      return { deltaLength, isSuspiciousBurst: false };
    }

    // Large single-frame insertion (>80 chars in <250ms) without explicit symbol_bar trigger
    if (deltaLength > 80 && timeDeltaMs < 300 && sourceHint === "typing") {
      return {
        deltaLength,
        isSuspiciousBurst: true,
        reason: `Rapid code insertion: +${deltaLength} characters added in ${timeDeltaMs}ms`,
      };
    }

    // Extreme single burst (>150 characters added instantly)
    if (deltaLength > 150 && sourceHint !== "paste_logged") {
      return {
        deltaLength,
        isSuspiciousBurst: true,
        reason: `Large unexplained code block insertion: +${deltaLength} characters`,
      };
    }

    return { deltaLength, isSuspiciousBurst: false };
  }

  /**
   * Computes growth metrics and overall code development profile.
   */
  public static analyzeTimeline(snapshots: CodeEvolutionSnapshot[]): CodeGrowthMetrics {
    if (!snapshots || snapshots.length === 0) {
      return {
        totalEdits: 0,
        totalCharactersAdded: 0,
        totalCharactersDeleted: 0,
        largestSingleInsertion: 0,
        suspiciousLargeInsertionsCount: 0,
        averageTypingBurstSize: 0,
        pasteEventsLogged: 0,
        growthProfile: "INCREMENTAL_ORGANIC",
        evolutionTimeline: [],
      };
    }

    let totalCharsAdded = 0;
    let totalCharsDeleted = 0;
    let largestInsertion = 0;
    let suspiciousCount = 0;
    let pasteEvents = 0;
    const typingDeltas: number[] = [];

    for (let i = 1; i < snapshots.length; i++) {
      const snap = snapshots[i];
      const prev = snapshots[i - 1];
      const delta = snap.codeLength - prev.codeLength;
      const elapsedMs = Math.max(1, snap.timestamp - prev.timestamp);

      if (snap.source === "paste_logged") {
        pasteEvents++;
      }

      if (delta > 0) {
        totalCharsAdded += delta;
        if (delta > largestInsertion) {
          largestInsertion = delta;
        }

        if (snap.source === "typing") {
          typingDeltas.push(delta);
        }

        if (delta > 80 && elapsedMs < 400 && snap.source !== "symbol_bar") {
          suspiciousCount++;
        }
      } else {
        totalCharsDeleted += Math.abs(delta);
      }
    }

    const avgBurst =
      typingDeltas.length > 0
        ? Math.round(typingDeltas.reduce((a, b) => a + b, 0) / typingDeltas.length)
        : 0;

    // Classify growth profile
    let profile: "INCREMENTAL_ORGANIC" | "MIXED_INCREMENTAL" | "STEP_JUMP_SUSPICIOUS" =
      "INCREMENTAL_ORGANIC";

    if (suspiciousCount > 0 || (largestInsertion > 200 && snapshots.length < 5)) {
      profile = "STEP_JUMP_SUSPICIOUS";
    } else if (largestInsertion > 100 || pasteEvents > 0) {
      profile = "MIXED_INCREMENTAL";
    }

    return {
      totalEdits: snapshots.length,
      totalCharactersAdded: totalCharsAdded,
      totalCharactersDeleted: totalCharsDeleted,
      largestSingleInsertion: largestInsertion,
      suspiciousLargeInsertionsCount: suspiciousCount,
      averageTypingBurstSize: avgBurst,
      pasteEventsLogged: pasteEvents,
      growthProfile: profile,
      evolutionTimeline: snapshots,
    };
  }

  public getSnapshots(): CodeEvolutionSnapshot[] {
    return [...this.snapshots];
  }
}
