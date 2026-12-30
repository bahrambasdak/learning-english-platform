# System Architecture

## Objective

Define a modular monolith that can deliver the MVP while keeping learning business rules independent from Express, provider SDKs, and the Next.js UI.

## Architectural Style

The initial system is a modular monolith:

- One deployable frontend application.
- One deployable Express API.
- PostgreSQL with Prisma.
- Object storage for audio.
- Asynchronous transcription and AI jobs.
- Provider interfaces with replaceable implementations.

Microservices are deferred until concrete scaling or team boundaries justify them.

## High-Level Diagram

```mermaid
flowchart LR
    Browser[Next.js Web App]
    API[Express API]
    Auth[Auth Provider or Session Service]
    DB[(PostgreSQL + Prisma)]
    Storage[Object Storage]
    Queue[Job Queue]
    Worker[Analysis Worker]
    Transcription[Transcription Provider]
    AI[AI Provider]

    Browser -->|HTTP/JSON| API
    Browser -->|Authenticated session| Auth
    Browser -->|Presigned upload| Storage
    API --> Auth
    API --> DB
    API --> Storage
    API --> Queue
    Queue --> Worker
    Worker --> Transcription
    Worker --> AI
    Worker --> DB
    Worker --> Storage
```

## Frontend Architecture

The Next.js application uses App Router and server or client components according to the interaction.

Recommended client responsibilities:

- Server Components for authenticated page composition and initial data where appropriate.
- TanStack Query for server-state caching and mutations.
- Zustand only for UI state that is genuinely client-local.
- Zod schemas shared from a package or contract module when the monorepo structure allows it.
- Tailwind CSS and shadcn/ui for consistent UI primitives.

The frontend must not contain provider credentials or provider-specific response assumptions.

## Backend Module Boundaries

### Identity Module

Responsibilities:

- Authentication.
- Session or token validation.
- Account lifecycle.
- Authorization for user-owned resources.

### Profile Module

Responsibilities:

- Learning goals.
- Proficiency and preference state.
- Goal updates.

### Practice Module

Responsibilities:

- Scenario retrieval.
- Session creation and state transitions.
- Recording metadata.
- Transcript persistence.
- Session history.

Business rules do not belong in Express route handlers.

### Analysis Module

Responsibilities:

- Transcription job orchestration.
- AI analysis orchestration.
- Structured output validation.
- Retry and malformed-response handling.
- Prompt-version management.

### Learning Records Module

Responsibilities:

- Mistake and vocabulary lifecycle.
- Conservative deduplication.
- Occurrence history.
- Learner save/resolve actions.

### Review Module

Responsibilities:

- Due-item selection.
- Exercise generation or selection.
- Review submission.
- Schedule updates.
- Review history.

### Progress Module

Responsibilities:

- Learner summaries.
- Repeated mistake patterns.
- Due-review counts.
- Estimated progress presentation.

### Privacy Module

Responsibilities:

- Recording deletion.
- Transcript or learning-data deletion.
- Account deletion workflow.
- Retention policy state.

## Dependency Direction

```mermaid
flowchart TD
    HTTP[Express Controllers]
    App[Application Services]
    Domain[Domain Rules]
    Ports[Provider Interfaces]
    Prisma[Prisma Repository Adapters]
    Providers[External Provider SDK Adapters]

    HTTP --> App
    App --> Domain
    App --> Ports
    Ports --> Prisma
    Ports --> Providers
```

- Controllers validate transport input and map HTTP status.
- Application services coordinate use cases.
- Domain services enforce learning rules.
- Provider interfaces define external boundaries.
- Infrastructure adapters implement interfaces.

## Provider Independence

The MVP requires provider-independent interfaces for:

- `TranscriptionProvider`
- `AIAnalysisProvider`
- `ExerciseProvider` if AI-generated exercises are implemented separately
- `ObjectStorageProvider`
- optional `IdentityProvider`

Provider implementations must not leak SDK types into controllers or domain logic.

## Asynchronous Processing

Recording upload and AI processing should not block HTTP requests for the full provider operation.

Recommended state flow:

```text
session draft
  -> recording uploaded
  -> transcription queued
  -> transcribing
  -> transcription completed
  -> analysis queued
  -> analyzing
  -> completed
```

Failure states:

- `transcription_failed`
- `analysis_failed`
- `partially_failed`

Retries should be provider-aware and bounded. A transcript must remain available after analysis failure.

## Queue Strategy

The MVP can start with a database-backed job table or a small queue implementation, depending on deployment needs.

The queue must support:

- Explicit job type.
- Payload reference rather than personal text when possible.
- Status and attempt count.
- Scheduled retry time.
- Idempotency key.
- Correlation and trace ID.
- Bounded exponential backoff.

Do not duplicate analysis after retry if the same provider operation and input are already complete.

## Authentication and Authorization

The initial identity module uses email/password credentials, `scrypt` password hashes, and revocable database-backed sessions delivered through HTTP-only cookies. The implementation is replaceable behind the identity boundary; see [ADR 0001](./decisions/0001-database-backed-cookie-sessions.md).

Baseline requirements:

- Server-side lookup and revocation of sessions.
- HTTP-only, `SameSite=Lax` cookies with `Secure` enabled in production.
- Server-side authorization from authenticated user identity.
- No user-owned resource read or mutation by ID without ownership checks.
- Origin checks for cookie-authenticated mutations.
- Account deletion and password reset state.

Registration requires email verification; password recovery uses expiring, single-use email tokens. Public registration requires SMTP configuration. Auth routes use shared database-backed rate limits, keyed with a production-configured HMAC secret.

## Data Flow

### Speaking Practice Flow

```text
User -> Next.js
  -> Create session
  -> Upload audio
  -> Transcription job
  -> Transcript persisted
  -> Analysis job
  -> Zod validation
  -> Mistake/vocabulary suggestions persisted or returned
  -> User saves records
  -> Review items created
```

### Review Flow

```text
User -> Due review query
  -> Review item returned
  -> Exercise response submitted
  -> Result validated
  -> Review history persisted
  -> Next due date updated
```

## API Design

The API uses versioned REST resources. Zod validates every external request and every provider response.

Representative resources:

- `POST /api/v1/auth/...`
- `GET /api/v1/profile`
- `PUT /api/v1/profile`
- `GET /api/v1/scenarios`
- `POST /api/v1/sessions`
- `POST /api/v1/sessions/:id/recordings`
- `POST /api/v1/sessions/:id/transcribe`
- `POST /api/v1/sessions/:id/analyze`
- `GET /api/v1/sessions/:id`
- `GET /api/v1/mistakes`
- `POST /api/v1/mistakes/:id/save`
- `GET /api/v1/vocabulary`
- `POST /api/v1/vocabulary`
- `GET /api/v1/reviews/due`
- `POST /api/v1/reviews/:id/complete`
- `GET /api/v1/dashboard`
- `DELETE /api/v1/recordings/:id`
- `DELETE /api/v1/account`

Exact controller and response contracts belong in `api-design.md`.

## Error Handling

Errors should use a stable JSON shape:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "The request contains invalid fields.",
    "details": [],
    "requestId": "..."
  }
}
```

The API must distinguish:

- Validation errors.
- Authentication errors.
- Authorization errors.
- Not-found resources.
- Provider unavailable.
- Transcription failure.
- Analysis malformed output.
- Job retry limits.
- Storage failure.
- Conflict or duplicate state.

Provider details may be logged but must not be returned to the browser unless safe and useful.

## Observability

Baseline logging:

- Request ID.
- Correlation ID.
- Authenticated user ID.
- Module and operation.
- Provider and model name.
- Status.
- Attempt count.
- Duration.
- Cost metadata where supplied.
- Safe error code.

Never log audio, transcript text, provider secrets, or learner responses by default.

## Testing Strategy

- Unit tests for deduplication, review scheduling, status transitions, and Zod output handling.
- Integration tests for Express routes and Prisma repositories.
- Provider contract tests using fixtures.
- End-to-end tests for practice, save, review, and delete flows.
- Queue tests for retries and idempotency.

AI quality tests use a versioned fixture set and separate evaluators rather than only unit snapshots.

## Deployment Architecture

The MVP can deploy as:

- One Next.js application.
- One Express API process or serverless-compatible application.
- One worker process for queued jobs.
- Managed PostgreSQL.
- Managed object storage.
- Managed queue or database-backed queue.

Docker is recommended for local parity and repeatable setup.

The worker and API may share source code and run as separate processes to keep deployment simple.

## Scaling Path

The modular monolith can scale vertically or by process:

- API replicas.
- Worker replicas.
- Read indexes and query optimization.
- Object-storage lifecycle.
- Queue partitioning.

Only extract a module into a service after there is a concrete scaling, security, or team ownership requirement.

## Architectural Risks

- Database-backed queues can become unsuitable under high job volume.
- Sharing worker and API deployments may obscure resource limits.
- Async state complexity can leak into the UI.
- Provider SDK types can escape abstraction boundaries.
- Authentication choice can constrain CSRF and cookie configuration.
- Object storage deletion and database deletion must be coordinated through explicit workflows.
