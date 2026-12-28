import type { RequestHandler } from "express";
import { sendApiError } from "../../shared/api-error.js";
import type { IdentityServiceContract } from "./identity.service.js";
import { readSessionCookie, SESSION_COOKIE_NAME } from "./session-cookie.js";

declare global {
  namespace Express {
    interface Request {
      requestId: string;
      authenticatedUser?: {
        id: string;
        email: string;
      };
    }
  }
}

export function createAuthenticationMiddleware(
  identityService: IdentityServiceContract,
  secureCookies: boolean,
): RequestHandler {
  return async (request, response, next) => {
    const sessionToken = readSessionCookie(request.get("cookie"));
    if (!sessionToken) {
      sendApiError(
        response,
        request.requestId,
        401,
        "UNAUTHENTICATED",
        "Sign in to continue.",
      );
      return;
    }

    const user = await identityService.getSessionUser(sessionToken);
    if (!user) {
      response.clearCookie(
        SESSION_COOKIE_NAME,
        sessionCookieOptions(secureCookies),
      );
      sendApiError(
        response,
        request.requestId,
        401,
        "UNAUTHENTICATED",
        "Sign in to continue.",
      );
      return;
    }

    request.authenticatedUser = user;
    next();
  };
}

export function sessionCookieOptions(secure: boolean) {
  return {
    httpOnly: true,
    secure,
    sameSite: "lax" as const,
    path: "/",
  };
}
