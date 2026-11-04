import { db } from "../db.ts";

export interface LaunchOfferConfigData {
  id: string;
  campaignName: string;
  primaryHeadline: string;
  supportingMessage: string;
  badgeText: string;
  enabled: boolean;
  applyToAll: boolean;
  excludedJobIds: string[];
  startDate: Date | null;
  endDate: Date | null;
  claimsCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export const DEFAULT_LAUNCH_OFFER_CONFIG = {
  id: "FOUNDER_LAUNCH_OFFER",
  campaignName: "VEYRAI FOUNDER'S LAUNCH OFFER",
  primaryHeadline: "Your Next Opportunity Shouldn't Come With a Price Tag.",
  supportingMessage:
    "We're building Veyrai to make career opportunities more accessible. As part of our early launch, explore eligible referral opportunities without paying referral access fees.",
  badgeText: "100% FREE — LAUNCH OFFER",
  enabled: true,
  applyToAll: true,
  excludedJobIds: [] as string[],
  startDate: null as Date | null,
  endDate: null as Date | null,
  claimsCount: 0,
};

export class LaunchOfferService {
  /**
   * Retrieves the current Founder's Launch Offer configuration.
   * Gracefully falls back to default settings if the database record is not yet initialized.
   */
  public static async getCampaignConfig(): Promise<LaunchOfferConfigData> {
    try {
      let record = await (db as any).launchOfferConfig?.findUnique({
        where: { id: DEFAULT_LAUNCH_OFFER_CONFIG.id },
      });

      if (!record) {
        try {
          record = await (db as any).launchOfferConfig?.create({
            data: {
              id: DEFAULT_LAUNCH_OFFER_CONFIG.id,
              campaignName: DEFAULT_LAUNCH_OFFER_CONFIG.campaignName,
              primaryHeadline: DEFAULT_LAUNCH_OFFER_CONFIG.primaryHeadline,
              supportingMessage: DEFAULT_LAUNCH_OFFER_CONFIG.supportingMessage,
              badgeText: DEFAULT_LAUNCH_OFFER_CONFIG.badgeText,
              enabled: DEFAULT_LAUNCH_OFFER_CONFIG.enabled,
              applyToAll: DEFAULT_LAUNCH_OFFER_CONFIG.applyToAll,
              excludedJobIds: JSON.stringify(DEFAULT_LAUNCH_OFFER_CONFIG.excludedJobIds),
              claimsCount: 0,
            },
          });
        } catch {
          // If table creation hasn't run yet, return defaults
          return {
            ...DEFAULT_LAUNCH_OFFER_CONFIG,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
        }
      }

      let parsedExcluded: string[] = [];
      try {
        parsedExcluded = record.excludedJobIds ? JSON.parse(record.excludedJobIds) : [];
      } catch {
        parsedExcluded = [];
      }

      return {
        id: record.id,
        campaignName: record.campaignName || DEFAULT_LAUNCH_OFFER_CONFIG.campaignName,
        primaryHeadline: record.primaryHeadline || DEFAULT_LAUNCH_OFFER_CONFIG.primaryHeadline,
        supportingMessage: record.supportingMessage || DEFAULT_LAUNCH_OFFER_CONFIG.supportingMessage,
        badgeText: record.badgeText || DEFAULT_LAUNCH_OFFER_CONFIG.badgeText,
        enabled: Boolean(record.enabled),
        applyToAll: Boolean(record.applyToAll),
        excludedJobIds: Array.isArray(parsedExcluded) ? parsedExcluded : [],
        startDate: record.startDate ? new Date(record.startDate) : null,
        endDate: record.endDate ? new Date(record.endDate) : null,
        claimsCount: record.claimsCount || 0,
        createdAt: record.createdAt || new Date(),
        updatedAt: record.updatedAt || new Date(),
      };
    } catch {
      return {
        ...DEFAULT_LAUNCH_OFFER_CONFIG,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
    }
  }

  /**
   * Determines if the Founder's Launch Offer is currently active for a specific job.
   */
  public static async isOfferActiveForJob(jobIdOrSlug?: string): Promise<{
    isActive: boolean;
    config: LaunchOfferConfigData;
    isExcluded: boolean;
  }> {
    const config = await this.getCampaignConfig();

    if (!config.enabled) {
      return { isActive: false, config, isExcluded: false };
    }

    const now = new Date();
    if (config.startDate && now < config.startDate) {
      return { isActive: false, config, isExcluded: false };
    }
    if (config.endDate && now > config.endDate) {
      return { isActive: false, config, isExcluded: false };
    }

    if (jobIdOrSlug && config.excludedJobIds.length > 0) {
      const isExcluded = config.excludedJobIds.some(
        (id) => id.toLowerCase() === jobIdOrSlug.toLowerCase()
      );
      if (isExcluded) {
        return { isActive: false, config, isExcluded: true };
      }
    }

    return { isActive: true, config, isExcluded: false };
  }

  /**
   * Records a claim under the Founder's Launch Offer.
   */
  public static async recordOfferClaim(): Promise<void> {
    try {
      await (db as any).launchOfferConfig?.update({
        where: { id: DEFAULT_LAUNCH_OFFER_CONFIG.id },
        data: {
          claimsCount: { increment: 1 },
        },
      });
    } catch {
      // Non-fatal if metrics update fails
    }
  }

  /**
   * Updates campaign configuration from the Admin Console.
   */
  public static async updateConfig(updates: {
    campaignName?: string;
    primaryHeadline?: string;
    supportingMessage?: string;
    badgeText?: string;
    enabled?: boolean;
    applyToAll?: boolean;
    excludedJobIds?: string[];
    startDate?: Date | null;
    endDate?: Date | null;
  }): Promise<LaunchOfferConfigData> {
    const dataToUpdate: any = {};
    if (updates.campaignName !== undefined) dataToUpdate.campaignName = updates.campaignName;
    if (updates.primaryHeadline !== undefined) dataToUpdate.primaryHeadline = updates.primaryHeadline;
    if (updates.supportingMessage !== undefined) dataToUpdate.supportingMessage = updates.supportingMessage;
    if (updates.badgeText !== undefined) dataToUpdate.badgeText = updates.badgeText;
    if (updates.enabled !== undefined) dataToUpdate.enabled = updates.enabled;
    if (updates.applyToAll !== undefined) dataToUpdate.applyToAll = updates.applyToAll;
    if (updates.excludedJobIds !== undefined) dataToUpdate.excludedJobIds = JSON.stringify(updates.excludedJobIds);
    if (updates.startDate !== undefined) dataToUpdate.startDate = updates.startDate;
    if (updates.endDate !== undefined) dataToUpdate.endDate = updates.endDate;

    await (db as any).launchOfferConfig?.upsert({
      where: { id: DEFAULT_LAUNCH_OFFER_CONFIG.id },
      create: {
        id: DEFAULT_LAUNCH_OFFER_CONFIG.id,
        campaignName: updates.campaignName || DEFAULT_LAUNCH_OFFER_CONFIG.campaignName,
        primaryHeadline: updates.primaryHeadline || DEFAULT_LAUNCH_OFFER_CONFIG.primaryHeadline,
        supportingMessage: updates.supportingMessage || DEFAULT_LAUNCH_OFFER_CONFIG.supportingMessage,
        badgeText: updates.badgeText || DEFAULT_LAUNCH_OFFER_CONFIG.badgeText,
        enabled: updates.enabled ?? DEFAULT_LAUNCH_OFFER_CONFIG.enabled,
        applyToAll: updates.applyToAll ?? DEFAULT_LAUNCH_OFFER_CONFIG.applyToAll,
        excludedJobIds: JSON.stringify(updates.excludedJobIds || []),
        startDate: updates.startDate || null,
        endDate: updates.endDate || null,
      },
      update: dataToUpdate,
    });

    return this.getCampaignConfig();
  }
}
