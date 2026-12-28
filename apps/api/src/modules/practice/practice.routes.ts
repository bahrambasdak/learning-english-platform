import {
  Router,
  type Request,
  type RequestHandler,
  type Response,
} from "express";
import { sendApiError } from "../../shared/api-error.js";
import { sendValidationError } from "../../shared/validation-error.js";
import type { IdentityServiceContract } from "../identity/identity.service.js";
import { createAuthenticationMiddleware } from "../identity/identity.middleware.js";
import {
  createSessionRequestSchema,
  listScenariosQuerySchema,
  listSessionsQuerySchema,
  sessionIdParamSchema,
} from "./practice.schemas.js";
import {
  PracticeSessionNotFoundError,
  ScenarioNotFoundError,
  type PracticeServiceContract,
} from "./practice.service.js";

interface PracticeRouterOptions {
  webOrigin: string;
  secureCookies: boolean;
}

export function createPracticeRouter(
  practiceService: PracticeServiceContract,
  identityService: IdentityServiceContract,
  options: PracticeRouterOptions,
): Router {
  const router = Router();
  router.use((_request, response, next) => {
    response.setHeader("Cache-Control", "no-store");
    next();
  });
  router.use(
    createAuthenticationMiddleware(identityService, options.secureCookies),
  );
  const ensureSameOrigin: RequestHandler = (request, response, next) => {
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

  router.get("/scenarios", async (request, response) => {
    const parsed = listScenariosQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      sendValidationError(request, response, parsed.error.issues);
      return;
    }

    const result = await practiceService.listScenarios(parsed.data);
    response
      .status(200)
      .json({ data: result.items, pagination: result.pagination });
  });

  router.post("/sessions", ensureSameOrigin, async (request, response) => {
    const userId = getAuthenticatedUserId(request, response);
    if (!userId) {
      return;
    }

    const parsed = createSessionRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(request, response, parsed.error.issues);
      return;
    }

    try {
      const session = await practiceService.createSession(
        userId,
        parsed.data.scenarioId,
      );
      response.status(201).json(session);
    } catch (error) {
      if (error instanceof ScenarioNotFoundError) {
        sendApiError(
          response,
          request.requestId,
          404,
          "SCENARIO_NOT_FOUND",
          "The requested practice scenario is unavailable.",
        );
        return;
      }
      throw error;
    }
  });

  router.get("/sessions", async (request, response) => {
    const userId = getAuthenticatedUserId(request, response);
    if (!userId) {
      return;
    }

    const parsed = listSessionsQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      sendValidationError(request, response, parsed.error.issues);
      return;
    }

    const result = await practiceService.listSessions(userId, parsed.data);
    response
      .status(200)
      .json({ data: result.items, pagination: result.pagination });
  });

  router.get("/sessions/:sessionId", async (request, response) => {
    const userId = getAuthenticatedUserId(request, response);
    if (!userId) {
      return;
    }

    const parsed = sessionIdParamSchema.safeParse(request.params);
    if (!parsed.success) {
      sendValidationError(request, response, parsed.error.issues);
      return;
    }

    try {
      const session = await practiceService.getSession(
        userId,
        parsed.data.sessionId,
      );
      response.status(200).json(session);
    } catch (error) {
      if (error instanceof PracticeSessionNotFoundError) {
        sendApiError(
          response,
          request.requestId,
          404,
          "SESSION_NOT_FOUND",
          "The requested practice session was not found.",
        );
        return;
      }
      throw error;
    }
  });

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
