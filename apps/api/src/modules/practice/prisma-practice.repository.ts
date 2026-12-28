import type { PrismaClient } from "../../generated/prisma/client.js";
import type {
  LearningSessionStatus,
  PracticeDifficulty as PrismaPracticeDifficulty,
} from "../../generated/prisma/enums.js";
import type {
  PracticeRepository,
  PracticeScenario,
  PracticeSession,
} from "./practice.service.js";

const scenarioSelection = {
  id: true,
  slug: true,
  title: true,
  prompt: true,
  context: true,
  difficulty: true,
} as const;

const sessionSelection = {
  id: true,
  status: true,
  startedAt: true,
  completedAt: true,
  createdAt: true,
  scenario: { select: scenarioSelection },
  recordings: {
    where: { retentionStatus: { not: "DELETED" } },
    select: {
      id: true,
      mimeType: true,
      byteSize: true,
      durationSeconds: true,
      retentionStatus: true,
      createdAt: true,
    },
    orderBy: { createdAt: "asc" },
  },
} as const;

export class PrismaPracticeRepository implements PracticeRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async listActiveScenarios(filters: {
    context?: string;
    difficulty?: PrismaPracticeDifficulty;
    skip: number;
    take: number;
  }): Promise<{ items: PracticeScenario[]; totalItems: number }> {
    const where = {
      status: "ACTIVE" as const,
      ...(filters.context
        ? { context: { contains: filters.context, mode: "insensitive" as const } }
        : {}),
      ...(filters.difficulty ? { difficulty: filters.difficulty } : {}),
    };
    const [items, totalItems] = await this.prisma.$transaction([
      this.prisma.practiceScenario.findMany({
        where,
        select: scenarioSelection,
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        skip: filters.skip,
        take: filters.take,
      }),
      this.prisma.practiceScenario.count({ where }),
    ]);

    return { items, totalItems };
  }

  async findActiveScenario(id: string): Promise<PracticeScenario | null> {
    return this.prisma.practiceScenario.findFirst({
      where: { id, status: "ACTIVE" },
      select: scenarioSelection,
    });
  }

  async createSession(
    userId: string,
    scenarioId: string,
  ): Promise<PracticeSession> {
    return this.prisma.learningSession.create({
      data: { userId, scenarioId },
      select: sessionSelection,
    });
  }

  async listSessions(filters: {
    userId: string;
    status?: LearningSessionStatus;
    skip: number;
    take: number;
  }): Promise<{ items: PracticeSession[]; totalItems: number }> {
    const where = {
      userId: filters.userId,
      deletedAt: null,
      ...(filters.status ? { status: filters.status } : {}),
    };
    const [items, totalItems] = await this.prisma.$transaction([
      this.prisma.learningSession.findMany({
        where,
        select: sessionSelection,
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        skip: filters.skip,
        take: filters.take,
      }),
      this.prisma.learningSession.count({ where }),
    ]);

    return { items, totalItems };
  }

  async findSession(
    userId: string,
    id: string,
  ): Promise<PracticeSession | null> {
    return this.prisma.learningSession.findFirst({
      where: { id, userId, deletedAt: null },
      select: sessionSelection,
    });
  }

  async updateSessionStatus(input: {
    userId: string;
    sessionId: string;
    expectedStatus: LearningSessionStatus;
    nextStatus: LearningSessionStatus;
    completedAt: Date | null;
  }): Promise<boolean> {
    const result = await this.prisma.learningSession.updateMany({
      where: {
        id: input.sessionId,
        userId: input.userId,
        status: input.expectedStatus,
        deletedAt: null,
      },
      data: {
        status: input.nextStatus,
        completedAt: input.completedAt,
      },
    });
    return result.count === 1;
  }
}
