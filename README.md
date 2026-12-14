# CDE Survey Workspace

A private questionnaire editor and interviewer-led / self-completion survey demonstration.

## Authentication

The hosted app uses Clerk with a server-side owner check. Only a signed-in account whose verified email matches `ENVISION_OWNER_EMAIL` is allowed into the workspace. Sign-up UI is disabled. Provision the owner in Clerk before first sign-in. Other signed-in users go to the access-denied page. Missing Clerk keys or a missing `ENVISION_OWNER_EMAIL` leaves the workspace locked.

Set `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` and `ENVISION_OWNER_EMAIL` in your host's production environment, using the Clerk production instance for your domain. See [`.env.example`](.env.example) for every variable. Do not commit keys or put secret keys in public variables.

## Run locally

From the repository root: `npm ci`, then `npm run dev`. Copy `.env.example` to an untracked `.env.local` and fill in development Clerk keys and your owner email; without keys the workspace stays locked. The server listens at http://127.0.0.1:8010/.

`npm run build` runs the regression suite and creates the Next.js production build. `npm start` serves that build. `npm test` runs the tests independently.

The original static `epq-survey-studio/server.js` and build script are retained as history, not the supported hosted deployment. They do not provide authentication. Vercel now deploys the root Next.js application, not the static output folder. GitHub Pages cannot host this authenticated server application.

## Deployment and storage

Deploy to Vercel (the Hobby plan is enough). Root directory is the repository root. Use the Next.js framework preset and the committed `vercel.json`.

Questionnaire drafts remain in this browser’s local storage and do not sync across devices or domains. Export a JSON backup from the old host and import it on the custom domain to move a questionnaire. Clerk adds access control, not cloud draft or response storage. Interview responses are still discarded on completion.

## Verification

The automated suite (`npm test`) covers routing, editable definitions, import/export, response codes, fail-closed configuration, the verified-owner policy, Word document handling, coding and statistical export. `npm run build` succeeds. Production sign-in must be verified after the Clerk production keys and DNS are configured; owner verification requires the owner to complete their own sign-in.

## Cloud storage and navigation update

The current app now saves the questionnaire to a private Vercel Blob store in London. The owner-only API checks the Clerk session and verified owner email on every request. All reads use private, no-store responses; storage credentials remain server-side. This supersedes the earlier browser-only storage description above.

Questionnaire edits keep a browser recovery copy, then sync after four seconds of inactivity. Save to cloud flushes immediately. A saved ETag prevents stale devices from overwriting newer changes. On a conflict, download a backup and choose the device or cloud version. Incomplete drafts can be saved; interview readiness still requires the questionnaire checks to pass.

Completed interviews are stored under anonymous UUIDs with the original study snapshot, completion status, timestamps and response codes. Sessions declined at the consent/eligibility gate save only their status and questionnaire, not their answers. A skipped self-completion section saves a partial record. Failed submissions stay on the completion screen with a retry button; the stable session ID prevents duplicate records. Closing the page before the save succeeds loses unsaved answers; they are not cached in browser storage.

The Interviews archive supports paginated listing and private JSON/CSV downloads. CSV exports retain distinct refusal, missing and not-applicable codes and neutralise spreadsheet formula prefixes. Bricolage Grotesque is bundled under its SIL Open Font License. The new top navigation groups questionnaire settings and file actions separately.

Connect a private Vercel Blob store to the project, which provides `BLOB_READ_WRITE_TOKEN`. Cloud operations are subject to your plan's quotas.

## Test questionnaire and reviewer invitations

Open **Test questionnaire** from the top navigation or Overview. View every question,
option, researcher script and routing condition; export a standalone HTML copy or
JSON, or use Print / Save as PDF. **Try questionnaire** exercises the same routing
rules and consent gates with temporary answers. These answers are never stored as
interviews or sent in reviewer feedback.

Save the questionnaire, choose an access mode and expiry (1–30 days), then create a
review link. Access can be **anyone with the private link** or **only an approved,
verified Clerk email**. Links contain immutable snapshots; replacing a link invalidates
the previous one. They can be revoked. Email-restricted reviewers need an existing
Clerk account with the approved email verified; the owner still provisions accounts,
and sign-up remains disabled. External reviewer access never grants workspace access.

The reviewer can view/export, test routing, add per-question/overall comments, and
choose Approved or Changes requested. Feedback appears in the owner's Test questionnaire
panel after Refresh. Private-link reviewer names are self-reported; email-restricted
reviews include the server-verified email. Review decisions are advisory: approval
does not publish the questionnaire or change the editor automatically. Creating a
replacement link starts a fresh review history; earlier feedback remains in private
storage with its old snapshot but is not listed in the current-link panel.

All feature text is registered in **Questionnaire → Appearance → Test questionnaire**
and **Invitation email**. Question content and interview wording use the existing
editors. Overrides save with the questionnaire and travel with its review snapshot.
Before a link can be identified, the public loading/invalid-link screen necessarily
uses the default labels. Clerk's sign-in controls retain Clerk-managed wording.

### Editable invitation email

The Test questionnaire panel includes an email editor and sandboxed live preview.
Edit the subject, inbox preview, brand, headline, message, CTA, step cards, notices,
footer and palette. Supported personalisation: `{study}`, `{version}`, `{reviewer}`,
`{expires}`, `{access}`. The server inserts the correct review link, snapshot version,
expiry and access notice. HTML is escaped; raw scripts/HTML are not accepted. A
plain-text alternative accompanies the responsive table-based HTML email.

Invitations use the provisioned **Resend Free** resource in EU West. The project
receives server-only `RESEND_API_KEY` and `RESEND_EMAIL_DOMAIN` from the integration.
The sender is `emails@` plus that domain. See [sender DNS setup](docs/resend-dns.md).
The owner enters the recipient and explicitly clicks Send invitation email. No email
is sent by creating a link or editing the template. Restricted-link invitations must
go to the same approved email. Sending requires a verified sender domain on both
client and server; it does not enable paid plans or overages.

Send attempts are recorded privately and use Resend idempotency keys. An uncertain
retry uses the frozen original email, even if the template is later edited. Retries
older than 23 hours stop rather than risk duplicate delivery after Resend's 24-hour
idempotency window. Provider acceptance is not a guarantee of inbox delivery; check
Resend delivery events for bounces or spam handling. Open/click tracking is disabled
on the provisioned domain to avoid rewriting private review tokens.

### Verification and deployment

`npm test` covers snapshots, scope, expiry/revocation, verified-email access, feedback
validation/retries, consent/routing, safe exports, template escaping, sender checks
and email idempotency. `npm run build` runs those tests and compiles Next.js.
The Chromium fixture exercised the editor → owner API → private storage logic →
external review → feedback flow, and email editing/preview/send with a simulated
provider. No real invitation was sent during development. Live Clerk sign-in and
inbox delivery still require validation with an approved reviewer account after
release. Production remains unchanged until this branch is merged/deployed.

### Review decision emails

New external review submissions send an outcome notification to the verified workspace
owner notification address configured in **My profile** (initially `ENVISION_OWNER_EMAIL`). The current
review outcomes are **Approved** and **Changes requested**. Public requests cannot
choose or change the recipient. Test answers and interview responses are excluded.

Open **Test questionnaire → Review decision emails** to enable/disable notifications,
edit separate approved/changes subjects and headlines, change the message and footer,
and preview either outcome. The workspace logo and existing invitation palette are
reused. The invitation template and questionnaire wording are not reset. Text labels
and template fields are also available under Appearance. Supported placeholders:
`{study}`, `{version}`, `{reviewer}`, `{decision}`, `{comment}`, `{submitted}`.
Save to CDESync before expecting template edits to appear in outgoing notifications.

Feedback is saved before email delivery is attempted. An email outage leaves the
review intact and shows its pending status in the owner feedback list, where **Retry
decision email** retries the original frozen message with the same Resend idempotency
key. Automatic submissions/retries do not create duplicate review records or emails.
Uncertain attempts older than 23 hours stop for manual provider review rather than
risking a duplicate outside Resend's 24-hour idempotency window. Disabling notifications
stops new attempts; previously sent email cannot be recalled. Existing feedback is not
bulk-emailed during deployment; the owner can explicitly retry a historical entry.
Decision notifications use the existing Free Resend allowance alongside invitations.


### Workspace profile

Open **My profile** to save your display name, display role and decision-notification
email. The starting identity is **Researcher (Researcher Access Role)**, or the name in
`ENVISION_RESEARCHER_NAME` if set, and can be
changed. These settings are stored separately from questionnaires, so switching or
importing questionnaires does not reset them. Profile saves use revision checks to
avoid overwriting another device's changes.

Your identity appears in the workspace header, new interview sessions and their PDF
records, questionnaire review screens/exports, and invitation/decision emails. Public
reviewers receive only the display name and role; your notification email remains
private. Historical interview snapshots retain the identity used when they started.
Changing a role label or notification address does not change the verified-account
policy for workspace access.

Email templates also support `{researcher}`, `{role}` and `{identity}` placeholders.
New decision notifications use the latest saved recipient. Already attempted emails
retain their frozen payload and original recipient for safe deduplicated retries.
The existing questionnaire and invitation wording is not migrated or reset.

### Email appearance and legal footer

Invitation and decision emails use the same restrained layout: a full white logo
header, compact headings, a questionnaire summary and a single action button.
Saved template wording and profile settings take precedence over new defaults.

Each email editor includes separate **Copyright** and **Disclaimer** fields. Both
appear in the HTML and plain-text email. `{year}` inserts the current year; leave
an optional footer field empty to omit it. These fields also appear in Appearance.
Template editing updates the live preview, and existing uncertain sends retain
their frozen original message for safe retries.

## Overhaul: documents, surveys, coding (branch `feature/overhaul`)

- **Documents**: versioned Word documents (the original is never overwritten), formatted view, compare, anchored suggestions with replies, accept/reject into new versions, invitation resend/preview/revoke, watermarked `.docx` copies. Reviewer tokens travel in the URL fragment and a request header.
- **Surveys**: number and date question types, templates, CSV instrument import, new-version copies in the questionnaire library.
- **Coding** (Coding tab): codebook, coded passages, frequencies, Cohen's kappa and Dice agreement, CSV exports.
- **Statistical export** (Interviews tab): data CSV, SPSS syntax, R script, data dictionary.

SPSS and R scripts are generated but were not executed in the build environment. Check them against a small data file before relying on them.

## Licence

Released under the [MIT Licence](LICENSE). Bricolage Grotesque is bundled under the SIL Open Font License (`app/fonts/OFL.txt`).
