import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  EmailAlreadyRegisteredError,
  IdentityService,
  InvalidCredentialsError,
  hashSessionToken,
  type IdentityRepository,
  type IdentityUser,
  type IdentityUserWithCredentials,
  type PersistedIdentityUser,
} from "./identity.service.js";

class InMemoryIdentityRepository implements IdentityRepository {
  readonly users = new Map<string, IdentityUserWithCredentials>();
  readonly sessions = new Map<
    string,
    { userId: string; expiresAt: Date; revokedAt: Date | null }
  >();

  async findUserByEmail(
    email: string,
  ): Promise<IdentityUserWithCredentials | null> {
    return this.users.get(email) ?? null;
  }

  async createUserWithSession(input: {
    email: string;
    passwordHash: string;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<PersistedIdentityUser> {
    const user = {
      id: randomUUID(),
      email: input.email,
      passwordHash: input.passwordHash,
      status: "ACTIVE" as const,
    };
    this.users.set(user.email, user);
    await this.createSession({
      userId: user.id,
      tokenHash: input.tokenHash,
      expiresAt: input.expiresAt,
    });
    return user;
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
    return user?.status === "ACTIVE"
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

describe("IdentityService", () => {
  it("normalizes email, hashes the password, and stores only a session token hash", async () => {
    const repository = new InMemoryIdentityRepository();
    const now = new Date("2026-01-01T00:00:00.000Z");
    const service = new IdentityService(
      repository,
      () => now,
      () => Buffer.alloc(32, 2).toString("base64url"),
    );

    const result = await service.register(
      " Learner@Example.com ",
      "a-secure-password",
    );
    const storedUser = repository.users.get("learner@example.com");
    const storedSession = repository.sessions.get(
      hashSessionToken(result.sessionToken),
    );

    expect(result.user.email).toBe("learner@example.com");
    expect(storedUser?.passwordHash).toMatch(/^scrypt\$v1\$/);
    expect(storedUser?.passwordHash).not.toContain("a-secure-password");
    expect(storedSession).toBeDefined();
    expect(repository.sessions.has(result.sessionToken)).toBe(false);
    expect(await service.getSessionUser(result.sessionToken)).toEqual(
      result.user,
    );
  });

  it("authenticates a registered user and persists a new session", async () => {
    const repository = new InMemoryIdentityRepository();
    const now = new Date("2026-01-01T00:00:00.000Z");
    let tokenNumber = 0;
    const service = new IdentityService(
      repository,
      () => now,
      () => Buffer.alloc(32, ++tokenNumber).toString("base64url"),
    );

    const registered = await service.register(
      "learner@example.com",
      "a-secure-password",
    );
    const loggedIn = await service.login(
      "LEARNER@example.com",
      "a-secure-password",
    );

    expect(loggedIn.user).toEqual(registered.user);
    expect(loggedIn.sessionToken).not.toBe(registered.sessionToken);
    expect(repository.sessions.size).toBe(2);
    expect(await service.getSessionUser(loggedIn.sessionToken)).toEqual(
      registered.user,
    );
  });

  it("rejects duplicate registration and invalid credentials", async () => {
    const repository = new InMemoryIdentityRepository();
    const service = new IdentityService(repository);

    await service.register("learner@example.com", "a-secure-password");
    await expect(
      service.register("LEARNER@example.com", "another-secure-password"),
    ).rejects.toBeInstanceOf(EmailAlreadyRegisteredError);
    await expect(
      service.login("learner@example.com", "incorrect-password"),
    ).rejects.toBeInstanceOf(InvalidCredentialsError);
    await expect(
      service.login("missing@example.com", "incorrect-password"),
    ).rejects.toBeInstanceOf(InvalidCredentialsError);
  });

  it("revokes a session on logout and rejects it afterward", async () => {
    const repository = new InMemoryIdentityRepository();
    const now = new Date("2026-01-01T00:00:00.000Z");
    const sessionToken = Buffer.alloc(32, 3).toString("base64url");
    const service = new IdentityService(
      repository,
      () => now,
      () => sessionToken,
    );

    await service.register("learner@example.com", "a-secure-password");
    await service.logout(sessionToken);

    expect(await service.getSessionUser(sessionToken)).toBeNull();
  });
});
