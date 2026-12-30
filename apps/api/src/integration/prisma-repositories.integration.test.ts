import { randomUUID } from "node:crypto";
import { createHmac } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.js";
import { PrismaIdentityRepository } from "../modules/identity/prisma-identity.repository.js";
import { EmailAlreadyRegisteredError } from "../modules/identity/identity.service.js";
import { PrismaPracticeRepository } from "../modules/practice/prisma-practice.repository.js";
import { PrismaRecordingRepository } from "../modules/practice/prisma-recording.repository.js";
import { PrismaProfileRepository } from "../modules/profile/prisma-profile.repository.js";
import { PrismaIdentityRateLimiter } from "../modules/identity/identity-rate-limiter.js";

function getSafeTestDatabaseUrl(): string {
  const connectionString = process.env["TEST_DATABASE_URL"];
  if (!connectionString) {
    throw new Error(
      "Set TEST_DATABASE_URL to a dedicated local PostgreSQL test database.",
    );
  }

  const url = new URL(connectionString);
  const databaseName = decodeURIComponent(url.pathname.slice(1));
  const localHosts = new Set(["localhost", "127.0.0.1", "::1"]);
  const isLocal = localHosts.has(url.hostname);
  const isNamedAsTest = /(^|[-_])test($|[-_])/i.test(databaseName);
  if (!isLocal && !isNamedAsTest) {
    throw new Error(
      "Refusing to run integration tests: TEST_DATABASE_URL must target localhost or a database whose name includes 'test'.",
    );
  }

  return connectionString;
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({
    connectionString: getSafeTestDatabaseUrl(),
  }),
});
const identityRepository = new PrismaIdentityRepository(prisma);
const practiceRepository = new PrismaPracticeRepository(prisma);
const recordingRepository = new PrismaRecordingRepository(prisma);
const profileRepository = new PrismaProfileRepository(prisma);
const rateLimitSecret = "integration-test-rate-limit-secret-at-least-32";
const rateLimitKeys = new Set<string>();

let userId: string;
let scenarioId: string;
let trackedUserIds: string[];

describe("Prisma repository integration", () => {
  beforeAll(async () => {
    await prisma.$connect();
  });

  beforeEach(async () => {
    const user = await prisma.user.create({
      data: {
        email: `integration-${randomUUID()}@example.test`,
        passwordHash: "test-only-password-hash",
      },
      select: { id: true },
    });
    const scenario = await prisma.practiceScenario.create({
      data: {
        slug: `integration-${randomUUID()}`,
        title: "Integration test scenario",
        prompt: "Describe a project you worked on.",
        context: "Workplace communication",
        difficulty: "BEGINNER",
      },
      select: { id: true },
    });

    userId = user.id;
    scenarioId = scenario.id;
    trackedUserIds = [userId];
  });

  afterEach(async () => {
    if (rateLimitKeys.size > 0) {
      await prisma.authRateLimitBucket.deleteMany({
        where: { key: { in: [...rateLimitKeys] } },
      });
      rateLimitKeys.clear();
    }
    await prisma.recording.deleteMany({
      where: { session: { is: { userId: { in: trackedUserIds } } } },
    });
    await prisma.learningSession.deleteMany({
      where: { userId: { in: trackedUserIds } },
    });
    await prisma.userProfile.deleteMany({
      where: { userId: { in: trackedUserIds } },
    });
    await prisma.userSession.deleteMany({
      where: { userId: { in: trackedUserIds } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: trackedUserIds } },
    });
    await prisma.practiceScenario.deleteMany({
      where: { id: scenarioId },
    });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("persists verification tokens, activates users, and enforces unique emails", async () => {
    const email = `identity-${randomUUID()}@example.test`;
    const verificationTokenHash = randomUUID();
    const created = await identityRepository.createUnverifiedUser({
      email,
      passwordHash: "test-only-password-hash",
      verificationTokenHash,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });
    trackedUserIds.push(created.id);

    expect(created.emailVerifiedAt).toBeNull();
    expect(
      await identityRepository.findActiveSession(
        verificationTokenHash,
        new Date(),
      ),
    ).toBeNull();

    await expect(
      identityRepository.createUnverifiedUser({
        email,
        passwordHash: "another-test-hash",
        verificationTokenHash: randomUUID(),
        expiresAt: new Date(Date.now() + 60_000),
      }),
    ).rejects.toBeInstanceOf(EmailAlreadyRegisteredError);

    expect(
      await identityRepository.verifyEmail(
        verificationTokenHash,
        new Date(),
      ),
    ).toBe(true);
    expect(
      await identityRepository.verifyEmail(
        verificationTokenHash,
        new Date(),
      ),
    ).toBe(false);

    const sessionTokenHash = randomUUID();
    await identityRepository.createSession({
      userId: created.id,
      tokenHash: sessionTokenHash,
      expiresAt: new Date(Date.now() + 60_000),
    });
    expect(
      await identityRepository.findActiveSession(
        sessionTokenHash,
        new Date(),
      ),
    ).toEqual({ id: created.id, email });
    await identityRepository.revokeSession(sessionTokenHash, new Date());
    expect(
      await identityRepository.findActiveSession(
        sessionTokenHash,
        new Date(),
      ),
    ).toBeNull();
    expect(await prisma.user.count({ where: { email } })).toBe(1);
  });

  it("creates and lists sessions with ownership and recording relations", async () => {
    const created = await practiceRepository.createSession(userId, scenarioId);
    const ownSessions = await practiceRepository.listSessions({
      userId,
      skip: 0,
      take: 20,
    });
    const otherSessions = await practiceRepository.listSessions({
      userId: randomUUID(),
      skip: 0,
      take: 20,
    });

    expect(created.status).toBe("DRAFT");
    expect(created.recordings).toEqual([]);
    expect(ownSessions.items.map((session) => session.id)).toContain(created.id);
    expect(otherSessions.items).toEqual([]);
    expect(await practiceRepository.findSession(randomUUID(), created.id))
      .toBeNull();
    expect(await practiceRepository.findSession(userId, created.id))
      .toMatchObject({ id: created.id, scenario: { id: scenarioId } });
  });

  it("atomically uploads recording metadata and resets the session after deletion", async () => {
    const session = await practiceRepository.createSession(userId, scenarioId);
    const recordingId = randomUUID();
    const created = await recordingRepository.createForDraftSession({
      id: recordingId,
      userId,
      sessionId: session.id,
      storageKey: `${recordingId}.webm`,
      mimeType: "audio/webm",
      byteSize: 256,
      durationSeconds: 30,
    });

    expect(created).toMatchObject({
      id: recordingId,
      retentionStatus: "AVAILABLE",
    });
    expect(
      await recordingRepository.createForDraftSession({
        id: randomUUID(),
        userId,
        sessionId: session.id,
        storageKey: `${randomUUID()}.webm`,
        mimeType: "audio/webm",
        byteSize: 256,
        durationSeconds: 30,
      }),
    ).toBeNull();

    const uploadedSession = await practiceRepository.findSession(
      userId,
      session.id,
    );
    expect(uploadedSession?.status).toBe("RECORDING_UPLOADED");
    expect(uploadedSession?.recordings).toHaveLength(1);
    expect(
      await recordingRepository.findRecordingForUser(randomUUID(), recordingId),
    ).toBeNull();

    expect(
      await recordingRepository.markDeletionPending(userId, recordingId),
    ).toBe(true);
    expect(
      await recordingRepository.completeDeletion(
        userId,
        recordingId,
        new Date(),
      ),
    ).toBe(true);

    const deletedSession = await practiceRepository.findSession(
      userId,
      session.id,
    );
    expect(deletedSession?.status).toBe("DRAFT");
    expect(deletedSession?.recordings).toEqual([]);
  });

  it("persists profile updates without erasing unspecified fields", async () => {
    expect(await profileRepository.getProfile(userId)).toBeNull();

    await profileRepository.upsertProfile(userId, {
      targetLevel: "B2",
      primaryGoal: "TECHNICAL_INTERVIEW",
    });
    const updated = await profileRepository.upsertProfile(userId, {
      currentLevelEstimate: "B1",
    });

    expect(updated).toMatchObject({
      id: userId,
      currentLevelEstimate: "B1",
      targetLevel: "B2",
      primaryGoal: "TECHNICAL_INTERVIEW",
    });
    expect(await profileRepository.getProfile(userId)).toEqual(updated);
  });

  it("enforces atomic rate limits across independent API instances", async () => {
    const identifier = `127.0.0.1-${randomUUID()}`;
    const key = createHmac("sha256", rateLimitSecret)
      .update(`login:${identifier}`)
      .digest("hex");
    rateLimitKeys.add(key);
    const firstInstance = new PrismaIdentityRateLimiter(
      prisma,
      rateLimitSecret,
    );
    const secondInstance = new PrismaIdentityRateLimiter(
      prisma,
      rateLimitSecret,
    );

    const attempts = await Promise.all(
      Array.from({ length: 12 }, (_, index) =>
        (index % 2 === 0 ? firstInstance : secondInstance).consume(
          "login",
          identifier,
          5,
          60_000,
        ),
      ),
    );

    expect(attempts.filter(Boolean)).toHaveLength(5);
    expect(attempts.filter((allowed) => !allowed)).toHaveLength(7);
    expect(await prisma.authRateLimitBucket.count({ where: { key } })).toBe(1);
  });
});
