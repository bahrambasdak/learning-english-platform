# Project Review

**Review date:** 2026-12-30
**Scope:** Current repository implementation, architecture and security documentation, test setup, and recent CI/profile/authentication/E2E changes.

## Summary

The project is a modular monolith with a Next.js frontend, Express API, and Prisma/PostgreSQL persistence. The implemented product slice currently covers authentication, practice scenarios and sessions, recording upload/deletion, and learner profiles.

The current foundation is suitable for continued development and controlled local testing. It is **not yet ready for public launch or production deployment**: account lifecycle protections, durable recording storage, asynchronous processing, and most of the planned learning loop remain incomplete.

## Reviewed Areas

- API startup, error handling, CORS, request validation, and routing.
- Identity service, session cookies, authentication middleware, and persistence.
- Practice session/scenario services and ownership-scoped repositories.
- Recording upload, validation, filesystem storage, deletion, and retry status.
- Frontend authentication and dashboard/recording workflow.
- Prisma schema, migrations, seed data, and project scripts.
- Architecture, security, API, database, and testing documentation.
- CI and Playwright test setup.

## Findings and Status

### High priority: Account lifecycle protections are incomplete

The API has atomic PostgreSQL-backed auth limits and now supports email verification and password reset with hashed, single-use tokens. SMTP is required before production registration can be enabled. Account erasure is not implemented.

**Impact:** Learners cannot complete account deletion and its associated data-retention requirements are undefined.

**Next steps:** Implement account deletion and define retention/backup behavior. Keep public registration disabled until SMTP and the remaining production prerequisites are deployed.

### High priority: Production recording storage is not implemented

Audio currently uses a local filesystem adapter. API startup intentionally refuses production mode while that adapter is in use.

**Impact:** The current adapter is not durable or safe for shared/multi-instance deployment.

**Next steps:** Choose and implement a durable object-storage provider, configure least-privilege credentials outside source control, and verify lifecycle/deletion behavior before production startup is enabled.

### High priority: The core learning loop is incomplete

Profile persistence has been added. Transcript processing, AI analysis, saved mistakes and vocabulary, spaced reviews, progress summaries, and account deletion are not implemented.

**Impact:** The product cannot yet deliver the documented practice → analyze → learn → review loop.

**Next steps:** Build these as small domain/API slices with ownership constraints, migrations, business-logic tests, and privacy lifecycle requirements. Do not expose unfinished endpoints as complete functionality.

### Medium priority: Processing infrastructure is absent

There are no transcription/analysis providers, database-backed job queue, worker, bounded retry workflow, or idempotency record.

**Impact:** Long-running processing cannot yet meet the asynchronous and retryable design requirements.

**Next steps:** Select provider contracts and privacy terms, then implement a persisted job lifecycle and worker with bounded retries and idempotency. Keep provider credentials in a secret manager or environment configuration.

### Medium priority: Database integration coverage is missing

The backend now has an isolated PostgreSQL repository integration suite for identity, ownership-scoped sessions, recordings, profile updates, and concurrent rate limits. It does not yet exercise the complete HTTP-to-database stack or workflows for modules that do not exist.

**Impact:** Passing repository tests cannot detect API wiring problems, and unimplemented learning modules have no persistence coverage yet.

**Next steps:** Add authenticated HTTP-to-database tests and extend integration coverage as transcript, learning-record, review, and deletion modules are implemented.

### Medium priority: End-to-end coverage is narrow

Playwright now covers login and registration UI flows with API fixtures. It does not exercise real database-backed behavior or the complete recording/learning journey.

**Impact:** Browser-level navigation and form regressions are covered, but integrated product flows and state transitions are not.

**Next steps:** Add deterministic E2E journeys as backend capabilities become available, using provider substitutes and isolated test data.

### Lower priority: Recording constraints rely partly on browser metadata

Upload validates the declared MIME type, a basic file signature, file size, and a client-reported duration. The server does not decode the media or independently verify its duration. Request bodies are buffered in memory.

**Impact:** Duration is not tamper-proof, signature checks do not establish media safety, and concurrent large uploads can consume significant memory.

**Next steps:** Treat duration as advisory; introduce streaming storage/concurrency limits before significant traffic; consider trusted media inspection if verified duration is required.

## Implemented Improvements

- Added GitHub Actions validation for dependencies, typecheck, lint, unit tests, Prisma schema validation, build, dependency audit, and Playwright.
- Added production registration gating, PostgreSQL-backed auth attempt limits, expired-session cleanup, email verification, and password recovery.
- Added learner profile schema, service, repository, routes, and migration.
- Added Playwright login and registration workflows.
- Added README documentation for the current implementation and registration gate.

## Verification Snapshot

The following checks passed during the review/fix work:

- API unit and route tests: 35 passed.
- PostgreSQL repository integration tests: 5 passed against a temporary database after applying all migrations.
- Login, registration, email verification, and password recovery Playwright workflows: 5 passed using the installed system Chrome executable.
- Workspace typecheck.
- Web lint.
- Frontend and API production builds.
- Prisma schema validation.

The bundled Playwright browser was not installed locally, so tests ran against system Chrome. CI installs its managed Chromium browser.

## Readiness Recommendation

Continue feature work with public registration disabled until production SMTP is configured. Before production launch, require durable recording storage, end-to-end database-backed API coverage, and explicit account/data deletion and retention workflows. Before claiming the learning MVP is complete, implement transcript analysis, learning records, reviews, progress, and deterministic end-to-end coverage for the user journey.
