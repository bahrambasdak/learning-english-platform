# MVP Scope and Feature Prioritization

## MVP Objective

Deliver one complete and measurable learning cycle:

**Record or upload speech -> Transcribe -> Analyze -> Save mistakes/vocabulary -> Review -> Practice again**

The MVP should prove that personal learning records improve future practice. A polished collection of disconnected exercises is not sufficient.

## MVP Learner Journey

The smallest meaningful MVP journey is:

1. A learner creates an account.
2. The learner adds or confirms a technical interview or professional communication goal.
3. The learner opens a prebuilt speaking scenario.
4. The learner records or uploads a response.
5. The system transcribes the response.
6. The system produces a validated analysis containing corrections, explanations, mistakes, and useful vocabulary.
7. The learner saves selected learning records.
8. The system creates due review items.
9. The learner completes a short production exercise.
10. The learner sees session history and basic recurrence or review progress.

## MVP Success Criteria

- A learner can complete the journey without manual database or provider intervention.
- A failed AI analysis does not delete the audio or transcript.
- Corrections are traceable to the source transcript.
- Saved mistakes and vocabulary are user-owned and reusable in review.
- Review completion updates scheduling and history.
- The learner can delete a recording while retaining or separately deleting learning records according to the selected action.
- Core API paths are validated and tested.
- The MVP can run locally with documented setup.

## MoSCoW Priorities

### Must Have

- Account and authenticated ownership.
- Learning profile with one or more goals.
- Predefined speaking scenarios.
- Audio recording and upload.
- Transcription provider integration.
- AI analysis with Zod-validated structured output.
- Mistake records with category, source text, correction, explanation, and status.
- Vocabulary records with definition, examples, tags, and status.
- A basic record deduplication rule.
- Same-day, 1-day, 3-day, 7-day, and 14-day review scheduling.
- Review exercises that require correction or sentence production.
- Session history.
- Mistake and vocabulary lists.
- Dashboard with due reviews and repeated categories.
- Recording deletion and account deletion behavior.
- Core unit, integration, and end-to-end tests.

### Should Have

- Transcript editing before analysis.
- Filters and search for mistakes and vocabulary.
- Audio retention settings.
- Session-to-session comparison.
- Export of personal learning data.
- Provider-level cost and latency logging.
- AI evaluation fixtures for representative technical responses.

### Could Have

- Writing practice as a second practice type.
- Pronunciation scoring.
- Real-time voice conversation.
- Adaptive schedules beyond fixed intervals.
- Estimated CEFR-style progress based on evidence.
- Lightweight i18n infrastructure.
- Community sharing of exercises or decks.

### Won't Have in MVP

- Teachers or tutor marketplaces.
- Classroom and organization accounts.
- Live classroom management.
- Community language exchange.
- Mobile-native applications.
- Official proficiency certification.
- Fully adaptive AI curriculum.
- Complex learning analytics.
- Automated scheduling across providers or external calendars.
- Public social feeds or leaderboards.

## RICE Prioritization

RICE uses estimated **Reach x Impact x Confidence / Effort**. Scores are planning estimates, not validated market metrics.

Scale:

- Reach: 1-3 for this first product stage.
- Impact: 1-3, where 3 is core learning value.
- Confidence: 25%, 50%, 75%, or 100%.
- Effort: 1-5 person-sprints.

| Feature | Reach | Impact | Confidence | Effort | RICE | Decision |
|---|---:|---:|---:|---:|---:|---|
| Speaking session and async transcription | 3 | 3 | 75% | 4 | 1.69 | MVP |
| Zod-validated mistake/vocabulary analysis | 3 | 3 | 75% | 3 | 2.25 | MVP |
| Mistake tracker and pattern grouping | 3 | 3 | 75% | 3 | 2.25 | MVP |
| Vocabulary builder | 3 | 2 | 75% | 2 | 2.25 | MVP |
| Basic spaced review and production exercises | 3 | 3 | 75% | 3 | 2.25 | MVP |
| Session history | 3 | 2 | 100% | 1 | 6.00 | MVP foundation |
| Dashboard and due-review view | 3 | 2 | 75% | 2 | 2.25 | MVP foundation |
| Recording retention controls | 2 | 2 | 100% | 2 | 2.00 | MVP privacy foundation |
| Transcript editing | 2 | 2 | 50% | 1 | 2.00 | Should have |
| Writing practice | 2 | 3 | 75% | 3 | 1.50 | Post-MVP |
| Real-time voice | 2 | 3 | 50% | 5 | 0.60 | Future |
| Progress comparison and estimates | 2 | 2 | 50% | 3 | 0.67 | Post-MVP |
| i18n | 1 | 2 | 50% | 3 | 0.33 | Future |

## MVP Module Boundaries

### Frontend

- Authentication screens.
- Scenario selection.
- Recording/upload UI.
- Analysis result and save actions.
- Mistake and vocabulary views.
- Review screen.
- Dashboard and session history.

### Backend Modules

- **Identity:** authentication, authorization, account lifecycle.
- **Profile:** learning goals and preferences.
- **Practice:** scenarios, sessions, recordings, transcripts.
- **Analysis:** provider-independent AI operations and result validation.
- **Learning Records:** mistake and vocabulary lifecycle.
- **Review:** due items, answer submission, scheduling.
- **Progress:** summaries for recurring patterns and completion.
- **Privacy:** deletion and retention workflows.

## MVP Data Lifecycle

- Audio and transcript are initially independent records.
- Transcript analysis creates AI results and user-reviewed learning records.
- A mistake or vocabulary item can exist only in the context of an authenticated learner.
- Recordings can be deleted without silently deleting derived learning records unless the user chooses a larger deletion action.
- Due review items are deleted or archived only through explicit lifecycle rules.
- Account deletion removes learner-owned records, subject to provider deletion and backup constraints that must be documented.

## MVP Technical Slice

The first implementation slice should be:

1. Local project skeleton and environment configuration.
2. Database and identity foundations.
3. Practice session and recording upload.
4. Transcription integration behind a provider interface.
5. Structured AI analysis behind a provider interface.
6. Save and list mistake/vocabulary records.
7. Due review and result submission.
8. Dashboard summary.
9. End-to-end validation.

## Explicitly Out of Scope

- Real-time voice infrastructure.
- CEFR certification or official scores.
- Classrooms, schools, tutors, or organizations.
- Public rankings or social features.
- Full speech pronunciation diagnosis.
- Arbitrary multi-language curriculum.
- Advanced adaptive learning that has insufficient behavioral evidence.

## Prioritization Risks

- The MVP still contains several infrastructure-heavy pieces, especially transcription, async processing, and storage.
- Automatic deduplication may merge genuinely different mistakes; MVP rules must be conservative.
- Initial review scheduling may feel generic until enough outcome history exists.
- A provider API failure can block the core journey, so retries and partial output states are required.
- Infrastructure cost may grow with unlimited recording uploads; limits or retention controls are needed before public release.

## Roadmap Sequence

### Post-MVP 1

- Transcript editing.
- Writing practice.
- Session comparison.
- AI quality evaluation dashboard.
- Better filtering and pattern grouping.

### Post-MVP 2

- Real-time voice conversation.
- Adaptive review scheduling.
- Estimated progress trends.
- Data export and retention automation.
- Expanded scenarios.

### Future

- Mobile clients.
- Human tutor integration.
- Organization and classroom features.
- Community content.
- Internationalization expansion.
