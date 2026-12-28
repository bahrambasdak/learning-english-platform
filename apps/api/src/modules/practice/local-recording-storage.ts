import { mkdir, unlink, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, resolve, sep } from "node:path";
import { RECORDING_FILE_EXTENSIONS } from "./recording.constants.js";
import type { RecordingStorage } from "./recording-storage.js";
import { RecordingStorageError } from "./recording-storage.js";

const STORAGE_KEY_PATTERN = new RegExp(
  `^[0-9a-f-]+\\.(${Object.values(RECORDING_FILE_EXTENSIONS).join("|")})$`,
  "i",
);

export class LocalRecordingStorage implements RecordingStorage {
  private readonly rootDirectory: string;

  constructor(directory = ".local-recordings") {
    this.rootDirectory = resolve(directory);
  }

  async write(storageKey: string, data: Buffer): Promise<void> {
    const filePath = this.resolveStorageKey(storageKey);

    try {
      await mkdir(dirname(filePath), { recursive: true, mode: 0o700 });
      await writeFile(filePath, data, { flag: "wx", mode: 0o600 });
    } catch (error) {
      throw new RecordingStorageError("write", { cause: error });
    }
  }

  async delete(storageKey: string): Promise<void> {
    const filePath = this.resolveStorageKey(storageKey);

    try {
      await unlink(filePath);
    } catch (error) {
      if (isFileNotFoundError(error)) {
        return;
      }
      throw new RecordingStorageError("delete", { cause: error });
    }
  }

  private resolveStorageKey(storageKey: string): string {
    if (!STORAGE_KEY_PATTERN.test(storageKey)) {
      throw new RecordingStorageError("write");
    }

    const filePath = resolve(this.rootDirectory, storageKey);
    if (
      isAbsolute(storageKey) ||
      !filePath.startsWith(`${this.rootDirectory}${sep}`)
    ) {
      throw new RecordingStorageError("write");
    }
    return filePath;
  }
}

function isFileNotFoundError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "ENOENT"
  );
}
