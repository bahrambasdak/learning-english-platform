# Database Design

## Objective

Define a PostgreSQL data model that supports the MVP learning loop while keeping recordings, transcripts, AI output, and derived learning records logically separate.

The design prioritizes:

- User ownership and authorization.
- Traceability from feedback to a source transcript.
- Conservative deduplication of mistakes.
- Testable review scheduling.
- Explicit lifecycle and deletion behavior.
- PostgreSQL/Prisma compatibility.
- Minimal but practical normalization.

## Core Entities

### User

Represents an authenticated learner or future account owner.

Key fields:

- `id`
- `email`
- `passwordHash`
- `status`
- `createdAt`
- `updatedAt`
- `deletedAt`

Email is normalized to lowercase by the identity service and uniquely constrained.

### UserSession

Stores revocable login sessions. The raw cookie token is never stored.

Key fields:

- `id`
- `userId`
- `tokenHash`
- `expiresAt`
- `revokedAt`
- `createdAt`

The token hash is unique. Sessions are indexed by user and expiry, and deleting a user cascades to their sessions.

### UserProfile

Stores preferences that personalize practice.

Key fields:

- `userId`
- `currentLevelEstimate`
- `targetLevel`
- `primaryGoal`
- `createdAt`
- `updatedAt`

CEFR-like values are learner-facing estimates, not official assessments.

### LearningGoal

Allows the learner to focus on interview, remote work, meetings, migration, or everyday communication.

Key fields:

- `userId`
- `goalType`
- `targetDate`
- `status`
- `createdAt`
- `updatedAt`

### PracticeScenario

Predefined content used to start a practice session.

Key fields:

- `id`
- `slug`
- `title`
- `prompt`
- `context`
- `difficulty`
- `status`
- `createdAt`

Scenarios are stored in the database because they are learner-facing content that will evolve independently. The initial catalog is inserted idempotently by the API seed command.

### LearningSession

Represents one speaking practice attempt.

Key fields:

- `id`
- `userId`
- `scenarioId`
- `status`
- `startedAt`
- `completedAt`
- `deletedAt`
- `createdAt`
- `updatedAt`

Session statuses are explicit: `DRAFT`, `RECORDING_UPLOADED`, `TRANSCRIPTION_QUEUED`, `TRANSCRIBING`, `TRANSCRIPTION_COMPLETED`, `ANALYSIS_QUEUED`, `ANALYZING`, `COMPLETED`, `TRANSCRIPTION_FAILED`, `ANALYSIS_FAILED`, and `PARTIALLY_FAILED`. New sessions start in `DRAFT`; a successful recording upload changes the status to `RECORDING_UPLOADED`, and deleting its last recording returns it to `DRAFT`. Processing transitions are reserved for later slices.

One session owns one or more recordings, one transcript, and one or more AI analyses.

### Recording

Contains metadata and storage location for uploaded or recorded audio.

Key fields:

- `id`
- `sessionId`
- `storageKey`
- `mimeType`
- `byteSize`
- `durationSeconds`
- `retentionStatus`
- `deletedAt`
- `createdAt`

Audio bytes remain outside PostgreSQL. PostgreSQL stores metadata and an implementation-specific storage key. The current development adapter stores files on the local filesystem; this is not suitable for production or multi-instance deployment.

### Transcript

Stores transcribed text independently of audio and AI analysis.

Key fields:

- `id`
- `sessionId`
- `text`
- `language`
- `provider`
- `providerReference`
- `status`
- `createdAt`
- `updatedAt`

The transcript is retained even if later AI analysis fails. Provider reference values must not contain provider secrets.

### AIAnalysis

Stores the structured result of one provider-independent analysis operation.

Key fields:

- `id`
- `sessionId`
- `transcriptId`
- `operation`
- `status`
- `inputHash`
- `provider`
- `model`
- `promptVersion`
- `structuredOutput`
- `errorCode`
- `createdAt`
- `completedAt`

The structured output is validated by Zod before persistence. Raw provider responses should not be stored unless explicitly required for debugging and their retention is constrained.

### MistakeCategory

Provides stable labels for mistake analysis.

Key fields:

- `id`
- `slug`
- `name`
- `description`
- `active`

Initial examples include grammar, prepositions, sentence structure, tense, articles, vocabulary, and idiomatic expressions.

### Mistake

Stores a learner-owned recurring mistake record.

Key fields:

- `id`
- `userId`
- `categoryId`
- `normalizedPattern`
- `originalText`
- `correctedText`
- `explanation`
- `severity`
- `status`
- `firstObservedAt`
- `lastObservedAt`
- `occurrenceCount`
- `createdAt`
- `updatedAt`

`normalizedPattern` supports conservative deduplication and must not be the only source of truth. The system should merge only after a deterministic similarity rule is validated.

### MistakeOccurrence

Links a specific mistake to a session and source transcript while preserving history.

Key fields:

- `id`
- `mistakeId`
- `sessionId`
- `transcriptId`
- `analysisId`
- `sourceText`
- `correctedText`
- `explanation`
- `excerptStart`
- `excerptEnd`
- `createdAt`

An occurrence is never silently deleted because an audio recording is deleted. It can be retained independently as a learner-owned text record.

### VocabularyItem

Stores one learner-owned word, phrase, idiom, or technical term.

Key fields:

- `id`
- `userId`
- `term`
- `normalizedTerm`
- `definition`
- `contextualMeaning`
- `partOfSpeech`
- `difficulty`
- `status`
- `createdAt`
- `updatedAt`

### VocabularyExample

Stores learner, session, or AI-generated usage examples.

Key fields:

- `id`
- `vocabularyItemId`
- `exampleText`
- `sourceType`
- `sessionId`
- `createdAt`

Source type distinguishes learner-authored, session-derived, and AI-generated examples.

### VocabularyTag

Supports filtering and future learning paths.

Key fields:

- `id`
- `slug`
- `name`

The MVP can use `VocabularyTag` plus a join table rather than storing JSON tag arrays.

### ReviewItem

Represents a due review for either a mistake or vocabulary item.

Key fields:

- `id`
- `userId`
- `itemType`
- `mistakeId`
- `vocabularyItemId`
- `exerciseType`
- `status`
- `dueAt`
- `lastReviewedAt`
- `reviewCount`
- `ease`
- `intervalDays`
- `createdAt`
- `updatedAt`

Exactly one of `mistakeId` or `vocabularyItemId` must be set in application validation and should be enforced when possible through database constraints.

### ReviewHistory

Stores the result of each review attempt.

Key fields:

- `id`
- `reviewItemId`
- `userId`
- `sessionId`
- `result`
- `learnerResponse`
- `correctResponse`
- `previousDueAt`
- `nextDueAt`
- `previousIntervalDays`
- `nextIntervalDays`
- `reviewedAt`

Initial results are `correct`, `partial`, and `incorrect`. Learner responses may be text and may require a separate retention policy from source recordings.

### Exercise

Stores or references a review or practice exercise.

Key fields:

- `id`
- `exerciseType`
- `prompt`
- `expectedAnswer`
- `source`
- `difficulty`
- `status`
- `createdAt`

Expected answers can be hidden from the learner while the exercise is active.

### ExerciseAttempt

Links a learner, exercise, and review or session context.

Key fields:

- `id`
- `userId`
- `exerciseId`
- `sessionId`
- `reviewItemId`
- `result`
- `learnerResponse`
- `feedback`
- `createdAt`

### LearningProgress

Stores summarized, actionable progress rather than streaming every event.

Key fields:

- `id`
- `userId`
- `periodStart`
- `periodEnd`
- `practiceCount`
- `completedReviewCount`
- `mistakeOccurrenceCount`
- `repeatedMistakeCount`
- `vocabularyLearnedCount`
- `estimatedLevel`
- `calculatedAt`

The summary can be recomputed rather than updating transactionally with every learner action. It must never be presented as an official CEFR assessment.

## Entity Relationship Diagram

```mermaid
erDiagram
    User ||--o{ UserSession : authenticates
    User ||--o| UserProfile : has
    User ||--o{ LearningGoal : defines
    User ||--o{ LearningSession : owns
    PracticeScenario ||--o{ LearningSession : used_by
    LearningSession ||--o{ Recording : contains
    LearningSession ||--o{ Transcript : has
    Transcript ||--o{ AIAnalysis : analyzed_by
    LearningSession ||--o{ AIAnalysis : analyzed
    AIAnalysis ||--o{ MistakeOccurrence : identifies
    MistakeCategory ||--o{ Mistake : categorizes
    User ||--o{ Mistake : owns
    Mistake ||--o{ MistakeOccurrence : has
    LearningSession ||--o{ MistakeOccurrence : source
    User ||--o{ VocabularyItem : owns
    VocabularyItem ||--o{ VocabularyExample : includes
    LearningSession ||--o{ VocabularyExample : source
    VocabularyItem }o--o{ VocabularyTag : tagged
    User ||--o{ ReviewItem : owns
    Mistake ||--o{ ReviewItem : reviewed_as
    VocabularyItem ||--o{ ReviewItem : reviewed_as
    ReviewItem ||--o{ ReviewHistory : has
    Exercise ||--o{ ExerciseAttempt : attempted
    User ||--o{ ExerciseAttempt : performs
    LearningSession ||--o{ ExerciseAttempt : context
    ReviewItem ||--o{ ExerciseAttempt : context
    User ||--o{ LearningProgress : summarizes
```

## Relationships and Constraints

- Every learner-owned entity references `User.id`.
- `LearningSession.userId`, `Recording.sessionId`, `Transcript.sessionId`, and `AIAnalysis.sessionId` form the session ownership chain.
- A transcript belongs to one session in the MVP.
- A session can have more than one recording if replacement or retry is supported.
- `MistakeOccurrence` links derived text to a source session and transcript.
- Deleting a session does not automatically erase mistake or vocabulary records.
- `ReviewItem` should reference exactly one mistake or vocabulary item.
- Unique constraints should prevent exact duplicate learner+scenario entries where needed.
- Soft deletion is used for user-owned learning records and recordings where audit or recovery is required.
- Hard deletion is used for account erasure and storage-object removal after confirmation.

## Prisma-Oriented Design

Prisma models should use:

- `@id` UUIDs or database-generated UUID types.
- `@default(now())` for creation timestamps.
- `@updatedAt` for mutable entities.
- Explicit enum types for status and result values.
- Indexes on user ownership and due-state queries.
- Cascade delete only where the child has no independent lifecycle.
- `Restrict` or `NoAction` for important ownership links.

Do not cascade delete a transcript when a recording is deleted. Do not cascade delete mistake occurrences when a session is soft-deleted.

## Indexing Strategy

### High-Priority Indexes

- `LearningSession(userId, createdAt DESC)`
- `LearningSession(userId, status)`
- `Transcript(sessionId)`
- `AIAnalysis(sessionId, status)`
- `Recording(sessionId)`
- `Mistake(userId, status, lastObservedAt DESC)`
- `Mistake(userId, normalizedPattern)`
- `MistakeOccurrence(mistakeId, createdAt DESC)`
- `VocabularyItem(userId, normalizedTerm)`
- `VocabularyItem(userId, status)`
- `ReviewItem(userId, dueAt, status)`
- `ReviewHistory(reviewItemId, reviewedAt DESC)`
- `ExerciseAttempt(userId, createdAt DESC)`

Additional indexes should be added only after query plans show a need.

## Data Lifecycle

### Session and Recording

- A recording upload accepts raw audio up to 25 MiB and a client-reported duration from 1 to 600 seconds. The API validates the MIME type and basic signature but does not independently decode media or verify duration.
- Audio is written to local development storage before metadata is committed. A failed metadata transaction attempts to remove the newly written file.
- Successful upload creates `AVAILABLE` metadata and transitions the draft session to `RECORDING_UPLOADED`.
- Recording deletion changes status to `DELETION_PENDING`, removes the storage object, then marks metadata `DELETED`. A storage failure leaves `DELETION_FAILED` for a retry; deleting the last remaining recording returns the session to `DRAFT`.
- Transcript and derived learning records remain unless explicitly deleted.

### Transcript and Analysis

- Transcript creation succeeds independently of AI analysis.
- AI analysis can be retried without deleting prior records.
- Only the latest validated analysis is shown as the default, while history remains available.

### Mistakes and Vocabulary

- User selection creates or strengthens records.
- AI suggestions are not automatically learner-owned until saved.
- Conservative merge updates occurrence count and timestamps.
- Record deactivation does not erase history.

### Review

- A review item can be due immediately, in fixed intervals, or postponed.
- A review attempt writes immutable history and updates one current review state.
- Deleting the source mistake or vocabulary item should remove active review references explicitly.

### Account Deletion

Account deletion must remove or irreversibly anonymize learner-owned database records and associated audio. Provider deletion is a separate best-effort or provider-defined operation and must be documented.

## Privacy and Security

- Every API query must begin from the authenticated `userId`.
- Avoid storing provider secrets or secret-bearing URLs in database records.
- Do not store raw AI response content when `structuredOutput` is sufficient.
- Encrypt audio and sensitive transcripts according to infrastructure capabilities.
- Restrict operational logging to IDs and status, never transcript text or credentials.
- Limit data exports to user-owned records.
- Document backup retention and deletion behavior.
- Treat learner responses and AI examples as personal data.

## Migration Strategy

1. Use Prisma migrations for schema changes.
2. Add nullable fields before backfills where data compatibility requires it.
3. Backfill and verify data in a separate migration or controlled job.
4. Add constraints after backfill succeeds.
5. Add indexes after measuring MVP query plans.
6. Never change meaning-bearing enum values without a migration and compatibility plan.

## Unresolved Database Decisions

- Which production object-storage provider and deletion retry worker will replace the development-only local filesystem adapter.
- Whether transcript text is encrypted at the application or database level.
- Whether exact provider and model names are stored as free text or normalized tables.
- Which fields are required for MVP scenario templates.
- Whether user vocabulary examples require moderation or a separate status.
