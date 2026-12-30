import { Router, type RequestHandler } from "express";
import { sendApiError } from "../../shared/api-error.js";
import { sendValidationError } from "../../shared/validation-error.js";
import { createAuthenticationMiddleware } from "../identity/identity.middleware.js";
import type { IdentityServiceContract } from "../identity/identity.service.js";
import { updateProfileRequestSchema } from "./profile.schemas.js";
import type { ProfileServiceContract } from "./profile.service.js";

export function createProfileRouter(
  profileService: ProfileServiceContract,
  identityService: IdentityServiceContract,
  options: { webOrigin: string; secureCookies: boolean },
) {
  const router = Router();
  router.use((_request, response, next) => {
    response.setHeader("Cache-Control", "no-store");
    next();
  });
  router.use(createAuthenticationMiddleware(identityService, options.secureCookies));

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

  router.get("/profile", async (request, response) => {
    if (!request.authenticatedUser) {
      return;
    }
    response.status(200).json(await profileService.getProfile(request.authenticatedUser.id));
  });

  router.put("/profile", ensureSameOrigin, async (request, response) => {
    if (!request.authenticatedUser) {
      return;
    }
    const parsed = updateProfileRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(request, response, parsed.error.issues);
      return;
    }
    const input = {
      ...(parsed.data.currentLevelEstimate
        ? { currentLevelEstimate: parsed.data.currentLevelEstimate }
        : {}),
      ...(parsed.data.targetLevel ? { targetLevel: parsed.data.targetLevel } : {}),
      ...(parsed.data.primaryGoal ? { primaryGoal: parsed.data.primaryGoal } : {}),
    };
    response
      .status(200)
      .json(await profileService.updateProfile(request.authenticatedUser.id, input));
  });

  return router;
}
