export const SPECIAL_CODES = {
  NOT_APPLICABLE: 96,
  PREFER_NOT_TO_SAY: 97,
  DONT_KNOW: 98,
  MISSING: 99,
};

export const initialStudy = {
  version: "0.1.0",
  id: "societal-taboos-epq",
  title: "Example questionnaire",
  description: "A short example to edit or replace. It shows consent, private questions and refusal options.",
  sections: [
    {
      id: "consent",
      title: "Consent",
      questions: [
        {
          code: "CONSENT01",
          endsInterviewUnless: 1,
          type: "single",
          text: "Do you agree to take part in this questionnaire?",
          instruction: "Confirm the participant has read the study information before continuing.",
          sensitive: false,
          privateMode: false,
          required: true,
          allowRefusal: false,
          options: [
            { code: 1, label: "Yes, I agree" },
            { code: 2, label: "No, I do not agree" },
          ],
          routing: null,
        },
      ],
    },
    {
      id: "attitudes",
      title: "Social attitudes",
      questions: [
        {
          code: "ATT01",
          type: "single",
          text: "How comfortable would you feel discussing a socially taboo topic with a close friend?",
          instruction: "Do not prompt. Allow the participant to answer privately.",
          sensitive: true,
          privateMode: true,
          required: false,
          allowRefusal: true,
          options: [
            { code: 1, label: "Very comfortable" },
            { code: 2, label: "Fairly comfortable" },
            { code: 3, label: "Neither comfortable nor uncomfortable" },
            { code: 4, label: "Fairly uncomfortable" },
            { code: 5, label: "Very uncomfortable" },
            { code: 97, label: "Prefer not to say" },
          ],
          routing: { source: "CONSENT01", operator: "equals", value: 1 },
        },
        {
          code: "ATT02",
          type: "scale",
          text: "How much do you think fear of judgement prevents people from discussing taboo topics?",
          instruction: "Use the participant self-completion screen.",
          sensitive: true,
          privateMode: true,
          required: false,
          allowRefusal: true,
          options: [
            { code: 1, label: "Not at all" },
            { code: 2, label: "A little" },
            { code: 3, label: "Somewhat" },
            { code: 4, label: "Quite a lot" },
            { code: 5, label: "A great deal" },
            { code: 97, label: "Prefer not to say" },
          ],
          routing: { source: "CONSENT01", operator: "equals", value: 1 },
        },
      ],
    },
  ],
};

export function flattenQuestions(study) {
  return study.sections.flatMap((section) =>
    section.questions
  );
}

export function routingDescription(question) {
  if (!question.routing) return "Always show";
  const symbols = { equals: "=", "not-equals": "≠", greater: ">" };
  return `${question.routing.source} ${symbols[question.routing.operator] ?? "="} ${question.routing.value}`;
}

export function createEmptyQuestion(index) {
  return {
    code: `Q${String(index).padStart(2, "0")}`,
    type: "single",
    text: "New question",
    instruction: "",
    sensitive: false,
    privateMode: false,
    required: false,
    allowRefusal: true,
    options: [
      { code: 1, label: "Option 1" },
      { code: 2, label: "Option 2" },
      { code: 97, label: "Prefer not to say" },
    ],
    routing: null,
  };
}
