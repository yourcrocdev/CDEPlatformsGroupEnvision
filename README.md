# EPQ Survey Studio

CDE Platforms Group questionnaire editor with researcher code entry and participant self-completion.

## Run locally

Requires Node.js 18 or later. From `epq-survey-studio`, run `npm run dev` and open http://127.0.0.1:8010/. Run `npm test` for the regression suite.

## GitHub Pages

This app uses static HTML, CSS and JavaScript. No build, backend or secrets are required.

In repository Settings → Pages, choose **Deploy from a branch**, select **main** and **/(root)**, and save. The root page opens the app in `epq-survey-studio/`. The `.nojekyll` file disables Jekyll processing.

Expected site address after Pages is enabled: https://yourcrocdev.github.io/CDEPlatformsGroupEnvision/

This repository is private. GitHub Pages requires an eligible paid plan for private repositories. Do not change visibility without the owner’s decision.

## Data behaviour

Questionnaire drafts stay in the visitor’s browser local storage; they are not uploaded or shared between devices. Export a JSON backup on the local app and import it on the hosted app to transfer a draft. Changing host creates a separate local-storage area. Interview answers are discarded at completion; this is a demonstration, not a response collection service.

See [project documentation](epq-survey-studio/README.md) for features and verification.
