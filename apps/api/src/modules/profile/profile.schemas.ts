import { z } from "zod";

export const cefrEstimateSchema = z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]);
export const primaryLearningGoalSchema = z.enum([
  "TECHNICAL_INTERVIEW",
  "PROJECT_EXPLANATION",
  "PROFESSIONAL_MEETING",
  "REMOTE_WORK",
  "EVERYDAY_COMMUNICATION",
]);

export const updateProfileRequestSchema = z.strictObject({
  currentLevelEstimate: cefrEstimateSchema.optional(),
  targetLevel: cefrEstimateSchema.optional(),
  primaryGoal: primaryLearningGoalSchema.optional(),
});

export type UpdateProfileRequest = z.infer<typeof updateProfileRequestSchema>;
