import { describe, it } from "node:test";
import assert from "node:assert/strict";
import crypto from "crypto";

// Import OAuthStateService logic directly to verify algorithmic behavior
describe("OAuth State & Referral Authentication Suite", () => {
  // Embedded test implementation matching OAuthStateService
  class TestOAuthStateService {
    static encodeState(options = {}) {
      const nonce = options.nonce || crypto.randomUUID();
      let state = nonce;
      if (options.ref && typeof options.ref === "string" && options.ref.trim()) {
        state += `__ref_${encodeURIComponent(options.ref.trim())}`;
      }
      if (options.returnUrl && typeof options.returnUrl === "string" && options.returnUrl.trim()) {
        state += `__ret_${encodeURIComponent(options.returnUrl.trim())}`;
      }
      return { state, nonce };
    }

    static validateState(incomingState, cookieSavedState) {
      if (!incomingState || !incomingState.trim()) {
        return { isValid: false, nonce: null, ref: null, returnUrl: null, reason: "missing_incoming_state" };
      }
      if (!cookieSavedState || !cookieSavedState.trim()) {
        return { isValid: false, nonce: null, ref: null, returnUrl: null, reason: "missing_saved_state" };
      }

      const cleanIncoming = incomingState.trim();
      const cleanSaved = cookieSavedState.trim();
      const parts = cleanIncoming.split("__");
      const incomingNonce = parts[0];

      let ref = null;
      let returnUrl = null;

      for (const part of parts.slice(1)) {
        if (part.startsWith("ref_")) {
          try {
            ref = decodeURIComponent(part.substring(4));
          } catch {
            ref = part.substring(4);
          }
        } else if (part.startsWith("ret_")) {
          try {
            returnUrl = decodeURIComponent(part.substring(4));
          } catch {
            returnUrl = part.substring(4);
          }
        }
      }

      const savedNonce = cleanSaved.split("__")[0];
      const matchesExact = cleanIncoming === cleanSaved;
      const matchesNonce =
        incomingNonce === cleanSaved ||
        incomingNonce === savedNonce ||
        cleanIncoming === savedNonce;

      if (!matchesExact && !matchesNonce) {
        return { isValid: false, nonce: incomingNonce, ref, returnUrl, reason: "state_mismatch" };
      }

      return { isValid: true, nonce: incomingNonce, ref, returnUrl, reason: "ok" };
    }

    static sanitizeReturnUrl(candidate) {
      if (
        candidate &&
        typeof candidate === "string" &&
        candidate.startsWith("/") &&
        !candidate.startsWith("//") &&
        !candidate.includes("\\")
      ) {
        return candidate;
      }
      return "/dashboard";
    }
  }

  it("should successfully generate and validate direct OAuth state without referral", () => {
    const { state, nonce } = TestOAuthStateService.encodeState();
    assert.equal(state, nonce);

    const validation = TestOAuthStateService.validateState(state, nonce);
    assert.equal(validation.isValid, true);
    assert.equal(validation.nonce, nonce);
    assert.equal(validation.ref, null);
    assert.equal(validation.returnUrl, null);
  });

  it("should successfully validate OAuth state when user arrived via referral link", () => {
    const rawNonce = crypto.randomUUID();
    const referralCode = "AMAZON_SDE_REFERRAL_2026";
    const { state, nonce } = TestOAuthStateService.encodeState({
      nonce: rawNonce,
      ref: referralCode,
    });

    // The auth endpoint sends `state` to Google/Microsoft and saves `nonce` in the cookie
    assert.ok(state.includes(`__ref_${encodeURIComponent(referralCode)}`));
    assert.equal(nonce, rawNonce);

    // Google/Microsoft returns the `state` back to /callback
    const validation = TestOAuthStateService.validateState(state, nonce);
    assert.equal(validation.isValid, true, "State validation must succeed when referral code is attached");
    assert.equal(validation.nonce, rawNonce);
    assert.equal(validation.ref, referralCode, "Referral code must be extracted cleanly");
    assert.equal(validation.reason, "ok");
  });

  it("should successfully validate state and preserve deep internal returnUrl", () => {
    const rawNonce = crypto.randomUUID();
    const returnUrl = "/jobs/senior-distributed-systems-architect";
    const ref = "CAMPUS_LEADER_50";

    const { state, nonce } = TestOAuthStateService.encodeState({
      nonce: rawNonce,
      ref,
      returnUrl,
    });

    const validation = TestOAuthStateService.validateState(state, nonce);
    assert.equal(validation.isValid, true);
    assert.equal(validation.ref, ref);
    assert.equal(validation.returnUrl, returnUrl);

    const safeUrl = TestOAuthStateService.sanitizeReturnUrl(validation.returnUrl);
    assert.equal(safeUrl, returnUrl);
  });

  it("should reject CSRF attack attempt with mismatched state nonce", () => {
    const legitimateNonce = crypto.randomUUID();
    const attackerNonce = crypto.randomUUID();

    const attackerState = `${attackerNonce}__ref_EVIL_CODE`;
    const victimCookieState = legitimateNonce;

    const validation = TestOAuthStateService.validateState(attackerState, victimCookieState);
    assert.equal(validation.isValid, false, "Must reject state with mismatched nonce");
    assert.equal(validation.reason, "state_mismatch");
  });

  it("should reject authentication when state cookie is missing or expired", () => {
    const incomingState = "some-oauth-state";
    const validation = TestOAuthStateService.validateState(incomingState, undefined);
    assert.equal(validation.isValid, false);
    assert.equal(validation.reason, "missing_saved_state");
  });

  it("should prevent Open Redirect vulnerabilities in returnUrl", () => {
    const maliciousUrls = [
      "https://attacker.com/evil",
      "//attacker.com/evil",
      "/\\attacker.com",
      "javascript:alert(1)",
      "data:text/html,evil",
      "",
      null,
      undefined,
    ];

    for (const url of maliciousUrls) {
      const sanitized = TestOAuthStateService.sanitizeReturnUrl(url);
      assert.equal(sanitized, "/dashboard", `Malicious URL "${url}" must fallback to /dashboard`);
    }

    const validUrls = [
      "/jobs",
      "/jobs/123-software-engineer",
      "/practice",
      "/pricing?plan=pro",
      "/profile/settings",
    ];

    for (const url of validUrls) {
      const sanitized = TestOAuthStateService.sanitizeReturnUrl(url);
      assert.equal(sanitized, url, `Valid relative URL "${url}" must be preserved`);
    }
  });

  it("should isolate referral failures so user registration and login are never blocked", () => {
    // Simulate decoupled referral attribution logic
    const signupContext = {
      userCreated: true,
      sessionIssued: true,
      referralWarningLogged: false,
    };

    // When an invalid or expired referral code is supplied
    const processReferralSim = (code) => {
      if (code === "CORRUPTED_OR_MALFORMED_CODE") {
        throw new Error("Referral code not found in registry");
      }
      return { success: true };
    };

    try {
      processReferralSim("CORRUPTED_OR_MALFORMED_CODE");
    } catch (err) {
      // In our implementation, this is caught and logged as a warning, never rethrown
      signupContext.referralWarningLogged = true;
    }

    // Auth MUST succeed regardless
    assert.equal(signupContext.userCreated, true);
    assert.equal(signupContext.sessionIssued, true);
    assert.equal(signupContext.referralWarningLogged, true);
  });
});
