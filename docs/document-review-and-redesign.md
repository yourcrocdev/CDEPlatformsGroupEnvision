# CDE Envision — document review and workspace redesign

## Product direction

This is a researcher-facing document workflow inside the existing CDE Envision workspace, not a separate generic SaaS dashboard. Keep the CDE Platforms Group identity: existing brand mark, green identity colour (#008638), Bricolage Grotesque heading font, restrained neutral surfaces, and the current researcher identity/profile. Do not introduce AI-generated copy, gradient-heavy cards, decorative metrics, chatbot affordances, or generic AI workspace styling.

## Feature scope

### Researcher document library
- Dedicated Documents destination in the existing workspace navigation.
- Upload .docx; validate MIME type, extension, size and ZIP package structure server-side.
- Private Vercel Blob storage under the authenticated owner's namespace. Never expose public blob URLs.
- Document title, original filename, size, created/updated timestamps, current version and review status.
- Preserve the original file. Every researcher replacement creates a new immutable version.

### In-portal Word viewing
- Render DOCX to semantic HTML for read-only preview. Keep source DOCX downloadable by authorised users.
- Do not silently convert and overwrite the source. Preview is a representation, not the canonical file.
- Preserve paragraph/table order and stable paragraph identifiers for review anchors.
- If conversion cannot faithfully render a feature (tracked changes, complex layout, embedded objects), show a clear limitation and offer the original download.

### Review modes per invitation
- Suggest mode: reviewer can select text and submit a requested replacement/comment; source text is unchanged.
- Direct-edit mode: reviewer can directly edit document content in a controlled editor and submit a proposed revision. Submission creates a new review version; it does not overwrite the researcher's current version.
- Researcher chooses either mode per invitation. Reviewer never gets researcher workspace access.
- Both modes support text-range comments, threaded responses, resolve/reopen and a complete activity trail.

### Anchored annotations
Store document ID/version, paragraph ID, selected quote, prefix/suffix context, start/end offsets, comment body, author role, timestamps and status. Resolve anchors against the exact version; if the text no longer matches, mark the anchor as needing re-anchoring rather than attaching it to unrelated text. Escape all rendered reviewer content.

### Invitations and email
- Researcher enters recipient, invitation mode, expiry, optional message and a customisable email template.
- Preview subject and HTML/text email before sending. Send only on explicit action.
- Template supports CDE brand mark/brand colour, sender identity, subject, preheader, heading, message, CTA label, footer and safe placeholders (document title, reviewer name, mode, expiry, researcher name).
- Resend send attempt is idempotent; freeze the exact payload for retry. Do not leak invitation tokens in analytics/referrers.
- Reviewer token is random, hashed at rest, expiring, revocable and scoped to one document and one permission set. Enforce rate limits and no-store headers.

### Researcher review workflow
- Invitation states: draft, sent, opened, submitted, expired, revoked.
- Change requests and proposed edits grouped by document version.
- Researcher can accept/reject each suggestion, reply, resolve, and publish accepted changes as a new version.
- Preserve audit trail and original upload. No silent destructive merge.

## Security and privacy
- All owner endpoints use ownerId(request) and same-origin write checks.
- All data lives under owners/{clerkUserId}/documents/... in private Blob storage.
- Reviewer routes must use token-scoped capabilities, not Clerk owner identity.
- All data validated with size limits. No public Blob URLs, no cross-owner lookups, no raw HTML in email templates or comments.
- Document content can be sensitive. Exclude it from logs, analytics, error telemetry and email body.
- Consider malware scanning / ZIP bomb protections before production upload.

## Workspace redesign principles
1. Keep the existing CDE brand, logo and green. Typography uses the bundled Bricolage Grotesque.
2. Feature-first information architecture: Overview, Questionnaires, Documents, Interviews, Codebook, My profile.
3. Use clear page titles, concise descriptions, dense but readable lists/tables, meaningful empty states and visible save state.
4. Keep questionnaire authoring tools intact; redesign shared shell and navigation without regressing editor workflows.
5. Make layouts responsive, keyboard-accessible and low-distraction. Avoid oversized dashboard cards, arbitrary gradients, emoji iconography and generic AI-generated marketing language.

## Implementation sequence
1. Shared workspace shell/navigation and visual system, retaining existing routes and editor behavior.
2. Document persistence, versioning and secure owner APIs.
3. DOCX upload and in-portal preview.
4. Token-scoped reviewer access and configurable invitation email.
5. Annotation model and suggest mode.
6. Direct-edit mode with proposed revisions, review/accept/reject workflow.
7. Unit/integration tests for authorization, expiry/revocation, version conflicts, anchor mismatch, upload validation, email idempotency and cross-owner isolation.
8. Run npm test and npm run build; verify reviewer flow with a test document before merging.

## Current repository constraints found during review
- Next.js 16 / React 19 app; client workspace is mounted from epq-survey-studio/src/app.js.
- Clerk owner authorization is centralized in lib/api.js.
- Private Vercel Blob helpers exist in lib/cloud-storage.js.
- Resend is already provisioned for researcher invitations.
- Existing reviewer workflow is for questionnaires only; it cannot be reused as a Word-document review system without a separate document model.
- Existing app/api route and workspace are server/client split; reviewer tokens must not be treated as owner Clerk sessions.
- Current stylesheet contains legacy generic styles followed by later CDE overrides. Consolidate carefully instead of layering another unrelated design system.

## Watermark behaviour
- Default footer template: `CDESYNC-SHARED-({DATETIME})-{ROLE}`, rendered as `CDESYNC-SHARED-(2026-11-24 17:30:00 UTC)-REVIEWER`.
- Researcher-configurable per document, with supported placeholders `{DATETIME}`, `{DATE}`, `{TIME}`, `{ROLE}`, `{DOCUMENT}`, and `{REVIEWER}`.
- The researcher can preview, save, or disable the watermark. Values are rendered as text, not HTML.
- The footer is anchored at the bottom of the document preview and uses a fixed bottom position for printed pages.
- Reviewer and editor roles must be supplied by the token-scoped reviewer session when that workflow is implemented; never infer a role from a client-supplied label.


## Implementation status (working branch)
- Implemented initial private DOCX upload, text extraction preview, document metadata, and owner-only watermark settings.
- Implemented the default watermark and custom placeholders, researcher/reviewer/editor preview roles, and bottom-of-view / print footer styling.
- Implemented token-hashed, expiring reviewer invitations, configurable email content, suggest mode with selected-text comments, and direct-edit mode that stores a proposed text revision separately from the original.
- Implemented invitation revocation and researcher comment/proposal review panels.
- Known limitations before production: the current DOCX preview extracts paragraph text and does not yet preserve full Word formatting, tables, images, or layout; direct-edit submissions are text proposals, not regenerated DOCX files; proposal acceptance/publishing as a new Word version, threaded replies, full audit history, rate limiting, malware scanning, and end-to-end verification remain outstanding.
- The automated test suite has been extended, but tests and the production build still need to be executed in a real repository environment before merge.
