import { z } from "zod";
import { LearningSessionStatus } from "../../generated/prisma/enums.js";

const paginationFields = {
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
};

export const listScenariosQuerySchema = z.strictObject({
  ...paginationFields,
  context: z.string().trim().min(1).max(100).optional(),
  difficulty: z.enum(["BEGINNER", "INTERMEDIATE", "ADVANCED"]).optional(),
});

export const createSessionRequestSchema = z.strictObject({
  scenarioId: z.uuid(),
});

export const listSessionsQuerySchema = z.strictObject({
  ...paginationFields,
  status: z.enum(LearningSessionStatus).optional(),
});

export const sessionIdParamSchema = z.strictObject({
  sessionId: z.uuid(),
});

export type ListScenariosQuery = z.infer<typeof listScenariosQuerySchema>;
export type CreateSessionRequest = z.infer<typeof createSessionRequestSchema>;
export type ListSessionsQuery = z.infer<typeof listSessionsQuerySchema>;
