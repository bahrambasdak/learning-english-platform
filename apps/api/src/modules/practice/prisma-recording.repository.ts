import type { PrismaClient } from "../../generated/prisma/client.js";
import type { LearningSessionStatus } from "../../generated/prisma/enums.js";
import type {
  PersistedRecording,
  RecordingRepository,
  RecordingSummary,
} from "./recording.service.js";

const recordingSummarySelection = {
  id: true,
  mimeType: true,
  byteSize: true,
  durationSeconds: true,
  retentionStatus: true,
  createdAt: true,
} as const;

export class PrismaRecordingRepository implements RecordingRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findUploadableSession(
    userId: string,
    sessionId: string,
  ): Promise<{ id: string; status: LearningSessionStatus } | null> {
    return this.prisma.learningSession.findFirst({
      where: { id: sessionId, userId, deletedAt: null },
      select: { id: true, status: true },
    });
  }

  async createForDraftSession(input: {
    id: string;
    userId: string;
    sessionId: string;
    storageKey: string;
    mimeType: string;
    byteSize: number;
    durationSeconds: number;
  }): Promise<RecordingSummary | null> {
    return this.prisma.$transaction(async (transaction) => {
      const sessionUpdate = await transaction.learningSession.updateMany({
        where: {
          id: input.sessionId,
          userId: input.userId,
          status: "DRAFT",
          deletedAt: null,
        },
        data: { status: "RECORDING_UPLOADED" },
      });
      if (sessionUpdate.count !== 1) {
        return null;
      }

      return transaction.recording.create({
        data: {
          id: input.id,
          sessionId: input.sessionId,
          storageKey: input.storageKey,
          mimeType: input.mimeType,
          byteSize: input.byteSize,
          durationSeconds: input.durationSeconds,
        },
        select: recordingSummarySelection,
      });
    });
  }

  async findRecordingForUser(
    userId: string,
    recordingId: string,
  ): Promise<PersistedRecording | null> {
    return this.prisma.recording.findFirst({
      where: { id: recordingId, session: { is: { userId } } },
      select: {
        ...recordingSummarySelection,
        sessionId: true,
        storageKey: true,
      },
    });
  }

  async markDeletionPending(
    userId: string,
    recordingId: string,
  ): Promise<boolean> {
    const result = await this.prisma.recording.updateMany({
      where: {
        id: recordingId,
        session: { is: { userId } },
        retentionStatus: {
          in: ["AVAILABLE", "DELETION_PENDING", "DELETION_FAILED"],
        },
      },
      data: { retentionStatus: "DELETION_PENDING" },
    });
    return result.count === 1;
  }

  async markDeletionFailed(
    userId: string,
    recordingId: string,
  ): Promise<void> {
    await this.prisma.recording.updateMany({
      where: {
        id: recordingId,
        session: { is: { userId } },
        retentionStatus: "DELETION_PENDING",
      },
      data: { retentionStatus: "DELETION_FAILED" },
    });
  }

  async completeDeletion(
    userId: string,
    recordingId: string,
    deletedAt: Date,
  ): Promise<boolean> {
    return this.prisma.$transaction(async (transaction) => {
      const recording = await transaction.recording.findFirst({
        where: { id: recordingId, session: { is: { userId } } },
        select: { id: true, sessionId: true },
      });
      if (!recording) {
        return false;
      }

      const result = await transaction.recording.updateMany({
        where: {
          id: recordingId,
          retentionStatus: "DELETION_PENDING",
        },
        data: { retentionStatus: "DELETED", deletedAt },
      });
      if (result.count !== 1) {
        return false;
      }

      const remainingRecordings = await transaction.recording.count({
        where: {
          sessionId: recording.sessionId,
          retentionStatus: { in: ["AVAILABLE", "DELETION_PENDING", "DELETION_FAILED"] },
        },
      });
      if (remainingRecordings === 0) {
        await transaction.learningSession.updateMany({
          where: {
            id: recording.sessionId,
            userId,
            status: "RECORDING_UPLOADED",
            deletedAt: null,
          },
          data: { status: "DRAFT" },
        });
      }

      return true;
    });
  }
}
