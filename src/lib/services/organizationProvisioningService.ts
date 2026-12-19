import crypto from "crypto";
import type { UserSession } from "../../types/index.ts";
import { db } from "../db.ts";
import { AuthorizationError } from "../auth/authorization.ts";
import {
  DEFAULT_ORG_FEATURES,
  type BillingProviderType,
  type OrgFeatureKey,
  type OrgRole,
  type OrganizationBrandInput,
  type OrganizationStatus,
  type OrganizationType,
  getCurrentMonthKey,
  getPermissionsForOrgRole,
  getPlanAllowedFeaturePool,
  getTenantSlug,
  hasOrgFeature,
  hasOrgPermission,
  isFounderActor,
  normalizeOrgRole,
  normalizeOrganizationType,
  parseEnabledFeatures,
  sanitizeOrganizationBrandInput,
} from "./tenantAccessService.ts";

export interface TenantOrganizationRecord {
  id: string;
  name: string;
  slug: string;
  plan: string;
  organizationType: OrganizationType;
  status: OrganizationStatus;
  displayName: string | null;
  logoUrl: string | null;
  primaryColor: string | null;
  secondaryColor: string | null;
  aiInterviewerName: string | null;
  welcomeMessage?: string | null;
  customDomain?: string | null;
  setupSkippedStepsJson?: string;
  enabledFeaturesJson: string;
  monthlyInterviewLimit: number;
  approvedByUserId: string | null;
  approvedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface TenantMemberRecord {
  id: string;
  orgId: string;
  userId: string;
  orgRole: OrgRole;
  status: "ACTIVE" | "SUSPENDED";
  invitedByUserId: string | null;
  joinedAt: Date;
  userEmail: string;
  userName: string;
}

export interface TenantInvitationRecord {
  id: string;
  orgId: string;
  email: string;
  orgRole: OrgRole;
  tokenHash: string;
  invitedByUserId: string;
  expiresAt: Date;
  acceptedAt: Date | null;
  revokedAt: Date | null;
  acceptedByUserId: string | null;
  cohortGroup?: string | null;
  resentCount?: number;
  lastSentAt?: Date | null;
  createdAt: Date;
}

export interface TenantRequestRecord {
  id: string;
  idempotencyKey: string;
  applicantUserId: string | null;
  requesterName: string;
  requesterEmail: string;
  organizationName: string;
  organizationType: OrganizationType;
  teamSize: string | null;
  message: string | null;
  requestedSlug: string | null;
  requestedBrandJson: string;
  requestedFeaturesJson: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  reviewedByUserId: string | null;
  reviewedAt: Date | null;
  reviewNote: string | null;
  provisionedOrgId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface TenantUsageRecord {
  id: string;
  orgId: string;
  monthKey: string;
  interviewsCreated: number;
  interviewsCompleted: number;
  activeMembersCount: number;
  voiceSeconds: number;
}

export interface TenantBillingAgreementRecord {
  id: string;
  orgId: string;
  provider: BillingProviderType;
  billingMode: "MANUAL_INVOICE" | "INR_PREPAID" | "GLOBAL_CARD_PLACEHOLDER";
  currency: string;
  contractAmountMinor: number;
  status: "DRAFT" | "ACTIVE" | "PAUSED" | "EXPIRED";
  externalCustomerId: string | null;
  notes: string | null;
  startsAt: Date | null;
  endsAt: Date | null;
}

export interface TenantInterviewSummary {
  id: string;
  userId: string;
  orgId: string | null;
  title: string;
  role: string;
  status: string;
  overallScore: number | null;
  blueprint?: string | null;
  createdAt: Date;
  candidateName?: string | null;
  candidateEmail?: string | null;
}

export interface TenantAuditInput {
  userId: string;
  orgId?: string | null;
  eventType: string;
  details: Record<string, unknown>;
}

export interface TenantStore {
  getUserById(userId: string): Promise<{
    id: string;
    email: string;
    name: string;
    role: string;
    orgId: string | null;
    trustState?: string;
  } | null>;
  getUserByEmail(email: string): Promise<{
    id: string;
    email: string;
    name: string;
    role: string;
    orgId: string | null;
    trustState?: string;
  } | null>;
  updateUserActiveOrg(userId: string, orgId: string | null): Promise<void>;
  listMembershipsForUser(userId: string): Promise<TenantMemberRecord[]>;
  getMembership(orgId: string, userId: string): Promise<TenantMemberRecord | null>;
  getOrganizationById(orgId: string): Promise<TenantOrganizationRecord | null>;
  getOrganizationBySlug(slug: string): Promise<TenantOrganizationRecord | null>;
  listOrganizationMembers(orgId: string): Promise<TenantMemberRecord[]>;
  upsertOrganizationMember(input: {
    orgId: string;
    userId: string;
    orgRole: OrgRole;
    status: "ACTIVE" | "SUSPENDED";
    invitedByUserId?: string | null;
  }): Promise<TenantMemberRecord>;
  listOrganizationInvitations(orgId: string): Promise<TenantInvitationRecord[]>;
  createInvitation(input: {
    orgId: string;
    email: string;
    orgRole: OrgRole;
    tokenHash: string;
    invitedByUserId: string;
    expiresAt: Date;
  }): Promise<TenantInvitationRecord>;
  findInvitationByTokenHash(tokenHash: string): Promise<TenantInvitationRecord | null>;
  findInvitationById(invitationId: string): Promise<TenantInvitationRecord | null>;
  markInvitationAccepted(invitationId: string, userId: string): Promise<TenantInvitationRecord | null>;
  consumeMonthlyInterviewSlotAtomic(
    orgId: string,
    monthKey: string,
    limit: number
  ): Promise<{ allowed: boolean; usage: TenantUsageRecord }>;
  markInvitationRevoked(invitationId: string): Promise<TenantInvitationRecord>;
  createOrganizationRequest(input: {
    idempotencyKey: string;
    applicantUserId: string | null;
    requesterName: string;
    requesterEmail: string;
    organizationName: string;
    organizationType: OrganizationType;
    teamSize: string | null;
    message: string | null;
    requestedSlug: string | null;
    requestedBrandJson: string;
    requestedFeaturesJson: string;
  }): Promise<TenantRequestRecord>;
  findOrganizationRequestByIdempotencyKey(key: string): Promise<TenantRequestRecord | null>;
  findOrganizationRequestById(requestId: string): Promise<TenantRequestRecord | null>;
  listOrganizationRequests(status?: string): Promise<TenantRequestRecord[]>;
  approveOrganizationRequestAtomic(input: {
    requestId: string;
    reviewerUserId: string;
    note?: string | null;
    plan?: string;
    monthlyInterviewLimit?: number;
    enabledFeatures?: OrgFeatureKey[];
  }): Promise<{
    request: TenantRequestRecord;
    organization: TenantOrganizationRecord;
    idempotentReplay: boolean;
  }>;
  rejectOrganizationRequest(input: {
    requestId: string;
    reviewerUserId: string;
    note?: string | null;
  }): Promise<TenantRequestRecord>;
  updateOrganizationBranding(
    orgId: string,
    brand: {
      displayName: string | null;
      logoUrl: string | null;
      primaryColor: string | null;
      secondaryColor: string | null;
      aiInterviewerName: string | null;
      welcomeMessage: string | null;
    }
  ): Promise<TenantOrganizationRecord>;
  updateOrganizationFeatures(
    orgId: string,
    input: {
      enabledFeaturesJson: string;
      monthlyInterviewLimit?: number;
      plan?: string;
      status?: OrganizationStatus;
    }
  ): Promise<TenantOrganizationRecord>;
  getMonthlyUsage(orgId: string, monthKey: string): Promise<TenantUsageRecord>;
  incrementMonthlyUsage(
    orgId: string,
    monthKey: string,
    delta: Partial<{
      interviewsCreated: number;
      interviewsCompleted: number;
      voiceSeconds: number;
    }>
  ): Promise<TenantUsageRecord>;
  listBillingAgreements(orgId: string): Promise<TenantBillingAgreementRecord[]>;
  listOrgInterviews(
    orgId: string,
    onlyUserId?: string | null,
    assignedTrainerId?: string | null
  ): Promise<TenantInterviewSummary[]>;
  getInterviewById(interviewId: string): Promise<TenantInterviewSummary | null>;
  writeAuditEvent(input: TenantAuditInput): Promise<void>;
}

export class TenantConflictError extends Error {
  statusCode = 409;
  constructor(message: string) {
    super(message);
    this.name = "TenantConflictError";
  }
}

export class TenantValidationError extends Error {
  statusCode = 400;
  constructor(message: string) {
    super(message);
    this.name = "TenantValidationError";
  }
}

export class TenantNotFoundError extends Error {
  statusCode = 404;
  constructor(message: string) {
    super(message);
    this.name = "TenantNotFoundError";
  }
}

export function isSchemaNotMigratedError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || "");
  return (
    msg.includes("does not exist") ||
    msg.includes("42P01") ||
    msg.includes("42703") ||
    msg.includes("Invalid `prisma.")
  );
}

export function hashInviteToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export function generateRawInviteToken(): string {
  return crypto.randomBytes(24).toString("hex");
}

function createId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(10).toString("hex")}`;
}

export function buildPrismaTenantStore(): TenantStore {
  return {
    async getUserById(userId) {
      const user = await db.user.findUnique({
        where: { id: userId },
        select: { id: true, email: true, name: true, role: true, orgId: true, trustState: true },
      });
      return user;
    },

    async getUserByEmail(email) {
      const user = await db.user.findUnique({
        where: { email: email.toLowerCase().trim() },
        select: { id: true, email: true, name: true, role: true, orgId: true, trustState: true },
      });
      return user;
    },

    async updateUserActiveOrg(userId, orgId) {
      await db.user.update({
        where: { id: userId },
        data: { orgId },
      });
    },

    async listMembershipsForUser(userId) {
      let orgMemberTableAvailable = true;
      try {
        const rows = await db.organizationMember.findMany({
          where: { userId },
          include: {
            user: { select: { email: true, name: true, trustState: true } },
          },
          orderBy: { joinedAt: "asc" },
        });
        if (rows.length > 0) {
          return rows.map((r) => ({
            id: r.id,
            orgId: r.orgId,
            userId: r.userId,
            orgRole: normalizeOrgRole(r.orgRole),
            status:
              r.status === "SUSPENDED" || r.user.trustState === "SUSPENDED"
                ? "SUSPENDED"
                : "ACTIVE",
            invitedByUserId: r.invitedByUserId,
            joinedAt: r.joinedAt,
            userEmail: r.user.email,
            userName: r.user.name,
          }));
        }
      } catch (err) {
        if (!isSchemaNotMigratedError(err)) throw err;
        orgMemberTableAvailable = false;
      }

      // Check User.orgId fallback ONLY if organisation is unmigrated (0 OrganizationMember rows).
      const user = await db.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          orgId: true,
          trustState: true,
          createdAt: true,
        },
      });
      if (!user?.orgId || user.trustState === "SUSPENDED") return [];

      if (orgMemberTableAvailable) {
        const migratedCount = await db.organizationMember.count({
          where: { orgId: user.orgId },
        });
        if (migratedCount > 0) {
          // Organisation uses OrganizationMember authority; revoked/removed users fail closed.
          return [];
        }
      }

      return [
        {
          id: `legacy_${user.id}_${user.orgId}`,
          orgId: user.orgId,
          userId: user.id,
          orgRole: normalizeOrgRole(user.role),
          status: "ACTIVE",
          invitedByUserId: null,
          joinedAt: user.createdAt,
          userEmail: user.email,
          userName: user.name,
        },
      ];
    },

    async getMembership(orgId, userId) {
      let orgMemberTableAvailable = true;
      try {
        const row = await db.organizationMember.findUnique({
          where: { orgId_userId: { orgId, userId } },
          include: { user: { select: { email: true, name: true, trustState: true } } },
        });
        if (row) {
          return {
            id: row.id,
            orgId: row.orgId,
            userId: row.userId,
            orgRole: normalizeOrgRole(row.orgRole),
            status:
              row.status === "SUSPENDED" || row.user.trustState === "SUSPENDED"
                ? "SUSPENDED"
                : "ACTIVE",
            invitedByUserId: row.invitedByUserId,
            joinedAt: row.joinedAt,
            userEmail: row.user.email,
            userName: row.user.name,
          };
        }
      } catch (err) {
        if (!isSchemaNotMigratedError(err)) throw err;
        orgMemberTableAvailable = false;
      }

      if (orgMemberTableAvailable) {
        const migratedCount = await db.organizationMember.count({ where: { orgId } });
        if (migratedCount > 0) {
          return null;
        }
      }

      const user = await db.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          orgId: true,
          trustState: true,
          createdAt: true,
        },
      });
      if (!user || user.orgId !== orgId || user.trustState === "SUSPENDED") return null;
      return {
        id: `legacy_${user.id}_${orgId}`,
        orgId,
        userId: user.id,
        orgRole: normalizeOrgRole(user.role),
        status: "ACTIVE",
        invitedByUserId: null,
        joinedAt: user.createdAt,
        userEmail: user.email,
        userName: user.name,
      };
    },

    async getOrganizationById(orgId) {
      try {
        const org = await db.organization.findUnique({ where: { id: orgId } });
        if (!org) return null;
        return {
          id: org.id,
          name: org.name,
          slug: org.slug,
          plan: org.plan,
          organizationType: normalizeOrganizationType(org.organizationType),
          status: (org.status as OrganizationStatus) || "ACTIVE",
          displayName: org.displayName ?? null,
          logoUrl: org.logoUrl ?? null,
          primaryColor: org.primaryColor ?? null,
          secondaryColor: org.secondaryColor ?? null,
          aiInterviewerName: org.aiInterviewerName ?? null,
          welcomeMessage: org.welcomeMessage ?? null,
          customDomain: org.customDomain ?? null,
          setupSkippedStepsJson: org.setupSkippedStepsJson ?? "[]",
          enabledFeaturesJson: org.enabledFeaturesJson || JSON.stringify(DEFAULT_ORG_FEATURES),
          monthlyInterviewLimit: org.monthlyInterviewLimit ?? 50,
          approvedByUserId: org.approvedByUserId ?? null,
          approvedAt: org.approvedAt ?? null,
          createdAt: org.createdAt,
          updatedAt: org.updatedAt,
        };
      } catch (err) {
        if (!isSchemaNotMigratedError(err)) throw err;
        const legacyOrg = await db.organization.findUnique({
          where: { id: orgId },
          select: { id: true, name: true, slug: true, plan: true, createdAt: true, updatedAt: true },
        });
        if (!legacyOrg) return null;
        return {
          ...legacyOrg,
          organizationType: "BUSINESS_COMPANY",
          status: "ACTIVE",
          displayName: legacyOrg.name,
          logoUrl: null,
          primaryColor: null,
          secondaryColor: null,
          aiInterviewerName: null,
          welcomeMessage: null,
          customDomain: null,
          enabledFeaturesJson: JSON.stringify(DEFAULT_ORG_FEATURES),
          monthlyInterviewLimit: 50,
          approvedByUserId: null,
          approvedAt: null,
        };
      }
    },

    async getOrganizationBySlug(slug) {
      const org = await db.organization.findUnique({
        where: { slug },
        select: { id: true },
      });
      if (!org) return null;
      return this.getOrganizationById(org.id);
    },

    async listOrganizationMembers(orgId) {
      try {
        const rows = await db.organizationMember.findMany({
          where: { orgId },
          include: { user: { select: { email: true, name: true } } },
          orderBy: { joinedAt: "asc" },
        });
        return rows.map((r) => ({
          id: r.id,
          orgId: r.orgId,
          userId: r.userId,
          orgRole: normalizeOrgRole(r.orgRole),
          status: r.status === "SUSPENDED" ? "SUSPENDED" : "ACTIVE",
          invitedByUserId: r.invitedByUserId,
          joinedAt: r.joinedAt,
          userEmail: r.user.email,
          userName: r.user.name,
        }));
      } catch (err) {
        if (!isSchemaNotMigratedError(err)) throw err;
        const users = await db.user.findMany({
          where: { orgId },
          select: { id: true, email: true, name: true, role: true, createdAt: true },
        });
        return users.map((u) => ({
          id: `legacy_${u.id}_${orgId}`,
          orgId,
          userId: u.id,
          orgRole: normalizeOrgRole(u.role),
          status: "ACTIVE",
          invitedByUserId: null,
          joinedAt: u.createdAt,
          userEmail: u.email,
          userName: u.name,
        }));
      }
    },

    async upsertOrganizationMember(input) {
      const row = await db.organizationMember.upsert({
        where: { orgId_userId: { orgId: input.orgId, userId: input.userId } },
        create: {
          orgId: input.orgId,
          userId: input.userId,
          orgRole: input.orgRole,
          status: input.status,
          invitedByUserId: input.invitedByUserId ?? null,
        },
        update: {
          orgRole: input.orgRole,
          status: input.status,
        },
        include: { user: { select: { email: true, name: true } } },
      });
      return {
        id: row.id,
        orgId: row.orgId,
        userId: row.userId,
        orgRole: normalizeOrgRole(row.orgRole),
        status: row.status === "SUSPENDED" ? "SUSPENDED" : "ACTIVE",
        invitedByUserId: row.invitedByUserId,
        joinedAt: row.joinedAt,
        userEmail: row.user.email,
        userName: row.user.name,
      };
    },

    async listOrganizationInvitations(orgId) {
      try {
        const rows = await db.organizationInvitation.findMany({
          where: { orgId },
          orderBy: { createdAt: "desc" },
          take: 100,
        });
        return rows.map((r) => ({
          ...r,
          orgRole: normalizeOrgRole(r.orgRole),
        }));
      } catch (err) {
        if (isSchemaNotMigratedError(err)) return [];
        throw err;
      }
    },

    async createInvitation(input) {
      const row = await db.organizationInvitation.create({
        data: {
          orgId: input.orgId,
          email: input.email.toLowerCase().trim(),
          orgRole: input.orgRole,
          tokenHash: input.tokenHash,
          invitedByUserId: input.invitedByUserId,
          expiresAt: input.expiresAt,
        },
      });
      return {
        ...row,
        orgRole: normalizeOrgRole(row.orgRole),
      };
    },

    async findInvitationByTokenHash(tokenHash) {
      const row = await db.organizationInvitation.findUnique({ where: { tokenHash } });
      if (!row) return null;
      return { ...row, orgRole: normalizeOrgRole(row.orgRole) };
    },

    async findInvitationById(invitationId) {
      const row = await db.organizationInvitation.findUnique({ where: { id: invitationId } });
      if (!row) return null;
      return { ...row, orgRole: normalizeOrgRole(row.orgRole) };
    },

    async markInvitationAccepted(invitationId, userId) {
      const claim = await db.organizationInvitation.updateMany({
        where: {
          id: invitationId,
          acceptedAt: null,
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
        data: { acceptedAt: new Date(), acceptedByUserId: userId },
      });
      if (claim.count === 0) return null;
      const row = await db.organizationInvitation.findUnique({ where: { id: invitationId } });
      if (!row) return null;
      return { ...row, orgRole: normalizeOrgRole(row.orgRole) };
    },

    async consumeMonthlyInterviewSlotAtomic(orgId, monthKey, limit) {
      await db.organizationUsageMonthly.upsert({
        where: { orgId_monthKey: { orgId, monthKey } },
        create: { orgId, monthKey, interviewsCreated: 0, interviewsCompleted: 0, voiceSeconds: 0 },
        update: {},
      });
      const updatedCount = await db.$executeRaw`
        UPDATE "OrganizationUsageMonthly"
        SET "interviewsCreated" = "interviewsCreated" + 1,
            "updatedAt" = NOW()
        WHERE "orgId" = ${orgId}
          AND "monthKey" = ${monthKey}
          AND "interviewsCreated" < ${limit}
      `;
      const row = await db.organizationUsageMonthly.findUniqueOrThrow({
        where: { orgId_monthKey: { orgId, monthKey } },
      });
      return { allowed: Number(updatedCount) === 1, usage: row };
    },

    async markInvitationRevoked(invitationId) {
      const row = await db.organizationInvitation.update({
        where: { id: invitationId },
        data: { revokedAt: new Date() },
      });
      return { ...row, orgRole: normalizeOrgRole(row.orgRole) };
    },

    async createOrganizationRequest(input) {
      const row = await db.organizationRequest.create({
        data: {
          idempotencyKey: input.idempotencyKey,
          applicantUserId: input.applicantUserId,
          requesterName: input.requesterName,
          requesterEmail: input.requesterEmail.toLowerCase().trim(),
          organizationName: input.organizationName,
          organizationType: input.organizationType,
          teamSize: input.teamSize,
          message: input.message,
          requestedSlug: input.requestedSlug,
          requestedBrandJson: input.requestedBrandJson,
          requestedFeaturesJson: input.requestedFeaturesJson,
          status: "PENDING",
        },
      });
      return {
        ...row,
        organizationType: normalizeOrganizationType(row.organizationType),
        status: row.status as TenantRequestRecord["status"],
      };
    },

    async findOrganizationRequestByIdempotencyKey(key) {
      const row = await db.organizationRequest.findUnique({ where: { idempotencyKey: key } });
      if (!row) return null;
      return {
        ...row,
        organizationType: normalizeOrganizationType(row.organizationType),
        status: row.status as TenantRequestRecord["status"],
      };
    },

    async findOrganizationRequestById(requestId) {
      const row = await db.organizationRequest.findUnique({ where: { id: requestId } });
      if (!row) return null;
      return {
        ...row,
        organizationType: normalizeOrganizationType(row.organizationType),
        status: row.status as TenantRequestRecord["status"],
      };
    },

    async listOrganizationRequests(status) {
      try {
        const rows = await db.organizationRequest.findMany({
          where: status ? { status } : undefined,
          orderBy: { createdAt: "desc" },
          take: 100,
        });
        return rows.map((row) => ({
          ...row,
          organizationType: normalizeOrganizationType(row.organizationType),
          status: row.status as TenantRequestRecord["status"],
        }));
      } catch (err) {
        if (isSchemaNotMigratedError(err)) return [];
        throw err;
      }
    },

    async approveOrganizationRequestAtomic(input) {
      return db.$transaction(
        async (tx) => {
          const existingReq = await tx.organizationRequest.findUnique({
            where: { id: input.requestId },
          });
          if (!existingReq) {
            throw new TenantNotFoundError("Organisation onboarding request not found.");
          }
          if (existingReq.status === "REJECTED") {
            throw new TenantConflictError("Cannot approve a rejected request.");
          }

          if (existingReq.status === "APPROVED" && existingReq.provisionedOrgId) {
            const existingOrg = await tx.organization.findUniqueOrThrow({
              where: { id: existingReq.provisionedOrgId },
            });
            return {
              request: {
                ...existingReq,
                organizationType: normalizeOrganizationType(existingReq.organizationType),
                status: "APPROVED" as const,
              },
              organization: {
                ...existingOrg,
                organizationType: normalizeOrganizationType(existingOrg.organizationType),
                status: (existingOrg.status as OrganizationStatus) || "ACTIVE",
                displayName: existingOrg.displayName ?? existingOrg.name,
                logoUrl: existingOrg.logoUrl ?? null,
                primaryColor: existingOrg.primaryColor ?? null,
                secondaryColor: existingOrg.secondaryColor ?? null,
                aiInterviewerName: existingOrg.aiInterviewerName ?? null,
                welcomeMessage: existingOrg.welcomeMessage ?? null,
                customDomain: existingOrg.customDomain ?? null,
                enabledFeaturesJson:
                  existingOrg.enabledFeaturesJson || JSON.stringify(DEFAULT_ORG_FEATURES),
                monthlyInterviewLimit: existingOrg.monthlyInterviewLimit ?? 50,
                approvedByUserId: existingOrg.approvedByUserId ?? null,
                approvedAt: existingOrg.approvedAt ?? null,
              },
              idempotentReplay: true,
            };
          }

          const claim = await tx.organizationRequest.updateMany({
            where: {
              id: input.requestId,
              status: "PENDING",
              provisionedOrgId: null,
            },
            data: {
              status: "APPROVED",
              reviewedByUserId: input.reviewerUserId,
              reviewedAt: new Date(),
              reviewNote: input.note ?? null,
            },
          });
          if (claim.count === 0) {
            const latestReq = await tx.organizationRequest.findUniqueOrThrow({
              where: { id: input.requestId },
            });
            if (!latestReq.provisionedOrgId) {
              throw new TenantConflictError("Concurrent approval already in progress.");
            }
            const latestOrg = await tx.organization.findUniqueOrThrow({
              where: { id: latestReq.provisionedOrgId },
            });
            return {
              request: {
                ...latestReq,
                organizationType: normalizeOrganizationType(latestReq.organizationType),
                status: "APPROVED" as const,
              },
              organization: {
                ...latestOrg,
                organizationType: normalizeOrganizationType(latestOrg.organizationType),
                status: (latestOrg.status as OrganizationStatus) || "ACTIVE",
                displayName: latestOrg.displayName ?? latestOrg.name,
                logoUrl: latestOrg.logoUrl ?? null,
                primaryColor: latestOrg.primaryColor ?? null,
                secondaryColor: latestOrg.secondaryColor ?? null,
                aiInterviewerName: latestOrg.aiInterviewerName ?? null,
                welcomeMessage: latestOrg.welcomeMessage ?? null,
                customDomain: latestOrg.customDomain ?? null,
                enabledFeaturesJson:
                  latestOrg.enabledFeaturesJson || JSON.stringify(DEFAULT_ORG_FEATURES),
                monthlyInterviewLimit: latestOrg.monthlyInterviewLimit ?? 50,
                approvedByUserId: latestOrg.approvedByUserId ?? null,
                approvedAt: latestOrg.approvedAt ?? null,
              },
              idempotentReplay: true,
            };
          }

        const baseSlug =
          existingReq.requestedSlug ||
          getTenantSlug(existingReq.organizationName) ||
          `org-${existingReq.id.slice(0, 6)}`;

        let candidateSlug = baseSlug;
        const slugCollision = await tx.organization.findUnique({
          where: { slug: candidateSlug },
          select: { id: true },
        });
        if (slugCollision) {
          candidateSlug = `${baseSlug}-${crypto.randomBytes(2).toString("hex")}`;
        }

        const features = input.enabledFeatures?.length
          ? input.enabledFeatures
          : parseEnabledFeatures(existingReq.requestedFeaturesJson);

        let parsedBrand: OrganizationBrandInput = {};
        try {
          parsedBrand = JSON.parse(existingReq.requestedBrandJson || "{}");
        } catch {
          parsedBrand = {};
        }
        const safeBrand = sanitizeOrganizationBrandInput(parsedBrand);

        const createdOrg = await tx.organization.create({
          data: {
            name: existingReq.organizationName,
            slug: candidateSlug,
            plan: input.plan || "PRO",
            organizationType: existingReq.organizationType,
            status: "ACTIVE",
            displayName:
              (safeBrand.ok ? safeBrand.brand.displayName : null) || existingReq.organizationName,
            logoUrl: safeBrand.ok ? safeBrand.brand.logoUrl : null,
            primaryColor: safeBrand.ok ? safeBrand.brand.primaryColor : null,
            secondaryColor: safeBrand.ok ? safeBrand.brand.secondaryColor : null,
            aiInterviewerName: safeBrand.ok ? safeBrand.brand.aiInterviewerName : null,
            welcomeMessage: safeBrand.ok ? safeBrand.brand.welcomeMessage : null,
            enabledFeaturesJson: JSON.stringify(features),
            monthlyInterviewLimit: input.monthlyInterviewLimit ?? 150,
            approvedByUserId: input.reviewerUserId,
            approvedAt: new Date(),
          },
        });

        let ownerUser = existingReq.applicantUserId
          ? await tx.user.findUnique({ where: { id: existingReq.applicantUserId } })
          : null;
        if (!ownerUser) {
          ownerUser = await tx.user.findUnique({
            where: { email: existingReq.requesterEmail.toLowerCase().trim() },
          });
        }
        if (ownerUser) {
          await tx.organizationMember.upsert({
            where: { orgId_userId: { orgId: createdOrg.id, userId: ownerUser.id } },
            create: {
              orgId: createdOrg.id,
              userId: ownerUser.id,
              orgRole: "ORG_OWNER",
              status: "ACTIVE",
              invitedByUserId: input.reviewerUserId,
            },
            update: { orgRole: "ORG_OWNER", status: "ACTIVE" },
          });
          if (!ownerUser.orgId) {
            await tx.user.update({
              where: { id: ownerUser.id },
              data: { orgId: createdOrg.id },
            });
          }
        }

        await tx.billingAgreement.create({
          data: {
            orgId: createdOrg.id,
            provider: "MANUAL_AGREEMENT",
            billingMode: "MANUAL_INVOICE",
            currency: "INR",
            contractAmountMinor: 0,
            status: "ACTIVE",
            notes: "Provisioned via Founder approval queue",
            startsAt: new Date(),
          },
        });

        const updatedReq = await tx.organizationRequest.update({
          where: { id: existingReq.id },
          data: {
            status: "APPROVED",
            reviewedByUserId: input.reviewerUserId,
            reviewedAt: new Date(),
            reviewNote: input.note ?? null,
            provisionedOrgId: createdOrg.id,
          },
        });

        return {
          request: {
            ...updatedReq,
            organizationType: normalizeOrganizationType(updatedReq.organizationType),
            status: "APPROVED" as const,
          },
          organization: {
            ...createdOrg,
            organizationType: normalizeOrganizationType(createdOrg.organizationType),
            status: (createdOrg.status as OrganizationStatus) || "ACTIVE",
            displayName: createdOrg.displayName ?? createdOrg.name,
            logoUrl: createdOrg.logoUrl ?? null,
            primaryColor: createdOrg.primaryColor ?? null,
            secondaryColor: createdOrg.secondaryColor ?? null,
            aiInterviewerName: createdOrg.aiInterviewerName ?? null,
            welcomeMessage: createdOrg.welcomeMessage ?? null,
            customDomain: createdOrg.customDomain ?? null,
            enabledFeaturesJson: createdOrg.enabledFeaturesJson,
            monthlyInterviewLimit: createdOrg.monthlyInterviewLimit,
            approvedByUserId: createdOrg.approvedByUserId ?? null,
            approvedAt: createdOrg.approvedAt ?? null,
          },
          idempotentReplay: false,
        };
      }, { maxWait: 10000, timeout: 25000 });
    },

    async rejectOrganizationRequest(input) {
      const existing = await db.organizationRequest.findUnique({ where: { id: input.requestId } });
      if (!existing) throw new TenantNotFoundError("Organisation onboarding request not found.");
      if (existing.status === "APPROVED") {
        throw new TenantConflictError("Approved requests cannot be rejected.");
      }
      const updated = await db.organizationRequest.update({
        where: { id: input.requestId },
        data: {
          status: "REJECTED",
          reviewedByUserId: input.reviewerUserId,
          reviewedAt: new Date(),
          reviewNote: input.note ?? null,
        },
      });
      return {
        ...updated,
        organizationType: normalizeOrganizationType(updated.organizationType),
        status: updated.status as TenantRequestRecord["status"],
      };
    },

    async updateOrganizationBranding(orgId, brand) {
      const updated = await db.organization.update({
        where: { id: orgId },
        data: {
          displayName: brand.displayName,
          logoUrl: brand.logoUrl,
          primaryColor: brand.primaryColor,
          secondaryColor: brand.secondaryColor,
          aiInterviewerName: brand.aiInterviewerName,
          welcomeMessage: brand.welcomeMessage,
        },
      });
      return {
        ...updated,
        organizationType: normalizeOrganizationType(updated.organizationType),
        status: (updated.status as OrganizationStatus) || "ACTIVE",
        displayName: updated.displayName ?? updated.name,
        logoUrl: updated.logoUrl ?? null,
        primaryColor: updated.primaryColor ?? null,
        secondaryColor: updated.secondaryColor ?? null,
        aiInterviewerName: updated.aiInterviewerName ?? null,
        welcomeMessage: updated.welcomeMessage ?? null,
        customDomain: updated.customDomain ?? null,
        enabledFeaturesJson: updated.enabledFeaturesJson,
        monthlyInterviewLimit: updated.monthlyInterviewLimit,
        approvedByUserId: updated.approvedByUserId ?? null,
        approvedAt: updated.approvedAt ?? null,
      };
    },

    async updateOrganizationFeatures(orgId, input) {
      const updated = await db.organization.update({
        where: { id: orgId },
        data: {
          enabledFeaturesJson: input.enabledFeaturesJson,
          ...(typeof input.monthlyInterviewLimit === "number"
            ? { monthlyInterviewLimit: input.monthlyInterviewLimit }
            : {}),
          ...(input.plan ? { plan: input.plan } : {}),
          ...(input.status ? { status: input.status } : {}),
        },
      });
      return {
        ...updated,
        organizationType: normalizeOrganizationType(updated.organizationType),
        status: (updated.status as OrganizationStatus) || "ACTIVE",
        displayName: updated.displayName ?? updated.name,
        logoUrl: updated.logoUrl ?? null,
        primaryColor: updated.primaryColor ?? null,
        secondaryColor: updated.secondaryColor ?? null,
        aiInterviewerName: updated.aiInterviewerName ?? null,
        welcomeMessage: updated.welcomeMessage ?? null,
        customDomain: updated.customDomain ?? null,
        enabledFeaturesJson: updated.enabledFeaturesJson,
        monthlyInterviewLimit: updated.monthlyInterviewLimit,
        approvedByUserId: updated.approvedByUserId ?? null,
        approvedAt: updated.approvedAt ?? null,
      };
    },

    async getMonthlyUsage(orgId, monthKey) {
      try {
        const row = await db.organizationUsageMonthly.findUnique({
          where: { orgId_monthKey: { orgId, monthKey } },
        });
        if (row) return row;
      } catch (err) {
        if (!isSchemaNotMigratedError(err)) throw err;
      }
      return {
        id: `usage_${orgId}_${monthKey}`,
        orgId,
        monthKey,
        interviewsCreated: 0,
        interviewsCompleted: 0,
        activeMembersCount: 0,
        voiceSeconds: 0,
      };
    },

    async incrementMonthlyUsage(orgId, monthKey, delta) {
      const row = await db.organizationUsageMonthly.upsert({
        where: { orgId_monthKey: { orgId, monthKey } },
        create: {
          orgId,
          monthKey,
          interviewsCreated: Math.max(0, delta.interviewsCreated ?? 0),
          interviewsCompleted: Math.max(0, delta.interviewsCompleted ?? 0),
          voiceSeconds: Math.max(0, delta.voiceSeconds ?? 0),
        },
        update: {
          ...(delta.interviewsCreated
            ? { interviewsCreated: { increment: delta.interviewsCreated } }
            : {}),
          ...(delta.interviewsCompleted
            ? { interviewsCompleted: { increment: delta.interviewsCompleted } }
            : {}),
          ...(delta.voiceSeconds ? { voiceSeconds: { increment: delta.voiceSeconds } } : {}),
        },
      });
      return row;
    },

    async listBillingAgreements(orgId) {
      try {
        const rows = await db.billingAgreement.findMany({
          where: { orgId },
          orderBy: { createdAt: "desc" },
        });
        return rows.map((r) => ({
          ...r,
          provider: r.provider as BillingProviderType,
          billingMode: r.billingMode as TenantBillingAgreementRecord["billingMode"],
          status: r.status as TenantBillingAgreementRecord["status"],
        }));
      } catch (err) {
        if (isSchemaNotMigratedError(err)) return [];
        throw err;
      }
    },

    async listOrgInterviews(orgId, onlyUserId, assignedTrainerId) {
      const rows = await db.interview.findMany({
        where: {
          orgId,
          ...(onlyUserId ? { userId: onlyUserId } : {}),
          ...(assignedTrainerId
            ? {
                OR: [
                  { userId: assignedTrainerId },
                  { blueprint: { contains: `"invitedBy":"${assignedTrainerId}"` } },
                  { blueprint: { contains: `"assignedTrainerId":"${assignedTrainerId}"` } },
                ],
              }
            : {}),
        },
        orderBy: { createdAt: "desc" },
        take: 100,
        select: {
          id: true,
          userId: true,
          orgId: true,
          title: true,
          role: true,
          status: true,
          blueprint: true,
          createdAt: true,
          user: { select: { name: true, email: true } },
          report: { select: { problemSolvingObservations: true, gaps: true } },
        },
      });
      return rows.map((r) => {
        let extractedScore: number | null = null;
        let extractedGaps: string[] = [];
        try {
          const obs = JSON.parse(r.report?.problemSolvingObservations || "{}");
          if (typeof obs?.rubricScores?.overallScore === "number") {
            extractedScore = Math.round(obs.rubricScores.overallScore);
          }
        } catch {}
        try {
          const gapsArr = JSON.parse(r.report?.gaps || "[]");
          if (Array.isArray(gapsArr)) {
            extractedGaps = gapsArr.filter((g) => typeof g === "string" && g.trim().length > 0).slice(0, 5);
          }
        } catch {}
        return {
          id: r.id,
          userId: r.userId,
          orgId: r.orgId,
          title: r.title,
          role: r.role,
          status: r.status,
          overallScore: extractedScore,
          reportGaps: extractedGaps,
          blueprint: r.blueprint,
          createdAt: r.createdAt,
          candidateName: r.user?.name ?? null,
          candidateEmail: r.user?.email ?? null,
        };
      });
    },

    async getInterviewById(interviewId) {
      const r = await db.interview.findUnique({
        where: { id: interviewId },
        select: {
          id: true,
          userId: true,
          orgId: true,
          title: true,
          role: true,
          status: true,
          blueprint: true,
          createdAt: true,
        },
      });
      if (!r) return null;
      return {
        ...r,
        overallScore: null,
      };
    },

    async writeAuditEvent(input) {
      try {
        await db.auditEvent.create({
          data: {
            userId: input.userId,
            orgId: input.orgId ?? null,
            action: input.eventType,
            details: JSON.stringify(input.details),
          },
        });
      } catch {
        // Non-blocking audit logging
      }
    },
  };
}

export function createInMemoryTenantStore(seed?: {
  users?: Array<{
    id: string;
    email: string;
    name: string;
    role: string;
    orgId: string | null;
    trustState?: string;
  }>;
  organizations?: TenantOrganizationRecord[];
  members?: TenantMemberRecord[];
  requests?: TenantRequestRecord[];
  interviews?: TenantInterviewSummary[];
  billingAgreements?: TenantBillingAgreementRecord[];
}): TenantStore & {
  users: Map<
    string,
    { id: string; email: string; name: string; role: string; orgId: string | null; trustState?: string }
  >;
  organizations: Map<string, TenantOrganizationRecord>;
  members: Map<string, TenantMemberRecord>;
  invitations: Map<string, TenantInvitationRecord>;
  requests: Map<string, TenantRequestRecord>;
  usage: Map<string, TenantUsageRecord>;
  billingAgreements: Map<string, TenantBillingAgreementRecord>;
  interviews: Map<string, TenantInterviewSummary>;
  auditEvents: TenantAuditInput[];
} {
  const users = new Map((seed?.users ?? []).map((u) => [u.id, { ...u }]));
  const organizations = new Map((seed?.organizations ?? []).map((o) => [o.id, { ...o }]));
  const members = new Map((seed?.members ?? []).map((m) => [`${m.orgId}:${m.userId}`, { ...m }]));
  const invitations = new Map<string, TenantInvitationRecord>();
  const requests = new Map((seed?.requests ?? []).map((r) => [r.id, { ...r }]));
  const usage = new Map<string, TenantUsageRecord>();
  const billingAgreements = new Map(
    (seed?.billingAgreements ?? []).map((b) => [b.id, { ...b }])
  );
  const interviews = new Map((seed?.interviews ?? []).map((i) => [i.id, { ...i }]));
  const auditEvents: TenantAuditInput[] = [];

  return {
    users,
    organizations,
    members,
    invitations,
    requests,
    usage,
    billingAgreements,
    interviews,
    auditEvents,

    async getUserById(userId) {
      return users.get(userId) ?? null;
    },
    async getUserByEmail(email) {
      const target = email.toLowerCase().trim();
      for (const u of users.values()) {
        if (u.email.toLowerCase().trim() === target) return u;
      }
      return null;
    },
    async updateUserActiveOrg(userId, orgId) {
      const u = users.get(userId);
      if (u) u.orgId = orgId;
    },
    async listMembershipsForUser(userId) {
      return Array.from(members.values()).filter((m) => m.userId === userId);
    },
    async getMembership(orgId, userId) {
      return members.get(`${orgId}:${userId}`) ?? null;
    },
    async getOrganizationById(orgId) {
      return organizations.get(orgId) ?? null;
    },
    async getOrganizationBySlug(slug) {
      for (const o of organizations.values()) {
        if (o.slug === slug) return o;
      }
      return null;
    },
    async listOrganizationMembers(orgId) {
      return Array.from(members.values()).filter((m) => m.orgId === orgId);
    },
    async upsertOrganizationMember(input) {
      const key = `${input.orgId}:${input.userId}`;
      const existing = members.get(key);
      const user = users.get(input.userId);
      const rec: TenantMemberRecord = {
        id: existing?.id ?? createId("mem"),
        orgId: input.orgId,
        userId: input.userId,
        orgRole: input.orgRole,
        status: input.status,
        invitedByUserId: existing?.invitedByUserId ?? input.invitedByUserId ?? null,
        joinedAt: existing?.joinedAt ?? new Date(),
        userEmail: user?.email ?? existing?.userEmail ?? "",
        userName: user?.name ?? existing?.userName ?? "",
      };
      members.set(key, rec);
      return rec;
    },
    async listOrganizationInvitations(orgId) {
      return Array.from(invitations.values())
        .filter((inv) => inv.orgId === orgId)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    },
    async createInvitation(input) {
      const rec: TenantInvitationRecord = {
        id: createId("inv"),
        orgId: input.orgId,
        email: input.email.toLowerCase().trim(),
        orgRole: input.orgRole,
        tokenHash: input.tokenHash,
        invitedByUserId: input.invitedByUserId,
        expiresAt: input.expiresAt,
        acceptedAt: null,
        revokedAt: null,
        acceptedByUserId: null,
        createdAt: new Date(),
      };
      invitations.set(rec.id, rec);
      return rec;
    },
    async findInvitationByTokenHash(tokenHash) {
      for (const inv of invitations.values()) {
        if (inv.tokenHash === tokenHash) return inv;
      }
      return null;
    },
    async findInvitationById(invitationId) {
      return invitations.get(invitationId) ?? null;
    },
    async markInvitationAccepted(invitationId, userId) {
      const inv = invitations.get(invitationId);
      if (!inv || inv.acceptedAt || inv.revokedAt || inv.expiresAt.getTime() <= Date.now()) {
        return null;
      }
      inv.acceptedAt = new Date();
      inv.acceptedByUserId = userId;
      return inv;
    },
    async consumeMonthlyInterviewSlotAtomic(orgId, monthKey, limit) {
      const key = `${orgId}:${monthKey}`;
      const existing = usage.get(key) ?? {
        id: `usage_${orgId}_${monthKey}`,
        orgId,
        monthKey,
        interviewsCreated: 0,
        interviewsCompleted: 0,
        activeMembersCount: 0,
        voiceSeconds: 0,
      };
      if (existing.interviewsCreated >= limit) {
        return { allowed: false, usage: existing };
      }
      const next: TenantUsageRecord = {
        ...existing,
        interviewsCreated: existing.interviewsCreated + 1,
      };
      usage.set(key, next);
      return { allowed: true, usage: next };
    },
    async markInvitationRevoked(invitationId) {
      const inv = invitations.get(invitationId);
      if (!inv) throw new TenantNotFoundError("Invitation not found.");
      inv.revokedAt = new Date();
      return inv;
    },
    async createOrganizationRequest(input) {
      const rec: TenantRequestRecord = {
        id: createId("req"),
        idempotencyKey: input.idempotencyKey,
        applicantUserId: input.applicantUserId,
        requesterName: input.requesterName,
        requesterEmail: input.requesterEmail.toLowerCase().trim(),
        organizationName: input.organizationName,
        organizationType: input.organizationType,
        teamSize: input.teamSize,
        message: input.message,
        requestedSlug: input.requestedSlug,
        requestedBrandJson: input.requestedBrandJson,
        requestedFeaturesJson: input.requestedFeaturesJson,
        status: "PENDING",
        reviewedByUserId: null,
        reviewedAt: null,
        reviewNote: null,
        provisionedOrgId: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      requests.set(rec.id, rec);
      return rec;
    },
    async findOrganizationRequestByIdempotencyKey(key) {
      for (const r of requests.values()) {
        if (r.idempotencyKey === key) return r;
      }
      return null;
    },
    async findOrganizationRequestById(requestId) {
      return requests.get(requestId) ?? null;
    },
    async listOrganizationRequests(status) {
      return Array.from(requests.values())
        .filter((r) => (!status ? true : r.status === status))
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    },
    async approveOrganizationRequestAtomic(input) {
      const req = requests.get(input.requestId);
      if (!req) throw new TenantNotFoundError("Organisation onboarding request not found.");
      if (req.status === "APPROVED" && req.provisionedOrgId) {
        const org = organizations.get(req.provisionedOrgId);
        if (!org) throw new TenantNotFoundError("Provisioned organization missing.");
        return { request: req, organization: org, idempotentReplay: true };
      }
      if (req.status === "REJECTED") {
        throw new TenantConflictError("Cannot approve a rejected request.");
      }

      const baseSlug = req.requestedSlug || getTenantSlug(req.organizationName) || createId("org");
      let slug = baseSlug;
      for (const o of organizations.values()) {
        if (o.slug === slug) {
          slug = `${baseSlug}-${crypto.randomBytes(2).toString("hex")}`;
          break;
        }
      }
      const features = input.enabledFeatures?.length
        ? input.enabledFeatures
        : parseEnabledFeatures(req.requestedFeaturesJson);

      let parsedBrand: OrganizationBrandInput = {};
      try {
        parsedBrand = JSON.parse(req.requestedBrandJson || "{}");
      } catch {
        parsedBrand = {};
      }
      const safeBrand = sanitizeOrganizationBrandInput(parsedBrand);

      const now = new Date();
      const orgId = createId("org");
      const org: TenantOrganizationRecord = {
        id: orgId,
        name: req.organizationName,
        slug,
        plan: input.plan || "PRO",
        organizationType: req.organizationType,
        status: "ACTIVE",
        displayName:
          (safeBrand.ok ? safeBrand.brand.displayName : null) || req.organizationName,
        logoUrl: safeBrand.ok ? safeBrand.brand.logoUrl : null,
        primaryColor: safeBrand.ok ? safeBrand.brand.primaryColor : null,
        secondaryColor: safeBrand.ok ? safeBrand.brand.secondaryColor : null,
        aiInterviewerName: safeBrand.ok ? safeBrand.brand.aiInterviewerName : null,
        welcomeMessage: safeBrand.ok ? safeBrand.brand.welcomeMessage : null,
        customDomain: null,
        enabledFeaturesJson: JSON.stringify(features),
        monthlyInterviewLimit: input.monthlyInterviewLimit ?? 150,
        approvedByUserId: input.reviewerUserId,
        approvedAt: now,
        createdAt: now,
        updatedAt: now,
      };
      // Mutate state synchronously BEFORE any await so concurrent approvals cannot race
      req.status = "APPROVED";
      req.reviewedByUserId = input.reviewerUserId;
      req.reviewedAt = now;
      req.reviewNote = input.note ?? null;
      req.provisionedOrgId = orgId;
      req.updatedAt = now;
      organizations.set(org.id, org);

      const ownerUser =
        (req.applicantUserId ? users.get(req.applicantUserId) : null) ||
        (await this.getUserByEmail(req.requesterEmail));
      if (ownerUser) {
        await this.upsertOrganizationMember({
          orgId: org.id,
          userId: ownerUser.id,
          orgRole: "ORG_OWNER",
          status: "ACTIVE",
          invitedByUserId: input.reviewerUserId,
        });
        if (!ownerUser.orgId) ownerUser.orgId = org.id;
      }

      const agreement: TenantBillingAgreementRecord = {
        id: createId("bill"),
        orgId: org.id,
        provider: "MANUAL_AGREEMENT",
        billingMode: "MANUAL_INVOICE",
        currency: "INR",
        contractAmountMinor: 0,
        status: "ACTIVE",
        externalCustomerId: null,
        notes: "Provisioned via Founder approval queue",
        startsAt: now,
        endsAt: null,
      };
      billingAgreements.set(agreement.id, agreement);

      req.status = "APPROVED";
      req.reviewedByUserId = input.reviewerUserId;
      req.reviewedAt = now;
      req.reviewNote = input.note ?? null;
      req.provisionedOrgId = org.id;
      req.updatedAt = now;

      return { request: req, organization: org, idempotentReplay: false };
    },
    async rejectOrganizationRequest(input) {
      const req = requests.get(input.requestId);
      if (!req) throw new TenantNotFoundError("Organisation onboarding request not found.");
      if (req.status === "APPROVED") {
        throw new TenantConflictError("Approved requests cannot be rejected.");
      }
      req.status = "REJECTED";
      req.reviewedByUserId = input.reviewerUserId;
      req.reviewedAt = new Date();
      req.reviewNote = input.note ?? null;
      req.updatedAt = new Date();
      return req;
    },
    async updateOrganizationBranding(orgId, brand) {
      const org = organizations.get(orgId);
      if (!org) throw new TenantNotFoundError("Organisation not found.");
      org.displayName = brand.displayName;
      org.logoUrl = brand.logoUrl;
      org.primaryColor = brand.primaryColor;
      org.secondaryColor = brand.secondaryColor;
      org.aiInterviewerName = brand.aiInterviewerName;
      org.welcomeMessage = brand.welcomeMessage;
      org.updatedAt = new Date();
      return org;
    },
    async updateOrganizationFeatures(orgId, input) {
      const org = organizations.get(orgId);
      if (!org) throw new TenantNotFoundError("Organisation not found.");
      org.enabledFeaturesJson = input.enabledFeaturesJson;
      if (typeof input.monthlyInterviewLimit === "number") {
        org.monthlyInterviewLimit = input.monthlyInterviewLimit;
      }
      if (input.plan) org.plan = input.plan;
      if (input.status) org.status = input.status;
      org.updatedAt = new Date();
      return org;
    },
    async getMonthlyUsage(orgId, monthKey) {
      return (
        usage.get(`${orgId}:${monthKey}`) ?? {
          id: `usage_${orgId}_${monthKey}`,
          orgId,
          monthKey,
          interviewsCreated: 0,
          interviewsCompleted: 0,
          activeMembersCount: 0,
          voiceSeconds: 0,
        }
      );
    },
    async incrementMonthlyUsage(orgId, monthKey, delta) {
      const key = `${orgId}:${monthKey}`;
      const existing = await this.getMonthlyUsage(orgId, monthKey);
      const next: TenantUsageRecord = {
        ...existing,
        interviewsCreated: existing.interviewsCreated + Math.max(0, delta.interviewsCreated ?? 0),
        interviewsCompleted:
          existing.interviewsCompleted + Math.max(0, delta.interviewsCompleted ?? 0),
        voiceSeconds: existing.voiceSeconds + Math.max(0, delta.voiceSeconds ?? 0),
      };
      usage.set(key, next);
      return next;
    },
    async listBillingAgreements(orgId) {
      return Array.from(billingAgreements.values()).filter((b) => b.orgId === orgId);
    },
    async listOrgInterviews(orgId, onlyUserId, assignedTrainerId) {
      return Array.from(interviews.values()).filter((i) => {
        if (i.orgId !== orgId) return false;
        if (onlyUserId) return i.userId === onlyUserId;
        if (assignedTrainerId) {
          return isInterviewAssignedToTrainer(i, assignedTrainerId);
        }
        return true;
      });
    },
    async getInterviewById(interviewId) {
      return interviews.get(interviewId) ?? null;
    },
    async writeAuditEvent(input) {
      auditEvents.push(input);
    },
  };
}

const defaultStore = buildPrismaTenantStore();

export function isInterviewAssignedToTrainer(
  interview: Pick<TenantInterviewSummary, "userId" | "blueprint">,
  trainerUserId: string
): boolean {
  if (interview.userId === trainerUserId) return true;
  if (!interview.blueprint) return false;
  try {
    const bp = JSON.parse(interview.blueprint) as Record<string, unknown>;
    return (
      bp.invitedBy === trainerUserId ||
      bp.assignedTrainerId === trainerUserId ||
      (Array.isArray(bp.assignedTrainerIds) && bp.assignedTrainerIds.includes(trainerUserId))
    );
  } catch {
    return false;
  }
}

export async function resolveTenantContext(
  session: UserSession,
  requestedOrgId?: string | null,
  store: TenantStore = defaultStore
): Promise<{
  organization: TenantOrganizationRecord | null;
  membership: TenantMemberRecord | null;
  memberships: Array<{
    orgId: string;
    orgRole: OrgRole;
    status: "ACTIVE" | "SUSPENDED";
    organizationName: string;
    organizationSlug: string;
    organizationType: OrganizationType;
  }>;
}> {
  const actorRecord = await store.getUserById(session.userId);
  if (actorRecord?.trustState === "SUSPENDED") {
    throw new AuthorizationError("Forbidden: User account is currently suspended.", 403);
  }

  const userMemberships = await store.listMembershipsForUser(session.userId);
  const activeMemberships = userMemberships.filter((m) => m.status === "ACTIVE");

  const resolvedList = (
    await Promise.all(
      activeMemberships.map(async (m) => {
        const org = await store.getOrganizationById(m.orgId);
        if (!org) return null;
        return {
          member: m,
          org,
        };
      })
    )
  ).filter((item): item is { member: TenantMemberRecord; org: TenantOrganizationRecord } =>
    Boolean(item)
  );

  const summaryList = resolvedList.map(({ member, org }) => ({
    orgId: org.id,
    orgRole: member.orgRole,
    status: member.status,
    organizationName: org.displayName || org.name,
    organizationSlug: org.slug,
    organizationType: org.organizationType,
  }));

  const targetOrgId =
    (requestedOrgId && requestedOrgId.trim()) ||
    session.orgId ||
    resolvedList[0]?.org.id ||
    null;

  if (!targetOrgId) {
    return {
      organization: null,
      membership: null,
      memberships: summaryList,
    };
  }

  const matched = resolvedList.find((item) => item.org.id === targetOrgId);
  if (matched) {
    if (matched.org.status === "SUSPENDED" && !isFounderActor(session)) {
      throw new AuthorizationError("Organisation access is currently suspended.", 403);
    }
    return {
      organization: matched.org,
      membership: matched.member,
      memberships: summaryList,
    };
  }

  // Strict cross-tenant denial unless Veyrai Founder is auditing the org.
  if (isFounderActor(session)) {
    const founderOrg = await store.getOrganizationById(targetOrgId);
    if (!founderOrg) {
      throw new TenantNotFoundError("Organisation not found.");
    }
    return {
      organization: founderOrg,
      membership: {
        id: `founder_audit_${targetOrgId}`,
        orgId: targetOrgId,
        userId: session.userId,
        orgRole: "ORG_OWNER",
        status: "ACTIVE",
        invitedByUserId: null,
        joinedAt: new Date(),
        userEmail: session.email,
        userName: session.name,
      },
      memberships: summaryList,
    };
  }

  throw new AuthorizationError(
    "Forbidden: You do not belong to the requested organisation.",
    403
  );
}

export async function submitOrganizationRequest(
  input: {
    applicantUserId?: string | null;
    requesterName: string;
    requesterEmail: string;
    organizationName: string;
    organizationType?: string | null;
    teamSize?: string | null;
    message?: string | null;
    requestedSlug?: string | null;
    requestedBrand?: OrganizationBrandInput;
    requestedFeatures?: string[];
  },
  store: TenantStore = defaultStore
): Promise<{ request: TenantRequestRecord; deduplicated: boolean }> {
  const email = input.requesterEmail.toLowerCase().trim();
  const orgName = input.organizationName.trim();
  if (!email || orgName.length < 2) {
    throw new TenantValidationError("Requester email and organisation name are required.");
  }
  const normalizedType = normalizeOrganizationType(input.organizationType);
  const slugCandidate = input.requestedSlug
    ? getTenantSlug(input.requestedSlug)
    : getTenantSlug(orgName);

  const idempotencyKey = crypto
    .createHash("sha256")
    .update(`${email}:${slugCandidate || orgName.toLowerCase()}:${normalizedType}`)
    .digest("hex");

  const existing = await store.findOrganizationRequestByIdempotencyKey(idempotencyKey);
  if (existing && existing.status !== "REJECTED") {
    return { request: existing, deduplicated: true };
  }

  const brandCheck = input.requestedBrand
    ? sanitizeOrganizationBrandInput(input.requestedBrand)
    : ({ ok: true, brand: {} } as const);
  if (!brandCheck.ok) {
    throw new TenantValidationError(brandCheck.error);
  }

  const features = input.requestedFeatures?.length
    ? parseEnabledFeatures(input.requestedFeatures)
    : DEFAULT_ORG_FEATURES;

  const created = await store.createOrganizationRequest({
    idempotencyKey,
    applicantUserId: input.applicantUserId ?? null,
    requesterName: input.requesterName.trim(),
    requesterEmail: email,
    organizationName: orgName,
    organizationType: normalizedType,
    teamSize: input.teamSize?.trim() || null,
    message: input.message?.trim() || null,
    requestedSlug: slugCandidate || null,
    requestedBrandJson: JSON.stringify(brandCheck.brand),
    requestedFeaturesJson: JSON.stringify(features),
  });

  if (input.applicantUserId) {
    await store.writeAuditEvent({
      userId: input.applicantUserId,
      eventType: "ORG_ONBOARDING_REQUESTED",
      details: {
        requestId: created.id,
        organizationName: created.organizationName,
        organizationType: created.organizationType,
      },
    });
  }

  return { request: created, deduplicated: false };
}

export async function decideOrganizationRequest(
  input: {
    requestId: string;
    decision: "APPROVE" | "REJECT";
    actor: UserSession;
    note?: string | null;
    plan?: string;
    monthlyInterviewLimit?: number;
    enabledFeatures?: OrgFeatureKey[];
  },
  store: TenantStore = defaultStore
) {
  if (!isFounderActor(input.actor)) {
    throw new AuthorizationError(
      "Forbidden: Only the verified Veyrai Founder can review organisation approvals.",
      403
    );
  }

  if (input.decision === "REJECT") {
    const rejected = await store.rejectOrganizationRequest({
      requestId: input.requestId,
      reviewerUserId: input.actor.userId,
      note: input.note,
    });
    await store.writeAuditEvent({
      userId: input.actor.userId,
      eventType: "ORG_REQUEST_REJECTED",
      details: { requestId: rejected.id, organizationName: rejected.organizationName },
    });
    return { status: "REJECTED" as const, request: rejected, organization: null, idempotentReplay: false };
  }

  const approved = await store.approveOrganizationRequestAtomic({
    requestId: input.requestId,
    reviewerUserId: input.actor.userId,
    note: input.note,
    plan: input.plan,
    monthlyInterviewLimit: input.monthlyInterviewLimit,
    enabledFeatures: input.enabledFeatures,
  });

  await store.writeAuditEvent({
    userId: input.actor.userId,
    orgId: approved.organization.id,
    eventType: "ORG_REQUEST_APPROVED",
    details: {
      requestId: approved.request.id,
      orgId: approved.organization.id,
      idempotentReplay: approved.idempotentReplay,
    },
  });

  return {
    status: "APPROVED" as const,
    request: approved.request,
    organization: approved.organization,
    idempotentReplay: approved.idempotentReplay,
  };
}

export async function inviteOrganizationMember(
  input: {
    orgId: string;
    email: string;
    orgRole: OrgRole;
    actor: UserSession;
    expiresInHours?: number;
  },
  store: TenantStore = defaultStore
): Promise<{ invitation: TenantInvitationRecord; inviteToken: string }> {
  const { organization, membership } = await resolveTenantContext(
    input.actor,
    input.orgId,
    store
  );
  if (!organization || !membership) {
    throw new AuthorizationError("Forbidden: Active organisation membership required.", 403);
  }

  const canManageAllInvites = hasOrgPermission(membership.orgRole, "org:manage_invitations");
  const canInviteCandidatesOnly = hasOrgPermission(membership.orgRole, "org:invite_candidates");

  if (!canManageAllInvites) {
    if (!canInviteCandidatesOnly || input.orgRole !== "STUDENT_CANDIDATE") {
      throw new AuthorizationError(
        "Forbidden: Your organisation role cannot issue invitations for this role.",
        403
      );
    }
  }

  if (input.orgRole === "ORG_OWNER" && membership.orgRole !== "ORG_OWNER" && !isFounderActor(input.actor)) {
    throw new AuthorizationError("Forbidden: Only an Organisation Owner can invite another Owner.", 403);
  }

  const normalizedEmail = input.email.toLowerCase().trim();
  if (!normalizedEmail.includes("@")) {
    throw new TenantValidationError("A valid recipient email address is required.");
  }

  const rawToken = generateRawInviteToken();
  const tokenHash = hashInviteToken(rawToken);
  const hours = Math.max(1, Math.min(24 * 14, input.expiresInHours ?? 72));
  const expiresAt = new Date(Date.now() + hours * 3600 * 1000);

  const invitation = await store.createInvitation({
    orgId: organization.id,
    email: normalizedEmail,
    orgRole: input.orgRole,
    tokenHash,
    invitedByUserId: input.actor.userId,
    expiresAt,
  });

  await store.writeAuditEvent({
    userId: input.actor.userId,
    orgId: organization.id,
    eventType: "ORG_MEMBER_INVITED",
    details: { invitationId: invitation.id, targetRole: invitation.orgRole },
  });

  return { invitation, inviteToken: rawToken };
}

export async function acceptOrganizationInvitation(
  input: {
    token: string;
    actor: UserSession;
  },
  store: TenantStore = defaultStore
): Promise<{
  organization: TenantOrganizationRecord;
  membership: TenantMemberRecord;
}> {
  const raw = input.token.trim();
  if (!raw) throw new TenantValidationError("Invitation token is required.");

  const invitation = await store.findInvitationByTokenHash(hashInviteToken(raw));
  if (!invitation) {
    throw new TenantNotFoundError("Invitation link is invalid or unknown.");
  }
  if (invitation.revokedAt) {
    throw new AuthorizationError("This invitation has been revoked by an administrator.", 403);
  }
  if (invitation.acceptedAt) {
    throw new TenantConflictError("This invitation has already been accepted.");
  }
  if (invitation.expiresAt.getTime() <= Date.now()) {
    throw new AuthorizationError("This invitation has expired.", 403);
  }

  if (invitation.email.toLowerCase().trim() !== input.actor.email.toLowerCase().trim()) {
    throw new AuthorizationError(
      "Forbidden: Sign in with the invited email address to accept this invitation.",
      403
    );
  }

  const org = await store.getOrganizationById(invitation.orgId);
  if (!org) throw new TenantNotFoundError("Target organisation no longer exists.");
  if (org.status === "SUSPENDED") {
    throw new AuthorizationError("Target organisation is currently suspended.", 403);
  }

  // Atomic CAS claim prevents double acceptance under concurrent requests
  const claimed = await store.markInvitationAccepted(invitation.id, input.actor.userId);
  if (!claimed) {
    throw new TenantConflictError(
      "This invitation could not be accepted because it was already claimed, revoked, or expired."
    );
  }

  const membership = await store.upsertOrganizationMember({
    orgId: org.id,
    userId: input.actor.userId,
    orgRole: invitation.orgRole,
    status: "ACTIVE",
    invitedByUserId: invitation.invitedByUserId,
  });

  const actorUser = await store.getUserById(input.actor.userId);
  if (actorUser && !actorUser.orgId) {
    await store.updateUserActiveOrg(input.actor.userId, org.id);
  }

  await store.writeAuditEvent({
    userId: input.actor.userId,
    orgId: org.id,
    eventType: "ORG_INVITATION_ACCEPTED",
    details: { invitationId: invitation.id, orgRole: membership.orgRole },
  });

  return { organization: org, membership };
}

export async function revokeOrganizationInvitation(
  input: {
    orgId: string;
    invitationId: string;
    actor: UserSession;
  },
  store: TenantStore = defaultStore
) {
  const { organization, membership } = await resolveTenantContext(
    input.actor,
    input.orgId,
    store
  );
  if (!organization || !membership || !hasOrgPermission(membership.orgRole, "org:manage_invitations")) {
    throw new AuthorizationError("Forbidden: Admin permission required to revoke invitations.", 403);
  }

  const invitation = await store.findInvitationById(input.invitationId);
  if (!invitation || invitation.orgId !== organization.id) {
    throw new TenantNotFoundError("Invitation not found inside this organisation.");
  }
  if (invitation.acceptedAt) {
    throw new TenantConflictError("Accepted invitations cannot be revoked.");
  }

  const revoked = await store.markInvitationRevoked(invitation.id);
  await store.writeAuditEvent({
    userId: input.actor.userId,
    orgId: organization.id,
    eventType: "ORG_INVITATION_REVOKED",
    details: { invitationId: revoked.id },
  });
  return revoked;
}

export async function updateOrganizationMember(
  input: {
    orgId: string;
    targetUserId: string;
    orgRole: OrgRole;
    status?: "ACTIVE" | "SUSPENDED";
    actor: UserSession;
  },
  store: TenantStore = defaultStore
) {
  const { organization, membership } = await resolveTenantContext(
    input.actor,
    input.orgId,
    store
  );
  if (!organization || !membership || !hasOrgPermission(membership.orgRole, "org:manage_members")) {
    throw new AuthorizationError("Forbidden: Member management permission required.", 403);
  }

  const targetExisting = await store.getMembership(organization.id, input.targetUserId);
  if (!targetExisting) {
    throw new TenantNotFoundError("Target user is not a member of this organisation.");
  }

  if (
    targetExisting.orgRole === "ORG_OWNER" &&
    membership.orgRole !== "ORG_OWNER" &&
    !isFounderActor(input.actor)
  ) {
    throw new AuthorizationError("Forbidden: Admins cannot modify an Organisation Owner.", 403);
  }

  if (
    input.orgRole === "ORG_OWNER" &&
    membership.orgRole !== "ORG_OWNER" &&
    !isFounderActor(input.actor)
  ) {
    throw new AuthorizationError("Forbidden: Only an Organisation Owner can grant Owner role.", 403);
  }

  // Prevent locking out the last active ORG_OWNER.
  if (
    targetExisting.orgRole === "ORG_OWNER" &&
    (input.orgRole !== "ORG_OWNER" || input.status === "SUSPENDED")
  ) {
    const allMembers = await store.listOrganizationMembers(organization.id);
    const otherActiveOwners = allMembers.filter(
      (m) =>
        m.orgRole === "ORG_OWNER" &&
        m.status === "ACTIVE" &&
        m.userId !== targetExisting.userId
    );
    if (otherActiveOwners.length === 0) {
      throw new TenantConflictError("Organisation must keep at least one active Owner.");
    }
  }

  const updated = await store.upsertOrganizationMember({
    orgId: organization.id,
    userId: targetExisting.userId,
    orgRole: input.orgRole,
    status: input.status ?? targetExisting.status,
  });

  // Clear active org pointer immediately when a member is suspended so legacy fallback can never revive access
  if (updated.status === "SUSPENDED") {
    const targetUser = await store.getUserById(updated.userId);
    if (targetUser?.orgId === organization.id) {
      const remaining = (await store.listMembershipsForUser(updated.userId)).filter(
        (m) => m.status === "ACTIVE" && m.orgId !== organization.id
      );
      await store.updateUserActiveOrg(updated.userId, remaining[0]?.orgId ?? null);
    }
  }

  await store.writeAuditEvent({
    userId: input.actor.userId,
    orgId: organization.id,
    eventType: "ORG_MEMBER_UPDATED",
    details: { targetUserId: updated.userId, orgRole: updated.orgRole, status: updated.status },
  });

  return updated;
}

export async function updateOrganizationBranding(
  input: {
    orgId: string;
    brand: OrganizationBrandInput;
    actor: UserSession;
  },
  store: TenantStore = defaultStore
) {
  const { organization, membership } = await resolveTenantContext(
    input.actor,
    input.orgId,
    store
  );
  if (!organization || !membership || !hasOrgPermission(membership.orgRole, "org:manage_branding")) {
    throw new AuthorizationError("Forbidden: Branding management permission required.", 403);
  }

  if (!hasOrgFeature(organization.enabledFeaturesJson, "CUSTOM_BRANDING") && !isFounderActor(input.actor)) {
    throw new AuthorizationError(
      "Forbidden: Custom branding is not enabled on this organisation plan.",
      403
    );
  }

  const sanitized = sanitizeOrganizationBrandInput(input.brand);
  if (!sanitized.ok) {
    throw new TenantValidationError(sanitized.error);
  }

  const updated = await store.updateOrganizationBranding(organization.id, sanitized.brand);
  await store.writeAuditEvent({
    userId: input.actor.userId,
    orgId: organization.id,
    eventType: "ORG_BRANDING_UPDATED",
    details: { displayName: updated.displayName, hasLogo: Boolean(updated.logoUrl) },
  });
  return updated;
}

export async function updateOrganizationFeatures(
  input: {
    orgId: string;
    enabledFeatures: OrgFeatureKey[];
    monthlyInterviewLimit?: number;
    plan?: string;
    status?: OrganizationStatus;
    actor: UserSession;
  },
  store: TenantStore = defaultStore
) {
  const { organization, membership } = await resolveTenantContext(
    input.actor,
    input.orgId,
    store
  );
  if (!organization || !membership) {
    throw new AuthorizationError("Forbidden: Active organisation membership required.", 403);
  }

  const founderOverride = isFounderActor(input.actor);
  if (!founderOverride && !hasOrgPermission(membership.orgRole, "org:manage_features")) {
    throw new AuthorizationError("Forbidden: Feature management requires Owner or Founder access.", 403);
  }

  const requested = parseEnabledFeatures(input.enabledFeatures);
  if (!founderOverride) {
    const allowedPool = new Set(getPlanAllowedFeaturePool(organization.plan));
    const disallowed = requested.filter((f) => !allowedPool.has(f));
    if (disallowed.length > 0) {
      throw new AuthorizationError(
        `Forbidden: Features (${disallowed.join(", ")}) require Founder approval or a higher plan.`,
        403
      );
    }
    if (
      typeof input.monthlyInterviewLimit === "number" ||
      input.plan ||
      input.status
    ) {
      throw new AuthorizationError(
        "Forbidden: Plan tier, status, and monthly interview quota can only be changed by the Veyrai Founder.",
        403
      );
    }
  }

  const updated = await store.updateOrganizationFeatures(organization.id, {
    enabledFeaturesJson: JSON.stringify(requested),
    monthlyInterviewLimit: founderOverride ? input.monthlyInterviewLimit : undefined,
    plan: founderOverride ? input.plan : undefined,
    status: founderOverride ? input.status : undefined,
  });

  await store.writeAuditEvent({
    userId: input.actor.userId,
    orgId: organization.id,
    eventType: "ORG_FEATURES_UPDATED",
    details: { enabledFeatures: requested, founderOverride },
  });
  return updated;
}

export async function switchActiveOrganization(
  input: { orgId: string; actor: UserSession },
  store: TenantStore = defaultStore
) {
  const { organization, membership, memberships } = await resolveTenantContext(
    input.actor,
    input.orgId,
    store
  );
  if (!organization || !membership) {
    throw new AuthorizationError("Forbidden: Target organisation is not accessible.", 403);
  }
  await store.updateUserActiveOrg(input.actor.userId, organization.id);
  return {
    activeOrgId: organization.id,
    orgRole: membership.orgRole,
    memberships,
  };
}

export async function checkOrgQuotaAndRecordInterview(
  input: {
    orgId: string;
    stage: "CREATED" | "COMPLETED";
    voiceSeconds?: number;
  },
  store: TenantStore = defaultStore
): Promise<{ allowed: boolean; usage: TenantUsageRecord; limit: number }> {
  const org = await store.getOrganizationById(input.orgId);
  if (!org) throw new TenantNotFoundError("Organisation not found.");
  if (org.status === "SUSPENDED" || org.status === "REJECTED" || org.status === "PENDING_APPROVAL") {
    throw new AuthorizationError("Organisation account is not active.", 403);
  }

  const monthKey = getCurrentMonthKey();
  if (input.stage === "CREATED") {
    const slot = await store.consumeMonthlyInterviewSlotAtomic(
      org.id,
      monthKey,
      org.monthlyInterviewLimit
    );
    return { allowed: slot.allowed, usage: slot.usage, limit: org.monthlyInterviewLimit };
  }

  const updated = await store.incrementMonthlyUsage(org.id, monthKey, {
    interviewsCreated: 0,
    interviewsCompleted: 1,
    voiceSeconds: input.voiceSeconds ?? 0,
  });
  return { allowed: true, usage: updated, limit: org.monthlyInterviewLimit };
}

export async function enforceOrganizationExecutionAllowance(
  input: {
    actor: UserSession;
    orgId?: string | null;
    requiredFeature: OrgFeatureKey;
    consumeSlot?: boolean;
  },
  store: TenantStore = defaultStore
): Promise<{
  mode: "INDIVIDUAL" | "ORGANISATION";
  allowed: boolean;
  orgId: string | null;
  reason?: string;
}> {
  if (!input.orgId || isFounderActor(input.actor)) {
    return { mode: input.orgId ? "ORGANISATION" : "INDIVIDUAL", allowed: true, orgId: input.orgId ?? null };
  }

  const { organization, membership } = await resolveTenantContext(
    input.actor,
    input.orgId,
    store
  );
  if (!organization || !membership || membership.status !== "ACTIVE") {
    throw new AuthorizationError("Forbidden: Active organisation membership required.", 403);
  }
  if (organization.status !== "ACTIVE") {
    throw new AuthorizationError("Forbidden: Organisation account is currently inactive or suspended.", 403);
  }
  if (!hasOrgFeature(organization.enabledFeaturesJson, input.requiredFeature)) {
    throw new AuthorizationError(
      `Forbidden: ${input.requiredFeature} is disabled for this organisation.`,
      403
    );
  }

  if (input.consumeSlot) {
    const quota = await checkOrgQuotaAndRecordInterview(
      { orgId: organization.id, stage: "CREATED" },
      store
    );
    if (!quota.allowed) {
      return {
        mode: "ORGANISATION",
        allowed: false,
        orgId: organization.id,
        reason: `Monthly organisation interview quota (${quota.limit}) has been reached.`,
      };
    }
  }

  return { mode: "ORGANISATION", allowed: true, orgId: organization.id };
}

export async function assertCanAccessTenantInterview(
  input: {
    interviewId: string;
    actor: UserSession;
  },
  store: TenantStore = defaultStore
): Promise<TenantInterviewSummary> {
  const interview = await store.getInterviewById(input.interviewId);
  if (!interview) {
    throw new TenantNotFoundError("Interview not found.");
  }

  if (interview.userId === input.actor.userId || isFounderActor(input.actor)) {
    return interview;
  }

  if (!interview.orgId) {
    throw new AuthorizationError("Forbidden: Personal interview belongs to another user.", 403);
  }

  const membership = await store.getMembership(interview.orgId, input.actor.userId);
  if (!membership || membership.status !== "ACTIVE") {
    throw new AuthorizationError("Forbidden: Cross-tenant interview access denied.", 403);
  }

  if (hasOrgPermission(membership.orgRole, "org:view_all_interviews")) {
    return interview;
  }

  if (
    hasOrgPermission(membership.orgRole, "org:view_assigned_interviews") &&
    isInterviewAssignedToTrainer(interview, input.actor.userId)
  ) {
    return interview;
  }

  throw new AuthorizationError(
    "Forbidden: You do not have permission to inspect this organisation interview.",
    403
  );
}

export async function getOrganizationWorkspaceSnapshot(
  input: {
    actor: UserSession;
    requestedOrgId?: string | null;
  },
  store: TenantStore = defaultStore
) {
  const { organization, membership, memberships } = await resolveTenantContext(
    input.actor,
    input.requestedOrgId,
    store
  );

  if (!organization || !membership) {
    return {
      authenticated: true,
      hasOrganization: false,
      activeOrgId: null,
      orgRole: null,
      permissions: [] as string[],
      memberships,
      organization: null,
      members: [],
      invitations: [],
      interviews: [],
      usage: null,
      billingAgreements: [],
    };
  }

  const role = membership.orgRole;
  const permissions = getPermissionsForOrgRole(role);
  const canViewMembers = hasOrgPermission(role, "org:view_members");
  const canViewInvites = hasOrgPermission(role, "org:view_invitations");
  const canViewAllInterviews = hasOrgPermission(role, "org:view_all_interviews");
  const canViewAssignedInterviews = hasOrgPermission(role, "org:view_assigned_interviews");
  const canViewUsage = hasOrgPermission(role, "org:view_usage");
  const canViewBilling = hasOrgPermission(role, "org:view_billing");

  const [members, invitations, interviews, usage, billingAgreements] = await Promise.all([
    canViewMembers ? store.listOrganizationMembers(organization.id) : Promise.resolve([]),
    canViewInvites ? store.listOrganizationInvitations(organization.id) : Promise.resolve([]),
    store.listOrgInterviews(
      organization.id,
      canViewAllInterviews || canViewAssignedInterviews ? null : input.actor.userId,
      !canViewAllInterviews && canViewAssignedInterviews ? input.actor.userId : null
    ),
    canViewUsage
      ? store.getMonthlyUsage(organization.id, getCurrentMonthKey())
      : Promise.resolve(null),
    canViewBilling ? store.listBillingAgreements(organization.id) : Promise.resolve([]),
  ]);

  const completedList = interviews.filter((i) => i.status === "COMPLETED");
  const completedCount = completedList.length;
  const scoredList = completedList.filter((i) => typeof i.overallScore === "number");
  const avgScore =
    scoredList.length > 0
      ? Math.round(scoredList.reduce((acc, i) => acc + Number(i.overallScore), 0) / scoredList.length)
      : null;

  const gapFreq = new Map<string, number>();
  for (const iv of completedList as Array<TenantInterviewSummary & { reportGaps?: string[] }>) {
    for (const g of iv.reportGaps ?? []) {
      const clean = g.trim().slice(0, 120);
      if (clean) gapFreq.set(clean, (gapFreq.get(clean) || 0) + 1);
    }
  }
  const commonSkillGaps = Array.from(gapFreq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([gap, count]) => ({ gap, count }));

  let setupSkippedSteps: string[] = [];
  try {
    const parsedSkip = JSON.parse(organization.setupSkippedStepsJson || "[]");
    if (Array.isArray(parsedSkip)) setupSkippedSteps = parsedSkip.map(String);
  } catch {}

  const pendingInvitationsCount = canViewInvites
    ? invitations.filter((inv) => !inv.acceptedAt && !inv.revokedAt && inv.expiresAt.getTime() > Date.now()).length
    : 0;
  const remainingQuota =
    canViewUsage && usage
      ? Math.max(0, organization.monthlyInterviewLimit - usage.interviewsCreated)
      : canViewUsage
        ? organization.monthlyInterviewLimit
        : null;

  const nextAction =
    interviews.length === 0
      ? {
          label: "Configure & Launch First Assessment",
          href: `/interviews/new?orgId=${encodeURIComponent(organization.id)}`,
          reason: "Launch an initial voice or coding interview to generate evidence scorecards.",
        }
      : pendingInvitationsCount === 0 && canViewMembers && members.length <= 1
        ? {
            label: "Invite Team & Candidates",
            href: "#tab-members",
            reason: "Add trainers or upload candidate CSV batches to populate your workspace.",
          }
        : completedCount === 0
          ? {
              label: "Resume Pending Session",
              href: `/interviews/${interviews[0].id}/live`,
              reason: "Complete your active interview to unlock your first verified competency report.",
            }
          : {
              label: "Review Verified Reports",
              href: `/interviews/${completedList[0].id}/report`,
              reason: "Inspect completed evidence citations and export branded PDF scorecards.",
            };

  return {
    authenticated: true,
    hasOrganization: true,
    activeOrgId: organization.id,
    orgRole: role,
    permissions,
    memberships,
    organization: {
      id: organization.id,
      name: organization.name,
      slug: organization.slug,
      plan: organization.plan,
      organizationType: organization.organizationType,
      status: organization.status,
      displayName: organization.displayName || organization.name,
      logoUrl: organization.logoUrl,
      primaryColor: organization.primaryColor || "#D4AF37",
      secondaryColor: organization.secondaryColor || "#4F46E5",
      aiInterviewerName: organization.aiInterviewerName || "Elena Rostova",
      welcomeMessage: organization.welcomeMessage ?? null,
      customDomain: organization.customDomain ?? null,
      setupSkippedSteps,
      enabledFeatures: parseEnabledFeatures(organization.enabledFeaturesJson),
      monthlyInterviewLimit: canViewUsage ? organization.monthlyInterviewLimit : null,
    },
    metrics: {
      totalMembers: canViewMembers ? members.length : null,
      activeInvitations: canViewInvites ? pendingInvitationsCount : null,
      totalInterviews: interviews.length,
      completedInterviews: completedCount,
    },
    customerSuccess: {
      completionRatePct: interviews.length > 0 ? Math.round((completedCount / interviews.length) * 100) : 0,
      averageScore: avgScore,
      pendingInvitationsCount: canViewInvites ? pendingInvitationsCount : null,
      remainingQuota,
      commonSkillGaps,
      recommendedNextAction: nextAction,
    },
    members: members.map((m) => ({
      id: m.id,
      userId: m.userId,
      name: m.userName,
      email: m.userEmail,
      orgRole: m.orgRole,
      status: m.status,
      joinedAt: m.joinedAt,
    })),
    invitations: invitations.map((inv) => ({
      id: inv.id,
      email: inv.email,
      orgRole: inv.orgRole,
      expiresAt: inv.expiresAt,
      acceptedAt: inv.acceptedAt,
      revokedAt: inv.revokedAt,
      createdAt: inv.createdAt,
      cohortGroup: inv.cohortGroup ?? null,
      resentCount: inv.resentCount ?? 0,
      lastSentAt: inv.lastSentAt ?? null,
      status: inv.revokedAt
        ? "REVOKED"
        : inv.acceptedAt
          ? "ACCEPTED"
          : inv.expiresAt.getTime() <= Date.now()
            ? "EXPIRED"
            : "PENDING",
    })),
    interviews: interviews.map((i) => ({
      id: i.id,
      title: i.title,
      role: i.role,
      status: i.status,
      overallScore: i.overallScore,
      createdAt: i.createdAt,
      candidateName:
        canViewAllInterviews || canViewAssignedInterviews ? i.candidateName : input.actor.name,
    })),
    usage:
      canViewUsage && usage
        ? {
            monthKey: usage.monthKey,
            interviewsCreated: usage.interviewsCreated,
            interviewsCompleted: usage.interviewsCompleted,
            limit: organization.monthlyInterviewLimit,
          }
        : null,
    billingAgreements: canViewBilling
      ? billingAgreements.map((b) => ({
          id: b.id,
          provider: b.provider,
          billingMode: b.billingMode,
          currency: b.currency,
          contractAmountMinor: b.contractAmountMinor,
          status: b.status,
          notes: b.notes,
          startsAt: b.startsAt,
          endsAt: b.endsAt,
        }))
      : [],
  };
}

export interface PublicOrganizationPortalPayload {
  id: string;
  slug: string;
  displayName: string;
  logoUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
  aiInterviewerName: string;
  welcomeMessage: string | null;
  customDomain: string | null;
  organizationType: OrganizationType;
  status: OrganizationStatus;
  enabledFeatures: OrgFeatureKey[];
}

export async function getPublicOrganizationPortalBySlug(
  rawSlug: string,
  store: TenantStore = defaultStore
): Promise<PublicOrganizationPortalPayload | null> {
  const cleanSlug = String(rawSlug || "")
    .trim()
    .toLowerCase();
  if (!cleanSlug || !/^[a-z0-9-]{2,64}$/.test(cleanSlug)) {
    return null;
  }

  const org = await store.getOrganizationBySlug(cleanSlug);
  if (!org) return null;

  return {
    id: org.id,
    slug: org.slug,
    displayName: org.displayName || org.name,
    logoUrl: org.logoUrl ?? null,
    primaryColor: org.primaryColor || "#D4AF37",
    secondaryColor: org.secondaryColor || "#4F46E5",
    aiInterviewerName: org.aiInterviewerName || "Elena Rostova",
    welcomeMessage: org.welcomeMessage ?? null,
    customDomain: org.customDomain ?? null,
    organizationType: org.organizationType,
    status: org.status,
    enabledFeatures: parseEnabledFeatures(org.enabledFeaturesJson),
  };
}

export async function listAllOrganizationsForFounder(actor: UserSession) {
  if (!isFounderActor(actor)) {
    throw new AuthorizationError(
      "Forbidden: Only the verified Veyrai Founder can inspect all commercial organisations.",
      403
    );
  }

  const monthKey = getCurrentMonthKey();
  const [orgs, recentAudit] = await Promise.all([
    db.organization.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        members: {
          where: { status: "ACTIVE" },
          include: { user: { select: { name: true, email: true } } },
        },
        billingAgreements: {
          orderBy: { createdAt: "desc" },
          take: 1,
        },
        monthlyUsage: {
          where: { monthKey },
          take: 1,
        },
        _count: {
          select: { interviews: true, members: true },
        },
      },
    }),
    db.auditEvent.findMany({
      where: { orgId: { not: null } },
      orderBy: { timestamp: "desc" },
      take: 40,
      select: {
        id: true,
        orgId: true,
        action: true,
        details: true,
        timestamp: true,
      },
    }),
  ]);

  return {
    monthKey,
    organizations: orgs.map((org) => {
      const owners = org.members
        .filter((m) => normalizeOrgRole(m.orgRole) === "ORG_OWNER")
        .map((m) => ({ name: m.user.name, email: m.user.email }));
      const monthUsage = org.monthlyUsage[0] ?? null;
      const agreement = org.billingAgreements[0] ?? null;

      return {
        id: org.id,
        name: org.name,
        slug: org.slug,
        plan: org.plan,
        organizationType: normalizeOrganizationType(org.organizationType),
        status: (org.status as OrganizationStatus) || "ACTIVE",
        displayName: org.displayName || org.name,
        logoUrl: org.logoUrl ?? null,
        primaryColor: org.primaryColor || "#D4AF37",
        secondaryColor: org.secondaryColor || "#4F46E5",
        aiInterviewerName: org.aiInterviewerName || "Elena Rostova",
        welcomeMessage: org.welcomeMessage ?? null,
        customDomain: org.customDomain ?? null,
        enabledFeatures: parseEnabledFeatures(org.enabledFeaturesJson),
        monthlyInterviewLimit: org.monthlyInterviewLimit,
        totalMembers: org._count.members,
        totalInterviews: org._count.interviews,
        monthUsage: {
          interviewsCreated: monthUsage?.interviewsCreated ?? 0,
          interviewsCompleted: monthUsage?.interviewsCompleted ?? 0,
          voiceSeconds: monthUsage?.voiceSeconds ?? 0,
        },
        owners,
        agreement: agreement
          ? {
              provider: agreement.provider,
              billingMode: agreement.billingMode,
              currency: agreement.currency,
              status: agreement.status,
              notes: agreement.notes,
            }
          : null,
        createdAt: org.createdAt,
        updatedAt: org.updatedAt,
      };
    }),
    recentAudit,
  };
}

export async function updateOrganizationByFounder(
  input: {
    actor: UserSession;
    orgId: string;
    status?: OrganizationStatus;
    plan?: string;
    monthlyInterviewLimit?: number;
    enabledFeatures?: OrgFeatureKey[];
  },
  store: TenantStore = defaultStore
) {
  if (!isFounderActor(input.actor)) {
    throw new AuthorizationError(
      "Forbidden: Only the verified Veyrai Founder can modify organisation status or quotas.",
      403
    );
  }

  const org = await store.getOrganizationById(input.orgId);
  if (!org) {
    throw new TenantNotFoundError("Organisation not found.");
  }

  const nextFeatures = input.enabledFeatures?.length
    ? parseEnabledFeatures(input.enabledFeatures)
    : parseEnabledFeatures(org.enabledFeaturesJson);

  const nextLimit =
    typeof input.monthlyInterviewLimit === "number" && input.monthlyInterviewLimit >= 0
      ? Math.min(100_000, Math.floor(input.monthlyInterviewLimit))
      : org.monthlyInterviewLimit;

  const updated = await store.updateOrganizationFeatures(org.id, {
    enabledFeaturesJson: JSON.stringify(nextFeatures),
    monthlyInterviewLimit: nextLimit,
    plan: input.plan || org.plan,
    status: input.status || org.status,
  });

  await store.writeAuditEvent({
    userId: input.actor.userId,
    orgId: org.id,
    eventType: "FOUNDER_ORG_CONTROL_UPDATED",
    details: {
      status: updated.status,
      plan: updated.plan,
      monthlyInterviewLimit: updated.monthlyInterviewLimit,
      enabledFeatures: nextFeatures,
    },
  });

  return updated;
}
