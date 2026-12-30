import type { PrismaClient } from "../../generated/prisma/client.js";
import {
  EmailAlreadyRegisteredError,
  type IdentityRepository,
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
      select: { id: true, email: true, status: true, passwordHash: true },
    });

    return user;
  }

  async createUserWithSession(input: {
    email: string;
    passwordHash: string;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<PersistedIdentityUser> {
    try {
      return await this.prisma.$transaction(async (transaction) => {
        const user = await transaction.user.create({
          data: {
            email: input.email,
            passwordHash: input.passwordHash,
          },
          select: { id: true, email: true, status: true },
        });
        await transaction.userSession.create({
          data: {
            userId: user.id,
            tokenHash: input.tokenHash,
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
        user: { select: { id: true, email: true, status: true } },
      },
    });

    if (
      !session ||
      session.revokedAt !== null ||
      session.expiresAt <= now ||
      session.user.status !== "ACTIVE"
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
