# Functional and Non-Functional Requirements

## Functional Requirements

### FR-1: Account and Learning Profile

- A learner can create and manage an account.
- A learner can define current proficiency, learning goals, and preferred practice contexts.
- A learner can update or pause learning preferences.
- Personal learning data must be isolated per authenticated user.

### FR-2: Practice Session

- A learner can create a speaking practice session for a selected scenario.
- A learner can record or upload voice audio.
- The system can display the session status and analysis progress.
- A learner can save or discard a session.
- A learner can view session history and open a previous session.

### FR-3: Transcription

- The system can transcribe learner audio.
- Transcription errors should not prevent the learner from viewing or correcting the source text.
- Transcript, recording, and analysis must be stored as logically separate records.
- The learner can delete the recording without deleting all learning records.

### FR-4: AI Analysis

- The system identifies relevant grammar, vocabulary, expression, sentence structure, and preposition issues.
- Each identified issue can include original text, corrected text, explanation, category, and context.
- The system identifies vocabulary and expressions worth learning.
- The system groups similar mistakes as patterns where there is sufficient evidence.
- The system generates a structured follow-up exercise relevant to the session.
- AI output must be validated before being presented or stored.

### FR-5: Mistake Tracker

- A learner can view, search, filter, and save mistake records.
- A mistake record shows original text, correction, explanation, category, context, frequency, severity, and review status.
- Repeated equivalent mistakes should update or strengthen a pattern rather than create an uncontrolled duplicate.
- A learner can resolve or deactivate a mistake record.

### FR-6: Vocabulary Builder

- A learner can save words, phrases, idioms, and technical terms.
- A vocabulary record includes definition, contextual meaning, examples, difficulty, tags, and review history.
- A learner can search and filter vocabulary.
- The system can recommend relevant items for review.

### FR-7: Review System

- The learner can receive review items based on a lightweight spaced-repetition schedule.
- An initial schedule may use same-day, 1-day, 3-day, 7-day, and 14-day intervals.
- Review outcomes can schedule the next review later or sooner.
- Review exercises must support vocabulary use and recurring mistake correction, not only recognition.
- The learner can complete or postpone a review activity.

### FR-8: Progress Dashboard

- The dashboard shows current goals, practice frequency, active review work, recurring mistakes, and vocabulary progress.
- Progress data must emphasize useful patterns rather than vanity metrics.
- Estimated proficiency or improvement must be labeled as an estimate.

### FR-9: Privacy and Retention

- The learner can control audio retention.
- The learner can delete an audio recording.
- The learner can request deletion of learning data.
- Sensitive personal data should not be included in provider prompts unless required and disclosed.
- Operational logging must not expose transcript content or credentials.

## Non-Functional Requirements

### NFR-1: Reliability

- AI provider failures must not corrupt existing sessions or records.
- Transcription, analysis, and review operations should support explicit job states and retries.
- The system should preserve a transcript if downstream analysis fails.

### NFR-2: Security

- Authentication and authorization must be enforced on every learner-owned resource.
- Secrets must remain outside source control.
- API inputs must be validated with Zod.
- External providers must receive only the minimum required data.

### NFR-3: Data Integrity

- Database operations involving session analysis and learning-record updates must use appropriate transactions.
- Mistake and vocabulary duplication should be controlled by explicit deduplication rules.
- Records must have ownership and lifecycle constraints.

### NFR-4: Maintainability

- Core learning behavior must remain separate from Express controllers and provider SDKs.
- AI provider implementations must satisfy replaceable interfaces.
- New learning modules must fit modular-monolith boundaries.
- Public contracts should use explicit TypeScript types and Zod schemas.

### NFR-5: Testability

- Business rules must have unit tests.
- API and database behavior must have integration tests.
- Core learner journeys must have end-to-end tests.
- AI behavior must be checked against a versioned evaluation dataset.

### NFR-6: Performance

- Core dashboard and practice-history views should remain usable at a single-learner scale.
- Long-running transcription and analysis should run asynchronously.
- Database queries must use appropriate indexes and pagination.

### NFR-7: Accessibility

- Core interactions must support keyboard navigation and readable semantics.
- Recording controls must have visible and announced states.
- Feedback and review content must maintain readable contrast and structure.

### NFR-8: Internationalization

- Product copy should be separated from core UI behavior.
- The initial MVP is English-only, but user-facing architecture should not assume a single locale.

## Product Constraints

- MVP no real-time voice conversation.
- MVP no classroom, teacher, or organization features.
- MVP no medical or other high-risk use claims.
- MVP no official CEFR or professional certification.
- MVP no automatic adaptive curriculum before enough learner evidence exists.

## Success Metrics

Metrics must describe learning or system usefulness rather than engagement volume alone.

- Percentage of completed practice sessions that save at least one learning record.
- Percentage of due review items completed.
- Mistake recurrence rate across a meaningful time window.
- Learner-reported usefulness of generated explanations and exercises.
- Retention by learner-defined learning goals.
- Transcription or analysis failure rate.
- Provider cost per completed practice and review cycle.

## Unresolved Questions

- Which transcription and AI providers will be used for the MVP.
- Whether audio is stored locally, object storage, or encrypted provider storage.
- Whether writing practice is included in MVP or added immediately after speaking.
- What identity provider or account implementation is preferred.
- Which review schedule can be implemented reliably before adaptive personalization is justified.
