import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client.js";
import { createApp } from "./app.js";
import { IdentityService } from "./modules/identity/identity.service.js";
import { PrismaIdentityRepository } from "./modules/identity/prisma-identity.repository.js";
import { PrismaPracticeRepository } from "./modules/practice/prisma-practice.repository.js";
import { PracticeService } from "./modules/practice/practice.service.js";

const port = Number(process.env["PORT"] ?? 4000);
const connectionString = process.env["DATABASE_URL"];

if (!connectionString) {
  throw new Error("DATABASE_URL must be configured before starting the API.");
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});
const identityService = new IdentityService(
  new PrismaIdentityRepository(prisma),
);
const practiceService = new PracticeService(
  new PrismaPracticeRepository(prisma),
);
const app = createApp({
  identityService,
  practiceService,
  webOrigin: process.env["WEB_ORIGIN"] ?? "http://localhost:3000",
});

const server = app.listen(port, () => {
  console.log(`API listening on http://localhost:${port}`);
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    server.close(() => {
      void prisma.$disconnect();
    });
  });
}
