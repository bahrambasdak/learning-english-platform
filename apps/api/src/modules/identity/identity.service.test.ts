import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  EmailAlreadyRegisteredError,
  IdentityService,
  InvalidActionTokenError,
  InvalidCredentialsError,
  hashSessionToken,
  type IdentityActionTokenPurpose,
  type IdentityRepository,
  type IdentityUser,
  type IdentityUserWithCredentials,
  type PersistedIdentityUser,
} from "./identity.service.js";
import type { IdentityEmailSender } from "./identity-email-sender.js";

class InMemoryIdentityRepository implements IdentityRepository {
  readonly users = new Map<string, IdentityUserWithCredentials>();
  readonly sessions = new Map<
    string,
    { userId: string; expiresAt: Date; revokedAt: Date | null }
  >();
  readonly actionTokens = new Map<
    string,
    {
      userId: string;
      purpose: IdentityActionTokenPurpose;
      expiresAt: Date;
      usedAt: Date | null;
      createdAt: Date;
    }
  >();

  async findUserByEmail(
    email: string,
  ): Promise<IdentityUserWithCredentials | null> {
    return this.users.get(email) ?? null;
  }

  async createUnverifiedUser(input: {
    email: string;
    passwordHash: string;
    verificationTokenHash: string;
    expiresAt: Date;
  }): Promise<PersistedIdentityUser> {
    if (this.users.has(input.email)) {
      throw new EmailAlreadyRegisteredError();
    }
    const user: IdentityUserWithCredentials = {
      id: randomUUID(),
      email: input.email,
      status: "ACTIVE",
      emailVerifiedAt: null,
      passwordHash: input.passwordHash,
    };
    this.users.set(user.email, user);
    this.actionTokens.set(input.verificationTokenHash, {
      userId: user.id,
      purpose: "EMAIL_VERIFICATION",
      expiresAt: input.expiresAt,
      usedAt: null,
      createdAt: new Date(),
    });
    return user;
  }

  async createActionToken(input: {
    userId: string;
    purpose: IdentityActionTokenPurpose;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<void> {
    for (const token of this.actionTokens.values()) {
      if (
        token.userId === input.userId &&
        token.purpose === input.purpose &&
        token.usedAt === null
      ) {
        token.usedAt = new Date();
      }
    }
    this.actionTokens.set(input.tokenHash, {
      userId: input.userId,
      purpose: input.purpose,
      expiresAt: input.expiresAt,
      usedAt: null,
      createdAt: new Date(),
    });
  }

  async hasRecentActionToken(
    userId: string,
    purpose: IdentityActionTokenPurpose,
    since: Date,
  ): Promise<boolean> {
    return [...this.actionTokens.values()].some(
      (token) =>
        token.userId === userId &&
        token.purpose === purpose &&
        token.createdAt >= since,
    );
  }

  async verifyEmail(tokenHash: string, now: Date): Promise<boolean> {
    const token = this.actionTokens.get(tokenHash);
    const user = [...this.users.values()].find(
      (candidate) => candidate.id === token?.userId,
    );
    if (
      !token ||
      token.purpose !== "EMAIL_VERIFICATION" ||
      token.usedAt ||
      token.expiresAt <= now ||
      !user ||
      user.emailVerifiedAt
    ) {
      return false;
    }
    token.usedAt = now;
    user.emailVerifiedAt = now;
    return true;
  }

  async resetPassword(
    tokenHash: string,
    passwordHash: string,
    now: Date,
  ): Promise<boolean> {
    const token = this.actionTokens.get(tokenHash);
    const user = [...this.users.values()].find(
      (candidate) => candidate.id === token?.userId,
    );
    if (
      !token ||
      token.purpose !== "PASSWORD_RESET" ||
      token.usedAt ||
      token.expiresAt <= now ||
      !user ||
      !user.emailVerifiedAt
    ) {
      return false;
    }
    token.usedAt = now;
    user.passwordHash = passwordHash;
    for (const session of this.sessions.values()) {
      if (session.userId === user.id && session.revokedAt === null) {
        session.revokedAt = now;
      }
    }
    return true;
  }

  async revokeActionToken(tokenHash: string, usedAt: Date): Promise<void> {
    const token = this.actionTokens.get(tokenHash);
    if (token && !token.usedAt) {
      token.usedAt = usedAt;
    }
  }

  async deleteExpiredActionTokens(now: Date): Promise<number> {
    let deleted = 0;
    for (const [tokenHash, token] of this.actionTokens) {
      if (token.expiresAt <= now) {
        this.actionTokens.delete(tokenHash);
        deleted += 1;
      }
    }
    return deleted;
  }

  async createSession(input: {
    userId: string;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<void> {
    this.sessions.set(input.tokenHash, {
      userId: input.userId,
      expiresAt: input.expiresAt,
      revokedAt: null,
    });
  }

  async findActiveSession(
    tokenHash: string,
    now: Date,
  ): Promise<IdentityUser | null> {
    const session = this.sessions.get(tokenHash);
    if (!session || session.revokedAt || session.expiresAt <= now) {
      return null;
    }
    const user = [...this.users.values()].find(
      (candidate) => candidate.id === session.userId,
    );
    return user?.status === "ACTIVE" && user.emailVerifiedAt
      ? { id: user.id, email: user.email }
      : null;
  }

  async revokeSession(tokenHash: string, revokedAt: Date): Promise<void> {
    const session = this.sessions.get(tokenHash);
    if (session) {
      session.revokedAt = revokedAt;
    }
  }

  async deleteExpiredSessions(now: Date): Promise<number> {
    let deleted = 0;
    for (const [tokenHash, session] of this.sessions) {
      if (session.expiresAt <= now) {
        this.sessions.delete(tokenHash);
        deleted += 1;
      }
    }
    return deleted;
  }
}

class RecordingIdentityEmailSender implements IdentityEmailSender {
  readonly verificationUrls: string[] = [];
  readonly resetUrls: string[] = [];
  failDelivery = false;

  async sendVerificationEmail(_email: string, url: string): Promise<void> {
    if (this.failDelivery) {
      throw new Error("SMTP failure");
    }
    this.verificationUrls.push(url);
  }

  async sendPasswordResetEmail(_email: string, url: string): Promise<void> {
    if (this.failDelivery) {
      throw new Error("SMTP failure");
    }
    this.resetUrls.push(url);
  }
}

function createService(
  repository: InMemoryIdentityRepository,
  emailSender = new RecordingIdentityEmailSender(),
  now = () => new Date("2026-01-01T00:00:00.000Z"),
  createToken = () => randomUUID().replaceAll("-", "").padEnd(32, "a"),
) {
  return new IdentityService(
    repository,
    emailSender,
    "https://learning.example",
    now,
    createToken,
  );
}

describe("IdentityService", () => {
  it("requires a single-use email verification token before login", async () => {
    const repository = new InMemoryIdentityRepository();
    const emailSender = new RecordingIdentityEmailSender();
    const service = createService(repository, emailSender);

    await service.register(" Learner@Example.com ", "a-secure-password");
    const user = repository.users.get("learner@example.com");
    const verificationToken = new URL(emailSender.verificationUrls[0]!).searchParams.get(
      "token",
    )!;
    const tokenHash = hashSessionToken(verificationToken);

    expect(user?.emailVerifiedAt).toBeNull();
    expect(repository.actionTokens.has(verificationToken)).toBe(false);
    expect(repository.actionTokens.has(tokenHash)).toBe(true);
    await expect(
      service.login("learner@example.com", "a-secure-password"),
    ).rejects.toBeInstanceOf(InvalidCredentialsError);

    await service.verifyEmail(verificationToken);
    expect(user?.emailVerifiedAt).toBeInstanceOf(Date);
    await expect(service.verifyEmail(verificationToken)).rejects.toBeInstanceOf(
      InvalidActionTokenError,
    );
    const loggedIn = await service.login(
      "LEARNER@example.com",
      "a-secure-password",
    );
    expect(await service.getSessionUser(loggedIn.sessionToken)).toEqual(
      loggedIn.user,
    );
  });

  it("resets a verified user's password, consumes the token, and revokes sessions", async () => {
    const repository = new InMemoryIdentityRepository();
    const emailSender = new RecordingIdentityEmailSender();
    const service = createService(repository, emailSender);

    await service.register("learner@example.com", "a-secure-password");
    const verificationToken = new URL(emailSender.verificationUrls[0]!).searchParams.get(
      "token",
    )!;
    await service.verifyEmail(verificationToken);
    const session = await service.login(
      "learner@example.com",
      "a-secure-password",
    );

    await service.requestPasswordReset("LEARNER@example.com");
    const resetToken = new URL(emailSender.resetUrls[0]!).searchParams.get(
      "token",
    )!;
    await service.resetPassword(resetToken, "a-new-secure-password");

    expect(await service.getSessionUser(session.sessionToken)).toBeNull();
    await expect(service.resetPassword(resetToken, "another-password-long"))
      .rejects.toBeInstanceOf(InvalidActionTokenError);
    await expect(
      service.login("learner@example.com", "a-secure-password"),
    ).rejects.toBeInstanceOf(InvalidCredentialsError);
    await expect(
      service.login("learner@example.com", "a-new-secure-password"),
    ).resolves.toMatchObject({ user: session.user });
  });

  it("does not reveal existing accounts during registration and handles delivery failure safely", async () => {
    const repository = new InMemoryIdentityRepository();
    const emailSender = new RecordingIdentityEmailSender();
    const service = createService(repository, emailSender);

    await service.register("learner@example.com", "a-secure-password");
    const userCount = repository.users.size;
    const sentCount = emailSender.verificationUrls.length;
    await service.register("LEARNER@example.com", "another-password-long");

    expect(repository.users.size).toBe(userCount);
    expect(emailSender.verificationUrls).toHaveLength(sentCount);

    const anotherSender = new RecordingIdentityEmailSender();
    anotherSender.failDelivery = true;
    const failingService = createService(
      repository,
      anotherSender,
      () => new Date("2026-01-01T00:05:00.000Z"),
    );
    await expect(
      failingService.register("delivery-failure@example.com", "a-secure-password"),
    ).rejects.toThrow("SMTP failure");
    expect(
      [...repository.actionTokens.values()].some(
        (token) =>
          token.userId ===
            repository.users.get("delivery-failure@example.com")?.id &&
          token.usedAt !== null,
      ),
    ).toBe(true);
  });
});
