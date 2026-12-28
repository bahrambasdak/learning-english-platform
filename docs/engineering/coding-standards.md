# Coding Standards

## TypeScript

- Use strict mode.
- Avoid `any`.
- Prefer explicit domain types and Zod-inferred types.
- Use discriminated unions for session and job states.
- Keep provider SDK types behind infrastructure adapters.
- Prefer small, named functions over large route handlers.

## API and Validation

- Controllers validate transport input.
- Zod is the source of external request and provider response validation.
- Domain services enforce learning behavior.
- Repositories own persistence operations.
- Never accept arbitrary `userId` input.

## Backend Structure

Use module folders that reflect product boundaries, for example:

- `identity`
- `profile`
- `practice`
- `analysis`
- `learning-records`
- `review`
- `progress`
- `privacy`

Each module can include:

- domain types and rules.
- application services.
- Prisma repositories or interfaces.
- provider adapters where needed.
- route mapping.
- tests.

## Frontend Structure

- Use App Router conventions.
- Keep provider and secret logic out of client code.
- Use TanStack Query for server state.
- Use Zustand only for justified client-local state.
- Keep recording states explicit.
- Build accessible UI primitives with shadcn/ui patterns.

## Testing

- Test business rules independently from Express.
- Test provider behavior through contract fixtures.
- Test ownership and authorization on API paths.
- Test asynchronous state transitions.
- Test deletion behavior.
- Keep end-to-end tests limited to critical learner journeys.

## Error Handling

- Use stable application error codes.
- Distinguish validation, authorization, provider, and storage failures.
- Include request IDs for support.
- Do not leak provider payloads or transcript content.
- Fail safely and preserve partial progress.

## Database

- Use Prisma migrations.
- Use UUID IDs where appropriate.
- Add indexes to support observed query paths.
- Keep soft deletion explicit.
- Use transactions for multi-record state changes.
- Avoid JSON as a substitute for normalized MVP data unless it is the clear implementation advantage.

## Documentation

Update documentation when:

- An architectural boundary changes.
- A database entity or relationship changes.
- An API contract changes.
- A provider contract changes.
- A prompt or schema version changes.
- A data retention rule changes.

Use an ADR for a significant technology or architecture decision.
