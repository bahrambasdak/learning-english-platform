import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "./app.js";
import { InvalidCredentialsError } from "./modules/identity/identity.service.js";
import type { IdentityServiceContract } from "./modules/identity/identity.service.js";
import { PracticeSessionNotFoundError } from "./modules/practice/practice.service.js";
import type {
  PracticeScenario,
  PracticeServiceContract,
  PracticeSession,
} from "./modules/practice/practice.service.js";
import type {
  RecordingServiceContract,
  RecordingSummary,
} from "./modules/practice/recording.service.js";

describe("GET /health", () => {
  it("returns a validated healthy response", async () => {
    const response = await request(createApp()).get("/health");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "ok" });
  });
});

describe("identity routes", () => {
  const user = {
    id: "61e99ddb-ea15-4f69-9842-6af98961e853",
    email: "learner@example.com",
  };
  const sessionToken = Buffer.alloc(32, 1).toString("base64url");

  function createIdentityService(): IdentityServiceContract {
    return {
      register: vi.fn(async () => undefined),
      login: vi.fn(async () => ({ user, sessionToken })),
      verifyEmail: vi.fn(async () => undefined),
      requestEmailVerification: vi.fn(async () => undefined),
      requestPasswordReset: vi.fn(async () => undefined),
      resetPassword: vi.fn(async () => undefined),
      getSessionUser: vi.fn(async () => user),
      logout: vi.fn(async () => undefined),
    };
  }

  it("validates registration and returns a non-enumerating verification response", async () => {
    const identityService = createIdentityService();
    const response = await request(
      createApp({ identityService }),
    )
      .post("/api/v1/auth/register")
      .set("Origin", "http://localhost:3000")
      .send({
        email: " Learner@Example.com ",
        password: "a-secure-password",
      });

    expect(response.status).toBe(202);
    expect(response.body.message).toContain("If the account is eligible");
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.headers["x-request-id"]).toBeDefined();
    expect(response.headers["set-cookie"]).toBeUndefined();
    expect(identityService.register).toHaveBeenCalledWith(
      "learner@example.com",
      "a-secure-password",
    );
  });

  it("rejects unexpected registration fields", async () => {
    const identityService = createIdentityService();
    const response = await request(
      createApp({ identityService }),
    )
      .post("/api/v1/auth/register")
      .send({
        email: user.email,
        password: "a-secure-password",
        userId: "attacker-controlled",
      });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    expect(identityService.register).not.toHaveBeenCalled();
  });

  it("logs in with normalized email and returns a session cookie", async () => {
    const identityService = createIdentityService();
    const response = await request(createApp({ identityService }))
      .post("/api/v1/auth/login")
      .set("Origin", "http://localhost:3000")
      .send({
        email: " Learner@Example.com ",
        password: "a-secure-password",
      });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ user });
    const sessionCookie = response.headers["set-cookie"]?.[0] ?? "";
    expect(sessionCookie).toContain("HttpOnly");
    expect(sessionCookie).toContain("SameSite=Lax");
    expect(identityService.login).toHaveBeenCalledWith(
      "learner@example.com",
      "a-secure-password",
    );
  });

  it("rejects a mutation from a different origin", async () => {
    const identityService = createIdentityService();
    const response = await request(
      createApp({ identityService }),
    )
      .post("/api/v1/auth/login")
      .set("Origin", "https://untrusted.example")
      .send({ email: user.email, password: "valid-password" });

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("INVALID_ORIGIN");
  });

  it("returns a generic error for invalid login credentials", async () => {
    const identityService = createIdentityService();
    identityService.login = vi
      .fn()
      .mockRejectedValue(new InvalidCredentialsError());
    const response = await request(createApp({ identityService }))
      .post("/api/v1/auth/login")
      .send({ email: user.email, password: "incorrect-password" });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("INVALID_CREDENTIALS");
    expect(response.body.error.message).toBe(
      "The email or password is incorrect.",
    );
  });

  it("verifies email action tokens without returning the raw token", async () => {
    const identityService = createIdentityService();
    const response = await request(createApp({ identityService }))
      .post("/api/v1/auth/verify-email")
      .send({ token: "a".repeat(32) });

    expect(response.status).toBe(200);
    expect(identityService.verifyEmail).toHaveBeenCalledWith("a".repeat(32));
    expect(response.body).not.toHaveProperty("token");
  });

  it("returns the same accepted response for eligible and unknown reset emails", async () => {
    const identityService = createIdentityService();
    const app = createApp({ identityService });

    const response = await request(app)
      .post("/api/v1/auth/password-reset/request")
      .send({ email: user.email });
    const anotherResponse = await request(app)
      .post("/api/v1/auth/password-reset/request")
      .send({ email: "missing@example.com" });

    expect(response.status).toBe(202);
    expect(anotherResponse.status).toBe(202);
    expect(response.body).toEqual(anotherResponse.body);
    expect(identityService.requestPasswordReset).toHaveBeenCalledWith(user.email);
  });

  it("returns a generic accepted response when requesting verification again", async () => {
    const identityService = createIdentityService();
    const response = await request(createApp({ identityService }))
      .post("/api/v1/auth/resend-verification")
      .send({ email: user.email });

    expect(response.status).toBe(202);
    expect(response.body.message).toContain("If the account is eligible");
    expect(identityService.requestEmailVerification).toHaveBeenCalledWith(
      user.email,
    );
  });

  it("validates and applies password reset tokens", async () => {
    const identityService = createIdentityService();
    const response = await request(createApp({ identityService }))
      .post("/api/v1/auth/password-reset/complete")
      .send({ token: "b".repeat(32), password: "a-new-secure-password" });

    expect(response.status).toBe(204);
    expect(identityService.resetPassword).toHaveBeenCalledWith(
      "b".repeat(32),
      "a-new-secure-password",
    );
  });

  it("requires a valid session to read the current user", async () => {
    const identityService = createIdentityService();
    const app = createApp({ identityService });

    const unauthorized = await request(app).get("/api/v1/auth/me");
    expect(unauthorized.status).toBe(401);

    const authenticated = await request(app)
      .get("/api/v1/auth/me")
      .set("Cookie", `learning_session=${sessionToken}`);
    expect(authenticated.status).toBe(200);
    expect(authenticated.body).toEqual({ user });
    expect(identityService.getSessionUser).toHaveBeenCalledWith(sessionToken);
  });

  it("can disable public registration", async () => {
    const identityService = createIdentityService();
    const response = await request(
      createApp({ identityService, registrationEnabled: false }),
    )
      .post("/api/v1/auth/register")
      .send({
        email: user.email,
        password: "a-secure-password",
      });

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("REGISTRATION_DISABLED");
    expect(identityService.register).not.toHaveBeenCalled();
  });

  it("rate limits repeated login attempts", async () => {
    const identityService = createIdentityService();
    identityService.login = vi
      .fn()
      .mockRejectedValue(new InvalidCredentialsError());
    const app = createApp({ identityService });

    let lastStatus = 0;
    for (let attempt = 0; attempt < 11; attempt += 1) {
      const response = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: user.email, password: "incorrect-password" });
      lastStatus = response.status;
      if (attempt < 10) {
        expect(response.status).toBe(401);
      }
    }

    expect(lastStatus).toBe(429);
  });

  it("revokes the current session and clears its cookie on logout", async () => {
    const identityService = createIdentityService();
    const response = await request(createApp({ identityService }))
      .post("/api/v1/auth/logout")
      .set("Cookie", `learning_session=${sessionToken}`);

    expect(response.status).toBe(204);
    expect(identityService.logout).toHaveBeenCalledWith(sessionToken);
    expect(response.headers["set-cookie"]?.[0] ?? "").toContain(
      "Expires=Thu, 01 Jan 1970",
    );
  });
});

describe("practice routes", () => {
  const user = {
    id: "61e99ddb-ea15-4f69-9842-6af98961e853",
    email: "learner@example.com",
  };
  const sessionToken = Buffer.alloc(32, 4).toString("base64url");
  const scenario: PracticeScenario = {
    id: "973efb7f-d267-405c-a21b-1809fc724ab4",
    slug: "professional-introduction",
    title: "Introduce yourself professionally",
    prompt: "Introduce yourself and describe your role.",
    context: "Workplace communication",
    difficulty: "BEGINNER",
  };
  const practiceSession: PracticeSession = {
    id: "106e63d9-fad4-43c2-af21-e30fe49413e4",
    status: "DRAFT",
    scenario,
    recordings: [],
    startedAt: new Date("2026-01-01T00:00:00.000Z"),
    completedAt: null,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
  };

  function createIdentityService(): IdentityServiceContract {
    return {
      register: vi.fn(async () => undefined),
      login: vi.fn(async () => ({ user, sessionToken })),
      verifyEmail: vi.fn(async () => undefined),
      requestEmailVerification: vi.fn(async () => undefined),
      requestPasswordReset: vi.fn(async () => undefined),
      resetPassword: vi.fn(async () => undefined),
      getSessionUser: vi.fn(async () => user),
      logout: vi.fn(async () => undefined),
    };
  }

  function createPracticeService(): PracticeServiceContract {
    return {
      listScenarios: vi.fn(async () => ({
        items: [scenario],
        pagination: {
          page: 1,
          pageSize: 20,
          totalItems: 1,
          totalPages: 1,
        },
      })),
      createSession: vi.fn(async () => practiceSession),
      listSessions: vi.fn(async () => ({
        items: [practiceSession],
        pagination: {
          page: 1,
          pageSize: 20,
          totalItems: 1,
          totalPages: 1,
        },
      })),
      getSession: vi.fn(async () => practiceSession),
    };
  }

  it("returns authenticated scenario listings and user-scoped session history", async () => {
    const identityService = createIdentityService();
    const practiceService = createPracticeService();
    const app = createApp({ identityService, practiceService });

    const scenarios = await request(app)
      .get("/api/v1/scenarios")
      .set("Cookie", `learning_session=${sessionToken}`);
    expect(scenarios.status).toBe(200);
    expect(scenarios.body.data).toEqual([scenario]);

    const sessions = await request(app)
      .get("/api/v1/sessions")
      .set("Cookie", `learning_session=${sessionToken}`);
    expect(sessions.status).toBe(200);
    expect(sessions.body.data).toMatchObject([
      {
        id: practiceSession.id,
        status: "DRAFT",
        scenario,
        startedAt: practiceSession.startedAt.toISOString(),
        completedAt: null,
        createdAt: practiceSession.createdAt.toISOString(),
      },
    ]);
    expect(practiceService.listSessions).toHaveBeenCalledWith(user.id, {
      page: 1,
      pageSize: 20,
    });
  });

  describe("recording routes", () => {
      const user = {
        id: "61e99ddb-ea15-4f69-9842-6af98961e853",
        email: "learner@example.com",
      };
      const sessionToken = Buffer.alloc(32, 5).toString("base64url");
      const recordingId = "01d3abed-80ef-43f2-9ee4-82be58202f28";
      const recording: RecordingSummary = {
        id: recordingId,
        mimeType: "audio/webm",
        byteSize: 6,
        durationSeconds: 30,
        retentionStatus: "AVAILABLE",
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
      };

      function createIdentityService(): IdentityServiceContract {
        return {
          register: vi.fn(async () => undefined),
          login: vi.fn(async () => ({
            user,
            sessionToken,
          })),
          verifyEmail: vi.fn(async () => undefined),
          requestEmailVerification: vi.fn(async () => undefined),
          requestPasswordReset: vi.fn(async () => undefined),
          resetPassword: vi.fn(async () => undefined),
          getSessionUser: vi.fn(async () => user),
          logout: vi.fn(async () => undefined),
        };
      }

      function createRecordingService(): RecordingServiceContract {
        return {
          upload: vi.fn(async () => recording),
          delete: vi.fn(async () => undefined),
        };
      }

      it("requires authentication and stores audio only through the authenticated session", async () => {
        const identityService = createIdentityService();
        const recordingService = createRecordingService();
        const app = createApp({ identityService, recordingService });
        const sessionId = "106e63d9-fad4-43c2-af21-e30fe49413e4";
        const audio = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x00, 0x01]);

        const unauthorized = await request(app)
          .post(`/api/v1/sessions/${sessionId}/recordings`)
          .set("Content-Type", "audio/webm")
          .set("X-Recording-Duration-Seconds", "30")
          .send(audio);
        expect(unauthorized.status).toBe(401);

        const uploaded = await request(app)
          .post(`/api/v1/sessions/${sessionId}/recordings`)
          .set("Cookie", `learning_session=${sessionToken}`)
          .set("Origin", "http://localhost:3000")
          .set("Content-Type", "audio/webm;codecs=opus")
          .set("X-Recording-Duration-Seconds", "30")
          .send(audio);

        expect(uploaded.status).toBe(201);
        expect(uploaded.body.recording).toMatchObject({
          id: recordingId,
          mimeType: "audio/webm",
          byteSize: 6,
          retentionStatus: "AVAILABLE",
        });
        expect(uploaded.body.recording.storageKey).toBeUndefined();
        expect(recordingService.upload).toHaveBeenCalledWith({
          userId: user.id,
          sessionId,
          mimeType: "audio/webm",
          durationSeconds: 30,
          data: audio,
        });
      });

      it("rejects untrusted origins, unsupported media, and invalid duration metadata", async () => {
        const identityService = createIdentityService();
        const recordingService = createRecordingService();
        const app = createApp({ identityService, recordingService });
        const path = "/api/v1/sessions/106e63d9-fad4-43c2-af21-e30fe49413e4/recordings";
        const audio = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x00, 0x01]);

        const untrusted = await request(app)
          .post(path)
          .set("Cookie", `learning_session=${sessionToken}`)
          .set("Origin", "https://untrusted.example")
          .set("Content-Type", "audio/webm")
          .set("X-Recording-Duration-Seconds", "30")
          .send(audio);
        expect(untrusted.status).toBe(403);

        const unsupported = await request(app)
          .post(path)
          .set("Cookie", `learning_session=${sessionToken}`)
          .set("Content-Type", "video/webm")
          .send(audio);
        expect(unsupported.status).toBe(415);

        const invalidDuration = await request(app)
          .post(path)
          .set("Cookie", `learning_session=${sessionToken}`)
          .set("Content-Type", "audio/webm")
          .set("X-Recording-Duration-Seconds", "601")
          .send(audio);
        expect(invalidDuration.status).toBe(400);
        expect(recordingService.upload).not.toHaveBeenCalled();
      });

      it("deletes recordings only for the authenticated user and enforces same-origin requests", async () => {
        const identityService = createIdentityService();
        const recordingService = createRecordingService();
        const app = createApp({ identityService, recordingService });

        const forbidden = await request(app)
          .delete(`/api/v1/recordings/${recordingId}`)
          .set("Cookie", `learning_session=${sessionToken}`)
          .set("Origin", "https://untrusted.example");
        expect(forbidden.status).toBe(403);
        expect(recordingService.delete).not.toHaveBeenCalled();

        const deleted = await request(app)
          .delete(`/api/v1/recordings/${recordingId}`)
          .set("Cookie", `learning_session=${sessionToken}`)
          .set("Origin", "http://localhost:3000");

        expect(deleted.status).toBe(204);
        expect(recordingService.delete).toHaveBeenCalledWith(user.id, recordingId);
      });
  });

  it("requires authentication and validates scenario query parameters", async () => {
    const identityService = createIdentityService();
    const practiceService = createPracticeService();
    const app = createApp({ identityService, practiceService });

    const unauthorized = await request(app).get("/api/v1/scenarios");
    expect(unauthorized.status).toBe(401);

    const invalidQuery = await request(app)
      .get("/api/v1/scenarios?page=0")
      .set("Cookie", `learning_session=${sessionToken}`);
    expect(invalidQuery.status).toBe(400);
    expect(invalidQuery.body.error.code).toBe("VALIDATION_ERROR");
    expect(practiceService.listScenarios).not.toHaveBeenCalled();
  });

  it("creates a session for the authenticated user, not a caller-supplied user id", async () => {
    const identityService = createIdentityService();
    const practiceService = createPracticeService();
    const response = await request(createApp({ identityService, practiceService }))
      .post("/api/v1/sessions")
      .set("Cookie", `learning_session=${sessionToken}`)
      .send({ scenarioId: scenario.id });

    expect(response.status).toBe(201);
    expect(practiceService.createSession).toHaveBeenCalledWith(
      user.id,
      scenario.id,
    );

    const spoofed = await request(
      createApp({ identityService, practiceService }),
    )
      .post("/api/v1/sessions")
      .set("Cookie", `learning_session=${sessionToken}`)
      .send({ scenarioId: scenario.id, userId: "attacker-controlled" });
    expect(spoofed.status).toBe(400);
    expect(practiceService.createSession).toHaveBeenCalledTimes(1);
  });

  it("rejects session creation from an untrusted origin", async () => {
    const identityService = createIdentityService();
    const practiceService = createPracticeService();
    const response = await request(
      createApp({ identityService, practiceService }),
    )
      .post("/api/v1/sessions")
      .set("Cookie", `learning_session=${sessionToken}`)
      .set("Origin", "https://untrusted.example")
      .send({ scenarioId: scenario.id });

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("INVALID_ORIGIN");
    expect(practiceService.createSession).not.toHaveBeenCalled();
  });

  it("returns a not-found response for sessions outside the authenticated user's scope", async () => {
    const identityService = createIdentityService();
    const practiceService = createPracticeService();
    practiceService.getSession = vi
      .fn()
      .mockRejectedValue(new PracticeSessionNotFoundError());

    const response = await request(
      createApp({ identityService, practiceService }),
    )
      .get(`/api/v1/sessions/${practiceSession.id}`)
      .set("Cookie", `learning_session=${sessionToken}`);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("SESSION_NOT_FOUND");
  });
});
