# Starter review and first development slice

Reviewed 21 October 2026.

## Fixed

- Builder saves and option operations previously changed shallow copies returned by flattenQuestions; scalar edits disappeared on rendering. Flattening now retains question references and saves validate a candidate study before replacing state.
- Changing a coded question updates references in routing rules.
- Preview previously started after consent and ignored routing, required responses and answers. It now starts at the first question, evaluates rules, retains submitted answers for back navigation and clears answers that become inapplicable.
- Refusal is available according to the question flag, including free text, and is exclusive in multiple choice.
- Changing a question to free text previously attempted to write removed options and could throw.
- Duplicate variable/option codes and routing references to missing or later questions are rejected on save.
- Removed the unsupported blanket privacy promise from participant preview.

## Verification

Run `npm test` in this folder. Six Node tests cover editable references, consent routing, reserved answer handling, stale hidden answers, validation and response states. JavaScript syntax checking also passed. Browser interaction has not yet been verified.

## Remaining work

- Unsaved form edits can be lost when adding/removing options or navigating. Introduce an explicit draft model before extending the builder.
- Add TypeScript/Vite and typed domain models; this first slice retains the dependency-light starter.
- Add JSON import/export, CSV/codebook export and durable study storage. Refresh still resets this demonstration.
- Expand codebook to include response options and all special states. The responseRecord engine function is not yet exposed as an export UI.
- Add browser integration coverage and accessible inline validation in place of alerts.
- Define study-level consent/termination semantics before real use; routing currently controls question visibility only.

The archive brief was used as product context, not as authorization to deploy, collect participant data or publish externally. No remote was configured in the supplied workspace, so no GitHub changes were made.

## Subsequent workspace update

The later editing workspace replaces the original builder UI. Local draft persistence, undo/redo, question reordering and deletion, section editing, configurable interview screen wording, JSON import/export, CSV codebook export and questionnaire checks have now been added. See README.md for current behaviour and verification. The earlier remaining-work list describes the initial review, not the current feature set. Interview responses are still demonstration-only and discarded at completion.
