# Security and Privacy

## Objective

Define MVP security and privacy controls appropriate for audio, transcripts, writing samples, account data, and AI-provider processing.

## Security Principles

- Deny by default.
- Enforce authorization in application services and repository queries.
- Keep secrets outside source control.
- Minimize external provider data.
- Validate input and provider output.
- Log safely.
- Separate deletion of audio, text records, and account data.
- Make privacy and retention choices explicit.

## Authentication

The current foundation uses email/password credentials and database-backed opaque sessions:

- Passwords are hashed with Node.js `scrypt`; plaintext passwords are never persisted.
- Session tokens are generated from cryptographically secure random bytes, stored only as SHA-256 hashes, and revocable.
- The browser receives a seven-day `HttpOnly`, `SameSite=Lax` cookie with `Secure` enabled in production.
- Cookie-authenticated auth mutations enforce the configured web origin when an `Origin` header is supplied.
- Authenticated user status is checked when resolving a session.

Registration creates an unverified account and sends a single-use verification link. Login and session resolution require an active, verified account. Verification links expire after 24 hours. Password-reset links expire after one hour; successful reset revokes all existing sessions. Tokens are cryptographically random, stored only as SHA-256 hashes, and consumed transactionally. Verification and password-reset email requests use generic responses, a per-account cooldown, and distributed IP rate limits to reduce enumeration and abuse.

Configure SMTP with `MAIL_SMTP_HOST` and `MAIL_FROM`; `MAIL_SMTP_PORT` defaults to 587, `MAIL_SMTP_SECURE` defaults to false, and SMTP credentials are optional but must be supplied together. When SMTP is unavailable, delivery fails and the issued token is revoked. Production registration cannot be enabled unless SMTP is configured. Account erasure remains unimplemented, so do not treat account lifecycle management as complete.

Registration and login attempts use atomic PostgreSQL-backed fixed-window counters shared across API instances. Counter keys are HMAC-SHA256 digests of the route scope and client address; raw addresses are not stored. Configure `RATE_LIMIT_HMAC_SECRET` with at least 32 random characters in production. This does not replace abuse monitoring or account verification/recovery controls.

Do not implement custom cryptography for passwords. Use the platform or established libraries.

## Authorization

Every request for user-owned resources must establish:

1. Authenticated `userId`.
2. Resource ownership.
3. Allowed operation.

Authorization must not rely only on hiding routes in the frontend.

## API Validation

Use Zod for:

- Route parameters.
- Query parameters.
- Request bodies.
- Multipart metadata.
- Pagination limits.
- Provider transcription output.
- Provider AI output.

Reject unknown fields when they could change authorization or provider behavior.

## Secrets

Store provider keys and database credentials in environment variables or a secret manager.

Do not:

- Commit `.env` files.
- Return provider credentials.
- Put secrets in browser bundles.
- Include secrets in logs or error details.
- Store storage signing keys in database records.

## Recording Security

- Validate MIME type and file size.
- Generate server-controlled storage keys.
- Accept only the supported audio MIME types and check basic file signatures; signature checks do not fully decode or prove the content is safe.
- Enforce a 25 MiB request limit and a 1-600 second client-reported duration. The duration is not independently verified, so it must not be treated as a tamper-proof limit.
- Scope upload and deletion to the authenticated owner and an eligible session.
- The current development adapter stores files on the local filesystem. It is not suitable for production, shared hosting, or multi-instance deployment; production must use a durable storage adapter and lifecycle policy.
- Upload bodies are buffered in API memory up to the configured per-request limit. Apply concurrency limits or streaming storage before exposing uploads to significant traffic.
- Delete the storage object through an explicit workflow, preserve retryable failure status, and mark database metadata deleted only after storage deletion succeeds.

## Transcript and Learning Data

- Scope every transcript and learning query by user.
- Separate transcript text from recording metadata.
- Retain audio, transcript, and derived records according to separate policies.
- Confirm before destructive deletion.
- Document account deletion and backup behavior.
- Provide data export as a future or MVP should-have feature.

## AI Provider Privacy

Send only:

- Transcript or text required for the operation.
- Relevant scenario context.
- Learning goal context if necessary.
- Prompt version.

Avoid sending:

- Passwords or authentication information.
- Full account profile.
- Unneeded recording metadata.
- Raw secrets or unrelated learning history.

Provider terms, retention, training, and regional storage policies must be verified before selecting a provider.

## Prompt and Output Safety

- Use provider-independent Zod schemas.
- Reject malformed or incomplete output.
- Bound array lengths and text lengths.
- Reject unsafe or policy-disallowed content according to product rules.
- Retry schema failures with bounded attempts.
- Do not present AI output as clinically, officially, or legally authoritative.

## Logging

Allowed baseline logs:

- Request ID.
- Correlation ID.
- User ID.
- Operation.
- Status.
- Duration.
- Safe error code.
- Provider name and model.
- Prompt version.
- Attempt count.

Forbidden by default:

- Passwords.
- Tokens.
- Transcript content.
- Recording URLs with credentials.
- Learner responses.
- Provider secrets.
- Raw provider payloads.

## Rate Limiting

Apply limits to:

- Authentication attempts.
- Password reset.
- Session creation.
- Recording upload.
- Transcription.
- AI analysis.
- Account deletion.

Provider cost controls should include learner limits or quotas before public deployment.

## Dependency and Supply Chain Security

- Pin lockfiles.
- Use package vulnerability checks in CI.
- Review provider SDKs before production use.
- Keep environment and runtime patches explicit.
- Avoid unnecessary dependencies.

## CSRF and XSS

- Use CSRF protection for cookie-authenticated mutations.
- Render learner text safely.
- Escape or structurally render transcript-derived text.
- Avoid `dangerouslySetInnerHTML` unless required and sanitized.
- Set secure cookie attributes.

## Data Lifecycle

### Recording Deletion

- Require explicit confirmation.
- Mark state immediately.
- Remove object storage.
- Retry cleanup.
- Report failure safely.

### Learning Record Deletion

- Remove review items and future occurrences.
- Preserve immutable history only where the product requires and documents it.
- Use soft deletion for accidental recovery where appropriate.

### Account Deletion

- Revoke sessions.
- Delete or anonymize learner-owned records.
- Schedule audio deletion.
- Remove external provider state where feasible.
- Preserve only the minimum audit and legal records required.

## Deployment Security

- HTTPS only.
- Restricted database network access.
- Separate environment secrets.
- Least-privilege object-storage credentials.
- Restrict queue and worker permissions.
- Database backups with encryption and retention controls.
- CI secrets scoped to the required environment.

## Security Risks

- Mistaken provider training or retention terms.
- Multi-step deletion consistency.
- IDOR through missing ownership checks.
- Prompt injection in transcript-derived text.
- Long-lived upload URLs.
- Expensive provider abuse.
- Malformed AI output.
- Excessive transcript and response retention.
