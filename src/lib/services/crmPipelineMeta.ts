export const CORE_COMMERCIAL_STAGES = [
  "NEW_ENQUIRY",
  "QUALIFIED",
  "CONTACTED",
  "RESPONDED",
  "DISCOVERY_SCHEDULED",
  "DEMO_SCHEDULED",
  "DEMO_COMPLETED",
  "PILOT_PROPOSED",
  "PILOT_APPROVED",
  "PILOT_ACTIVE",
  "PILOT_COMPLETED",
  "NEGOTIATION",
  "CUSTOMER_WON",
  "CUSTOMER_LOST",
] as const;

export const LEGACY_COMMERCIAL_STAGES = [
  "DEMO_PREPARED",
  "AGREEMENT_IN_DISCUSSION",
  "PAYING_CUSTOMER",
  "CUSTOMER_CONVERTED",
  "RENEWAL",
  "CLOSED",
] as const;

export const ALL_COMMERCIAL_PIPELINE_STAGES = [
  ...CORE_COMMERCIAL_STAGES,
  ...LEGACY_COMMERCIAL_STAGES,
] as const;

export type CommercialPipelineStage = (typeof ALL_COMMERCIAL_PIPELINE_STAGES)[number];

export const COMMERCIAL_STAGE_LABELS: Record<string, string> = {
  NEW_ENQUIRY: "New Lead",
  QUALIFIED: "Qualified",
  CONTACTED: "Contacted",
  RESPONDED: "Responded",
  DISCOVERY_SCHEDULED: "Discovery Scheduled",
  DEMO_SCHEDULED: "Demo Scheduled",
  DEMO_PREPARED: "Demo Prepared",
  DEMO_COMPLETED: "Demo Completed",
  PILOT_PROPOSED: "Pilot Proposed",
  PILOT_APPROVED: "Pilot Approved",
  PILOT_ACTIVE: "Pilot Active",
  PILOT_COMPLETED: "Pilot Completed",
  NEGOTIATION: "Negotiation",
  AGREEMENT_IN_DISCUSSION: "Agreement Discussion",
  CUSTOMER_WON: "Customer Won",
  PAYING_CUSTOMER: "Paying Customer",
  CUSTOMER_CONVERTED: "Customer Converted",
  RENEWAL: "Renewal",
  CUSTOMER_LOST: "Customer Lost",
  CLOSED: "Closed",
};

export interface LeadMetadata {
  notes: string;
  industry: string | null;
  businessRequirements: string | null;
  assignedOwner: string | null;
  pilotStatus: string | null;
  lastInteractionAt: string | null;
  outcomeReason: string | null;
}

const META_PREFIX = "<!--VEYRA_CRM:";
const META_SUFFIX = "-->\n";

export function parseLeadPrivateMetadata(rawNotes: string | null | undefined): LeadMetadata {
  const raw = String(rawNotes || "");
  if (raw.startsWith(META_PREFIX)) {
    const endIdx = raw.indexOf(META_SUFFIX);
    if (endIdx > META_PREFIX.length) {
      try {
        const jsonPart = raw.slice(META_PREFIX.length, endIdx);
        const parsed = JSON.parse(jsonPart) as Record<string, unknown>;
        return {
          notes: raw.slice(endIdx + META_SUFFIX.length).trim(),
          industry: typeof parsed.industry === "string" && parsed.industry.trim() ? parsed.industry.trim() : null,
          businessRequirements:
            typeof parsed.businessRequirements === "string" && parsed.businessRequirements.trim()
              ? parsed.businessRequirements.trim()
              : null,
          assignedOwner:
            typeof parsed.assignedOwner === "string" && parsed.assignedOwner.trim()
              ? parsed.assignedOwner.trim()
              : null,
          pilotStatus:
            typeof parsed.pilotStatus === "string" && parsed.pilotStatus.trim() ? parsed.pilotStatus.trim() : null,
          lastInteractionAt:
            typeof parsed.lastInteractionAt === "string" && parsed.lastInteractionAt.trim()
              ? parsed.lastInteractionAt.trim()
              : null,
          outcomeReason:
            typeof parsed.outcomeReason === "string" && parsed.outcomeReason.trim()
              ? parsed.outcomeReason.trim()
              : null,
        };
      } catch {
        // Fallback to raw notes if malformed
      }
    }
  }
  return {
    notes: raw.trim(),
    industry: null,
    businessRequirements: null,
    assignedOwner: null,
    pilotStatus: null,
    lastInteractionAt: null,
    outcomeReason: null,
  };
}

export function serializeLeadPrivateMetadata(input: {
  notes?: string | null;
  industry?: string | null;
  businessRequirements?: string | null;
  assignedOwner?: string | null;
  pilotStatus?: string | null;
  lastInteractionAt?: string | null;
  outcomeReason?: string | null;
}): string | null {
  const cleanNotes = String(input.notes || "").trim();
  const meta: Record<string, string> = {};
  if (input.industry?.trim()) meta.industry = input.industry.trim().slice(0, 80);
  if (input.businessRequirements?.trim()) meta.businessRequirements = input.businessRequirements.trim().slice(0, 500);
  if (input.assignedOwner?.trim()) meta.assignedOwner = input.assignedOwner.trim().slice(0, 80);
  if (input.pilotStatus?.trim()) meta.pilotStatus = input.pilotStatus.trim().slice(0, 60);
  if (input.lastInteractionAt?.trim()) meta.lastInteractionAt = input.lastInteractionAt.trim().slice(0, 40);
  if (input.outcomeReason?.trim()) meta.outcomeReason = input.outcomeReason.trim().slice(0, 200);

  if (Object.keys(meta).length === 0) {
    return cleanNotes ? cleanNotes.slice(0, 2000) : null;
  }
  const encoded = `${META_PREFIX}${JSON.stringify(meta)}${META_SUFFIX}`;
  const remainingBudget = Math.max(0, 2000 - encoded.length);
  return `${encoded}${cleanNotes.slice(0, remainingBudget)}`.trim();
}

const TERMINAL_STAGES = new Set(["CUSTOMER_WON", "CUSTOMER_LOST", "CUSTOMER_CONVERTED", "PAYING_CUSTOMER", "CLOSED"]);

export function computePipelineSummary(leads: Array<Record<string, any>>, nowMs = Date.now()) {
  const stageCounts: Record<string, number> = {};
  for (const s of CORE_COMMERCIAL_STAGES) stageCounts[s] = 0;

  let overdueFollowUps = 0;
  let activePilots = 0;
  let scheduledDemos = 0;
  let needsAttention = 0;

  const enrichedLeads = leads.map((l) => {
    const stage = String(l.stage || "NEW_ENQUIRY");
    stageCounts[stage] = (stageCounts[stage] || 0) + 1;
    const meta = parseLeadPrivateMetadata(l.privateNotes);
    const followUpMs = l.followUpDate ? new Date(l.followUpDate).getTime() : NaN;
    const isTerminal = TERMINAL_STAGES.has(stage);
    const isOverdue = !isTerminal && Number.isFinite(followUpMs) && followUpMs < nowMs;
    if (isOverdue) overdueFollowUps += 1;
    if (stage === "PILOT_APPROVED" || stage === "PILOT_ACTIVE") activePilots += 1;
    if (stage === "DEMO_SCHEDULED" || stage === "DEMO_PREPARED") scheduledDemos += 1;

    const updatedMs = l.updatedAt ? new Date(l.updatedAt).getTime() : l.createdAt ? new Date(l.createdAt).getTime() : nowMs;
    const staleOpenLead = !isTerminal && (stage === "NEW_ENQUIRY" || stage === "QUALIFIED") && nowMs - updatedMs > 48 * 3600 * 1000;
    if (isOverdue || staleOpenLead) needsAttention += 1;

    return {
      ...l,
      displayNotes: meta.notes,
      industry: meta.industry,
      businessRequirements: meta.businessRequirements,
      assignedOwner: meta.assignedOwner,
      pilotStatus: meta.pilotStatus,
      lastInteractionAt: meta.lastInteractionAt,
      outcomeReason: meta.outcomeReason,
      isOverdue,
      needsAttention: isOverdue || staleOpenLead,
    };
  });

  return {
    leads: enrichedLeads,
    stageCounts,
    stages: CORE_COMMERCIAL_STAGES,
    summaryViews: {
      totalLeads: leads.length,
      overdueFollowUps,
      activePilots,
      scheduledDemos,
      needsAttention,
    },
  };
}
