# Open-Source Contribution Strategy

## Objective

Make the project understandable and approachable for international contributors while preserving product quality and privacy.

## Community Principles

- User value before feature count.
- Small, reviewable contributions.
- Clear module ownership.
- Reproducible setup.
- Respectful, inclusive communication.
- No secrets or personal learner data in contributions.
- AI output is evaluated as engineering behavior, not silently trusted.

## Recommended License

Recommend Apache License 2.0.

Why:

- It permits commercial and open-source use.
- It includes an explicit patent grant.
- It is commonly accepted for AI and infrastructure projects.
- It supports international community participation.

MIT is simpler, but Apache 2.0 provides stronger legal clarity for a project involving software and potentially multiple contributors. Final license ownership and copyright holder should be confirmed before publication.

## Initial Contribution Areas

### Frontend

- Accessible practice and review screens.
- Recording states.
- Transcript feedback presentation.
- Dashboard visualizations.
- Internationalization infrastructure.

### Backend

- Module boundaries.
- Prisma migrations.
- API validation.
- Authorization tests.
- Queue and retry behavior.
- Privacy lifecycle.

### AI

- Prompt design.
- Zod schemas.
- Evaluation fixtures.
- Provider adapters.
- False-positive analysis.
- Cost and latency benchmarks.

### Language Learning

- Scenario definitions.
- Mistake categories.
- Exercise templates.
- Evaluator guidelines.
- Vocabulary and grammar references.

### Testing

- Domain unit tests.
- API integration tests.
- Playwright journeys.
- AI fixture evaluation.
- Privacy and deletion tests.

### Documentation

- Setup instructions.
- Architecture explanations.
- API contracts.
- ADRs.
- Contributor onboarding.
- Translations.

## Contribution Workflow

1. Open or find an issue.
2. Confirm scope and acceptance criteria.
3. Fork or create a small branch.
4. Implement one reviewable change.
5. Run relevant tests.
6. Update related documentation.
7. Open a pull request.
8. Address focused review feedback.

Maintainers should avoid broad feature assignments that require hidden product decisions.

## Pull Request Focus

A pull request should include:

- Problem and solution summary.
- Linked issue.
- Acceptance criteria.
- Test commands.
- Screenshots for UI changes.
- Data or migration impact.
- Privacy or provider impact.
- Documentation changes.

## Issue Templates

Recommended templates:

- Bug report.
- Feature request.
- AI quality issue.
- Documentation improvement.
- Accessibility issue.
- Security report.

Security reports should use a private reporting mechanism instead of public issues.

## Public Building Strategy

Start with:

- Clear README and architecture docs.
- Weekly or fortnightly progress summaries.
- Demonstrations of the learning loop.
- AI evaluation findings without personal data.
- Transparent roadmap updates.
- LinkedIn posts for technical and product learning.

Avoid overstating AI quality or publishing private learner data.
