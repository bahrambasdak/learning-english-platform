import type { Request, Response } from "express";
import { sendApiError } from "./api-error.js";

export function sendValidationError(
  request: Request,
  response: Response,
  issues: readonly { path: PropertyKey[]; message: string }[],
): void {
  sendApiError(
    response,
    request.requestId,
    400,
    "VALIDATION_ERROR",
    "The request contains invalid fields.",
    issues.map((issue) => ({
      field: issue.path.map(String).join("."),
      message: issue.message,
    })),
  );
}
