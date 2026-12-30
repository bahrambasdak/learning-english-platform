import type { PrismaClient } from "../../generated/prisma/client.js";
import {
  EmailAlreadyRegisteredError,
  type IdentityRepository,
  type IdentityActionTokenPurpose,
  type IdentityUser,
  type IdentityUserWithCredentials,
  type PersistedIdentityUser,
} from "./identity.service.js";

export class PrismaIdentityRepository implements IdentityRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findUserByEmail(
    email: string,
  ): Promise<IdentityUserWithCredentials | null> {
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        status: true,
        passwordHash: true,
        emailVerifiedAt: true,
      },
    });

    return user;
  }

  async createUnverifiedUser(input: {
    email: string;
    passwordHash: string;
    verificationTokenHash: string;
    expiresAt: Date;
  }): Promise<PersistedIdentityUser> {
    try {
      return await this.prisma.$transaction(async (transaction) => {
        const user = await transaction.user.create({
          data: {
            email: input.email,
            passwordHash: input.passwordHash,
          },
          select: {
            id: true,
            email: true,
            status: true,
            emailVerifiedAt: true,
          },
        });
        await transaction.identityActionToken.create({
          data: {
            userId: user.id,
            purpose: "EMAIL_VERIFICATION",
            tokenHash: input.verificationTokenHash,
            expiresAt: input.expiresAt,
          },
        });
        return user;
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new EmailAlreadyRegisteredError();
      }
      throw error;
    }
  }

  async createActionToken(input: {
    userId: string;
    purpose: IdentityActionTokenPurpose;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<void> {
    await this.prisma.$transaction(async (transaction) => {
      await transaction.identityActionToken.updateMany({
        where: {
          userId: input.userId,
          purpose: input.purpose,
          usedAt: null,
        },
        data: { usedAt: new Date() },
      });
      await transaction.identityActionToken.create({ data: input });
    });
  }

  async hasRecentActionToken(
    userId: string,
    purpose: IdentityActionTokenPurpose,
    since: Date,
  ): Promise<boolean> {
    const token = await this.prisma.identityActionToken.findFirst({
      where: { userId, purpose, createdAt: { gte: since } },
      select: { id: true },
    });
    return token !== null;
  }

  async verifyEmail(tokenHash: string, now: Date): Promise<boolean> {
    return this.prisma.$transaction(async (transaction) => {
      const token = await transaction.identityActionToken.findFirst({
        where: {
          tokenHash,
          purpose: "EMAIL_VERIFICATION",
          usedAt: null,
          expiresAt: { gt: now },
          user: { is: { status: "ACTIVE", emailVerifiedAt: null } },
        },
        select: { id: true, userId: true },
      });
      if (!token) {
        return false;
      }

      const claimed = await transaction.identityActionToken.updateMany({
        where: { id: token.id, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      if (claimed.count !== 1) {
        return false;
      }

      const updated = await transaction.user.updateMany({
        where: {
          id: token.userId,
          status: "ACTIVE",
          emailVerifiedAt: null,
        },
        data: { emailVerifiedAt: now },
      });
      return updated.count === 1;
    });
  }

  async resetPassword(
    tokenHash: string,
    passwordHash: string,
    now: Date,
  ): Promise<boolean> {
    return this.prisma.$transaction(async (transaction) => {
      const token = await transaction.identityActionToken.findFirst({
        where: {
          tokenHash,
          purpose: "PASSWORD_RESET",
          usedAt: null,
          expiresAt: { gt: now },
          user: { is: { status: "ACTIVE", emailVerifiedAt: { not: null } } },
        },
        select: { id: true, userId: true },
      });
      if (!token) {
        return false;
      }

      const claimed = await transaction.identityActionToken.updateMany({
        where: { id: token.id, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      if (claimed.count !== 1) {
        return false;
      }

      await transaction.user.update({
        where: { id: token.userId },
        data: { passwordHash },
      });
      await transaction.userSession.updateMany({
        where: { userId: token.userId, revokedAt: null },
        data: { revokedAt: now },
      });
      return true;
    });
  }

  async revokeActionToken(tokenHash: string, usedAt: Date): Promise<void> {
    await this.prisma.identityActionToken.updateMany({
      where: { tokenHash, usedAt: null },
      data: { usedAt },
    });
  }

  async deleteExpiredActionTokens(now: Date): Promise<number> {
    const result = await this.prisma.identityActionToken.deleteMany({
      where: { expiresAt: { lte: now } },
    });
    return result.count;
  }

  async createSession(input: {
    userId: string;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<void> {
    await this.prisma.userSession.create({ data: input });
  }

  async findActiveSession(
    tokenHash: string,
    now: Date,
  ): Promise<IdentityUser | null> {
    const session = await this.prisma.userSession.findUnique({
      where: { tokenHash },
      select: {
        expiresAt: true,
        revokedAt: true,
        user: {
          select: {
            id: true,
            email: true,
            status: true,
            emailVerifiedAt: true,
          },
        },
      },
    });

    if (
      !session ||
      session.revokedAt !== null ||
      session.expiresAt <= now ||
      session.user.status !== "ACTIVE" ||
      session.user.emailVerifiedAt === null
    ) {
      return null;
    }

    return { id: session.user.id, email: session.user.email };
  }

  async revokeSession(tokenHash: string, revokedAt: Date): Promise<void> {
    await this.prisma.userSession.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt },
    });
  }

  async deleteExpiredSessions(now: Date): Promise<number> {
    const result = await this.prisma.userSession.deleteMany({
      where: { expiresAt: { lte: now } },
    });
    return result.count;
  }
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}
