import {
  Router,
  type RequestHandler,
  type Response,
} from "express";
import { sendApiError } from "../../shared/api-error.js";
import { sendValidationError } from "../../shared/validation-error.js";
import {
  loginRequestSchema,
  registerRequestSchema,
} from "./identity.schemas.js";
import {
  EmailAlreadyRegisteredError,
  InvalidCredentialsError,
  type IdentityServiceContract,
} from "./identity.service.js";
import {
  createAuthenticationMiddleware,
  sessionCookieOptions,
} from "./identity.middleware.js";
import {
  readSessionCookie,
  SESSION_COOKIE_NAME,
} from "./session-cookie.js";

const SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

interface IdentityRouterOptions {
  webOrigin: string;
  secureCookies: boolean;
}

export function createIdentityRouter(
  identityService: IdentityServiceContract,
  options: IdentityRouterOptions,
): Router {
  const router = Router();
  router.use((_request, response, next) => {
    response.setHeader("Cache-Control", "no-store");
    next();
  });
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
  const authenticated = createAuthenticationMiddleware(
    identityService,
    options.secureCookies,
  );

  router.post("/register", ensureSameOrigin, async (request, response) => {
    const parsed = registerRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(request, response, parsed.error.issues);
      return;
    }

    try {
      const result = await identityService.register(
        parsed.data.email,
        parsed.data.password,
      );
      setSessionCookie(response, result.sessionToken, options.secureCookies);
      response.status(201).json({ user: result.user });
    } catch (error) {
      if (error instanceof EmailAlreadyRegisteredError) {
        sendApiError(
          response,
          request.requestId,
          409,
          "EMAIL_ALREADY_REGISTERED",
          "An account with that email already exists.",
        );
        return;
      }
      throw error;
    }
  });

  router.post("/login", ensureSameOrigin, async (request, response) => {
    const parsed = loginRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(request, response, parsed.error.issues);
      return;
    }

    try {
      const result = await identityService.login(
        parsed.data.email,
        parsed.data.password,
      );
      setSessionCookie(response, result.sessionToken, options.secureCookies);
      response.status(200).json({ user: result.user });
    } catch (error) {
      if (error instanceof InvalidCredentialsError) {
        sendApiError(
          response,
          request.requestId,
          401,
          "INVALID_CREDENTIALS",
          "The email or password is incorrect.",
        );
        return;
      }
      throw error;
    }
  });

  router.get("/me", authenticated, (request, response) => {
    if (!request.authenticatedUser) {
      sendApiError(
        response,
        request.requestId,
        500,
        "INTERNAL_ERROR",
        "An unexpected error occurred.",
      );
      return;
    }
    response.status(200).json({ user: request.authenticatedUser });
  });

  router.post("/logout", ensureSameOrigin, async (request, response) => {
    const sessionToken = readSessionCookie(request.get("cookie"));
    if (sessionToken) {
      await identityService.logout(sessionToken);
    }

    response.clearCookie(
      SESSION_COOKIE_NAME,
      sessionCookieOptions(options.secureCookies),
    );
    response.sendStatus(204);
  });

  return router;
}

function setSessionCookie(
  response: Response,
  sessionToken: string,
  secure: boolean,
): void {
  response.cookie(SESSION_COOKIE_NAME, sessionToken, {
    ...sessionCookieOptions(secure),
    maxAge: SESSION_MAX_AGE_MS,
  });
}
