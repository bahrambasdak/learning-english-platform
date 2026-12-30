# API Design

## Objective

Define stable, validated REST contracts for the MVP while keeping implementation and provider details out of public response schemas.

## Conventions

- JSON request and response bodies.
- Versioned `/api/v1` routes.
- UUID resource identifiers.
- ISO 8601 UTC timestamps.
- Cursor or page-based pagination.
- Zod validation at every HTTP and provider boundary.
- Stable error envelopes.
- Ownership checks for every learner resource.

## Authentication

The initial implementation uses email/password registration and login with opaque, database-backed sessions in an HTTP-only cookie.

### Register

`POST /api/v1/auth/register`

Request:

```json
{
  "email": "learner@example.com",
  "password": "at-least-12-characters"
}
```

Email is trimmed and normalized to lowercase. Passwords must contain 12-128 characters. Unknown fields are rejected. The endpoint returns `202` with a generic message whether or not the account can be registered, and sends a verification link for a newly registered account. Registration does not create a session. Configure SMTP before enabling public registration.

### Verify Email

`POST /api/v1/auth/verify-email`

Request: `{ "token": "single-use-token" }`. Success returns `200`; invalid, expired, or previously used tokens return `400`. Verification links expire after 24 hours.

### Resend Verification

`POST /api/v1/auth/resend-verification`

Request: `{ "email": "learner@example.com" }`. Returns generic `202` whether the account exists or is eligible; eligible unverified accounts receive a new link. Requests are subject to a per-account cooldown and shared IP rate limit.

### Request Password Reset

`POST /api/v1/auth/password-reset/request`

Request: `{ "email": "learner@example.com" }`. Returns generic `202`; eligible verified accounts receive a one-hour reset link.

### Complete Password Reset

`POST /api/v1/auth/password-reset/complete`

Request: `{ "token": "single-use-token", "password": "at-least-12-characters" }`. Success returns `204`, consumes the token, and revokes all sessions for the account. Invalid, expired, or previously used tokens return `400`.

### Login

`POST /api/v1/auth/login`

Uses the same request shape and returns `200` with the public user fields. Invalid credentials return a generic `401` response. A successful login rotates to a new session.

### Current User

`GET /api/v1/auth/me`

Requires a valid session cookie and returns the authenticated user. Missing, expired, revoked, or inactive-user sessions return `401`.

### Logout

`POST /api/v1/auth/logout`

Revokes the current session and clears the session cookie. The operation is safe to repeat.

### Session and browser behavior

- Session tokens are random, opaque values. Only their SHA-256 hashes are persisted.
- Session lifetime is seven days. The cookie is `HttpOnly`, `SameSite=Lax`, path `/`, and `Secure` in production.
- Cookie-authenticated auth mutations reject a supplied `Origin` that does not match configured `WEB_ORIGIN`; CORS credentials are allowed only for that origin.
- No auth endpoint accepts a caller-supplied `userId`.
- Auth endpoints use shared PostgreSQL-backed rate limits; a production `RATE_LIMIT_HMAC_SECRET` is required. Public registration additionally requires configured SMTP.

All protected routes must authenticate the session and derive ownership from the authenticated identity. Never trust a user ID supplied by the browser.

## Shared Error Shape

```json
{
  "error": {
    "code": "STRING_CODE",
    "message": "Safe user-facing message",
    "details": [],
    "requestId": "uuid"
  }
}
```

Safe validation details may include field names and constraints, but no provider payload or transcript.

## Profile

### Get Profile

`GET /api/v1/profile`

Response fields:

- `id`
- `currentLevelEstimate`
- `targetLevel`
- `primaryGoal`
- `updatedAt`

### Update Profile

`PUT /api/v1/profile`

Validated fields:

- `currentLevelEstimate`
- `targetLevel`
- `primaryGoal`

Unknown fields are rejected.

## Scenarios

### List Scenarios

`GET /api/v1/scenarios`

Optional filters:

- `context`
- `difficulty`

Only active scenarios are returned. `page` defaults to `1` and `pageSize` defaults to `20` (maximum `50`). Unknown query fields are rejected.

Response:

```json
{
  "data": [
    {
      "id": "uuid",
      "slug": "professional-introduction",
      "title": "Introduce yourself professionally",
      "prompt": "Introduce yourself and describe your role.",
      "context": "Workplace communication",
      "difficulty": "BEGINNER"
    }
  ],
  "pagination": {
    "page": 1,
    "pageSize": 20,
    "totalItems": 1,
    "totalPages": 1
  }
}
```

## Practice Sessions

### Create Session

`POST /api/v1/sessions`

Requires authentication. The server derives the owner from the authenticated session and only starts sessions for active scenarios. Unknown request fields are rejected.

Request:

```json
{
  "scenarioId": "uuid"
}
```

Response:

- `id`
- `status` (initially `DRAFT`)
- `scenario`
- `startedAt`
- `completedAt`
- `createdAt`

### List Sessions

`GET /api/v1/sessions`

Requires authentication. Supports `page` (default `1`), `pageSize` (default `20`, maximum `50`), and an optional `status` filter. Only the authenticated user's non-deleted sessions are returned, newest first.

### Get Session

`GET /api/v1/sessions/:sessionId`

Requires authentication. A session not owned by the caller is returned as `404`, the same as a missing session.

The response contains the session status, safe scenario fields, session timestamps, and safe recording metadata (`id`, MIME type, byte size, duration, retention status, and creation time). It never includes a storage key or audio bytes.

### Session Status

Clients cannot set status directly. New sessions start as `DRAFT`; a successful recording upload transitions the session to `RECORDING_UPLOADED`. Deleting the last recording returns it to `DRAFT`. Processing transitions will be introduced with transcription and analysis.

### Upload Recording

`POST /api/v1/sessions/:sessionId/recordings`

Requires authentication, an owned, non-deleted `DRAFT` session, and a raw audio request body (not multipart or JSON).

Headers:

- `Content-Type`: exactly one of `audio/webm`, `audio/ogg`, `audio/mp4`, `audio/wav`, or `audio/mpeg`.
- `X-Recording-Duration-Seconds`: integer from `1` to `600`, reported by the client.

The body is limited to 25 MiB. The server checks the declared MIME type and basic file signature; this is not full media decoding. Duration is client-reported and is not independently verified by the server.

Success returns `201` with `{ "recording": { "id", "mimeType", "byteSize", "durationSeconds", "retentionStatus", "createdAt" } }`. Storage keys and credentials are never returned. A non-owned or missing session returns `404`; a session that is not `DRAFT` returns `409`; unsupported media returns `415`; invalid media or duration returns `400`; oversized requests return `413`.

The current local-development adapter stores files in `RECORDING_STORAGE_DIR` (default `.local-recordings` under the API working directory). The API refuses to start in production while this adapter is configured. Production deployment requires a separate durable storage adapter.

### Start Transcription

`POST /api/v1/sessions/:sessionId/transcribe`

Starts or resumes transcription idempotently. The response contains job state.

### Start Analysis

`POST /api/v1/sessions/:sessionId/analyze`

Starts analysis only when a valid transcript exists. The response contains job state.

## Mistakes

### List Mistakes

`GET /api/v1/mistakes`

Filters:

- `category`
- `status`
- `search`
- `sort`

Returns pagination, category, source correction summary, frequency, severity, and review status.

### Save or Strengthen Mistake

`POST /api/v1/mistakes/save`

Request includes:

- Analysis suggestion ID or canonical suggestion fields.
- Optional learner edits.
- Session and occurrence IDs.

The server applies deduplication, creates or updates an occurrence, and creates a review item if required.

### Update Mistake

`PATCH /api/v1/mistakes/:mistakeId`

Allowed fields:

- Explanation.
- Status.
- Severity.
- Category.

## Vocabulary

### List Vocabulary

`GET /api/v1/vocabulary`

Filters include status, tags, difficulty, and search.

### Create or Save Vocabulary

`POST /api/v1/vocabulary`

Validated fields include term, definition, contextual meaning, examples, difficulty, tags, and source session.

### Update Vocabulary

`PATCH /api/v1/vocabulary/:itemId`

Edits are allowed only for safe learner-owned fields.

## Reviews

### List Due Reviews

`GET /api/v1/reviews/due`

Optional limit and cursor parameters. The response contains the review item, exercise prompt, source type, and safe context.

### Complete Review

`POST /api/v1/reviews/:reviewId/complete`

Request:

```json
{
  "result": "correct",
  "learnerResponse": "optional text"
}
```

Allowed results:

- `correct`
- `partial`
- `incorrect`

The server updates review history and calculates the next due date in domain logic.

## Dashboard

### Get Dashboard

`GET /api/v1/dashboard`

Returns:

- Practice count.
- Due review count.
- Active mistakes.
- Top repeated categories.
- Vocabulary status.
- Recent sessions.
- Estimated progress label, if enough evidence exists.

No response is an official CEFR assessment.

## Privacy

### Delete Recording

`DELETE /api/v1/recordings/:recordingId`

Requires authentication and ownership. Returns `204` after deleting the storage object and marking its metadata `DELETED`. Storage failures return `503` and leave metadata in `DELETION_FAILED` for retry. Deleting audio does not delete derived text or learning records.

### Delete Account

`DELETE /api/v1/account`

Requires explicit confirmation according to authentication and UX policy. The response contains deletion status and provider cleanup limitations.

## Provider Contracts

Provider operations use internal Zod schemas, not public HTTP schemas.

### Transcription Input

- Recording storage reference.
- Language.
- Expected task.

### Transcription Output

- Transcript text.
- Language.
- Confidence where available.
- Provider reference.

### Analysis Input

- Transcript.
- Scenario context.
- Learner goal.
- Prompt version.
- Minimum personal data required.

### Analysis Output

- Mistake suggestions.
- Vocabulary suggestions.
- Corrections.
- Explanations.
- Exercise suggestion.
- Source positions where available.

All provider output is validated before application or persistence.
