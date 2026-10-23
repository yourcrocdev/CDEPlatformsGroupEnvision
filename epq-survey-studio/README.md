# EPQ Survey Studio

A starter prototype for an EPQ artefact exploring how digital questionnaire design can improve data quality when researching socially sensitive or taboo topics.

## Current prototype

- Visual questionnaire builder
- Unique variable/question codes
- Researcher-only instructions
- Sensitive-question flag
- Private self-completion mode
- Optional refusal / “Prefer not to say” handling
- Response coding
- Basic routing / skip logic
- Participant preview
- Automatic codebook view
- Example respondent data structure
- Reserved missing/refusal/not-applicable codes

## Run it

This is deliberately dependency-light. From this folder, serve the files with any local HTTP server.

For example:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000`.

## Suggested next architecture

The current version is a browser-only prototype. The next development stage should split into:

1. `Questionnaire Designer` — study/section/question creation.
2. `Survey Engine` — routing, validation, randomisation, derived variables.
3. `Participant Runner` — clean private self-completion UI.
4. `Interviewer Mode` — researcher instructions and device handover flow.
5. `Data Layer` — studies, questionnaire versions, participants, responses and audit metadata.
6. `Exports` — CSV/JSON plus a generated codebook.
7. `Research Dashboard` — completion/refusal rates and aggregate summaries.

## Recommended next technical step

Move this prototype to a Vite + TypeScript frontend and add a small backend (FastAPI or Node) with SQLite first. Keep questionnaire definitions as JSON so studies are data-driven rather than hard-coded.

## EPQ research framing

A strong working title is:

> **To what extent can digital questionnaire design improve honesty and data quality when researching societal taboos?**

This makes the software artefact part of the investigation rather than a separate coding exercise.

## First development slice (21 October 2026)

Builder persistence, routing-aware participant preview and questionnaire validation are now implemented. The study definition includes a version field. Preview answers remain in memory and are reset on refresh; nothing is submitted to a backend.

Run regression checks with `npm test` (Node.js 18 or later). See `REVIEW.md` for findings, verification limits and the remaining migration/export work.

## Interview and handover demonstration

Choose **Start interview**. Questions with `privateMode: false` are researcher-led and show interviewer notes; questions with `privateMode: true` follow the handover screen and hide researcher controls. Put all researcher-led questions first. The sample consent question has `endsInterviewUnless: 1`, so declining ends the session. This is a demonstration: completion discards session answers and there is no backend storage or authentication.

Branding uses the supplied CDE Platforms Group image without modification.

Methodology references:
- https://natcen.ac.uk/participant-contents/national-study-health-and-relationships-natsal-2022-23
- https://pmc.ncbi.nlm.nih.gov/articles/PMC3933071/
- https://www.natsal.ac.uk/researchers/natsal-4/methodology-questionnaires/

Browser verification: researcher consent → handover → participant questions → completion was exercised successfully. Researcher instructions and navigation were absent in self-completion; completion exposed no previous-answer controls. Existing six engine regression tests pass. Protected answer storage remains future work.

## Editing workspace update

- Questions: edit wording, instructions, answer codes, refusal labels, mode, section, routing and the code that permits an interview to continue. Add, duplicate, reorder, search and delete questions. Answer options can be added without losing text edits.
- Study details: edit title, description, ID, version and section names.
- Screen wording: edit the interview headings, handover script, hints, buttons, completion copy and storage note.
- Drafts save to this browser’s local storage as you type. Undo/redo is available during the current page session. Reload restores the questionnaire but resets undo history. JSON download is the portable backup; JSON import checks the definition before replacement. The app keeps no interview responses in local storage.
- Export codebook downloads a CSV of question wording, researcher notes, answer codes, modes and routing. It is a questionnaire codebook, not a response dataset.
- Check questionnaire highlights duplicate codes, routing problems, missing labels, mixed interview/self-completion ordering and invalid continuation codes before running.

Verification: 14 automated tests pass. Browser checks covered edits surviving option insertion, undo, draft restoration after reload, custom wording in the handover, researcher code entry and participant-only answer controls. Browser file download/import dialogs were not exercised; serialization, validation and CSV escaping are covered by automated tests.
