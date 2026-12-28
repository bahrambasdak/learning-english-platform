import type { LearningSessionStatus } from "../../generated/prisma/client.js";
import type {
  ListScenariosQuery,
  ListSessionsQuery,
} from "./practice.schemas.js";
import type { RecordingSummary } from "./recording.service.js";

export type PracticeDifficulty = "BEGINNER" | "INTERMEDIATE" | "ADVANCED";

export interface PracticeScenario {
  id: string;
  slug: string;
  title: string;
  prompt: string;
  context: string;
  difficulty: PracticeDifficulty;
}

export interface PracticeSession {
  id: string;
  status: LearningSessionStatus;
  scenario: PracticeScenario;
  recordings: RecordingSummary[];
  startedAt: Date;
  completedAt: Date | null;
  createdAt: Date;
}

export interface PaginatedResult<T> {
  items: T[];
  pagination: {
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
  };
}

interface ScenarioFilters {
  context?: string;
  difficulty?: PracticeDifficulty;
  skip: number;
  take: number;
}

interface SessionFilters {
  userId: string;
  status?: LearningSessionStatus;
  skip: number;
  take: number;
}

export interface PracticeRepository {
  listActiveScenarios(
    filters: ScenarioFilters,
  ): Promise<{ items: PracticeScenario[]; totalItems: number }>;
  findActiveScenario(id: string): Promise<PracticeScenario | null>;
  createSession(userId: string, scenarioId: string): Promise<PracticeSession>;
  listSessions(
    filters: SessionFilters,
  ): Promise<{ items: PracticeSession[]; totalItems: number }>;
  findSession(userId: string, id: string): Promise<PracticeSession | null>;
  updateSessionStatus(input: {
    userId: string;
    sessionId: string;
    expectedStatus: LearningSessionStatus;
    nextStatus: LearningSessionStatus;
    completedAt: Date | null;
  }): Promise<boolean>;
}

export interface PracticeServiceContract {
  listScenarios(
    query: ListScenariosQuery,
  ): Promise<PaginatedResult<PracticeScenario>>;
  createSession(userId: string, scenarioId: string): Promise<PracticeSession>;
  listSessions(
    userId: string,
    query: ListSessionsQuery,
  ): Promise<PaginatedResult<PracticeSession>>;
  getSession(userId: string, sessionId: string): Promise<PracticeSession>;
}

export class ScenarioNotFoundError extends Error {
  constructor() {
    super("The requested practice scenario is unavailable.");
    this.name = "ScenarioNotFoundError";
  }
}

export class PracticeSessionNotFoundError extends Error {
  constructor() {
    super("The requested practice session was not found.");
    this.name = "PracticeSessionNotFoundError";
  }
}

export class InvalidSessionTransitionError extends Error {
  constructor(
    currentStatus: LearningSessionStatus,
    nextStatus: LearningSessionStatus,
  ) {
    super(`Cannot transition a session from ${currentStatus} to ${nextStatus}.`);
    this.name = "InvalidSessionTransitionError";
  }
}

export class SessionStatusConflictError extends Error {
  constructor() {
    super("The practice session changed before its status could be updated.");
    this.name = "SessionStatusConflictError";
  }
}

const allowedSessionTransitions: Record<
  LearningSessionStatus,
  readonly LearningSessionStatus[]
> = {
  DRAFT: ["RECORDING_UPLOADED"],
  RECORDING_UPLOADED: ["TRANSCRIPTION_QUEUED"],
  TRANSCRIPTION_QUEUED: ["TRANSCRIBING"],
  TRANSCRIBING: ["TRANSCRIPTION_COMPLETED", "TRANSCRIPTION_FAILED"],
  TRANSCRIPTION_COMPLETED: ["ANALYSIS_QUEUED"],
  ANALYSIS_QUEUED: ["ANALYZING"],
  ANALYZING: ["COMPLETED", "ANALYSIS_FAILED", "PARTIALLY_FAILED"],
  COMPLETED: [],
  TRANSCRIPTION_FAILED: ["TRANSCRIPTION_QUEUED"],
  ANALYSIS_FAILED: ["ANALYSIS_QUEUED"],
  PARTIALLY_FAILED: ["ANALYSIS_QUEUED"],
};

export function canTransitionSession(
  currentStatus: LearningSessionStatus,
  nextStatus: LearningSessionStatus,
): boolean {
  return allowedSessionTransitions[currentStatus].includes(nextStatus);
}

export class PracticeService implements PracticeServiceContract {
  constructor(
    private readonly repository: PracticeRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async listScenarios(
    query: ListScenariosQuery,
  ): Promise<PaginatedResult<PracticeScenario>> {
    const result = await this.repository.listActiveScenarios({
      ...(query.context ? { context: query.context } : {}),
      ...(query.difficulty ? { difficulty: query.difficulty } : {}),
      skip: getOffset(query.page, query.pageSize),
      take: query.pageSize,
    });

    return paginate(result.items, result.totalItems, query.page, query.pageSize);
  }

  async createSession(
    userId: string,
    scenarioId: string,
  ): Promise<PracticeSession> {
    const scenario = await this.repository.findActiveScenario(scenarioId);
    if (!scenario) {
      throw new ScenarioNotFoundError();
    }

    return this.repository.createSession(userId, scenario.id);
  }

  async listSessions(
    userId: string,
    query: ListSessionsQuery,
  ): Promise<PaginatedResult<PracticeSession>> {
    const result = await this.repository.listSessions({
      userId,
      ...(query.status ? { status: query.status } : {}),
      skip: getOffset(query.page, query.pageSize),
      take: query.pageSize,
    });

    return paginate(result.items, result.totalItems, query.page, query.pageSize);
  }

  async getSession(userId: string, sessionId: string): Promise<PracticeSession> {
    const session = await this.repository.findSession(userId, sessionId);
    if (!session) {
      throw new PracticeSessionNotFoundError();
    }
    return session;
  }

  async transitionSessionStatus(
    userId: string,
    sessionId: string,
    nextStatus: LearningSessionStatus,
  ): Promise<void> {
    const session = await this.getSession(userId, sessionId);
    if (!canTransitionSession(session.status, nextStatus)) {
      throw new InvalidSessionTransitionError(session.status, nextStatus);
    }

    const updated = await this.repository.updateSessionStatus({
      userId,
      sessionId,
      expectedStatus: session.status,
      nextStatus,
      completedAt: nextStatus === "COMPLETED" ? this.now() : null,
    });
    if (!updated) {
      throw new SessionStatusConflictError();
    }
  }
}

function getOffset(page: number, pageSize: number): number {
  return (page - 1) * pageSize;
}

function paginate<T>(
  items: T[],
  totalItems: number,
  page: number,
  pageSize: number,
): PaginatedResult<T> {
  return {
    items,
    pagination: {
      page,
      pageSize,
      totalItems,
      totalPages: Math.ceil(totalItems / pageSize),
    },
  };
}
