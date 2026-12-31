import assert from "node:assert/strict";
import test from "node:test";
import {
  evaluateObjectPredictions,
  PHONE_CONFIRMED_THRESHOLD,
  PHONE_UNCERTAIN_THRESHOLD,
} from "../src/lib/vision/deviceObjectDetector.ts";

test("Secondary device detector classifies valid cell phone detections and rejects rectangular household false positives", () => {
  assert.equal(PHONE_CONFIRMED_THRESHOLD, 0.45);
  assert.equal(PHONE_UNCERTAIN_THRESHOLD, 0.35);

  // Landscape phone held near camera (mirrors founder tiger-case landscape frame)
  const landscape = evaluateObjectPredictions(
    [
      { class: "person", score: 0.91, bbox: [120, 20, 380, 420] },
      { class: "cell phone", score: 0.573, bbox: [175, 165, 220, 115] },
      { class: "window", score: 0.62, bbox: [10, 15, 160, 210] },
    ],
    640,
    480
  );
  assert.equal(landscape.personCount, 1);
  assert.ok(landscape.confirmedPhone, "Landscape phone above 0.45 must be confirmed");
  assert.equal(landscape.confirmedPhone?.confidence, 0.573);

  // Portrait phone held in hand (mirrors portrait test frame)
  const portrait = evaluateObjectPredictions(
    [
      { class: "person", score: 0.93, bbox: [110, 15, 390, 440] },
      { class: "cell phone", score: 0.801, bbox: [320, 110, 115, 225] },
    ],
    640,
    480
  );
  assert.ok(portrait.confirmedPhone, "Portrait phone must be confirmed");
  assert.equal(portrait.confirmedPhone?.confidence, 0.801);

  // Uncertain cue band (0.35 <= score < 0.45) logged as uncertain rather than confirmed violation
  const uncertain = evaluateObjectPredictions(
    [
      { class: "person", score: 0.9, bbox: [120, 20, 360, 420] },
      { class: "cell phone", score: 0.39, bbox: [220, 180, 110, 160] },
    ],
    640,
    480
  );
  assert.equal(uncertain.confirmedPhone, null);
  assert.ok(uncertain.uncertainPhone);
  assert.equal(uncertain.uncertainPhone?.confidence, 0.39);

  // Ordinary negative objects (window, door, mirror, book, picture frame, laptop, wallet) must NOT trigger cell phone alerts
  const negativeScene = evaluateObjectPredictions(
    [
      { class: "person", score: 0.92, bbox: [140, 20, 320, 420] },
      { class: "laptop", score: 0.89, bbox: [100, 310, 280, 150] },
      { class: "book", score: 0.78, bbox: [20, 240, 90, 120] },
      { class: "tv", score: 0.81, bbox: [420, 40, 190, 140] },
      // Weak window edge false score < 0.35 (mirrors cropped founder window frame at 0.322)
      { class: "cell phone", score: 0.322, bbox: [12, 18, 95, 210] },
    ],
    640,
    480
  );
  assert.equal(negativeScene.confirmedPhone, null);
  assert.equal(negativeScene.uncertainPhone, null);

  // Degenerate oversized wall/frame box (>85% of viewport) or micro spec (<1.2%) must be rejected even with high score
  const degenerate = evaluateObjectPredictions(
    [
      { class: "cell phone", score: 0.72, bbox: [0, 0, 620, 460] },
      { class: "cell phone", score: 0.75, bbox: [10, 10, 12, 12] },
    ],
    640,
    480
  );
  assert.equal(degenerate.confirmedPhone, null);
  assert.equal(degenerate.uncertainPhone, null);

  // Multi-person detection threshold check
  const multiPerson = evaluateObjectPredictions(
    [
      { class: "person", score: 0.94, bbox: [80, 20, 220, 420] },
      { class: "person", score: 0.82, bbox: [360, 40, 180, 390] },
    ],
    640,
    480
  );
  assert.equal(multiPerson.personCount, 2);
});
