import {
  Router,
  type Request,
  type RequestHandler,
  type Response,
} from "express";
import { sendApiError } from "../../shared/api-error.js";
import { sendValidationError } from "../../shared/validation-error.js";
import {
  actionTokenRequestSchema,
  identityEmailRequestSchema,
  loginRequestSchema,
  registerRequestSchema,
  resetPasswordRequestSchema,
} from "./identity.schemas.js";
import {
  InvalidActionTokenError,
  type IdentityServiceContract,
} from "./identity.service.js";
import { InvalidCredentialsError } from "./identity.service.js";
import {
  IdentityEmailDeliveryError,
} from "./identity-email-sender.js";
import {
  createAuthenticationMiddleware,
  sessionCookieOptions,
} from "./identity.middleware.js";
import type { IdentityRateLimiter } from "./identity-rate-limiter.js";
import {
  readSessionCookie,
  SESSION_COOKIE_NAME,
} from "./session-cookie.js";

const SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

interface IdentityRouterOptions {
  webOrigin: string;
  secureCookies: boolean;
  registrationEnabled?: boolean;
}

export function createIdentityRouter(
  identityService: IdentityServiceContract,
  options: IdentityRouterOptions & { rateLimiter: IdentityRateLimiter },
): Router {
  const router = Router();
  const registrationEnabled = options.registrationEnabled ?? true;
  const createRateLimiter = (
    scope:
      | "login"
      | "registration"
      | "email-verification"
      | "password-reset",
    limit: number,
  ): RequestHandler => async (request, response, next) => {
    const identifier = request.ip || request.socket.remoteAddress || "unknown";
    const allowed = await options.rateLimiter.consume(
      scope,
      identifier,
      limit,
      15 * 60 * 1000,
    );
    if (!allowed) {
      sendApiError(
        response,
        request.requestId,
        429,
        "RATE_LIMITED",
        "Too many attempts. Please try again later.",
      );
      return;
    }
    next();
  };
  const registrationLimiter = createRateLimiter("registration", 5);
  const loginLimiter = createRateLimiter("login", 10);
  const verificationLimiter = createRateLimiter("email-verification", 3);
  const passwordResetLimiter = createRateLimiter("password-reset", 5);
  const genericActionMessage =
    "If the account is eligible, we will send an email with next steps.";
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

  router.post(
    "/register",
    ensureSameOrigin,
    registrationLimiter,
    async (request, response) => {
      if (!registrationEnabled) {
        sendApiError(
          response,
          request.requestId,
          403,
          "REGISTRATION_DISABLED",
          "Account registration is temporarily unavailable.",
        );
        return;
      }
      const parsed = registerRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(request, response, parsed.error.issues);
        return;
      }

      try {
        await identityService.register(
          parsed.data.email,
          parsed.data.password,
        );
      } catch (error) {
        if (!(error instanceof IdentityEmailDeliveryError)) {
          throw error;
        }
        logEmailDeliveryError(request, error);
      }
      response.status(202).json({ message: genericActionMessage });
    },
  );

  router.post(
    "/verify-email",
    ensureSameOrigin,
    verificationLimiter,
    async (request, response) => {
      const parsed = actionTokenRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(request, response, parsed.error.issues);
        return;
      }
      try {
        await identityService.verifyEmail(parsed.data.token);
        response.status(200).json({ message: "Email verified. You can sign in." });
      } catch (error) {
        if (error instanceof InvalidActionTokenError) {
          sendApiError(
            response,
            request.requestId,
            400,
            "INVALID_ACTION_TOKEN",
            "This link is invalid or has expired. Request a new email and try again.",
          );
          return;
        }
        throw error;
      }
    },
  );

  router.post(
    "/resend-verification",
    ensureSameOrigin,
    verificationLimiter,
    async (request, response) => {
      const parsed = identityEmailRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(request, response, parsed.error.issues);
        return;
      }
      try {
        await identityService.requestEmailVerification(parsed.data.email);
      } catch (error) {
        if (!(error instanceof IdentityEmailDeliveryError)) {
          throw error;
        }
        logEmailDeliveryError(request, error);
      }
      response.status(202).json({ message: genericActionMessage });
    },
  );

  router.post(
    "/password-reset/request",
    ensureSameOrigin,
    passwordResetLimiter,
    async (request, response) => {
      const parsed = identityEmailRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(request, response, parsed.error.issues);
        return;
      }
      try {
        await identityService.requestPasswordReset(parsed.data.email);
      } catch (error) {
        if (!(error instanceof IdentityEmailDeliveryError)) {
          throw error;
        }
        logEmailDeliveryError(request, error);
      }
      response.status(202).json({ message: genericActionMessage });
    },
  );

  router.post(
    "/password-reset/complete",
    ensureSameOrigin,
    passwordResetLimiter,
    async (request, response) => {
      const parsed = resetPasswordRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(request, response, parsed.error.issues);
        return;
      }
      try {
        await identityService.resetPassword(
          parsed.data.token,
          parsed.data.password,
        );
        response.sendStatus(204);
      } catch (error) {
        if (error instanceof InvalidActionTokenError) {
          sendApiError(
            response,
            request.requestId,
            400,
            "INVALID_ACTION_TOKEN",
            "This link is invalid or has expired. Request a new email and try again.",
          );
          return;
        }
        throw error;
      }
    },
  );

  router.post(
    "/login",
    ensureSameOrigin,
    loginLimiter,
    async (request, response) => {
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
    },
  );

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

function logEmailDeliveryError(request: Request, error: IdentityEmailDeliveryError) {
  console.error("Identity email delivery failed", {
    requestId: request.requestId,
    errorName:
      error.cause instanceof Error ? error.cause.name : "UnknownEmailError",
  });
}
