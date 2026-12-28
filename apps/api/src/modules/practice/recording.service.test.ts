import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { LearningSessionStatus } from "../../generated/prisma/client.js";
import {
  MAX_RECORDING_BYTES,
  MAX_RECORDING_DURATION_SECONDS,
} from "./recording.constants.js";
import {
  InvalidRecordingError,
  RecordingNotFoundError,
  RecordingService,
  RecordingSessionConflictError,
  RecordingSessionNotFoundError,
  RecordingTooLargeError,
  UnsupportedRecordingTypeError,
  type PersistedRecording,
  type RecordingRepository,
  type RecordingSummary,
} from "./recording.service.js";
import {
  RecordingStorageError,
  type RecordingStorage,
} from "./recording-storage.js";

class InMemoryRecordingRepository implements RecordingRepository {
  status: LearningSessionStatus = "DRAFT";
  sessionExists = true;
  allowCreate = true;
  readonly recordings = new Map<string, PersistedRecording>();
  readonly owners = new Map<string, string>();

  async findUploadableSession(
    _userId: string,
    sessionId: string,
  ): Promise<{ id: string; status: LearningSessionStatus } | null> {
    return this.sessionExists ? { id: sessionId, status: this.status } : null;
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
    if (!this.allowCreate || this.status !== "DRAFT") {
      return null;
    }

    this.status = "RECORDING_UPLOADED";
    const recording: PersistedRecording = {
      id: input.id,
      sessionId: input.sessionId,
      storageKey: input.storageKey,
      mimeType: input.mimeType,
      byteSize: input.byteSize,
      durationSeconds: input.durationSeconds,
      retentionStatus: "AVAILABLE",
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
    };
    this.recordings.set(input.id, recording);
    this.owners.set(input.id, input.userId);
    return toSummary(recording);
  }

  async findRecordingForUser(
    userId: string,
    recordingId: string,
  ): Promise<PersistedRecording | null> {
    return this.owners.get(recordingId) === userId
      ? this.recordings.get(recordingId) ?? null
      : null;
  }

  async markDeletionPending(
    userId: string,
    recordingId: string,
  ): Promise<boolean> {
    const recording = this.recordings.get(recordingId);
    if (
      this.owners.get(recordingId) !== userId ||
      !recording ||
      recording.retentionStatus === "DELETED"
    ) {
      return false;
    }
    this.recordings.set(recordingId, {
      ...recording,
      retentionStatus: "DELETION_PENDING",
    });
    return true;
  }

  async markDeletionFailed(
    userId: string,
    recordingId: string,
  ): Promise<void> {
    const recording = this.recordings.get(recordingId);
    if (recording && this.owners.get(recordingId) === userId) {
      this.recordings.set(recordingId, {
        ...recording,
        retentionStatus: "DELETION_FAILED",
      });
    }
  }

  async completeDeletion(
    userId: string,
    recordingId: string,
    deletedAt: Date,
  ): Promise<boolean> {
    const recording = this.recordings.get(recordingId);
    if (
      this.owners.get(recordingId) !== userId ||
      !recording ||
      recording.retentionStatus !== "DELETION_PENDING"
    ) {
      return false;
    }
    this.recordings.set(recordingId, {
      ...recording,
      retentionStatus: "DELETED",
    });
    void deletedAt;
    this.status = "DRAFT";
    return true;
  }
}

class InMemoryRecordingStorage implements RecordingStorage {
  readonly files = new Set<string>();
  failDelete = false;
  readonly deletedKeys: string[] = [];

  async write(storageKey: string): Promise<void> {
    this.files.add(storageKey);
  }

  async delete(storageKey: string): Promise<void> {
    this.deletedKeys.push(storageKey);
    if (this.failDelete) {
      throw new Error("storage unavailable");
    }
    this.files.delete(storageKey);
  }
}

const userId = randomUUID();
const sessionId = randomUUID();
const validWebmHeader = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x00, 0x01]);

describe("RecordingService", () => {
  it("persists validated audio metadata and advances the owned draft session", async () => {
    const repository = new InMemoryRecordingRepository();
    const storage = new InMemoryRecordingStorage();
    const service = new RecordingService(repository, storage);

    const result = await service.upload({
      userId,
      sessionId,
      mimeType: "audio/webm",
      durationSeconds: 30,
      data: validWebmHeader,
    });

    expect(result).toMatchObject({
      mimeType: "audio/webm",
      byteSize: validWebmHeader.length,
      durationSeconds: 30,
      retentionStatus: "AVAILABLE",
    });
    expect("storageKey" in result).toBe(false);
    expect(repository.status).toBe("RECORDING_UPLOADED");
    expect(storage.files.size).toBe(1);
  });

  it("rejects unknown formats, mismatched signatures, empty files, excessive size, and duration", async () => {
    const repository = new InMemoryRecordingRepository();
    const storage = new InMemoryRecordingStorage();
    const service = new RecordingService(repository, storage);
    const baseInput = {
      userId,
      sessionId,
      durationSeconds: 10,
      data: validWebmHeader,
    };

    await expect(
      service.upload({ ...baseInput, mimeType: "application/octet-stream" }),
    ).rejects.toBeInstanceOf(UnsupportedRecordingTypeError);
    await expect(
      service.upload({
        ...baseInput,
        mimeType: "audio/ogg",
      }),
    ).rejects.toBeInstanceOf(InvalidRecordingError);
    await expect(
      service.upload({ ...baseInput, mimeType: "audio/webm", data: Buffer.alloc(0) }),
    ).rejects.toBeInstanceOf(InvalidRecordingError);
    await expect(
      service.upload({
        ...baseInput,
        mimeType: "audio/webm",
        data: Buffer.alloc(MAX_RECORDING_BYTES + 1),
      }),
    ).rejects.toBeInstanceOf(RecordingTooLargeError);
    await expect(
      service.upload({
        ...baseInput,
        mimeType: "audio/webm",
        durationSeconds: MAX_RECORDING_DURATION_SECONDS + 1,
      }),
    ).rejects.toBeInstanceOf(InvalidRecordingError);
    expect(storage.files.size).toBe(0);
    expect(repository.status).toBe("DRAFT");
  });

  it("does not store audio for sessions the caller cannot access or sessions that are not drafts", async () => {
    const repository = new InMemoryRecordingRepository();
    const storage = new InMemoryRecordingStorage();
    const service = new RecordingService(repository, storage);

    repository.sessionExists = false;
    await expect(
      service.upload({
        userId,
        sessionId,
        mimeType: "audio/webm",
        durationSeconds: 1,
        data: validWebmHeader,
      }),
    ).rejects.toBeInstanceOf(RecordingSessionNotFoundError);

    repository.sessionExists = true;
    repository.status = "RECORDING_UPLOADED";
    await expect(
      service.upload({
        userId,
        sessionId,
        mimeType: "audio/webm",
        durationSeconds: 1,
        data: validWebmHeader,
      }),
    ).rejects.toBeInstanceOf(RecordingSessionConflictError);
    expect(storage.files.size).toBe(0);
  });

  it("cleans up the stored file if the session changed before metadata was saved", async () => {
    const repository = new InMemoryRecordingRepository();
    repository.allowCreate = false;
    const storage = new InMemoryRecordingStorage();
    const service = new RecordingService(repository, storage);

    await expect(
      service.upload({
        userId,
        sessionId,
        mimeType: "audio/webm",
        durationSeconds: 1,
        data: validWebmHeader,
      }),
    ).rejects.toBeInstanceOf(RecordingSessionConflictError);
    expect(storage.files.size).toBe(0);
    expect(storage.deletedKeys).toHaveLength(1);
  });

  it("deletes audio idempotently and marks the session draft again", async () => {
    const repository = new InMemoryRecordingRepository();
    const storage = new InMemoryRecordingStorage();
    const service = new RecordingService(
      repository,
      storage,
      () => new Date("2026-01-02T00:00:00.000Z"),
    );
    const recording = await service.upload({
      userId,
      sessionId,
      mimeType: "audio/webm",
      durationSeconds: 1,
      data: validWebmHeader,
    });

    await service.delete(userId, recording.id);
    await service.delete(userId, recording.id);

    expect(repository.recordings.get(recording.id)?.retentionStatus).toBe(
      "DELETED",
    );
    expect(repository.status).toBe("DRAFT");
    expect(storage.files.size).toBe(0);
    expect(storage.deletedKeys).toHaveLength(1);
  });

  it("keeps a failed deletion retryable and hides recordings from other users", async () => {
    const repository = new InMemoryRecordingRepository();
    const storage = new InMemoryRecordingStorage();
    const service = new RecordingService(repository, storage);
    const recording = await service.upload({
      userId,
      sessionId,
      mimeType: "audio/webm",
      durationSeconds: 1,
      data: validWebmHeader,
    });

    await expect(
      service.delete(randomUUID(), recording.id),
    ).rejects.toBeInstanceOf(RecordingNotFoundError);
    storage.failDelete = true;
    await expect(
      service.delete(userId, recording.id),
    ).rejects.toBeInstanceOf(RecordingStorageError);
    expect(repository.recordings.get(recording.id)?.retentionStatus).toBe(
      "DELETION_FAILED",
    );
  });
});

function toSummary(recording: PersistedRecording): RecordingSummary {
  return {
    id: recording.id,
    mimeType: recording.mimeType,
    byteSize: recording.byteSize,
    durationSeconds: recording.durationSeconds,
    retentionStatus: recording.retentionStatus,
    createdAt: recording.createdAt,
  };
}
