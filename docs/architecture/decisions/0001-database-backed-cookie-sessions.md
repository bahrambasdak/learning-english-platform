# ADR 0001: Database-backed cookie sessions

- Status: Accepted
- Date: 2026-12-28

## Context

The MVP needs a replaceable authenticated identity that can own learner data. The API and database design require server-side authorization, session revocation, and an HTTP-only browser session. No authentication provider had been selected.

## Decision

Implement email/password authentication in the identity module, hash passwords with Node.js `scrypt`, and persist opaque, random session tokens as SHA-256 hashes in PostgreSQL. Deliver the raw session token only in an HTTP-only cookie configured as `SameSite=Lax`, with `Secure` enabled in production.

Browser auth mutations are limited to the configured web origin. The API derives the user identity from a validated, active database session; it does not accept a user ID from request input.

## Consequences

- Sessions can be revoked server-side and expire after seven days.
- Password and session secrets are not stored or returned in plaintext.
- The project owns credential and account lifecycle behavior.
- Email verification and password reset use expiring, hashed, single-use database tokens. Auth throttling and expired-session cleanup are implemented; account deletion remains necessary before full lifecycle readiness.
- A managed authentication provider can be adopted later behind the identity boundary if product or operational needs justify it.
