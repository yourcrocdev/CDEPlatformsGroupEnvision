export const themeFields={primary:['Main green','#008638'],navigation:['Menu background','#008638'],page:['Page background','#f5f8f6'],panel:['Panels and cards','#ffffff'],ink:['Text and dark details','#303433'],soft:['Soft highlight','#e8f5ed'],border:['Lines and borders','#d4e4da']};
export const uiFieldGroups={
'Navigation':{appName:['Product name','Envision'],menuOverview:['Overview tab','Overview'],menuQuestionnaire:['Questionnaire tab','Questionnaire'],menuInterviews:['Interviews tab','Interviews'],menuCodebook:['Codebook tab','Codebook'],subQuestions:['Questions tab','Questions'],subStudy:['Study tab','Study details'],subWording:['Wording tab','Screen wording'],subAppearance:['Appearance tab','Appearance'],subChecks:['Checks tab','Checks'],workspaceLabel:['Workspace label','WORKSPACE'],fileMenu:['File menu','File']},
'Buttons':{save:['Save button','Save to CDESync'],start:['Start button','Start interview'],practice:['Practice button','Practice run'],signOut:['Sign out button','Sign out'],undo:['Undo button','Undo'],redo:['Redo button','Redo'],download:['JSON download button','Download questionnaire'],import:['Import button','Import questionnaire'],export:['Codebook export button','Export codebook'],edit:['Edit button','Edit questionnaire'],open:['Open questionnaire button','Open questionnaire'],review:['Check button','Check before interviewing'],view:['View interviews button','View interviews'],refresh:['Refresh button','Refresh'],addQuestion:['Add question button','Add question'],addAnswer:['Add answer button','Add answer'],addSection:['Add section button','Add section'],duplicate:['Duplicate button','Duplicate'],delete:['Delete button','Delete'],up:['Move up button','Move up'],down:['Move down button','Move down'],more:['Load more button','Load more']},
'Overview':{studyLabel:['Study label','YOUR STUDY'],versionLabel:['Version label','Questionnaire version'],questionsMetric:['Question count label','Questions'],researcherMetric:['Researcher count label','Researcher-led'],participantMetric:['Participant count label','Self-completion'],prepareLabel:['First card label','01 / PREPARE'],prepareTitle:['First card title','Make it yours'],prepareText:['First card description','Edit the wording, response codes and handover script.'],interviewLabel:['Second card label','02 / INTERVIEW'],interviewTitle:['Second card title','Ask, then hand over'],interviewText:['Second card description','Enter the response codes, then let the participant answer their part.'],resultsLabel:['Third card label','03 / REVIEW'],resultsTitle:['Third card title','Keep the record'],resultsText:['Third card description','Completed interviews are saved privately with the questionnaire version used.']},
'Page headings':{questionsTitle:['Questions heading','Questions'],questionsDescription:['Questions description','Write the questions, assign codes and decide who enters each answer.'],studyTitle:['Study heading','Study details'],studyDescription:['Study description','Give the questionnaire a name and organise its sections.'],wordingTitle:['Screen wording heading','Screen wording'],wordingDescription:['Screen wording description','Write the handover and interview screens in your own words. These changes appear in the interview.'],codebookTitle:['Codebook heading','Codebook'],archiveTitle:['Interviews heading','Interview archive'],archiveDescription:['Interviews description','Private completed sessions. Each record includes its original questionnaire.'],checksTitle:['Checks heading','Check questionnaire'],checksDescription:['Checks description','Check the order, answer codes and routing before an interview.']},
'Editor labels':{variableLabel:['Variable code label','Variable code'],typeLabel:['Answer type label','Answer type'],modeLabel:['Mode label','Who enters the answer?'],sectionLabel:['Section label','Section'],questionLabel:['Question field label','Question wording'],noteLabel:['Instruction field label','Interviewer note'],requiredLabel:['Required checkbox','Answer required'],refusalLabel:['Refusal checkbox','Allow refusal (97)'],sensitiveLabel:['Sensitive checkbox','Sensitive topic'],codesTitle:['Answer codes heading','Answer codes'],routingTitle:['Routing heading','When to ask'],earlierLabel:['Earlier answer label','Earlier answer'],conditionLabel:['Condition label','Condition'],routeCodeLabel:['Routing value label','Answer code'],studyNameLabel:['Study title label','Study title'],descriptionLabel:['Description label','Description'],studyIdLabel:['Study ID label','Study ID'],versionFieldLabel:['Version field label','Version'],sectionNameLabel:['Section name label','Section name'],sectionsTitle:['Sections heading','Sections'],searchLabel:['Search field label','Find a question'],searchPlaceholder:['Search placeholder','Code or wording'],researcherMode:['Researcher mode option','Researcher — enter response codes'],participantMode:['Participant mode option','Participant — self-completion']}
};
uiFieldGroups['Test questionnaire'] = {
  "testTitle": [
    "Test questionnaire heading and tab",
    "Test questionnaire"
  ],
  "testDescription": [
    "Test questionnaire description",
    "View or export the questionnaire, try its routing, and invite an external reviewer."
  ],
  "testNotice": [
    "Test-only notice",
    "This is a review copy. Test answers stay in memory and are never saved as interview responses."
  ],
  "testView": [
    "View questions button",
    "View all questions"
  ],
  "testTry": [
    "Test questions button",
    "Try questionnaire"
  ],
  "testReset": [
    "Reset test button",
    "Reset test answers"
  ],
  "testExport": [
    "HTML export button",
    "Export questionnaire (HTML)"
  ],
  "testJSON": [
    "JSON export button",
    "Export questionnaire (JSON)"
  ],
  "testPrint": [
    "Print button",
    "Print / Save as PDF"
  ],
  "testShareTitle": [
    "Sharing heading",
    "Invite a reviewer"
  ],
  "testAccess": [
    "Link access label",
    "Who can open this link?"
  ],
  "testAccessLink": [
    "Private link option",
    "Anyone with the private link"
  ],
  "testAccessEmail": [
    "Approved email option",
    "Only the approved email after sign-in"
  ],
  "testEmail": [
    "Approved email field",
    "Approved reviewer email"
  ],
  "testDays": [
    "Expiry field",
    "Expires after (days, 1–30)"
  ],
  "testCreate": [
    "Create link button",
    "Create new review link"
  ],
  "testRevoke": [
    "Revoke link button",
    "Revoke link"
  ],
  "testCopy": [
    "Copy link button",
    "Copy link"
  ],
  "testOpen": [
    "Open link button",
    "Open review link"
  ],
  "testLink": [
    "Review URL label",
    "Private review link"
  ],
  "testExpires": [
    "Expiry label",
    "Expires"
  ],
  "testSnapshot": [
    "Snapshot notice",
    "Links contain a fixed snapshot. Create a new link to include edits; the previous link will stop working."
  ],
  "testAccountHelp": [
    "Approved email help",
    "Approved reviewers need a Clerk account on this app with that email verified. They receive no workspace access. Copy the link or send an invitation below."
  ],
  "testNoLink": [
    "No link message",
    "No review link has been created for this questionnaire."
  ],
  "testRevoked": [
    "Revoked status",
    "This link has been revoked."
  ],
  "testCopied": [
    "Copied status",
    "Review link copied."
  ],
  "testCopyFailed": [
    "Copy failure",
    "Copy the link from the field above."
  ],
  "testBusy": [
    "Working status",
    "Please wait…"
  ],
  "testFeedbackTitle": [
    "Feedback heading",
    "Reviewer feedback"
  ],
  "testNoFeedback": [
    "No feedback message",
    "No feedback received yet."
  ],
  "testReviewer": [
    "Reviewer name label",
    "Reviewer name"
  ],
  "testDecision": [
    "Decision label",
    "Review decision"
  ],
  "testApproved": [
    "Approval option",
    "Approved"
  ],
  "testChanges": [
    "Changes requested option",
    "Changes requested"
  ],
  "testComment": [
    "Overall feedback label",
    "Overall comments"
  ],
  "testQuestionComment": [
    "Per-question feedback label",
    "Comment on this question"
  ],
  "testSend": [
    "Submit review button",
    "Submit review"
  ],
  "testSent": [
    "Submission confirmation",
    "Your review has been saved. Thank you."
  ],
  "testAnonymous": [
    "Unverified identity notice",
    "The reviewer name on a private-link review is self-reported."
  ],
  "testVerified": [
    "Verified identity label",
    "Verified email"
  ],
  "testSubmitted": [
    "Submission date label",
    "Submitted"
  ],
  "testVersion": [
    "Snapshot version label",
    "Snapshot version"
  ],
  "testNotes": [
    "Question notes heading",
    "Notes and scripts"
  ],
  "testRouting": [
    "Routing label",
    "Ask when"
  ],
  "testAlways": [
    "Unconditional routing label",
    "Always ask"
  ],
  "testEquals": [
    "Equals routing label",
    "equals"
  ],
  "testNotEquals": [
    "Not-equals routing label",
    "does not equal"
  ],
  "testGreater": [
    "Greater-than routing label",
    "is greater than"
  ],
  "testIncludes": [
    "Includes routing label",
    "includes any of"
  ],
  "testGate": [
    "Consent gate label",
    "Continue only on code"
  ],
  "testGateStopped": [
    "Consent ended test message",
    "This answer ends the interview. Reset the test answers to try another path."
  ],
  "testRequired": [
    "Required field indicator",
    "Required"
  ],
  "testOptional": [
    "Optional field indicator",
    "Optional"
  ],
  "testType": [
    "Question type label",
    "Answer type"
  ],
  "testSingle": [
    "Single-choice type",
    "Single choice"
  ],
  "testMulti": [
    "Multi-choice type",
    "Multiple choice"
  ],
  "testScale": [
    "Scale type",
    "Rating scale"
  ],
  "testText": [
    "Text type",
    "Free text"
  ],
  "testCheck": [
    "Check test answers button",
    "Check test answers"
  ],
  "testComplete": [
    "Test checks passed",
    "All visible required questions have an answer."
  ],
  "testIncomplete": [
    "Test check failure",
    "Complete the visible required questions and check selection limits."
  ],
  "testSelectionError": [
    "Invalid selection message",
    "Check the maximum choices and select exclusive answers on their own."
  ],
  "testLoading": [
    "Loading message",
    "Loading questionnaire review…"
  ],
  "testUnavailable": [
    "Invalid link message",
    "This review link is not valid. Ask the owner for the complete link."
  ],
  "testExpired": [
    "Expired link message",
    "This review link has expired, was revoked, or was replaced. Ask for a new link."
  ],
  "testConnectionError": [
    "Connection failure",
    "Could not connect. Your review has not been submitted. Try again."
  ],
  "testRetry": [
    "Retry button",
    "Try again"
  ],
  "testSignInRequired": [
    "Sign-in required message",
    "Sign in with the approved, verified email to review this questionnaire."
  ],
  "testWrongEmail": [
    "Wrong account message",
    "This account does not have the approved verified email for this link."
  ],
  "testSignOut": [
    "Switch account button",
    "Sign out and use another account"
  ],
  "testEmailRequired": [
    "Email validation message",
    "Enter a valid approved reviewer email."
  ],
  "testInvalidRequest": [
    "Invalid request message",
    "Check the link settings and expiry."
  ],
  "testAuthUnavailable": [
    "Auth configuration error",
    "Sign-in must be configured before creating an email-restricted link."
  ],
  "testSaveFirst": [
    "Save conflict message",
    "Save the questionnaire to CDESync and reload the current version before sharing."
  ],
  "testFixQuestions": [
    "Question checks error",
    "Resolve questionnaire checks before creating a test link."
  ],
  "testLinkChanged": [
    "Link conflict message",
    "The review link changed on another device. Refresh before trying again."
  ],
  "testInvalidFeedback": [
    "Feedback validation message",
    "Enter your name and valid review comments."
  ],
  "testFeedbackRequired": [
    "Change request validation",
    "Add a comment explaining the requested changes."
  ],
  "testFeedbackChanged": [
    "Changed submission error",
    "This review was already submitted. Reload before sending a new review."
  ],
  "testRetryFeedback": [
    "Concurrent submission error",
    "Another review arrived at the same time. Try submitting again."
  ],
  "testReviewLimit": [
    "Review limit error",
    "This link has reached its review limit. Ask the owner for a new link."
  ],
  "testBack": [
    "Return from local preview",
    "Return to dashboard"
  ],
  "testRefresh": [
    "Refresh review link button",
    "Refresh link and feedback"
  ]
};
uiFieldGroups['Invitation email'] = {
  "inviteTitle": [
    "Invitation editor heading",
    "Invitation email"
  ],
  "inviteDescription": [
    "Invitation editor description",
    "Edit the message and design, preview it, then send the active review link. Changes save with this questionnaire."
  ],
  "inviteRecipient": [
    "Recipient email field",
    "Recipient email"
  ],
  "inviteRecipientName": [
    "Recipient name field",
    "Recipient name"
  ],
  "inviteSend": [
    "Send invitation button",
    "Send invitation email"
  ],
  "inviteSending": [
    "Sending status",
    "Sending invitation…"
  ],
  "inviteSent": [
    "Sent confirmation",
    "Invitation accepted by the email service."
  ],
  "inviteRefresh": [
    "Refresh sender status button",
    "Check sender setup"
  ],
  "invitePreview": [
    "Preview heading",
    "Email preview"
  ],
  "inviteTemplate": [
    "Template editor heading",
    "Message and design"
  ],
  "inviteHelp": [
    "Template help",
    "Use {study}, {version}, {reviewer}, {expires} and {access} to personalise the email. The review link is added automatically."
  ],
  "inviteSetup": [
    "Sender setup message",
    "Verify the sender domain in Resend before sending. Email preview and editing are available now."
  ],
  "inviteUnavailable": [
    "Email configuration error",
    "Email delivery is not configured. Connect Resend and a verified sender domain."
  ],
  "inviteFailed": [
    "Email send failure",
    "The invitation was not confirmed. Keep this page open and retry; the same invitation will not be sent twice."
  ],
  "inviteMismatch": [
    "Restricted recipient error",
    "This link requires the approved email. Send it to that same email or create a different link."
  ],
  "inviteInvalid": [
    "Invalid invitation error",
    "Enter a valid recipient email and create an active review link first."
  ],
  "inviteChanged": [
    "Invitation retry mismatch",
    "This invitation changed after sending began. Refresh before sending a different invitation."
  ],
  "inviteExpiredRetry": [
    "Expired retry error",
    "This send attempt is too old to retry safely. Refresh and check the email provider before sending again."
  ],
  "inviteSubject": [
    "Email subject",
    "You’re invited to review {study}"
  ],
  "invitePreheader": [
    "Email inbox preview",
    "A private invitation to view, test and review our questionnaire."
  ],
  "inviteBrand": [
    "Email brand name",
    "CDE Platforms Group"
  ],
  "inviteProduct": [
    "Email product name",
    "Envision"
  ],
  "inviteEyebrow": [
    "Email eyebrow",
    "Review invitation"
  ],
  "inviteHeading": [
    "Email headline",
    "Questionnaire review"
  ],
  "inviteGreeting": [
    "Email greeting",
    "Hello {reviewer},"
  ],
  "inviteBody": [
    "Email message",
    "Please review {study} (version {version}). You can read the questions, try the questionnaire and leave your comments using the link below."
  ],
  "inviteButton": [
    "Email call-to-action text",
    "Review the questionnaire"
  ],
  "inviteStudyLabel": [
    "Email questionnaire label",
    "QUESTIONNAIRE"
  ],
  "inviteVersionLabel": [
    "Email version label",
    "VERSION"
  ],
  "inviteExpiryLabel": [
    "Email expiry label",
    "AVAILABLE UNTIL"
  ],
  "inviteStepsTitle": [
    "Email steps heading",
    "What to check"
  ],
  "inviteStep1Title": [
    "Email first step title",
    "Questions"
  ],
  "inviteStep1Body": [
    "Email first step description",
    "Check the wording, answer options and researcher notes."
  ],
  "inviteStep2Title": [
    "Email second step title",
    "Routing"
  ],
  "inviteStep2Body": [
    "Email second step description",
    "Try different answers to check which questions appear."
  ],
  "inviteStep3Title": [
    "Email third step title",
    "Feedback"
  ],
  "inviteStep3Body": [
    "Email third step description",
    "Leave comments and record your decision."
  ],
  "inviteAccessLink": [
    "Private-link email notice",
    "This private link can be opened by anyone who has it. Please do not forward it."
  ],
  "inviteAccessEmail": [
    "Restricted email notice",
    "Sign in with the verified email address that received this invitation. The link does not grant workspace access."
  ],
  "invitePrivacy": [
    "Email test-only notice",
    "This is a review copy. Test answers are not saved as interview responses."
  ],
  "inviteFooter": [
    "Email footer",
    "CDE Platforms Group · Publishing what counts."
  ],
  "inviteFallback": [
    "Email plain-link introduction",
    "If the button does not work, copy this private link into your browser:"
  ],
  "inviteReviewerFallback": [
    "Default recipient name",
    "there"
  ],
  "inviteAccent": [
    "Email accent colour (hex)",
    "#008638"
  ],
  "inviteDark": [
    "Email dark colour (hex)",
    "#123c2c"
  ],
  "inviteCanvas": [
    "Email background colour (hex)",
    "#eef4ef"
  ],
  "inviteCard": [
    "Email card colour (hex)",
    "#ffffff"
  ],
  "inviteInk": [
    "Email text colour (hex)",
    "#273c31"
  ]
};
uiFieldGroups['Invitation email'].inviteNeedLink = ['Automatic review link notice', 'An active review link will be prepared when you send, using the access and expiry settings above.'];
uiFieldGroups['Invitation email'].inviteSenderCheckFailed = ['Sender status connection error', 'Could not check the sender setup. Click Send or Check sender setup to try again. Your message is kept.'];
uiFieldGroups['Review decision emails'] = {
  "decisionTitle": [
    "Decision email editor heading",
    "Review decision emails"
  ],
  "decisionDescription": [
    "Decision email description",
    "Email the workspace owner when a reviewer approves the questionnaire or requests changes. Edit each outcome message below."
  ],
  "decisionRecipientNote": [
    "Decision recipient notice",
    "Notifications go to the email saved in My profile. Questionnaire and invitation wording are kept."
  ],
  "decisionEnabledLabel": [
    "Decision notification setting",
    "Email me when a reviewer submits a decision"
  ],
  "decisionNotificationsEnabled": [
    "Decision notifications enabled (true/false)",
    "true"
  ],
  "decisionOn": [
    "Enabled option",
    "Enabled"
  ],
  "decisionOff": [
    "Disabled option",
    "Disabled"
  ],
  "decisionOutcome": [
    "Preview outcome field",
    "Preview outcome"
  ],
  "decisionTemplate": [
    "Decision template editor heading",
    "Decision message and design"
  ],
  "decisionPreview": [
    "Decision preview heading",
    "Decision email preview"
  ],
  "decisionHelp": [
    "Decision template help",
    "Use {study}, {version}, {reviewer}, {decision}, {comment} and {submitted}. Colours and the workspace logo match your invitation email. Save to CDESync to apply template edits."
  ],
  "decisionSubjectApproved": [
    "Approved email subject",
    "Approved: {study}"
  ],
  "decisionSubjectChanges": [
    "Changes requested email subject",
    "{decision}: {study}"
  ],
  "decisionHeadingApproved": [
    "Approved email headline",
    "Questionnaire approved"
  ],
  "decisionHeadingChanges": [
    "Changes requested email headline",
    "{decision}"
  ],
  "decisionPreheader": [
    "Decision email inbox preview",
    "{reviewer} has submitted a review of {study}."
  ],
  "decisionGreeting": [
    "Decision email greeting",
    "Hello,"
  ],
  "decisionBody": [
    "Decision email message",
    "{reviewer} has submitted a review of {study} (version {version}).\n\nDecision: {decision}. Their comments are below."
  ],
  "decisionButton": [
    "Decision email button",
    "Open your workspace"
  ],
  "decisionCommentLabel": [
    "Decision email comment heading",
    "Reviewer comments"
  ],
  "decisionFooter": [
    "Decision email footer",
    "CDE Platforms Group · Envision"
  ],
  "decisionNoComment": [
    "Empty reviewer comment text",
    "No overall comment was provided."
  ],
  "decisionStatusSent": [
    "Decision email delivered status",
    "Decision email accepted by the email service"
  ],
  "decisionStatusPending": [
    "Decision email pending status",
    "Decision saved; email not yet confirmed"
  ],
  "decisionStatusDisabled": [
    "Decision emails disabled status",
    "Decision email notifications are disabled"
  ],
  "decisionStatusUnavailable": [
    "Decision email unavailable status",
    "Email status is temporarily unavailable"
  ],
  "decisionRetry": [
    "Retry decision email button",
    "Retry decision email"
  ],
  "decisionRetried": [
    "Decision email retry confirmation",
    "Decision email accepted by the email service."
  ],
  "decisionEmailFailed": [
    "Decision email failure",
    "The decision is saved, but its email was not confirmed. Retry from this feedback entry."
  ],
  "decisionEmailExpired": [
    "Decision email uncertain retry expired",
    "This email attempt is too old to retry safely. Check Resend before sending another notification."
  ],
  "decisionInvalid": [
    "Invalid decision email request",
    "This review decision could not be found. Refresh the feedback list and try again."
  ],
  "decisionSampleReviewer": [
    "Preview reviewer name",
    "Example reviewer"
  ],
  "decisionSampleComment": [
    "Preview review comment",
    "The questions are clear and the routing is easy to follow."
  ]
};
uiFieldGroups['Researcher profile'] = {
  "profileTitle": [
    "Profile tab and heading",
    "My profile"
  ],
  "profileDescription": [
    "Profile description",
    "Set your display identity across the workspace and emails, and choose where new review decision notifications are delivered."
  ],
  "profileName": [
    "Display name field",
    "Display name"
  ],
  "profileRole": [
    "Display role field",
    "Display role"
  ],
  "profileEmail": [
    "Notification email field",
    "Decision notification email"
  ],
  "profileEmailHelp": [
    "Notification email help",
    "New decision emails are sent here. Your display name and role appear across questionnaires and emails."
  ],
  "profileSave": [
    "Save profile button",
    "Save profile"
  ],
  "profileReload": [
    "Reload profile button",
    "Reload saved profile"
  ],
  "profileSaved": [
    "Profile saved confirmation",
    "Profile saved across the workspace."
  ],
  "profileInvalid": [
    "Invalid profile message",
    "Enter a name and a valid notification email. Keep name and role under 120 characters."
  ],
  "profileConflict": [
    "Profile conflict message",
    "Your profile changed in another tab. Your edits are kept; reload the saved profile before updating it."
  ],
  "profileUnavailable": [
    "Profile connection error",
    "Could not load or save your profile. Your edits are kept; try again."
  ]
};
uiFieldGroups['Invitation email'].inviteCopyright = ['Email copyright', '© {year} CDE Platforms Group. All rights reserved.'];
uiFieldGroups['Invitation email'].inviteDisclaimer = ['Email disclaimer', 'This link is intended for the invited reviewer. Please do not forward it. If you received it in error, please delete this email.'];
uiFieldGroups['Review decision emails'].decisionCopyright = ['Decision email copyright', '© {year} CDE Platforms Group. All rights reserved.'];
uiFieldGroups['Review decision emails'].decisionDisclaimer = ['Decision email disclaimer', 'This email contains questionnaire review feedback. If it was not intended for you, please delete it and do not share its contents.'];
export const uiDefaults=Object.fromEntries(Object.values(uiFieldGroups).flatMap(group=>Object.entries(group).map(([key,[,value]])=>[key,value])));
export const buttonTextKeys={'save-cloud':'save',run:'start',practice:'practice','sign-out':'signOut',undo:'undo',redo:'redo',json:'download',import:'import',csv:'export','edit-questions':'edit','open-checks':'review','open-interviews':'view','refresh-interviews':'refresh','add-question':'addQuestion','add-option':'addAnswer','add-section':'addSection',duplicate:'duplicate',delete:'delete',up:'up',down:'down','more-interviews':'more'};
export function interfaceText(study){return {...uiDefaults,...(study.ui??{})};}
export function interfaceTheme(study){return Object.fromEntries(Object.entries(themeFields).map(([key,[,fallback]])=>[key,/^#[a-f0-9]{6}$/i.test(study.theme?.[key]??'')?study.theme[key]:fallback]));}
