export interface RecordingStorage {
  write(storageKey: string, data: Buffer): Promise<void>;
  delete(storageKey: string): Promise<void>;
}

export class RecordingStorageError extends Error {
  constructor(operation: "write" | "delete", options?: ErrorOptions) {
    super(`Recording storage ${operation} failed.`, options);
    this.name = "RecordingStorageError";
  }
}
