# Testing Strategy

## Objective

Verify correctness, privacy, provider resilience, and the complete learner learning loop.

## Test Layers

### Unit Tests

Use Vitest for domain and business logic.

Priority areas:

- Mistake deduplication.
- Review scheduling.
- Session state transitions.
- Zod output validation.
- Provider retry decisions.
- Result aggregation.
- Deletion workflow state.
- Error-code mapping.

Unit tests must not require a running database or external provider.

### Integration Tests

Use API and database integration tests.

Priority areas:

- Authentication and ownership.
- Session creation and history.
- Recording metadata.
- Transcript persistence after analysis failure.
- Mistake and vocabulary save operations.
- Review history and due-state updates.
- Dashboard summary queries.
- Recording and account deletion behavior.

Use an isolated PostgreSQL test database. The API integration suite uses `TEST_DATABASE_URL` and refuses to run against a non-local database unless its database name includes `test`. It creates uniquely named fixture rows and removes only those rows after each test; it never truncates tables.

Run it after applying the project's migrations to that test database:

```sh
pnpm --filter api db:deploy
pnpm --filter api test:integration
```

Set both `DATABASE_URL` (for Prisma migrations) and `TEST_DATABASE_URL` (for the integration test client) to the isolated test database. Never point either variable at a production or shared development database.

### Provider Contract Tests

Use fixtures to test:

- Transcription success.
- Empty transcript.
- Provider timeout.
- Malformed JSON.
- Zod validation failure.
- Missing source text.
- Unsupported category.
- Provider retry state.

Contract fixtures should avoid real personal or sensitive data.

### End-to-End Tests

Use Playwright for critical journeys:

1. Sign in.
2. Create a speaking session.
3. Upload or provide a test recording.
4. View transcript and analysis.
5. Save mistake and vocabulary records.
6. Complete a due review.
7. View the dashboard.
8. Delete a recording.

Use provider substitutes or recorded fixtures instead of paid external calls in deterministic CI.

## AI Evaluation

AI quality is tested separately from unit behavior.

Fixture categories:

- Articles.
- Prepositions.
- Tense.
- Sentence structure.
- Vocabulary use.
- Idioms.
- Technical concepts.
- False positives.
- Empty or short transcripts.
- Mixed contexts.
- Malformed provider responses.

Evaluation outputs should include:

- Schema-valid rate.
- Correction precision.
- Correction recall.
- Source traceability.
- Category agreement.
- Exercise usefulness.
- Retry and provider-failure rate.
- Cost and latency.

AI quality thresholds can be set only after a representative fixture set exists.

## Acceptance Gates

### Backend Feature Complete

- Domain rules pass unit tests.
- API integration tests pass.
- Authorization tests pass.
- Database migration is applied in test.
- Provider contract tests pass.
- Logs and errors meet security requirements.

### Frontend Feature Complete

- Loading, empty, partial, success, and failure states are covered.
- Keyboard and accessible labels are valid.
- Core state transitions work in end-to-end tests.
- No provider or secret data is exposed.

### Product Feature Complete

- Acceptance criteria are demonstrated.
- Privacy behavior is documented.
- The next learning action is clear.
- Data lifecycle is tested.
- Documentation is updated.

## CI Commands

CI should run:

- TypeScript type-check.
- Lint.
- Unit tests.
- Integration tests.
- Provider fixtures.
- Prisma migration check.
- End-to-end smoke tests.
- Dependency vulnerability checks.

Package scripts and exact versions are determined during project setup.

## Test Data and Privacy

- Never use real learner recordings or transcripts in repository fixtures.
- Generate fictional or anonymized test content.
- Clean test databases after execution.
- Use separate test provider credentials.
- Avoid cross-test state.
