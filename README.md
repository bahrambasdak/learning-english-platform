# English Learning Platform

An open-source, AI-powered English learning platform designed for developers and international professionals who want to improve speaking and writing through a persistent learning loop:

**Practice -> Analyze -> Identify weaknesses -> Save learning records -> Review -> Practice again -> Measure progress**

## Current Status

The repository has completed its planning and architecture phase and implementation has started. The project currently includes an authentication foundation; the complete learning cycle remains to be built.

## Product Direction

The first priority is the complete B1-to-B2/C1 learning experience for:

- Technical interviews.
- Project and architecture explanations.
- Professional meetings.
- International remote work.
- Everyday communication abroad.

The MVP is built around asynchronous speaking practice, transcript analysis, personal mistake and vocabulary records, and spaced production exercises.

## Architecture

- Frontend: Next.js, React, TypeScript.
- Backend: Express, TypeScript.
- Database: PostgreSQL, Prisma.
- Validation: Zod.
- Client state: Zustand for justified local state.
- Server state: TanStack Query.
- Testing: Vitest and Playwright.
- Initial style: Modular monolith.

See [docs/architecture/system-architecture.md](docs/architecture/system-architecture.md).

## Documentation

- [Product vision](docs/product/vision.md)
- [Requirements](docs/product/requirements.md)
- [Personas](docs/product/personas.md)
- [User journeys](docs/product/user-journeys.md)
- [Competitor research](docs/product/competitor-research.md)
- [MVP scope](docs/product/mvp-scope.md)
- [Database design](docs/architecture/database-design.md)
- [System architecture](docs/architecture/system-architecture.md)
- [Architecture decisions](docs/architecture/decisions/)
- [API design](docs/architecture/api-design.md)
- [Security](docs/architecture/security.md)
- [AI architecture](docs/architecture/ai-architecture.md)
- [Development workflow](docs/engineering/development-workflow.md)
- [Coding standards](docs/engineering/coding-standards.md)
- [Testing strategy](docs/engineering/testing-strategy.md)
- [Project review](docs/engineering/project-review.md)
- [Roadmap](docs/community/roadmap.md)

## Setup

### Local development

1. Install dependencies with `pnpm install`.
2. Copy `apps/api/.env.example` to `apps/api/.env` and set `DATABASE_URL` for a local PostgreSQL database.
3. Copy `apps/web/.env.example` to `apps/web/.env.local` if the API is not running at `http://localhost:4000`.
4. Generate the Prisma client, apply pending migrations, and seed the scenario catalog:

   ```sh
   pnpm --filter api db:generate
   pnpm --filter api db:deploy
   pnpm --filter api db:seed
   ```

5. Start the frontend and API with `pnpm dev`.

The API defaults to `http://localhost:4000` and allows the web app origin `http://localhost:3000`. Configure `WEB_ORIGIN` in the API environment if the web app uses a different origin. Do not commit `.env` files.

To exercise registration, verification, and password recovery locally, run an SMTP test server such as Mailpit and set `MAIL_SMTP_HOST=localhost`, `MAIL_SMTP_PORT=1025`, `MAIL_SMTP_SECURE=false`, and `MAIL_FROM="English Learning Platform <no-reply@localhost>"` in `apps/api/.env`. Open Mailpit's web UI to read the messages. SMTP credentials are optional for local Mailpit.

The migration history starts with the authentication schema, adds practice scenarios and sessions, and then adds recording metadata. Migrations are not applied automatically. If your database already contains tables created with `prisma db push` or another migration history, back it up and reconcile/baseline the schema before running `db:deploy`.

The current implementation includes email/password registration with email verification and password recovery, a database-backed session cookie, PostgreSQL-backed distributed auth rate limits, scenario selection, learner profile updates, owned practice-session history, and local-development audio recording upload/deletion. Public registration is disabled when `NODE_ENV=production` unless `ALLOW_PUBLIC_REGISTRATION=true` is explicitly configured. Production deployments must set `RATE_LIMIT_HMAC_SECRET` to a random value with at least 32 characters and configure SMTP (`MAIL_SMTP_HOST` and `MAIL_FROM`, plus optional authentication settings) before enabling public registration. Local development can use an SMTP test server such as Mailpit; without SMTP, verification and recovery messages cannot be delivered. Audio files are stored under `apps/api/.local-recordings` by default (override with `RECORDING_STORAGE_DIR`); this filesystem adapter is development-only, and the API refuses to start in production until a production storage provider is configured. Uploads are limited to 25 MiB and 10 minutes; duration is reported by the browser and is not independently verified by the server. Account erasure workflows remain open.

## Contributing

Contribution guidance is maintained in [CONTRIBUTING.md](CONTRIBUTING.md). Please review the architecture and coding standards before making changes.
