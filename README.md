# CDE Survey Workspace

A private questionnaire editor and interviewer-led / self-completion survey demonstration.

## Authentication

The hosted app uses Clerk with a server-side owner check. Only a signed-in account with the verified email `ryan@cdeplatforms.com` is allowed into the workspace. Sign-up UI is disabled. Provision the owner in Clerk before first sign-in. Other signed-in users go to the access-denied page. Missing Clerk configuration leaves the workspace locked.

Clerk must provide `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` in Vercel Production. Use the production instance configured for `envision-prod.cdeplatformsgroup.com`. Do not commit keys or put secret keys in public variables.

## Run locally

From the repository root: `npm ci`, then `npm run dev`. Configure development Clerk keys in an untracked `.env.local`; without keys the workspace stays locked. The server listens at http://127.0.0.1:8010/.

`npm run build` runs the regression suite and creates the Next.js production build. `npm start` serves that build. `npm test` runs the tests independently.

The original static `epq-survey-studio/server.js` and build script are retained as history, not the supported hosted deployment. They do not provide authentication. Vercel now deploys the root Next.js application, not the static output folder. GitHub Pages cannot host this authenticated server application.

## Deployment and storage

Project: `cde-envision` on the existing Vercel Hobby account. Root directory is the repository root. Use the Next.js framework preset and the committed `vercel.json`.

Questionnaire drafts remain in this browser’s local storage and do not sync across devices or domains. Export a JSON backup from the old host and import it on the custom domain to move a questionnaire. Clerk adds access control, not cloud draft or response storage. Interview responses are still discarded on completion.

## Verification

17 tests cover routing, editable definitions, import/export, response codes, fail-closed configuration and the verified-owner policy. `npm run build` succeeds. Production sign-in must be verified after the Clerk production keys and DNS are configured; owner verification requires the owner to complete their own sign-in.

## Cloud storage and navigation update

The current app now saves the questionnaire to a private Vercel Blob store in London. The owner-only API checks the Clerk session and verified owner email on every request. All reads use private, no-store responses; storage credentials remain server-side. This supersedes the earlier browser-only storage description above.

Questionnaire edits keep a browser recovery copy, then sync after four seconds of inactivity. Save to cloud flushes immediately. A saved ETag prevents stale devices from overwriting newer changes. On a conflict, download a backup and choose the device or cloud version. Incomplete drafts can be saved; interview readiness still requires the questionnaire checks to pass.

Completed interviews are stored under anonymous UUIDs with the original study snapshot, completion status, timestamps and response codes. Sessions declined at the consent/eligibility gate save only their status and questionnaire, not their answers. A skipped self-completion section saves a partial record. Failed submissions stay on the completion screen with a retry button; the stable session ID prevents duplicate records. Closing the page before the save succeeds loses unsaved answers; they are not cached in browser storage.

The Interviews archive supports paginated listing and private JSON/CSV downloads. CSV exports retain distinct refusal, missing and not-applicable codes and neutralise spreadsheet formula prefixes. Bricolage Grotesque is bundled under its SIL Open Font License. The new top navigation groups questionnaire settings and file actions separately.

The store is connected to the existing Hobby project; no paid plan was enabled. Cloud operations remain subject to the provider's Hobby quotas.
