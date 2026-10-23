# Codex development brief

You are continuing development of **EPQ Survey Studio**, a research-questionnaire platform inspired by the methodological features of large sensitive-topic surveys such as Natsal.

## Goal

Turn the current browser prototype into a maintainable survey platform suitable for an EPQ artefact.

## Product principles

- Privacy-first for sensitive questions.
- Distinguish respondent-facing text from researcher/interviewer metadata.
- Every question has a stable variable code.
- Preserve refusal, don't-know, not-applicable and missing as distinct states.
- Questionnaire logic must be data-driven, not hard-coded into UI components.
- Participant mode should reveal no internal variable names or routing rules.
- Avoid collecting personally identifying information unless a study explicitly requires it.

## Phase 1

1. Convert frontend to Vite + TypeScript.
2. Create typed models: Study, Section, Question, ResponseOption, RoutingRule.
3. Separate builder state from survey-runner state.
4. Implement routing evaluator with unit tests.
5. Add JSON import/export for questionnaire definitions.
6. Add CSV/codebook export.
7. Add questionnaire version field.
8. Add validation for duplicate variable codes and invalid routing targets.

## Phase 2

- SQLite database.
- FastAPI or Node backend.
- Saved studies and questionnaire versions.
- Anonymous respondent sessions.
- Researcher dashboard.
- Aggregate completion/refusal metrics.
- Interviewer mode and private device-handover screen.

## Out of scope initially

- Authentication providers.
- Cloud deployment.
- Real participant recruitment.
- Collection of special-category personal data.
- Advanced statistical analysis.

Start by preserving the existing UI and behaviour while refactoring the project structure.
