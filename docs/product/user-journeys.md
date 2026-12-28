# Core User Journeys

## Journey 1: Complete a Speaking Practice Session

**Actor:** Learner

**Goal:** Practice a realistic technical interview question and receive actionable feedback.

### Steps

1. The learner signs in.
2. The learner selects a speaking scenario, such as explaining a project or answering a technical interview question.
3. The learner reads or hears the prompt.
4. The learner records or uploads a response.
5. The system shows transcription progress.
6. The system analyzes the transcript and identifies mistakes and useful vocabulary.
7. The learner reviews corrections and explanations.
8. The learner saves selected mistakes and vocabulary to personal learning records.
9. The system schedules relevant review items.
10. The learner completes or postpones the suggested exercise.

### Acceptance Criteria

- Recording and transcription have visible states.
- A failure in AI analysis does not lose the recording or transcript.
- Corrections and explanations are understandable and tied to source text.
- Saved learning records are owned by the learner.
- The learner receives a clear next action.

## Journey 2: Review Repeated Mistakes

**Actor:** Learner

**Goal:** Correct a recurring mistake and prevent future repetition.

### Steps

1. The learner opens the review area or follows a dashboard recommendation.
2. The system presents a mistake or exercise based on its due date and learning history.
3. The learner attempts to apply the correction.
4. The learner sees feedback and the correct pattern.
5. The learner marks the result as correct, partially correct, or incorrect.
6. The system updates the review schedule and mistake history.

### Acceptance Criteria

- Review uses application, not only recognition.
- The learner can postpone or exit a review.
- Review history is retained.
- Scheduling is deterministic and testable.

## Journey 3: Build Personal Vocabulary

**Actor:** Learner

**Goal:** Save and retain useful professional vocabulary.

### Steps

1. The learner sees a useful word or phrase in AI feedback.
2. The learner saves it with contextual meaning and examples.
3. The learner reviews the item with later practice.
4. The learner demonstrates use in a new sentence or speaking exercise.

### Acceptance Criteria

- The learner can edit or remove a saved item.
- Examples can be learner-specific or AI-generated.
- Vocabulary status and review history are visible.

## Journey 4: Understand Weakness Patterns

**Actor:** Learner

**Goal:** Identify the most repeated areas that need improvement.

### Steps

1. The learner opens the dashboard.
2. The learner sees recurring mistake categories and active review work.
3. The learner opens a pattern and reads representative examples.
4. The learner starts a focused practice or review activity.

### Acceptance Criteria

- Metrics prioritize actionable patterns.
- Estimated proficiency is clearly labeled.
- Empty states explain how to generate meaningful information.
- No session is represented as an official language assessment.

## Journey 5: Delete or Retain Personal Audio

**Actor:** Learner

**Goal:** Protect privacy without losing useful learning records.

### Steps

1. The learner opens a session or privacy settings.
2. The learner selects a retention policy or deletes a recording.
3. The system confirms the action and its effect.
4. The learner chooses whether learning records remain.

### Acceptance Criteria

- Data retention choices are explicit.
- Recording deletion is irreversible and clearly confirmed.
- A learning transcript or record is not silently removed unless requested.
- Delete actions are authorized and auditable without storing transcript content.
