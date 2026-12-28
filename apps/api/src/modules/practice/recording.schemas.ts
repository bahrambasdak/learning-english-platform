import { z } from "zod";
import {
  MAX_RECORDING_DURATION_SECONDS,
  RECORDING_MIME_TYPES,
} from "./recording.constants.js";

export const uploadRecordingMetadataSchema = z.strictObject({
  mimeType: z.enum(RECORDING_MIME_TYPES),
  durationSeconds: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_RECORDING_DURATION_SECONDS),
});

export const sessionIdParamSchema = z.strictObject({
  sessionId: z.uuid(),
});

export const recordingIdParamSchema = z.strictObject({
  recordingId: z.uuid(),
});

export type UploadRecordingMetadata = z.infer<
  typeof uploadRecordingMetadataSchema
>;
