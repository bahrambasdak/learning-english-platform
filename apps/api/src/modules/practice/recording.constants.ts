export const MAX_RECORDING_BYTES = 25 * 1024 * 1024;
export const MAX_RECORDING_DURATION_SECONDS = 600;

export const RECORDING_MIME_TYPES = [
  "audio/webm",
  "audio/ogg",
  "audio/mp4",
  "audio/wav",
  "audio/mpeg",
] as const;

export type RecordingMimeType = (typeof RECORDING_MIME_TYPES)[number];

export const RECORDING_FILE_EXTENSIONS: Record<RecordingMimeType, string> = {
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/mp4": "m4a",
  "audio/wav": "wav",
  "audio/mpeg": "mp3",
};
