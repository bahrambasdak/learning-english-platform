import {
  createHash,
  randomBytes,
  scrypt as nodeScrypt,
  timingSafeEqual,
} from "node:crypto";
import type { IdentityEmailSender } from "./identity-email-sender.js";

const PASSWORD_KEY_LENGTH = 64;
const PASSWORD_SALT_LENGTH = 16;
const PASSWORD_MAXMEM = 64 * 1024 * 1024;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface IdentityUser {
  id: string;
  email: string;
}

export interface PersistedIdentityUser extends IdentityUser {
  status: "ACTIVE" | "SUSPENDED" | "DELETED";
  emailVerifiedAt: Date | null;
}

export interface IdentityUserWithCredentials extends PersistedIdentityUser {
  passwordHash: string;
}

export type IdentityActionTokenPurpose =
  | "EMAIL_VERIFICATION"
  | "PASSWORD_RESET";

export interface IdentityRepository {
  findUserByEmail(email: string): Promise<IdentityUserWithCredentials | null>;
  createUnverifiedUser(input: {
    email: string;
    passwordHash: string;
    verificationTokenHash: string;
    expiresAt: Date;
  }): Promise<PersistedIdentityUser>;
  createActionToken(input: {
    userId: string;
    purpose: IdentityActionTokenPurpose;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<void>;
  hasRecentActionToken(
    userId: string,
    purpose: IdentityActionTokenPurpose,
    since: Date,
  ): Promise<boolean>;
  verifyEmail(tokenHash: string, now: Date): Promise<boolean>;
  resetPassword(
    tokenHash: string,
    passwordHash: string,
    now: Date,
  ): Promise<boolean>;
  revokeActionToken(tokenHash: string, usedAt: Date): Promise<void>;
  deleteExpiredActionTokens(now: Date): Promise<number>;
  createSession(input: {
    userId: string;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<void>;
  findActiveSession(
    tokenHash: string,
    now: Date,
  ): Promise<IdentityUser | null>;
  revokeSession(tokenHash: string, revokedAt: Date): Promise<void>;
  deleteExpiredSessions(now: Date): Promise<number>;
}

export interface AuthResult {
  user: IdentityUser;
  sessionToken: string;
}

export interface IdentityServiceContract {
  register(email: string, password: string): Promise<void>;
  login(email: string, password: string): Promise<AuthResult>;
  verifyEmail(token: string): Promise<void>;
  requestEmailVerification(email: string): Promise<void>;
  requestPasswordReset(email: string): Promise<void>;
  resetPassword(token: string, password: string): Promise<void>;
  getSessionUser(sessionToken: string): Promise<IdentityUser | null>;
  logout(sessionToken: string): Promise<void>;
}

export class EmailAlreadyRegisteredError extends Error {
  constructor() {
    super("An account with that email already exists.");
    this.name = "EmailAlreadyRegisteredError";
  }
}

export class InvalidCredentialsError extends Error {
  constructor() {
    super("The email or password is incorrect.");
    this.name = "InvalidCredentialsError";
  }
}

export class InvalidActionTokenError extends Error {
  constructor() {
    super("The link is invalid or has expired.");
    this.name = "InvalidActionTokenError";
  }
}

export class IdentityService implements IdentityServiceContract {
  private static readonly VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
  private static readonly PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;
  private static readonly ACTION_EMAIL_COOLDOWN_MS = 60 * 1000;

  constructor(
    private readonly repository: IdentityRepository,
    private readonly emailSender: IdentityEmailSender,
    private readonly webOrigin: string,
    private readonly now: () => Date = () => new Date(),
    private readonly createToken: () => string = () =>
      randomBytes(32).toString("base64url"),
  ) {}

  async register(email: string, password: string): Promise<void> {
    const normalizedEmail = normalizeEmail(email);
    const token = this.createToken();
    let user: PersistedIdentityUser;
    try {
      user = await this.repository.createUnverifiedUser({
        email: normalizedEmail,
        passwordHash: await hashPassword(password),
        verificationTokenHash: hashSessionToken(token),
        expiresAt: new Date(
          this.now().getTime() + IdentityService.VERIFICATION_TTL_MS,
        ),
      });
    } catch (error) {
      if (error instanceof EmailAlreadyRegisteredError) {
        return;
      }
      throw error;
    }

    await this.deliverActionEmail(
      token,
      () =>
        this.emailSender.sendVerificationEmail(
          user.email,
          this.actionUrl("/verify-email", token),
        ),
    );
  }

  async verifyEmail(token: string): Promise<void> {
    const verified = await this.repository.verifyEmail(
      hashSessionToken(token),
      this.now(),
    );
    if (!verified) {
      throw new InvalidActionTokenError();
    }
  }

  async requestEmailVerification(email: string): Promise<void> {
    const user = await this.repository.findUserByEmail(normalizeEmail(email));
    if (!user || user.status !== "ACTIVE" || user.emailVerifiedAt) {
      return;
    }
    const now = this.now();
    if (
      await this.repository.hasRecentActionToken(
        user.id,
        "EMAIL_VERIFICATION",
        new Date(now.getTime() - IdentityService.ACTION_EMAIL_COOLDOWN_MS),
      )
    ) {
      return;
    }

    const token = this.createToken();
    await this.repository.createActionToken({
      userId: user.id,
      purpose: "EMAIL_VERIFICATION",
      tokenHash: hashSessionToken(token),
      expiresAt: new Date(now.getTime() + IdentityService.VERIFICATION_TTL_MS),
    });
    await this.deliverActionEmail(token, () =>
      this.emailSender.sendVerificationEmail(
        user.email,
        this.actionUrl("/verify-email", token),
      ),
    );
  }

  async login(email: string, password: string): Promise<AuthResult> {
    const user = await this.repository.findUserByEmail(normalizeEmail(email));
    if (!user) {
      await derivePasswordKey(password, Buffer.alloc(PASSWORD_SALT_LENGTH));
      throw new InvalidCredentialsError();
    }

    const passwordMatches = await verifyPassword(password, user.passwordHash);
    if (
      !passwordMatches ||
      user.status !== "ACTIVE" ||
      user.emailVerifiedAt === null
    ) {
      throw new InvalidCredentialsError();
    }

    return this.createSession(user);
  }

  async requestPasswordReset(email: string): Promise<void> {
    const user = await this.repository.findUserByEmail(normalizeEmail(email));
    if (
      !user ||
      user.status !== "ACTIVE" ||
      user.emailVerifiedAt === null
    ) {
      return;
    }
    const now = this.now();
    if (
      await this.repository.hasRecentActionToken(
        user.id,
        "PASSWORD_RESET",
        new Date(now.getTime() - IdentityService.ACTION_EMAIL_COOLDOWN_MS),
      )
    ) {
      return;
    }

    const token = this.createToken();
    await this.repository.createActionToken({
      userId: user.id,
      purpose: "PASSWORD_RESET",
      tokenHash: hashSessionToken(token),
      expiresAt: new Date(now.getTime() + IdentityService.PASSWORD_RESET_TTL_MS),
    });
    await this.deliverActionEmail(token, () =>
      this.emailSender.sendPasswordResetEmail(
        user.email,
        this.actionUrl("/reset-password", token),
      ),
    );
  }

  async resetPassword(token: string, password: string): Promise<void> {
    const reset = await this.repository.resetPassword(
      hashSessionToken(token),
      await hashPassword(password),
      this.now(),
    );
    if (!reset) {
      throw new InvalidActionTokenError();
    }
  }

  getSessionUser(sessionToken: string): Promise<IdentityUser | null> {
    return this.repository.findActiveSession(
      hashSessionToken(sessionToken),
      this.now(),
    );
  }

  logout(sessionToken: string): Promise<void> {
    return this.repository.revokeSession(
      hashSessionToken(sessionToken),
      this.now(),
    );
  }

  private async createSession(
    user: IdentityUser,
  ): Promise<AuthResult> {
    const sessionToken = this.createToken();
    await this.repository.createSession({
      userId: user.id,
      tokenHash: hashSessionToken(sessionToken),
      expiresAt: new Date(this.now().getTime() + SESSION_TTL_MS),
    });

    return {
      user: { id: user.id, email: user.email },
      sessionToken,
    };
  }

  private actionUrl(path: string, token: string): string {
    const url = new URL(path, this.webOrigin);
    url.searchParams.set("token", token);
    return url.toString();
  }

  private async deliverActionEmail(
    token: string,
    send: () => Promise<void>,
  ): Promise<void> {
    try {
      await send();
    } catch (error) {
      await this.repository.revokeActionToken(
        hashSessionToken(token),
        this.now(),
      );
      throw error;
    }
  }
}

export function hashSessionToken(sessionToken: string): string {
  return createHash("sha256").update(sessionToken).digest("hex");
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(PASSWORD_SALT_LENGTH);
  const key = await derivePasswordKey(password, salt);
  return `scrypt$v1$${salt.toString("hex")}$${key.toString("hex")}`;
}

async function verifyPassword(
  password: string,
  encodedHash: string,
): Promise<boolean> {
  const [algorithm, version, saltHex, keyHex] = encodedHash.split("$");
  if (
    algorithm !== "scrypt" ||
    version !== "v1" ||
    !saltHex ||
    !keyHex ||
    !/^[\da-f]{32}$/i.test(saltHex) ||
    !/^[\da-f]{128}$/i.test(keyHex)
  ) {
    return false;
  }

  const expectedKey = Buffer.from(keyHex, "hex");
  const actualKey = await derivePasswordKey(
    password,
    Buffer.from(saltHex, "hex"),
  );
  return timingSafeEqual(actualKey, expectedKey);
}

async function derivePasswordKey(
  password: string,
  salt: Buffer,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    nodeScrypt(
      password,
      salt,
      PASSWORD_KEY_LENGTH,
      { maxmem: PASSWORD_MAXMEM },
      (error, derivedKey) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(derivedKey);
      },
    );
  });
}
