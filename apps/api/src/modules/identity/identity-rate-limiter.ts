import { createHmac } from "node:crypto";
import type { PrismaClient } from "../../generated/prisma/client.js";

export interface IdentityRateLimiter {
  consume(
    scope:
      | "login"
      | "registration"
      | "email-verification"
      | "password-reset",
    identifier: string,
    limit: number,
    windowMs: number,
  ): Promise<boolean>;
}

export class InMemoryIdentityRateLimiter implements IdentityRateLimiter {
  private readonly entries = new Map<
    string,
    { count: number; resetAt: number }
  >();

  async consume(
    scope:
      | "login"
      | "registration"
      | "email-verification"
      | "password-reset",
    identifier: string,
    limit: number,
    windowMs: number,
  ): Promise<boolean> {
    const key = `${scope}:${identifier}`;
    const now = Date.now();
    const entry = this.entries.get(key);
    if (!entry || entry.resetAt <= now) {
      this.entries.set(key, { count: 1, resetAt: now + windowMs });
      return true;
    }
    if (entry.count >= limit) {
      return false;
    }
    entry.count += 1;
    return true;
  }
}

export class PrismaIdentityRateLimiter implements IdentityRateLimiter {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly hmacSecret: string,
  ) {
    if (hmacSecret.length < 32) {
      throw new Error("Rate-limit HMAC secret must contain at least 32 characters.");
    }
  }

  async consume(
    scope:
      | "login"
      | "registration"
      | "email-verification"
      | "password-reset",
    identifier: string,
    limit: number,
    windowMs: number,
  ): Promise<boolean> {
    const key = createHmac("sha256", this.hmacSecret)
      .update(`${scope}:${identifier}`)
      .digest("hex");
    const rows = await this.prisma.$queryRaw<{ count: number }[]>`
      INSERT INTO "AuthRateLimitBucket" ("key", "count", "resetAt")
      VALUES (
        ${key},
        1,
        statement_timestamp() + (${windowMs} * INTERVAL '1 millisecond')
      )
      ON CONFLICT ("key") DO UPDATE SET
        "count" = CASE
          WHEN "AuthRateLimitBucket"."resetAt" <= statement_timestamp() THEN 1
          ELSE LEAST("AuthRateLimitBucket"."count" + 1, ${limit + 1})
        END,
        "resetAt" = CASE
          WHEN "AuthRateLimitBucket"."resetAt" <= statement_timestamp()
            THEN statement_timestamp() + (${windowMs} * INTERVAL '1 millisecond')
          ELSE "AuthRateLimitBucket"."resetAt"
        END
      RETURNING "count"
    `;

    const count = rows[0]?.count;
    if (count === undefined) {
      throw new Error("Rate-limit counter update returned no result.");
    }
    return count <= limit;
  }

  deleteExpiredBuckets(): Promise<number> {
    return this.prisma.$executeRaw`
      DELETE FROM "AuthRateLimitBucket"
      WHERE "resetAt" <= statement_timestamp()
    `;
  }
}
