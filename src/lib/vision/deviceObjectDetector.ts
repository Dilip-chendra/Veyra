/**
 * Veyrai On-Device Secondary Device & Person Object Detector
 *
 * Replaces fragile geometric rectangle/luminance heuristics with COCO-SSD (`mobilenet_v2`, Apache-2.0)
 * running locally in the candidate's browser strictly over their raw camera stream (zero frame upload).
 */

export type DetectorHealthState = "LOADING" | "ACTIVE" | "UNAVAILABLE";

export interface RawObjectPrediction {
  class: string;
  score: number;
  bbox: [number, number, number, number]; // [x, y, width, height]
}

export interface EvaluatedCameraObjects {
  personCount: number;
  primaryPersonBox: [number, number, number, number] | null;
  confirmedPhone: { confidence: number; bbox: [number, number, number, number] } | null;
  uncertainPhone: { confidence: number; bbox: [number, number, number, number] } | null;
  detectedClasses: string[];
}

export const PHONE_CONFIRMED_THRESHOLD = 0.45;
export const PHONE_UNCERTAIN_THRESHOLD = 0.35;

/**
 * Pure classification & geometric sanity evaluator (ignores impossible full-frame walls/windows or tiny specs).
 */
export function evaluateObjectPredictions(
  predictions: RawObjectPrediction[],
  frameWidth: number,
  frameHeight: number
): EvaluatedCameraObjects {
  const frameArea = Math.max(1, frameWidth * frameHeight);
  let personCount = 0;
  let primaryPersonBox: [number, number, number, number] | null = null;
  let bestPersonArea = 0;
  let confirmedPhone: { confidence: number; bbox: [number, number, number, number] } | null = null;
  let uncertainPhone: { confidence: number; bbox: [number, number, number, number] } | null = null;
  const classesSet = new Set<string>();

  for (const pred of predictions || []) {
    const cls = String(pred.class || "").toLowerCase().trim();
    const score = Number(pred.score || 0);
    const [x, y, w, h] = pred.bbox || [0, 0, 0, 0];
    const boxArea = Math.max(0, w * h);
    const areaRatio = boxArea / frameArea;
    if (cls) classesSet.add(cls);

    if (cls === "person" && score >= 0.45 && areaRatio >= 0.03) {
      personCount += 1;
      if (boxArea > bestPersonArea) {
        bestPersonArea = boxArea;
        primaryPersonBox = [Math.round(x), Math.round(y), Math.round(w), Math.round(h)];
      }
      continue;
    }

    // Strict "cell phone" class check — never treats windows, doors, picture frames, laptops, books, or walls as phones
    if (cls === "cell phone") {
      // Reject degenerate background regions covering >85% of the frame or tiny <1% artifacts
      if (areaRatio < 0.012 || areaRatio > 0.85) continue;

      if (score >= PHONE_CONFIRMED_THRESHOLD) {
        if (!confirmedPhone || score > confirmedPhone.confidence) {
          confirmedPhone = { confidence: Number(score.toFixed(3)), bbox: [Math.round(x), Math.round(y), Math.round(w), Math.round(h)] };
        }
      } else if (score >= PHONE_UNCERTAIN_THRESHOLD) {
        if (!uncertainPhone || score > uncertainPhone.confidence) {
          uncertainPhone = { confidence: Number(score.toFixed(3)), bbox: [Math.round(x), Math.round(y), Math.round(w), Math.round(h)] };
        }
      }
    }
  }

  return {
    personCount,
    primaryPersonBox,
    confirmedPhone,
    uncertainPhone,
    detectedClasses: Array.from(classesSet),
  };
}

let cachedModelPromise: Promise<any> | null = null;

export async function loadBrowserObjectDetector(): Promise<{
  ok: boolean;
  model?: any;
  loadTimeMs: number;
  error?: string;
}> {
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
  try {
    if (!cachedModelPromise) {
      cachedModelPromise = (async () => {
        const tf = await import("@tensorflow/tfjs");
        await tf.ready();
        const cocoSsd = await import("@tensorflow-models/coco-ssd");
        return cocoSsd.load({ base: "mobilenet_v2" });
      })();
    }
    const model = await cachedModelPromise;
    const t1 = typeof performance !== "undefined" ? performance.now() : Date.now();
    return { ok: true, model, loadTimeMs: Math.round(t1 - t0) };
  } catch (err: any) {
    cachedModelPromise = null;
    const t1 = typeof performance !== "undefined" ? performance.now() : Date.now();
    return {
      ok: false,
      loadTimeMs: Math.round(t1 - t0),
      error: err?.message || "Failed to initialize on-device object detection model",
    };
  }
}
