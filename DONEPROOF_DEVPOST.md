> **Archived draft.** This pre-submission write-up contains outdated references to Bitbucket Pipelines and the Marketplace bonus. [Read the submitted Devpost story](https://devpost.com/software/doneproof-ktrs9e).

# DoneProof — Devpost submission draft

**Track:** Apps for Software Teams  
**Bonus tracks:** Best Agents (Rovo); Best Marketplace App

## Inspiration

“Done” can mean that a ticket moved to Done while its acceptance criteria still have no proof. A comment that links a pull request is not enough by itself: the PR may be open, its CI may have failed, or the change may have nothing to do with the criterion. DoneProof makes the evidence gap visible at the Jira issue where the team needs to resolve it.

## What it does

DoneProof is a Jira issue panel plus a Rovo agent called **DoneProof Reviewer**. It reads acceptance criteria from an issue description and looks for criterion-numbered links in issue comments. It inspects supported evidence links: GitHub pull requests and Actions runs, Bitbucket pull requests, Confluence pages, and Jira issues. It labels each criterion proven, weak, contradicted, or missing based on the evidence state it can inspect. The Rovo agent also reads the returned evidence details and judges whether they appear relevant to the criterion, so a merged but unrelated PR is not treated as a match automatically.

When a description has no criteria, the app can draft three to five testable suggestions from the issue text using deterministic verb and phrase heuristics. The panel shows an example and requires a confirmation click before insertion. The Rovo prompt likewise requires the user to confirm before the `insert-criteria` update action runs. The resolver checks the latest Jira description and refuses to overwrite criteria that already exist.

## How it was built

## Built with

- **Atlassian Forge** for the Jira issue panel, resolver functions, and Rovo agent module.
- **Jira and Confluence REST APIs** for issue/comment reads, confirmation-gated issue updates, and authorized page/issue evidence.
- **Atlassian Document Format (ADF)** to read issue text and append native description content.
- **GitHub and Bitbucket public REST APIs** to inspect linked pull request and CI facts.
- **JavaScript and React with Forge UI Kit** for the deterministic evidence checks, criteria drafting, and panel.
- **No LLM or paid API** is used for criteria drafting or provider-state inspection.

## How judges can test

A demo Jira site exists, but access requires an invitation. Once invited, open the provided Jira issue and inspect the DoneProof panel, then ask the **DoneProof Reviewer** Rovo agent to review that issue. To reproduce the evidence flow on a test issue:

1. Add an **Acceptance criteria** heading to the description, followed by numbered bullets such as `1. Given a user, when they sign in, then the dashboard loads` and `2. Given a report, when it is exported, then the selected date range is preserved`.
2. Add issue comments with the criterion ID and a supported public evidence URL on the same line, for example `AC-1 https://github.com/OWNER/REPO/pull/42` or `AC-2 https://github.com/OWNER/REPO/actions/runs/123456` (use real public links you can access). Bitbucket pull requests and pipeline result links are also supported.
3. Re-check the panel to see the inspected verdicts. Try an open PR, merged PR, failed run, or a criterion with no evidence to observe weak, proven, contradicted, or missing results. Ask DoneProof Reviewer to judge relevance as a separate step.
4. On an issue without acceptance criteria, use **Insert suggested criteria** and explicitly confirm. Verify that the suggestions were appended to the description.

The app does not create sample issues or fabricate provider responses. Public GitHub/Bitbucket endpoints are unauthenticated and can rate-limit requests.

## Challenges

The difficult part is distinguishing “a link exists” from “the link is meaningful evidence.” DoneProof separates provider state from criterion relevance: the provider inspection can say that a PR merged, while Rovo still has to judge whether its title and content support the specific criterion. Another challenge was safely changing a Jira description without flattening its ADF structure or replacing content written since the panel loaded. The update is based on a fresh issue read and appends ADF nodes; existing criteria stop the write.

## What's next

Add provider coverage for more CI systems and repositories, improve evidence-to-criterion matching with reviewer feedback, and add clearer previews of suggested criteria before insertion. A live Jira site install and Marketplace release are the next validation steps; this draft does not claim either has happened.

## 2:30 demo video script

**0:00–0:15 — The problem**  
“A ticket marked Done is not always done. The acceptance criteria might have no proof, or a comment might link a pull request that is still open or unrelated.”

**0:15–0:35 — Meet DoneProof**  
“DoneProof lives in the Jira issue panel and as a Rovo agent. It checks each criterion against links attached to the issue and reports what the evidence actually says.”

**0:35–1:05 — Evidence review**  
“Here, criteria are numbered AC-1 and AC-2. This merged GitHub pull request supports AC-1, while the other criterion has no matching proof. DoneProof can inspect PR merge state and Actions results, plus supported Confluence pages, Jira issues, and Bitbucket pull requests. A failed CI run is contradicted evidence; an open PR is weak evidence.”

**1:05–1:30 — Rovo reviewer**  
“I ask DoneProof Reviewer whether this work item is really done. It calls the verification action first, then checks whether the returned evidence is about each criterion. The agent explains the gap and what the team needs to attach next.”

**1:30–1:55 — No criteria yet**  
“For an issue without acceptance criteria, the panel shows the expected Given/When/Then style and offers suggested criteria based on the summary and description. These are deterministic suggestions, not an LLM’s assumptions.”

**1:55–2:15 — Confirmed insertion**  
“The user reviews the insertion prompt and confirms. The resolver re-reads the Jira issue, stops if criteria now exist, and appends a heading and bullet list in ADF. Rovo follows the same confirmation rule before calling its update action.”

**2:15–2:30 — Close**  
“DoneProof connects the work claimed in a ticket to evidence a teammate can inspect. It makes missing proof visible before ‘Done’ becomes a guess.”

## Component licenses (implementation report)

| Component | License recorded in this repository |
| --- | --- |
| DoneProof app package | MIT in `doneproof-app/package.json` |
| React 18.3.1 | MIT in the lockfile |
| `@forge/api`, `@forge/bridge`, `@forge/react`, `@forge/resolver` | Package metadata points to each package's bundled `LICENSE.txt`; the lockfile does not identify an SPDX license. Review Atlassian's package license terms before redistribution. |
| Criteria drafting and tests authored for this project | No project-level license file or SPDX declaration was present in the inspected repository. |
| ESLint and `eslint-plugin-react-hooks` | Development dependencies; their lock entries do not record an SPDX license. |
