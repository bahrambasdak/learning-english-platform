import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { LearningSessionStatus } from "../../generated/prisma/client.js";
import {
  InvalidSessionTransitionError,
  PracticeSessionNotFoundError,
  PracticeService,
  ScenarioNotFoundError,
  SessionStatusConflictError,
  canTransitionSession,
  type PracticeRepository,
  type PracticeScenario,
  type PracticeSession,
} from "./practice.service.js";

const userId = randomUUID();
const scenario: PracticeScenario = {
  id: randomUUID(),
  slug: "professional-introduction",
  title: "Introduce yourself professionally",
  prompt: "Introduce yourself and describe your role.",
  context: "Workplace communication",
  difficulty: "BEGINNER",
};

class InMemoryPracticeRepository implements PracticeRepository {
  readonly sessions = new Map<string, PracticeSession>();
  activeScenario: PracticeScenario | null = scenario;
  updateSessionStatusResult = true;

  async listActiveScenarios(filters: {
    context?: string;
    difficulty?: "BEGINNER" | "INTERMEDIATE" | "ADVANCED";
    skip: number;
    take: number;
  }): Promise<{ items: PracticeScenario[]; totalItems: number }> {
    const matches = this.activeScenario &&
      (!filters.context ||
        this.activeScenario.context
          .toLowerCase()
          .includes(filters.context.toLowerCase())) &&
      (!filters.difficulty ||
        this.activeScenario.difficulty === filters.difficulty)
      ? [this.activeScenario]
      : [];
    return {
      items: matches.slice(filters.skip, filters.skip + filters.take),
      totalItems: matches.length,
    };
  }

  async findActiveScenario(id: string): Promise<PracticeScenario | null> {
    return this.activeScenario?.id === id ? this.activeScenario : null;
  }

  async createSession(
    sessionUserId: string,
    scenarioId: string,
  ): Promise<PracticeSession> {
    const created: PracticeSession = {
      id: randomUUID(),
      status: "DRAFT",
      scenario: { ...scenario, id: scenarioId },
      recordings: [],
      startedAt: new Date("2026-01-01T00:00:00.000Z"),
      completedAt: null,
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
    };
    this.sessions.set(`${sessionUserId}:${created.id}`, created);
    return created;
  }

  async listSessions(filters: {
    userId: string;
    status?: LearningSessionStatus;
    skip: number;
    take: number;
  }): Promise<{ items: PracticeSession[]; totalItems: number }> {
    const matching = [...this.sessions.entries()]
      .filter(([key, session]) =>
        key.startsWith(`${filters.userId}:`) &&
        (!filters.status || session.status === filters.status),
      )
      .map(([, session]) => session);
    return {
      items: matching.slice(filters.skip, filters.skip + filters.take),
      totalItems: matching.length,
    };
  }

  async findSession(
    sessionUserId: string,
    id: string,
  ): Promise<PracticeSession | null> {
    return this.sessions.get(`${sessionUserId}:${id}`) ?? null;
  }

  async updateSessionStatus(input: {
    userId: string;
    sessionId: string;
    expectedStatus: LearningSessionStatus;
    nextStatus: LearningSessionStatus;
    completedAt: Date | null;
  }): Promise<boolean> {
    const key = `${input.userId}:${input.sessionId}`;
    const session = this.sessions.get(key);
    if (
      !this.updateSessionStatusResult ||
      !session ||
      session.status !== input.expectedStatus
    ) {
      return false;
    }

    this.sessions.set(key, {
      ...session,
      status: input.nextStatus,
      completedAt: input.completedAt,
    });
    return true;
  }
}

describe("PracticeService", () => {
  it("only starts sessions from an active scenario and initializes them as drafts", async () => {
    const repository = new InMemoryPracticeRepository();
    const service = new PracticeService(repository);

    const created = await service.createSession(userId, scenario.id);

    expect(created.status).toBe("DRAFT");
    expect(created.scenario.id).toBe(scenario.id);
    repository.activeScenario = null;
    await expect(
      service.createSession(userId, scenario.id),
    ).rejects.toBeInstanceOf(ScenarioNotFoundError);
  });

  it("paginates active scenarios and scopes session history to its owner", async () => {
    const repository = new InMemoryPracticeRepository();
    const service = new PracticeService(repository);
    const created = await service.createSession(userId, scenario.id);

    const scenarios = await service.listScenarios({ page: 1, pageSize: 1 });
    const ownSessions = await service.listSessions(userId, {
      page: 1,
      pageSize: 10,
    });
    const otherSessions = await service.listSessions(randomUUID(), {
      page: 1,
      pageSize: 10,
    });

    expect(scenarios.pagination).toEqual({
      page: 1,
      pageSize: 1,
      totalItems: 1,
      totalPages: 1,
    });
    expect(ownSessions.items).toEqual([created]);
    expect(otherSessions.items).toEqual([]);
    await expect(
      service.getSession(randomUUID(), created.id),
    ).rejects.toBeInstanceOf(PracticeSessionNotFoundError);
  });

  it("allows only documented monotonic status transitions", async () => {
    const repository = new InMemoryPracticeRepository();
    const service = new PracticeService(
      repository,
      () => new Date("2026-01-02T00:00:00.000Z"),
    );
    const created = await service.createSession(userId, scenario.id);

    expect(canTransitionSession("DRAFT", "RECORDING_UPLOADED")).toBe(true);
    expect(canTransitionSession("DRAFT", "COMPLETED")).toBe(false);
    await service.transitionSessionStatus(
      userId,
      created.id,
      "RECORDING_UPLOADED",
    );
    await expect(
      service.transitionSessionStatus(userId, created.id, "COMPLETED"),
    ).rejects.toBeInstanceOf(InvalidSessionTransitionError);
  });

  it("reports a conflict when the session status changed concurrently", async () => {
    const repository = new InMemoryPracticeRepository();
    repository.updateSessionStatusResult = false;
    const service = new PracticeService(repository);
    const created = await service.createSession(userId, scenario.id);

    await expect(
      service.transitionSessionStatus(
        userId,
        created.id,
        "RECORDING_UPLOADED",
      ),
    ).rejects.toBeInstanceOf(SessionStatusConflictError);
  });
});
