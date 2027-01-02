export interface VeyraiModuleFlags {
  integrityV2: boolean;
  recall: boolean;
  shift: boolean;
  fork: boolean;
  aiWorkforceStudio: boolean;
  workforceVisualExecution: boolean;
  workforceBoundary: boolean;
  workforceForkV2: boolean;
  workforceRealModelExecution: boolean;
  workforcePartnerAccess: boolean;
}

const DEFAULT_FLAGS: VeyraiModuleFlags = {
  integrityV2: true,
  recall: false,
  shift: false,
  fork: false,
  aiWorkforceStudio: false,
  workforceVisualExecution: false,
  workforceBoundary: false,
  workforceForkV2: false,
  workforceRealModelExecution: false,
  workforcePartnerAccess: false,
};

/**
 * Resolves isolated module flags without exceeding Cloudflare Workers Free 64-var ceiling.
 * Supports consolidated JSON `VEYRAI_MODULE_FLAGS` plus optional single boolean overrides
 * (`FEATURE_VEYRAI_RECALL`, `FEATURE_VEYRAI_SHIFT`, `FEATURE_VEYRAI_FORK`,
 *  `FEATURE_VEYRAI_WORKFORCE_STUDIO`, `FEATURE_VEYRAI_WORKFORCE_BOUNDARY`, etc.),
 * while keeping DELTA reactivation permanently disabled and LIFT non-existent.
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
      if (typeof parsed.aiWorkforceStudio === "boolean") resolved.aiWorkforceStudio = parsed.aiWorkforceStudio;
      if (typeof parsed.workforceVisualExecution === "boolean") resolved.workforceVisualExecution = parsed.workforceVisualExecution;
      if (typeof parsed.workforceBoundary === "boolean") resolved.workforceBoundary = parsed.workforceBoundary;
      if (typeof parsed.workforceForkV2 === "boolean") resolved.workforceForkV2 = parsed.workforceForkV2;
      if (typeof parsed.workforceRealModelExecution === "boolean") resolved.workforceRealModelExecution = parsed.workforceRealModelExecution;
      if (typeof parsed.workforcePartnerAccess === "boolean") resolved.workforcePartnerAccess = parsed.workforcePartnerAccess;
    } catch {}
  }

  const boolEnv = (key: string, target: keyof VeyraiModuleFlags) => {
    if (env[key] === "true") resolved[target] = true;
    if (env[key] === "false") resolved[target] = false;
  };
  boolEnv("FEATURE_VEYRAI_RECALL", "recall");
  boolEnv("FEATURE_VEYRAI_SHIFT", "shift");
  boolEnv("FEATURE_VEYRAI_FORK", "fork");
  boolEnv("FEATURE_VEYRAI_WORKFORCE_STUDIO", "aiWorkforceStudio");
  boolEnv("FEATURE_VEYRAI_WORKFORCE_EXECUTION", "workforceVisualExecution");
  boolEnv("FEATURE_VEYRAI_WORKFORCE_BOUNDARY", "workforceBoundary");
  boolEnv("FEATURE_VEYRAI_WORKFORCE_FORK_V2", "workforceForkV2");
  boolEnv("FEATURE_VEYRAI_WORKFORCE_REAL_MODEL", "workforceRealModelExecution");
  boolEnv("FEATURE_VEYRAI_WORKFORCE_PARTNER", "workforcePartnerAccess");

  if (orgModuleOverrides) {
    let parsedOrg: Partial<VeyraiModuleFlags> | null = null;
    if (typeof orgModuleOverrides === "string") {
      try {
        parsedOrg = JSON.parse(orgModuleOverrides);
      } catch {}
    } else if (typeof orgModuleOverrides === "object") {
      parsedOrg = orgModuleOverrides;
    }
    if (parsedOrg && !Array.isArray(parsedOrg)) {
      if (typeof parsedOrg.recall === "boolean") resolved.recall = parsedOrg.recall;
      if (typeof parsedOrg.shift === "boolean") resolved.shift = parsedOrg.shift;
      if (typeof parsedOrg.fork === "boolean") resolved.fork = parsedOrg.fork;
      if (typeof parsedOrg.aiWorkforceStudio === "boolean") resolved.aiWorkforceStudio = parsedOrg.aiWorkforceStudio;
      if (typeof parsedOrg.workforceVisualExecution === "boolean") resolved.workforceVisualExecution = parsedOrg.workforceVisualExecution;
      if (typeof parsedOrg.workforceBoundary === "boolean") resolved.workforceBoundary = parsedOrg.workforceBoundary;
      if (typeof parsedOrg.workforceForkV2 === "boolean") resolved.workforceForkV2 = parsedOrg.workforceForkV2;
      if (typeof parsedOrg.workforceRealModelExecution === "boolean") resolved.workforceRealModelExecution = parsedOrg.workforceRealModelExecution;
      if (typeof parsedOrg.workforcePartnerAccess === "boolean") resolved.workforcePartnerAccess = parsedOrg.workforcePartnerAccess;
    }
  }

  return resolved;
}

export type TogglableVeyraiModule =
  | "recall"
  | "shift"
  | "fork"
  | "aiWorkforceStudio"
  | "workforceVisualExecution"
  | "workforceBoundary"
  | "workforceForkV2"
  | "workforceRealModelExecution"
  | "workforcePartnerAccess";

export function assertModuleEnabledOrResponse(
  flags: VeyraiModuleFlags,
  moduleName: TogglableVeyraiModule
): { enabled: true } | { enabled: false; status: number; code: string; error: string } {
  if (flags[moduleName]) {
    return { enabled: true };
  }
  const label = moduleName.replace(/([A-Z])/g, "_$1").toUpperCase();
  return {
    enabled: false,
    status: 403,
    code: `MODULE_${label}_DISABLED`,
    error: `Veyrai ${label} is currently disabled by feature flag or organization module policy.`,
  };
}
