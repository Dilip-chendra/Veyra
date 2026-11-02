import crypto from "crypto";

export interface EncodedOAuthStateOptions {
  nonce?: string;
  ref?: string | null;
  returnUrl?: string | null;
}

export interface ValidatedOAuthState {
  isValid: boolean;
  nonce: string | null;
  ref: string | null;
  returnUrl: string | null;
  reason?: "ok" | "missing_incoming_state" | "missing_saved_state" | "state_mismatch";
}

/**
 * Enterprise OAuth 2.0 State Service
 * 
 * Provides cryptographically secure CSRF nonce management and decouples
 * optional metadata (referral attribution codes and safe return URLs) from
 * authorization state validation.
 */
export class OAuthStateService {
  /**
   * Generates a structured OAuth state parameter string and returns the CSRF nonce.
   * State format:
   *   <nonce>
   *   <nonce>__ref_<refCode>
   *   <nonce>__ret_<returnUrl>
   *   <nonce>__ref_<refCode>__ret_<returnUrl>
   */
  public static encodeState(options: EncodedOAuthStateOptions = {}): {
    state: string;
    nonce: string;
  } {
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

  /**
   * Validates an incoming OAuth state string against the cookie-stored state.
   * Tolerant to whether the cookie stored the bare nonce or the full state string.
   */
  public static validateState(
    incomingState: string | null | undefined,
    cookieSavedState: string | null | undefined
  ): ValidatedOAuthState {
    if (!incomingState || !incomingState.trim()) {
      return {
        isValid: false,
        nonce: null,
        ref: null,
        returnUrl: null,
        reason: "missing_incoming_state",
      };
    }

    if (!cookieSavedState || !cookieSavedState.trim()) {
      return {
        isValid: false,
        nonce: null,
        ref: null,
        returnUrl: null,
        reason: "missing_saved_state",
      };
    }

    const cleanIncoming = incomingState.trim();
    const cleanSaved = cookieSavedState.trim();

    // Parse incoming state parts: nonce[__ref_<code_value>][__ret_<return_url>]
    const parts = cleanIncoming.split("__");
    const incomingNonce = parts[0];

    let ref: string | null = null;
    let returnUrl: string | null = null;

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

    // Cookie may contain the bare nonce or full state
    const savedNonce = cleanSaved.split("__")[0];

    // Constant-time or direct equality check
    const matchesExact = cleanIncoming === cleanSaved;
    const matchesNonce =
      incomingNonce === cleanSaved ||
      incomingNonce === savedNonce ||
      cleanIncoming === savedNonce;

    if (!matchesExact && !matchesNonce) {
      return {
        isValid: false,
        nonce: incomingNonce,
        ref,
        returnUrl,
        reason: "state_mismatch",
      };
    }

    return {
      isValid: true,
      nonce: incomingNonce,
      ref,
      returnUrl,
      reason: "ok",
    };
  }

  /**
   * Sanitizes candidate return URL to prevent Open Redirect vulnerabilities.
   * Only allows valid relative internal paths.
   */
  public static sanitizeReturnUrl(candidate?: string | null): string {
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
