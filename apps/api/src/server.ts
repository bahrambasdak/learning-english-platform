import "dotenv/config";
import nodemailer from "nodemailer";
import { resolve } from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client.js";
import { createApp } from "./app.js";
import { IdentityService } from "./modules/identity/identity.service.js";
import { PrismaIdentityRepository } from "./modules/identity/prisma-identity.repository.js";
import { PrismaPracticeRepository } from "./modules/practice/prisma-practice.repository.js";
import { PracticeService } from "./modules/practice/practice.service.js";
import { LocalRecordingStorage } from "./modules/practice/local-recording-storage.js";
import { PrismaRecordingRepository } from "./modules/practice/prisma-recording.repository.js";
import { RecordingService } from "./modules/practice/recording.service.js";
import { ProfileService } from "./modules/profile/profile.service.js";
import { PrismaProfileRepository } from "./modules/profile/prisma-profile.repository.js";
import { PrismaIdentityRateLimiter } from "./modules/identity/identity-rate-limiter.js";
import {
  SmtpIdentityEmailSender,
  UnavailableIdentityEmailSender,
} from "./modules/identity/identity-email-sender.js";

const port = Number(process.env["PORT"] ?? 4000);
const connectionString = process.env["DATABASE_URL"];

if (!connectionString) {
  throw new Error("DATABASE_URL must be configured before starting the API.");
}

if (process.env["NODE_ENV"] === "production") {
  throw new Error(
    "Local recording storage is development-only; configure a production storage provider.",
  );
}

const rateLimitHmacSecret = process.env["RATE_LIMIT_HMAC_SECRET"]?.trim();
if (
  process.env["NODE_ENV"] === "production" &&
  (!rateLimitHmacSecret || rateLimitHmacSecret.length < 32)
) {
  throw new Error(
    "RATE_LIMIT_HMAC_SECRET must contain at least 32 characters in production.",
  );
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});
const smtpHost = process.env["MAIL_SMTP_HOST"];
const mailFrom = process.env["MAIL_FROM"];
const smtpPort = Number(process.env["MAIL_SMTP_PORT"] ?? 587);
const smtpUser = process.env["MAIL_SMTP_USER"];
const smtpPassword = process.env["MAIL_SMTP_PASSWORD"];
if (!Number.isInteger(smtpPort) || smtpPort < 1 || smtpPort > 65535) {
  throw new Error("MAIL_SMTP_PORT must be a valid TCP port.");
}
if (Boolean(smtpUser) !== Boolean(smtpPassword)) {
  throw new Error("MAIL_SMTP_USER and MAIL_SMTP_PASSWORD must be set together.");
}
const emailSender =
  smtpHost && mailFrom
    ? new SmtpIdentityEmailSender(
        nodemailer.createTransport({
          host: smtpHost,
          port: smtpPort,
          secure: process.env["MAIL_SMTP_SECURE"] === "true",
          ...(smtpUser && smtpPassword
            ? { auth: { user: smtpUser, pass: smtpPassword } }
            : {}),
        }),
        mailFrom,
      )
    : new UnavailableIdentityEmailSender();
const webOrigin = process.env["WEB_ORIGIN"] ?? "http://localhost:3000";
const productionRegistrationRequested =
  process.env["NODE_ENV"] === "production" &&
  process.env["ALLOW_PUBLIC_REGISTRATION"] === "true";
if (
  productionRegistrationRequested &&
  emailSender instanceof UnavailableIdentityEmailSender
) {
  throw new Error(
    "SMTP settings must be configured before enabling public registration.",
  );
}
const identityRateLimiter = new PrismaIdentityRateLimiter(
  prisma,
  rateLimitHmacSecret || "local-development-rate-limit-hmac-key",
);
const identityRepository = new PrismaIdentityRepository(prisma);
const identityService = new IdentityService(
  identityRepository,
  emailSender,
  webOrigin,
);
const practiceService = new PracticeService(
  new PrismaPracticeRepository(prisma),
);
const recordingStorage = new LocalRecordingStorage(
  resolve(process.cwd(), process.env["RECORDING_STORAGE_DIR"] ?? ".local-recordings"),
);
const recordingService = new RecordingService(
  new PrismaRecordingRepository(prisma),
  recordingStorage,
);
const profileService = new ProfileService(new PrismaProfileRepository(prisma));
const app = createApp({
  identityService,
  practiceService,
  recordingService,
  profileService,
  identityRateLimiter,
  webOrigin,
  registrationEnabled:
    process.env["NODE_ENV"] !== "production" ||
    productionRegistrationRequested,
});

const runCleanup = () => {
  void Promise.all([
    identityRepository.deleteExpiredSessions(new Date()),
    identityRateLimiter.deleteExpiredBuckets(),
    identityRepository.deleteExpiredActionTokens(new Date()),
  ]).catch((error: unknown) => {
    console.error("Identity cleanup failed", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
  });
};
runCleanup();
const sessionCleanup = setInterval(runCleanup, 60 * 60 * 1000);
sessionCleanup.unref();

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
