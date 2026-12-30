import { z } from "zod";

export const registerRequestSchema = z.strictObject({
  email: z
    .string()
    .trim()
    .max(254)
    .pipe(z.email())
    .transform((email) => email.toLowerCase()),
  password: z.string().min(12).max(128),
});

export const loginRequestSchema = z.strictObject({
  email: z
    .string()
    .trim()
    .max(254)
    .pipe(z.email())
    .transform((email) => email.toLowerCase()),
  password: z.string().min(1).max(128),
});

export const actionTokenRequestSchema = z.strictObject({
  token: z.string().min(32).max(256),
});

export const identityEmailRequestSchema = z.strictObject({
  email: z
    .string()
    .trim()
    .max(254)
    .pipe(z.email())
    .transform((email) => email.toLowerCase()),
});

export const resetPasswordRequestSchema = z.strictObject({
  token: z.string().min(32).max(256),
  password: z.string().min(12).max(128),
});

export type RegisterRequest = z.infer<typeof registerRequestSchema>;
export type LoginRequest = z.infer<typeof loginRequestSchema>;
