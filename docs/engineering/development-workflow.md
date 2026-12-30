# Development Workflow

## Objective

Provide an incremental workflow that preserves architecture boundaries and proves each feature before moving to the next.

## Implementation Sequence

Each feature follows this sequence:

1. Define the business purpose.
2. Write acceptance criteria.
3. Identify data, provider, and UI dependencies.
4. Define API and domain contracts.
5. Implement business logic in services.
6. Implement persistence adapters.
7. Implement provider adapters.
8. Implement validated API routes.
9. Implement UI states.
10. Add unit, integration, and end-to-end tests.
11. Review security and privacy.
12. Update documentation.

Do not mark a feature complete solely because the UI works.

## MVP Implementation Slices

### Slice 1: Project and Authentication Foundation

- Initialize Next.js, Express, TypeScript, Prisma, Tailwind, and test tooling.
- Define environment configuration.
- Establish authenticated user identity.
- Establish shared error and validation helpers.
- Current status: email/password auth with email verification and password recovery, revocable cookie sessions, API validation, shared database-backed auth rate limits, and login/register UI are implemented. Account erasure remains open.

### Slice 2: Practice Session Foundation

- Create scenario and session models.
- Implement session creation and history.
- Implement session ownership checks.
- Add session status transitions.
- Current status: active seeded scenarios, authenticated session creation, owner-scoped history/detail, and validated internal status transitions are implemented. Recording upload and transcription remain later slices.

### Slice 3: Recording Upload

- Implement audio metadata and object storage.
- Implement upload authorization.
- Implement MIME and size validation.
- Implement recording deletion.
- Current status: authenticated raw-body upload, local development filesystem storage, metadata persistence, ownership-scoped deletion, and dashboard recording/file selection are implemented. The migration must be applied to each development database before use. Local storage is not production-ready; duration is client-reported and not server-decoded.

### Slice 4: Transcription

- Define the transcription provider interface.
- Implement a provider adapter.
- Implement queued job state.
- Persist transcript independently.
- Test success and retry states.

### Slice 5: AI Analysis

- Define Zod output schemas.
- Implement the analysis provider interface.
- Implement prompt-version persistence.
- Validate and persist structured analysis.
- Preserve transcript after provider or schema failure.

### Slice 6: Learning Records

- Implement mistake save and deduplication.
- Implement vocabulary save.
- Implement occurrence history.
- Add list, filter, edit, and deactivate operations.

### Slice 7: Review

- Implement due-item queries.
- Implement production exercises.
- Implement review submission.
- Implement fixed scheduling updates.
- Preserve review history.

### Slice 8: Dashboard and End-to-End Validation

- Summarize due reviews, mistakes, vocabulary, and recent sessions.
- Label estimated progress clearly.
- Run the complete user journey.
- Verify privacy deletion.

## Repository Practices

- Keep changes small and reviewable.
- Follow existing naming and folder conventions.
- Use strict TypeScript.
- Avoid unrelated cleanup.
- Update related documentation with architectural decisions.
- Use Architecture Decision Records for significant changes.

## Pull Request Checklist

Before merging:

- Acceptance criteria are covered.
- TypeScript builds without strict-mode errors.
- Relevant tests pass.
- API inputs use Zod.
- Authorization is enforced.
- Provider interfaces remain provider-independent.
- Secrets are absent.
- Logs contain no transcript or credential data.
- Documentation is updated.
- Database migrations are reversible or carefully staged.

## Environment and Tooling

The repository should document:

- Required Node.js version.
- Package manager.
- PostgreSQL setup.
- Prisma commands.
- Object storage configuration.
- Provider environment variables.
- Test commands.
- Docker or local parity setup.

Versions should be selected from official package documentation when implementation begins.
