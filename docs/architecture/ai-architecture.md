# AI Architecture and Prompt Engineering

## Objective

Define a replaceable, validated AI application layer that converts transcripts into traceable feedback and review activities without making provider SDKs or model output part of core business logic.

## Architectural Principles

- Core learning behavior is provider-independent.
- Every AI operation has a versioned prompt and Zod output schema.
- Provider output is untrusted until validated.
- Personal data sent externally is minimized.
- AI output is not an official proficiency assessment.
- Prompt changes are evaluated against fixture cases.
- Provider failures and malformed output produce explicit states.
- Audio transcription and text analysis are independent operations.

## AI Operations

The MVP should begin with three operations:

1. `transcribeRecording`
2. `analyzeTranscript`
3. `generateExercise`

Vocabulary extraction can be part of `analyzeTranscript` initially. It can be separated later if quality or cost requires it.

## Provider Interfaces

### TranscriptionProvider

`transcribe(input): Promise<TranscriptionResult>`

Input contract:

- Recording storage reference.
- Language hint.
- Scenario context label.
- Correlation ID.

Output contract:

- `text`
- `language`
- `confidence`
- `providerReference`

### AnalysisProvider

`analyze(input): Promise<AnalysisResult>`

Input contract:

- Transcript.
- Scenario title and context.
- Learner goal.
- Prompt version.
- Minimum user preferences.

Output contract:

- Structured Zod-validated mistake suggestions.
- Vocabulary suggestions.
- Summary.
- Follow-up exercise suggestion.

### ExerciseProvider

`generateExercise(input): Promise<ExerciseResult>`

This interface can reuse `AnalysisProvider` initially but remains separate for future specialization.

## Structured Output Validation

Every provider response must pass Zod validation for:

- Required arrays.
- Array size limits.
- Text length limits.
- Supported category values.
- Source positions.
- Severity values.
- Status values.
- No extra credentials or provider secrets.

Malformed output should trigger one bounded repair or re-analysis attempt. Do not silently substitute invented corrections.

## Operation 1: Transcription

### Purpose

Convert learner audio into text that can be reviewed or corrected independently of downstream AI analysis.

### Input Schema

```text
recordingReference: string
languageHint: "en" | null
scenarioContext: string
```

### Output Schema

```text
text: string
language: "en"
confidence: number | null
providerReference: string | null
segments: TranscriptSegment[] | null
```

### User Prompt

Transcription providers usually use a provider API parameter instead of a text prompt. The task instruction should specify:

- English transcription.
- Preserve learner speech without rewriting.
- Return segments and timestamps when supported.
- Do not add corrections during transcription.

### Error Handling

- Unsupported audio format.
- Recording unavailable.
- Transcription provider unavailable.
- Timeout.
- Empty transcript.
- Low-confidence transcript.

An empty transcript is not retried indefinitely. It produces an explicit `needs_audio_retry` or `no_speech_detected` state.

### Retry Strategy

- Retry transport and temporary provider errors with bounded backoff.
- Do not retry validation failures by replaying the same provider call without a prompt change.
- Use an idempotency key tied to recording and prompt/provider configuration.
- Preserve partial transcript segments if available.

### Cost Considerations

- Limit upload size and duration.
- Cache provider status and transcript results.
- Avoid retranscription when the same recording has a completed result.
- Track provider cost metadata when the provider exposes it.

### Evaluation Criteria

- Word accuracy on representative learner audio.
- Correct handling of technical terms.
- Preservation of sentence boundaries.
- Timestamp quality.
- Handling of pauses and repetitions.
- No silent rewriting.

## Operation 2: Transcript Analysis

### Purpose

Identify meaningful learning feedback and convert selected findings into learner-owned records.

### Input Schema

```text
transcript: string
scenarioTitle: string
scenarioContext: string
learnerGoal: string
targetLanguage: "en"
promptVersion: string
```

### Output Schema

```text
summary: string
mistakes: Array<{
  category: enum
  sourceText: string
  correctedText: string
  explanation: string
  severity: "low" | "medium" | "high"
  excerptStart: number | null
  excerptEnd: number | null
  normalizedPattern: string
}>
vocabulary: Array<{
  term: string
  definition: string
  contextualMeaning: string
  exampleSentence: string
  difficulty: "basic" | "intermediate" | "advanced"
  tags: string[]
}>
exercise: {
  exerciseType: "sentence_correction" | "sentence_creation" | "spoken_rephrase"
  prompt: string
  expectedAnswer: string
}
```

### System Prompt

The system prompt should define:

- Role as an English learning analyst.
- The learner's approximately B1 level.
- A focus on communication for software engineering and international professional contexts.
- Correction accuracy over quantity.
- Avoidance of speculative mistakes.
- Prefer natural but understandable alternatives.
- Source traceability for corrections.
- Structured JSON only.
- No formal CEFR assessment.
- No unsupported cultural or professional claims.
- No medical, legal, or immigration determination.

### User Prompt Template

```text
Analyze the following learner transcript.

Scenario:
{scenarioTitle}

Scenario context:
{scenarioContext}

Learner goal:
{learnerGoal}

Transcript:
{transcript}

Requirements:
- Identify only meaningful mistakes at this learner level.
- Include original text and a natural correction.
- Explain why the correction improves correctness or naturalness.
- Use a stable category.
- Extract useful technical, professional, or everyday vocabulary.
- Generate one short exercise tied to a recurring or high-value issue.
- Preserve source positions if reliable.
- Do not invent transcript content.
- Do not claim an official proficiency result.
- Return JSON that matches the schema.
```

### Error Handling

- Malformed JSON.
- Schema mismatch.
- Missing correction or explanation.
- Unsupported category.
- Source text not present in the transcript.
- Excessive issue count.
- Provider refusal or safety response.
- Provider timeout.

Source text mismatch should invalidate or flag the individual suggestion rather than discarding the full valid response.

### Retry Strategy

1. Retry transient provider failures with bounded backoff.
2. On schema or JSON failure, retry once with a prompt that restates the exact schema.
3. If structured repair fails, mark analysis malformed and retain the transcript.
4. Never auto-replace a previous valid analysis without learner context.

### Cost Considerations

- Send only the transcript and necessary scenario context.
- Bound transcript length for the MVP.
- Request only the required output shape.
- Cache identical scenario and prompt results only for identical inputs.
- Track prompt version and token usage.

### Evaluation Criteria

- Correction accuracy.
- Explanation usefulness.
- Source-text traceability.
- Category correctness.
- Duplicate and over-detection rate.
- Vocabulary relevance.
- Exercise relevance.
- JSON validity.
- Lack of unsupported claims.
- Privacy minimization.

## Operation 3: Exercise Generation

### Purpose

Create a short production exercise tied to a saved mistake or vocabulary item.

### Input Schema

```text
exerciseType: enum
sourceType: "mistake" | "vocabulary"
sourceText: string
correctionOrMeaning: string
learnerGoal: string
```

### Output Schema

```text
exerciseType: enum
prompt: string
expectedAnswer: string
difficulty: "basic" | "intermediate" | "advanced"
```

### Prompt Template

```text
Create one short learner practice exercise.

Source type:
{sourceType}

Source material:
{sourceText}

Target correction or meaning:
{correctionOrMeaning}

Learner goal:
{learnerGoal}

Requirements:
- Require the learner to produce or correct language.
- Stay relevant to software engineering or professional communication when possible.
- Keep the prompt answerable in one or two sentences.
- Provide one clear expected answer.
- Do not introduce unrelated grammar concepts.
- Return JSON that matches the schema.
```

## Mistake Deduplication

MVP deduplication should be conservative:

- Normalize only whitespace and punctuation for exact matching.
- Compare category and normalized pattern.
- Do not merge two mistakes solely because source sentences are semantically similar.
- Learner review can merge or split future records.
- Store every occurrence even if a mistake record is merged.

## Prompt Versioning

Store:

- `promptName`
- `promptVersion`
- `model`
- `provider`
- `schemaVersion`
- `createdAt`

Do not overwrite prompt history. Evaluations should run against the relevant version.

## AI Evaluation Set

Maintain representative fixture cases for:

- Missing articles.
- Preposition errors.
- Incorrect tense.
- Vocabulary misuse.
- Sentence structure.
- Idiomatic alternatives.
- Technical terminology.
- Non-mistakes that should not be corrected.
- Unsafe or implausible provider output.
- Empty or short transcripts.
- Mixed code-switching.
- Long answers with repeated patterns.

Each fixture should include:

- Transcript.
- Scenario.
- Expected mistake categories.
- Accepted corrections.
- Known false positives.
- Severity expectation.
- Privacy-sensitive content.

## Quality Metrics

Track:

- Correction precision.
- Correction recall.
- Source traceability.
- Category agreement.
- Learner save rate.
- Learner edit rate.
- Review completion rate after AI-generated exercises.
- Malformed-output rate.
- Provider retry rate.
- Cost per completed analysis.
- P50 and P95 latency.

Learning feedback quality should be evaluated separately from infrastructure reliability.

## Provider Selection Criteria

Before selecting a provider, verify:

- Supported languages and regional availability.
- Audio format support.
- Data retention and training terms.
- Structured-output reliability.
- Regional processing.
- Cost and limits.
- SDK or API stability.
- Reliability and status.
- Export or deletion support.

No provider is selected in this stage until an implementation-specific trade-off is reviewed.

## Security and Privacy

- Send the minimum transcript and context required.
- Never send account credentials or unrelated data.
- Strip or de-identify unnecessary personal details where feasible.
- Document provider retention and model-training behavior.
- Use provider-specific encryption and access controls.
- Reject output containing secrets or unrelated personal data.
- Prevent transcript text from appearing in default logs.

## AI Risks

- Overcorrection of natural but stylistically different language.
- False explanations with plausible wording.
- Hallucinated source positions.
- Too many low-value suggestions.
- Poor handling of accented speech.
- Inconsistent vocabulary extraction.
- Prompt drift after provider upgrades.
- Cost growth from retries.
- Provider-generated memory or retention.
