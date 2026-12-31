export interface VeyraiModuleFlags {
  integrityV2: boolean;
  recall: boolean;
  shift: boolean;
  fork: boolean;
}

const DEFAULT_FLAGS: VeyraiModuleFlags = {
  integrityV2: true,
  recall: false,
  shift: false,
  fork: false,
};

/**
 * Resolves isolated module flags without exceeding Cloudflare Workers Free 64-var ceiling.
 * Supports consolidated JSON `VEYRAI_MODULE_FLAGS` plus optional single boolean overrides
 * (`FEATURE_VEYRAI_RECALL`, `FEATURE_VEYRAI_SHIFT`, `FEATURE_VEYRAI_FORK`), while keeping
 * DELTA reactivation permanently disabled and LIFT non-existent.
 */
export function resolveVeyraiModuleFlags(
  envSource?: Record<string, string | undefined> | null,
  orgModuleOverrides?: Partial<VeyraiModuleFlags> | string | null
): VeyraiModuleFlags {
  const env =
    envSource ||
    (typeof process !== "undefined" ? (process.env as Record<string, string | undefined>) : {});

  const resolved: VeyraiModuleFlags = { ...DEFAULT_FLAGS };

  const rawJson = env.VEYRAI_MODULE_FLAGS;
  if (rawJson && typeof rawJson === "string") {
    try {
      const parsed = JSON.parse(rawJson);
      if (typeof parsed.integrityV2 === "boolean") resolved.integrityV2 = parsed.integrityV2;
      if (typeof parsed.recall === "boolean") resolved.recall = parsed.recall;
      if (typeof parsed.shift === "boolean") resolved.shift = parsed.shift;
      if (typeof parsed.fork === "boolean") resolved.fork = parsed.fork;
    } catch {}
  }

  if (env.FEATURE_VEYRAI_RECALL === "true") resolved.recall = true;
  if (env.FEATURE_VEYRAI_RECALL === "false") resolved.recall = false;
  if (env.FEATURE_VEYRAI_SHIFT === "true") resolved.shift = true;
  if (env.FEATURE_VEYRAI_SHIFT === "false") resolved.shift = false;
  if (env.FEATURE_VEYRAI_FORK === "true") resolved.fork = true;
  if (env.FEATURE_VEYRAI_FORK === "false") resolved.fork = false;

  if (orgModuleOverrides) {
    let parsedOrg: Partial<VeyraiModuleFlags> | null = null;
    if (typeof orgModuleOverrides === "string") {
      try {
        parsedOrg = JSON.parse(orgModuleOverrides);
      } catch {}
    } else if (typeof orgModuleOverrides === "object") {
      parsedOrg = orgModuleOverrides;
    }
    if (parsedOrg) {
      if (typeof parsedOrg.recall === "boolean") resolved.recall = parsedOrg.recall;
      if (typeof parsedOrg.shift === "boolean") resolved.shift = parsedOrg.shift;
      if (typeof parsedOrg.fork === "boolean") resolved.fork = parsedOrg.fork;
    }
  }

  return resolved;
}

export function assertModuleEnabledOrResponse(
  flags: VeyraiModuleFlags,
  moduleName: "recall" | "shift" | "fork"
): { enabled: true } | { enabled: false; status: number; code: string; error: string } {
  if (flags[moduleName]) {
    return { enabled: true };
  }
  const label = moduleName.toUpperCase();
  return {
    enabled: false,
    status: 403,
    code: `MODULE_${label}_DISABLED`,
    error: `Veyrai ${label} is currently disabled by feature flag or organization module policy.`,
  };
}
