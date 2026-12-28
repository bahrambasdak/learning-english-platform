import type { Response } from "express";

export interface ValidationDetail {
  field: string;
  message: string;
}

export function sendApiError(
  response: Response,
  requestId: string,
  status: number,
  code: string,
  message: string,
  details: ValidationDetail[] = [],
): void {
  response.status(status).json({
    error: {
      code,
      message,
      details,
      requestId,
    },
  });
}
