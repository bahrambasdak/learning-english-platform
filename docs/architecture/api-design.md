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

The final authentication implementation will be chosen before implementation. Until then, APIs assume:

- A valid authenticated identity.
- An authorization middleware that supplies `userId`.
- Cookie or bearer transport configured securely.

No endpoint accepts an arbitrary `userId` from the request body.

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
- `status`

Response is paginated and contains scenario IDs, titles, prompts, and context.

## Practice Sessions

### Create Session

`POST /api/v1/sessions`

Request:

```json
{
  "scenarioId": "uuid"
}
```

Response:

- `id`
- `status`
- `scenario`
- `createdAt`

### Upload Recording

`POST /api/v1/sessions/:sessionId/recordings`

The API first creates recording metadata or accepts a multipart upload, depending on deployment infrastructure.

Validated fields:

- MIME type.
- Maximum byte size.
- Optional duration.

The response contains recording status and storage or upload information. Storage credentials must not be exposed in general session responses.

### Start Transcription

`POST /api/v1/sessions/:sessionId/transcribe`

Starts or resumes transcription idempotently. The response contains job state.

### Start Analysis

`POST /api/v1/sessions/:sessionId/analyze`

Starts analysis only when a valid transcript exists. The response contains job state.

### Get Session

`GET /api/v1/sessions/:sessionId`

Includes session status, safe scenario information, transcript state, analysis status, saved result counts, and recording status. It must not expose provider secrets or raw provider responses.

### List Sessions

`GET /api/v1/sessions`

Supports pagination and status filters. Returns summary data only.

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

Deletes or schedules deletion of the storage object and marks metadata deleted. Derived text records are not deleted unless separately requested.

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
