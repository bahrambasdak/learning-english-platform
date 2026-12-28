import express, { type Express } from "express";
import { z } from "zod";

export const healthResponseSchema = z.object({
  status: z.literal("ok"),
});

export function createApp(): Express {
  const app = express();
    console.log('aaaaaaaaaaaaaaa:');

  app.disable("x-powered-by");
  app.use(express.json({ limit: "1mb" }));

  app.get("/health", (_request, response) => {
    const payload = healthResponseSchema.parse({ status: "ok" });
    console.log('payload:', payload);
    
    response.status(200).json(payload);
  });

  return app;
}
