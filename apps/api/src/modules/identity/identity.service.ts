import {
  createHash,
  randomBytes,
  scrypt as nodeScrypt,
  timingSafeEqual,
} from "node:crypto";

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
}

export interface IdentityUserWithCredentials extends PersistedIdentityUser {
  passwordHash: string;
}

export interface IdentityRepository {
  findUserByEmail(email: string): Promise<IdentityUserWithCredentials | null>;
  createUserWithSession(input: {
    email: string;
    passwordHash: string;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<PersistedIdentityUser>;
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
  register(email: string, password: string): Promise<AuthResult>;
  login(email: string, password: string): Promise<AuthResult>;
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

export class IdentityService implements IdentityServiceContract {
  constructor(
    private readonly repository: IdentityRepository,
    private readonly now: () => Date = () => new Date(),
    private readonly createToken: () => string = () =>
      randomBytes(32).toString("base64url"),
  ) {}

  async register(email: string, password: string): Promise<AuthResult> {
    const normalizedEmail = normalizeEmail(email);
    const existingUser = await this.repository.findUserByEmail(normalizedEmail);
    if (existingUser) {
      throw new EmailAlreadyRegisteredError();
    }

    const sessionToken = this.createToken();
    const user = await this.repository.createUserWithSession({
      email: normalizedEmail,
      passwordHash: await hashPassword(password),
      tokenHash: hashSessionToken(sessionToken),
      expiresAt: new Date(this.now().getTime() + SESSION_TTL_MS),
    });

    return {
      user: { id: user.id, email: user.email },
      sessionToken,
    };
  }

  async login(email: string, password: string): Promise<AuthResult> {
    const user = await this.repository.findUserByEmail(normalizeEmail(email));
    if (!user) {
      await derivePasswordKey(password, Buffer.alloc(PASSWORD_SALT_LENGTH));
      throw new InvalidCredentialsError();
    }

    const passwordMatches = await verifyPassword(password, user.passwordHash);
    if (!passwordMatches || user.status !== "ACTIVE") {
      throw new InvalidCredentialsError();
    }

    return this.createSession(user);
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
