import { randomUUID } from "node:crypto";
import express, { type Express } from "express";
import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { createIdentityRouter } from "./modules/identity/identity.routes.js";
import type { IdentityServiceContract } from "./modules/identity/identity.service.js";
import { createPracticeRouter } from "./modules/practice/practice.routes.js";
import type { PracticeServiceContract } from "./modules/practice/practice.service.js";
import { createRecordingRouter } from "./modules/practice/recording.routes.js";
import type { RecordingServiceContract } from "./modules/practice/recording.service.js";
import { sendApiError } from "./shared/api-error.js";
import { createProfileRouter } from "./modules/profile/profile.routes.js";
import type { ProfileServiceContract } from "./modules/profile/profile.service.js";
import type { IdentityRateLimiter } from "./modules/identity/identity-rate-limiter.js";
import { InMemoryIdentityRateLimiter } from "./modules/identity/identity-rate-limiter.js";

export const healthResponseSchema = z.object({
  status: z.literal("ok"),
});

function isInvalidJsonError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "type" in error &&
    error.type === "entity.parse.failed"
  );
}

interface AppOptions {
  identityService?: IdentityServiceContract;
  practiceService?: PracticeServiceContract;
  recordingService?: RecordingServiceContract;
  webOrigin?: string;
  registrationEnabled?: boolean;
  profileService?: ProfileServiceContract;
  identityRateLimiter?: IdentityRateLimiter;
}

export function createApp(options: AppOptions = {}): Express {
  const app = express();
  const webOrigin = options.webOrigin ?? "http://localhost:3000";

  app.disable("x-powered-by");
  app.use((request, response, next) => {
    request.requestId = randomUUID();
    response.setHeader("x-request-id", request.requestId);

    const origin = request.get("origin");
    response.vary("Origin");

    if (origin === webOrigin) {
      response.setHeader("access-control-allow-origin", webOrigin);
      response.setHeader("access-control-allow-credentials", "true");
      response.setHeader(
        "access-control-allow-methods",
        "GET, POST, DELETE, OPTIONS",
      );
      response.setHeader(
        "access-control-allow-headers",
        "Content-Type, X-Recording-Duration-Seconds",
      );
    }

    if (request.method === "OPTIONS") {
      response.sendStatus(origin === webOrigin ? 204 : 403);
      return;
    }

    next();
  });
  app.use(express.json({ limit: "1mb" }));

  app.get("/health", (_request, response) => {
    const payload = healthResponseSchema.parse({ status: "ok" });

    response.status(200).json(payload);
  });

  if (options.identityService) {
    app.use(
      "/api/v1/auth",
      createIdentityRouter(options.identityService, {
        webOrigin,
        secureCookies: process.env["NODE_ENV"] === "production",
        rateLimiter:
          options.identityRateLimiter ?? new InMemoryIdentityRateLimiter(),
        registrationEnabled:
          options.registrationEnabled ??
          (process.env["NODE_ENV"] !== "production" ||
            process.env["ALLOW_PUBLIC_REGISTRATION"] === "true"),
      }),
    );
  }

  if (options.identityService && options.practiceService) {
    app.use(
      "/api/v1",
      createPracticeRouter(
        options.practiceService,
        options.identityService,
        {
          webOrigin,
          secureCookies: process.env["NODE_ENV"] === "production",
        },
      ),
    );
  }

  if (options.identityService && options.profileService) {
    app.use(
      "/api/v1",
      createProfileRouter(
        options.profileService,
        options.identityService,
        {
          webOrigin,
          secureCookies: process.env["NODE_ENV"] === "production",
        },
      ),
    );
  }

  if (options.identityService && options.recordingService) {
    app.use(
      "/api/v1",
      createRecordingRouter(
        options.recordingService,
        options.identityService,
        {
          webOrigin,
          secureCookies: process.env["NODE_ENV"] === "production",
        },
      ),
    );
  }

  app.use(
    (
      error: unknown,
      request: Request,
      response: Response,
      _next: NextFunction,
    ) => {
      if (isInvalidJsonError(error)) {
        sendApiError(
          response,
          request.requestId,
          400,
          "INVALID_JSON",
          "The request body must contain valid JSON.",
        );
        return;
      }

      if (isRequestTooLargeError(error)) {
        sendApiError(
          response,
          request.requestId,
          413,
          "PAYLOAD_TOO_LARGE",
          "The request body exceeds the allowed size.",
        );
        return;
      }

      if (isUnsupportedEncodingError(error)) {
        sendApiError(
          response,
          request.requestId,
          415,
          "UNSUPPORTED_CONTENT_ENCODING",
          "Compressed request bodies are not supported.",
        );
        return;
      }

      console.error("Unhandled API request error", {
        requestId: request.requestId,
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
      sendApiError(
        response,
        request.requestId,
        500,
        "INTERNAL_ERROR",
        "An unexpected error occurred.",
      );
    },
  );

  return app;
}

function isRequestTooLargeError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "type" in error &&
    error.type === "entity.too.large"
  );
}

function isUnsupportedEncodingError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "type" in error &&
    error.type === "encoding.unsupported"
  );
}
