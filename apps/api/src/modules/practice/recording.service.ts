import { randomUUID } from "node:crypto";
import type { LearningSessionStatus } from "../../generated/prisma/client.js";
import {
  MAX_RECORDING_BYTES,
  MAX_RECORDING_DURATION_SECONDS,
  RECORDING_FILE_EXTENSIONS,
  RECORDING_MIME_TYPES,
  type RecordingMimeType,
} from "./recording.constants.js";
import type { RecordingStorage } from "./recording-storage.js";
import { RecordingStorageError } from "./recording-storage.js";

export type RecordingRetentionStatus =
  | "AVAILABLE"
  | "DELETION_PENDING"
  | "DELETION_FAILED"
  | "DELETED";

export interface RecordingSummary {
  id: string;
  mimeType: string;
  byteSize: number;
  durationSeconds: number | null;
  retentionStatus: RecordingRetentionStatus;
  createdAt: Date;
}

export interface PersistedRecording extends RecordingSummary {
  sessionId: string;
  storageKey: string;
}

export interface RecordingRepository {
  findUploadableSession(
    userId: string,
    sessionId: string,
  ): Promise<{ id: string; status: LearningSessionStatus } | null>;
  createForDraftSession(input: {
    id: string;
    userId: string;
    sessionId: string;
    storageKey: string;
    mimeType: RecordingMimeType;
    byteSize: number;
    durationSeconds: number;
  }): Promise<RecordingSummary | null>;
  findRecordingForUser(
    userId: string,
    recordingId: string,
  ): Promise<PersistedRecording | null>;
  markDeletionPending(userId: string, recordingId: string): Promise<boolean>;
  markDeletionFailed(userId: string, recordingId: string): Promise<void>;
  completeDeletion(
    userId: string,
    recordingId: string,
    deletedAt: Date,
  ): Promise<boolean>;
}

export interface RecordingServiceContract {
  upload(input: {
    userId: string;
    sessionId: string;
    mimeType: string;
    durationSeconds: number;
    data: Buffer;
  }): Promise<RecordingSummary>;
  delete(userId: string, recordingId: string): Promise<void>;
}

export class RecordingSessionNotFoundError extends Error {
  constructor() {
    super("The requested practice session was not found.");
    this.name = "RecordingSessionNotFoundError";
  }
}

export class RecordingSessionConflictError extends Error {
  constructor() {
    super("This practice session cannot accept another recording.");
    this.name = "RecordingSessionConflictError";
  }
}

export class RecordingNotFoundError extends Error {
  constructor() {
    super("The requested recording was not found.");
    this.name = "RecordingNotFoundError";
  }
}

export class UnsupportedRecordingTypeError extends Error {
  constructor() {
    super("This audio format is not supported.");
    this.name = "UnsupportedRecordingTypeError";
  }
}

export class RecordingTooLargeError extends Error {
  constructor() {
    super("The recording exceeds the maximum upload size.");
    this.name = "RecordingTooLargeError";
  }
}

export class InvalidRecordingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidRecordingError";
  }
}

export class RecordingService implements RecordingServiceContract {
  constructor(
    private readonly repository: RecordingRepository,
    private readonly storage: RecordingStorage,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async upload(input: {
    userId: string;
    sessionId: string;
    mimeType: string;
    durationSeconds: number;
    data: Buffer;
  }): Promise<RecordingSummary> {
    const mimeType = validateUpload(input);
    const session = await this.repository.findUploadableSession(
      input.userId,
      input.sessionId,
    );
    if (!session) {
      throw new RecordingSessionNotFoundError();
    }
    if (session.status !== "DRAFT") {
      throw new RecordingSessionConflictError();
    }

    const id = randomUUID();
    const storageKey = `${id}.${RECORDING_FILE_EXTENSIONS[mimeType]}`;
    await this.storage.write(storageKey, input.data);

    try {
      const recording = await this.repository.createForDraftSession({
        id,
        userId: input.userId,
        sessionId: input.sessionId,
        storageKey,
        mimeType,
        byteSize: input.data.byteLength,
        durationSeconds: input.durationSeconds,
      });
      if (!recording) {
        throw new RecordingSessionConflictError();
      }
      return recording;
    } catch (error) {
      try {
        await this.storage.delete(storageKey);
      } catch (cleanupError) {
        throw new RecordingStorageError("delete", { cause: cleanupError });
      }
      throw error;
    }
  }

  async delete(userId: string, recordingId: string): Promise<void> {
    const recording = await this.repository.findRecordingForUser(
      userId,
      recordingId,
    );
    if (!recording) {
      throw new RecordingNotFoundError();
    }
    if (recording.retentionStatus === "DELETED") {
      return;
    }

    const marked = await this.repository.markDeletionPending(
      userId,
      recordingId,
    );
    if (!marked) {
      throw new RecordingNotFoundError();
    }

    try {
      await this.storage.delete(recording.storageKey);
    } catch (error) {
      await this.repository.markDeletionFailed(userId, recordingId);
      if (error instanceof RecordingStorageError) {
        throw error;
      }
      throw new RecordingStorageError("delete", { cause: error });
    }

    const deleted = await this.repository.completeDeletion(
      userId,
      recordingId,
      this.now(),
    );
    if (!deleted) {
      throw new RecordingNotFoundError();
    }
  }
}

function validateUpload(input: {
  mimeType: string;
  durationSeconds: number;
  data: Buffer;
}): RecordingMimeType {
  if (!isRecordingMimeType(input.mimeType)) {
    throw new UnsupportedRecordingTypeError();
  }
  if (input.data.byteLength === 0) {
    throw new InvalidRecordingError("The uploaded audio is empty.");
  }
  if (input.data.byteLength > MAX_RECORDING_BYTES) {
    throw new RecordingTooLargeError();
  }
  if (
    !Number.isInteger(input.durationSeconds) ||
    input.durationSeconds < 1 ||
    input.durationSeconds > MAX_RECORDING_DURATION_SECONDS
  ) {
    throw new InvalidRecordingError(
      "Recording duration must be from 1 to 600 seconds.",
    );
  }
  if (!matchesAudioSignature(input.mimeType, input.data)) {
    throw new InvalidRecordingError(
      "The uploaded file does not match its declared audio format.",
    );
  }
  return input.mimeType;
}

function isRecordingMimeType(value: string): value is RecordingMimeType {
  return (RECORDING_MIME_TYPES as readonly string[]).includes(value);
}

function matchesAudioSignature(mimeType: RecordingMimeType, data: Buffer) {
  switch (mimeType) {
    case "audio/webm":
      return data.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
    case "audio/ogg":
      return data.subarray(0, 4).toString("ascii") === "OggS";
    case "audio/mp4":
      return data.subarray(4, 8).toString("ascii") === "ftyp";
    case "audio/wav":
      return (
        data.subarray(0, 4).toString("ascii") === "RIFF" &&
        data.subarray(8, 12).toString("ascii") === "WAVE"
      );
    case "audio/mpeg":
      return (
        data.subarray(0, 3).toString("ascii") === "ID3" ||
        (data.length >= 2 &&
          data[0] === 0xff &&
          (data[1]! & 0xe0) === 0xe0)
      );
  }
}
