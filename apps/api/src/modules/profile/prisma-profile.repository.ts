import type { PrismaClient } from "../../generated/prisma/client.js";
import type {
  CefrEstimate,
  PrimaryLearningGoal,
  ProfileRepository,
  UserProfile,
} from "./profile.service.js";

export class PrismaProfileRepository implements ProfileRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async getProfile(userId: string): Promise<UserProfile | null> {
    const profile = await this.prisma.userProfile.findUnique({
      where: { userId },
    });
    return profile
      ? {
          id: profile.userId,
          currentLevelEstimate: profile.currentLevelEstimate as CefrEstimate | null,
          targetLevel: profile.targetLevel as CefrEstimate | null,
          primaryGoal: profile.primaryGoal as PrimaryLearningGoal | null,
          updatedAt: profile.updatedAt,
        }
      : null;
  }

  async upsertProfile(
    userId: string,
    input: {
      currentLevelEstimate?: CefrEstimate;
      targetLevel?: CefrEstimate;
      primaryGoal?: PrimaryLearningGoal;
    },
  ): Promise<UserProfile> {
    const profile = await this.prisma.userProfile.upsert({
      where: { userId },
      create: { userId, ...input },
      update: input,
    });
    return {
      id: profile.userId,
      currentLevelEstimate: profile.currentLevelEstimate as CefrEstimate | null,
      targetLevel: profile.targetLevel as CefrEstimate | null,
      primaryGoal: profile.primaryGoal as PrimaryLearningGoal | null,
      updatedAt: profile.updatedAt,
    };
  }
}
