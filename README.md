# English Learning Platform

An open-source, AI-powered English learning platform designed for developers and international professionals who want to improve speaking and writing through a persistent learning loop:

**Practice -> Analyze -> Identify weaknesses -> Save learning records -> Review -> Practice again -> Measure progress**

## Current Status

The repository is in the planning and architecture phase. Product, MVP, database, architecture, AI, testing, and open-source strategy documents are maintained under `docs/`.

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
- [API design](docs/architecture/api-design.md)
- [Security](docs/architecture/security.md)
- [AI architecture](docs/architecture/ai-architecture.md)
- [Development workflow](docs/engineering/development-workflow.md)
- [Coding standards](docs/engineering/coding-standards.md)
- [Testing strategy](docs/engineering/testing-strategy.md)
- [Roadmap](docs/community/roadmap.md)

## Setup

Implementation setup will be added after the initial project scaffold is approved and implemented.

## Contributing

Contribution guidance is maintained in [CONTRIBUTING.md](CONTRIBUTING.md). Please review the architecture and coding standards before making changes.
