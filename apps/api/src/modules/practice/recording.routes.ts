import express, {
  Router,
  type Request,
  type Response,
} from "express";
import { sendApiError } from "../../shared/api-error.js";
import { sendValidationError } from "../../shared/validation-error.js";
import type { IdentityServiceContract } from "../identity/identity.service.js";
import { createAuthenticationMiddleware } from "../identity/identity.middleware.js";
import {
  MAX_RECORDING_BYTES,
  RECORDING_MIME_TYPES,
} from "./recording.constants.js";
import {
  recordingIdParamSchema,
  sessionIdParamSchema,
  uploadRecordingMetadataSchema,
} from "./recording.schemas.js";
import {
  InvalidRecordingError,
  RecordingNotFoundError,
  RecordingService,
  RecordingSessionConflictError,
  RecordingSessionNotFoundError,
  RecordingTooLargeError,
  UnsupportedRecordingTypeError,
  type RecordingServiceContract,
} from "./recording.service.js";
import { RecordingStorageError } from "./recording-storage.js";

interface RecordingRouterOptions {
  webOrigin: string;
  secureCookies: boolean;
}

export function createRecordingRouter(
  recordingService: RecordingServiceContract,
  identityService: IdentityServiceContract,
  options: RecordingRouterOptions,
): Router {
  const router = Router();
  router.use((_request, response, next) => {
    response.setHeader("Cache-Control", "no-store");
    next();
  });
  router.use(
    createAuthenticationMiddleware(identityService, options.secureCookies),
  );

  const ensureSameOrigin = (
    request: Request,
    response: Response,
    next: (error?: unknown) => void,
  ) => {
    const origin = request.get("origin");
    if (origin && origin !== options.webOrigin) {
      sendApiError(
        response,
        request.requestId,
        403,
        "INVALID_ORIGIN",
        "This request origin is not allowed.",
      );
      return;
    }
    next();
  };

  const ensureAudioContentType = (
    request: Request,
    response: Response,
    next: (error?: unknown) => void,
  ) => {
    const contentType = request
      .get("content-type")
      ?.split(";", 1)[0]
      ?.trim()
      .toLowerCase();
    if (
      !contentType ||
      !(RECORDING_MIME_TYPES as readonly string[]).includes(contentType)
    ) {
      sendApiError(
        response,
        request.requestId,
        415,
        "UNSUPPORTED_MEDIA_TYPE",
        "Upload a supported audio format.",
      );
      return;
    }
    next();
  };

  const parseAudioBody = express.raw({
    type: [...RECORDING_MIME_TYPES],
    limit: MAX_RECORDING_BYTES,
    inflate: false,
  });

  router.post(
    "/sessions/:sessionId/recordings",
    ensureSameOrigin,
    ensureAudioContentType,
    parseAudioBody,
    async (request, response) => {
      const userId = getAuthenticatedUserId(request, response);
      if (!userId) {
        return;
      }

      const parsedParams = sessionIdParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        sendValidationError(request, response, parsedParams.error.issues);
        return;
      }

      const contentType = request
        .get("content-type")
        ?.split(";", 1)[0]
        ?.trim()
        .toLowerCase();
      const parsedMetadata = uploadRecordingMetadataSchema.safeParse({
        mimeType: contentType,
        durationSeconds: request.get("x-recording-duration-seconds"),
      });
      if (!parsedMetadata.success) {
        sendValidationError(request, response, parsedMetadata.error.issues);
        return;
      }
      if (!Buffer.isBuffer(request.body)) {
        sendApiError(
          response,
          request.requestId,
          400,
          "INVALID_RECORDING",
          "The request body must contain audio data.",
        );
        return;
      }

      try {
        const recording = await recordingService.upload({
          userId,
          sessionId: parsedParams.data.sessionId,
          mimeType: parsedMetadata.data.mimeType,
          durationSeconds: parsedMetadata.data.durationSeconds,
          data: request.body,
        });
        response.status(201).json({ recording });
      } catch (error) {
        if (error instanceof RecordingSessionNotFoundError) {
          sendApiError(
            response,
            request.requestId,
            404,
            "SESSION_NOT_FOUND",
            "The requested practice session was not found.",
          );
          return;
        }
        if (error instanceof RecordingSessionConflictError) {
          sendApiError(
            response,
            request.requestId,
            409,
            "SESSION_NOT_READY",
            "This practice session cannot accept another recording.",
          );
          return;
        }
        if (error instanceof UnsupportedRecordingTypeError) {
          sendApiError(
            response,
            request.requestId,
            415,
            "UNSUPPORTED_MEDIA_TYPE",
            "Upload a supported audio format.",
          );
          return;
        }
        if (error instanceof RecordingTooLargeError) {
          sendApiError(
            response,
            request.requestId,
            413,
            "RECORDING_TOO_LARGE",
            "The recording exceeds the maximum upload size.",
          );
          return;
        }
        if (error instanceof InvalidRecordingError) {
          sendApiError(
            response,
            request.requestId,
            400,
            "INVALID_RECORDING",
            error.message,
          );
          return;
        }
        if (error instanceof RecordingStorageError) {
          logStorageError(request, error);
          sendApiError(
            response,
            request.requestId,
            503,
            "RECORDING_STORAGE_UNAVAILABLE",
            "The recording could not be stored. Please try again.",
          );
          return;
        }
        throw error;
      }
    },
  );

  router.delete(
    "/recordings/:recordingId",
    ensureSameOrigin,
    async (request, response) => {
      const userId = getAuthenticatedUserId(request, response);
      if (!userId) {
        return;
      }

      const parsedParams = recordingIdParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        sendValidationError(request, response, parsedParams.error.issues);
        return;
      }

      try {
        await recordingService.delete(userId, parsedParams.data.recordingId);
        response.sendStatus(204);
      } catch (error) {
        if (error instanceof RecordingNotFoundError) {
          sendApiError(
            response,
            request.requestId,
            404,
            "RECORDING_NOT_FOUND",
            "The requested recording was not found.",
          );
          return;
        }
        if (error instanceof RecordingStorageError) {
          logStorageError(request, error);
          sendApiError(
            response,
            request.requestId,
            503,
            "RECORDING_STORAGE_UNAVAILABLE",
            "The recording could not be deleted. Please try again.",
          );
          return;
        }
        throw error;
      }
    },
  );

  return router;
}

function getAuthenticatedUserId(
  request: Request,
  response: Response,
): string | null {
  if (request.authenticatedUser) {
    return request.authenticatedUser.id;
  }

  sendApiError(
    response,
    request.requestId,
    500,
    "INTERNAL_ERROR",
    "An unexpected error occurred.",
  );
  return null;
}

function logStorageError(request: Request, error: RecordingStorageError) {
  console.error("Recording storage operation failed", {
    requestId: request.requestId,
    errorName:
      error.cause instanceof Error ? error.cause.name : "UnknownStorageError",
  });
}
