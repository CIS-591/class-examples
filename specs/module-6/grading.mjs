// Module 6 grading: the spec tests and the live site.
//
// DEPLOY only proves the site is up: the home page title renders with no keys
// at all. AI-KEY is the same page read again for the setup card, which
// appears only when GOOGLE_GENERATIVE_AI_API_KEY is missing from Vercel.
import deploy from "../../scripts/grade/checks/deploy.mjs";

const grading = {
  // deploy reports AI-KEY as well, so say so here: the repo checks that every
  // auto-graded rubric row is covered by a test or a check.
  checks: ["tests", { ...deploy, criteria: [...deploy.criteria, "AI-KEY"] }],
  deploy: {
    marker: "Color Wars Cast",
    absent: {
      criterion: "AI-KEY",
      text: "Set up Google AI",
      detail:
        "the live site shows the setup card: add GOOGLE_GENERATIVE_AI_API_KEY " +
        "in Vercel > Project Settings > Environment Variables and redeploy",
    },
  },
};

export default grading;
