# Product Vision

## Problem Statement

English learners at an intermediate level often receive isolated feedback from classes, chatbots, or correction tools but do not retain it as a personalized learning system. As a result, recurring grammar, vocabulary, and communication problems remain unnoticed and repeat across future conversations.

The platform will turn practice into a persistent learning loop:

**Practice -> Analyze -> Identify weaknesses -> Save learning records -> Review -> Practice again -> Measure progress**

## Product Vision

Build an open-source, AI-powered English learning platform that helps learners improve professional and everyday communication by capturing their mistakes, reinforcing them through adaptive review, and measuring meaningful progress over time.

The initial experience will optimize for a B1 learner progressing toward B2/C1, especially for software engineering interviews, technical discussions, professional meetings, remote work, and life abroad.

## Target Audience

- Software developers who need clearer technical communication.
- Candidates preparing for international technical interviews.
- Professionals seeking international remote jobs.
- People preparing to immigrate and communicate in everyday situations.
- Intermediate English learners who want personalized speaking and writing feedback.

The first priority is the project owner as the primary learner. A multi-user architecture must still be the foundation from the start so the product can support future international users.

## Core Value Proposition

The platform combines four capabilities that disconnected tools usually keep separate:

1. Practice in realistic speaking or writing scenarios.
2. Detect and explain mistakes with useful context.
3. Persist and group mistakes and vocabulary for personalized review.
4. Use spaced repetition and performance history to recommend the next learning activity.

## Product Principles

- Complete learning cycles are more valuable than disconnected features.
- Feedback must be understandable and actionable.
- Learner control and privacy take priority over silent retention of recordings or personal data.
- AI output is assistance, not an authoritative language assessment.
- Proficiency estimates must be clearly labeled and never presented as official CEFR scores.
- The initial system must remain replaceable, testable, and usable by a single learner.

## Stage 1 Assumptions

The following assumptions are explicit and should be revisited during MVP planning:

- The primary MVP practice mode is asynchronous recording and transcription, not real-time conversation.
- A user can authenticate and retain personal learning data across devices.
- The first meaningful output is a saved practice session with corrections and a recommended review activity.
- English is the supported practice language in the MVP.
- Learners can delete recordings and associated transcripts or analysis independently where technically and product-wise appropriate.
- External AI and transcription services may be available through provider abstractions.
- The system is initially for individual users, not classrooms or organizations.

## Constraints

- The platform is open source.
- The architecture is a modular monolith.
- The frontend uses Next.js and TypeScript.
- The backend uses Express and TypeScript.
- PostgreSQL with Prisma is the primary database.
- Strict TypeScript, Zod validation, and provider-independent AI interfaces are required.
- Infrastructure costs must remain low enough for an individual learner to operate.
- MVP scope must not depend on real-time voice infrastructure.

## Success at the Product Level

The product is successful when a learner can repeatedly:

- Complete a focused practice session.
- Understand why a response was incorrect or unidiomatic.
- Find the correction and save it as a learning record.
- Review relevant records before they are forgotten.
- Observe that a recurring weakness becomes less frequent.

## Risks

- **AI feedback quality:** Incorrect or inconsistent feedback can reduce trust.
- **Privacy risk:** Recording and transcript storage may expose sensitive personal information.
- **Cost risk:** Transcription and model usage can grow faster than learner value.
- **Scope risk:** Too many modules may prevent delivery of a complete learning cycle.
- **Retention risk:** A learner may not return for review unless recommendations are timely and usable.
- **Overclaiming:** Estimated improvement may be mistaken for a formal proficiency assessment.
