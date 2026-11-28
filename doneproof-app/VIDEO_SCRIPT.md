# DoneProof — Codegeist 2026 Demo Video Plan (2:40)

**Entry:** DoneProof (Atlassian Codegeist 2026 — Track: *Apps for Software Teams*; Bonus tracks: *Best Agents (Rovo)*, *Best Marketplace App*)  
**Target runtime:** `2:40` (within the `<= 2:50` limit)  
**Source grounding:** `DONEPROOF_DEVPOST.md`, `doneproof-app/README.md`, `doneproof-app/manifest.yml`

---

## Scene-by-Scene Production Script

### Scene 1 — `0:00–0:15` | The Problem
- **What is on screen:** A Jira Cloud project board showing a work item (`DEMO-1`) in the **Done** column. Overlay or quick split-view highlight of common failure modes: a ticket moved to **Done** without proof for its acceptance criteria, or a comment linking a pull request that is still open, has a failed CI run, or changes something unrelated.
- **Exact clicks:**
  1. Start on the Jira Cloud project board view with the **Done** column visible.
  2. Hover over card `DEMO-1` (`User sign-in and filtered report export`) in the **Done** column.
- **Caption (10 words):** Tickets marked Done often lack proof for their acceptance criteria.
- **Voice-over:** “A ticket marked Done is not always done. Acceptance criteria may have no proof, or a linked pull request may still be open, failing CI, or completely unrelated.”

---

### Scene 2 — `0:15–0:35` | Jira Issue with Acceptance Criteria
- **What is on screen:** Full Jira issue view for `DEMO-1` (status **Done**). The **Description** contains an **Acceptance criteria** heading with numbered items (`1.` through `5.`). Scrolling to **Activity → Comments** reveals criterion-numbered evidence comments (`AC-1`, `AC-2`, `AC-3`, `AC-5`), each pairing the criterion ID with a public evidence URL on the same line, while `AC-4` has no comment.
- **Exact clicks:**
  1. Click `DEMO-1` on the board to open the issue detail view.
  2. Scroll slightly in the **Description** section to frame the **Acceptance criteria** heading and numbered list (`1.`–`5.`).
  3. Scroll to **Comments** so `AC-1`, `AC-2`, `AC-3`, and `AC-5` evidence URLs are clearly readable.
- **Caption (10 words):** Each Jira issue holds numbered criteria and AC-linked evidence comments.
- **Voice-over:** “Here is a Jira work item with numbered acceptance criteria. Developers attach evidence in comments using criterion IDs like AC-1 and AC-2 alongside real GitHub, Bitbucket, Confluence, or Jira links.”

---

### Scene 3 — `0:35–1:15` | Issue Panel: Per-Criterion Verdicts & Evidence Links
- **What is on screen:** The **DoneProof** Forge issue panel rendered natively in `DEMO-1`. It lists each numbered criterion with its deterministic status verdict and clickable evidence link(s):
  - `AC-1`: **proven** (linked to a merged GitHub PR matching sign-in/dashboard)
  - `AC-2`: **weak** (linked to an open GitHub or Bitbucket PR)
  - `AC-3`: **contradicted** (linked to a failed GitHub Actions CI run)
  - `AC-4`: **missing** (no matching evidence comment attached)
  - `AC-5`: **proven** at provider-state level (linked to a merged GitHub PR titled `"Fix login"`, even though the criterion is `"Export respects filters"`)
- **Exact clicks:**
  1. In the Jira issue toolbar/apps area of `DEMO-1`, click **DoneProof** to open the **DoneProof** issue panel.
  2. Pause on the panel summary so all four verdict types (**proven**, **weak**, **contradicted**, **missing**) are visible.
  3. Click the `AC-3` failed GitHub Actions link (or open it in a new browser tab) for 2 seconds to show the real failing run, then switch back to the Jira tab.
  4. Point cursor at `AC-5` showing **proven** next to the merged `"Fix login"` PR link to set up the Rovo relevance check.
- **Caption (9 words):** DoneProof panel marks criteria proven, weak, contradicted, or missing.
- **Voice-over:** “The DoneProof issue panel inspects each link's live state: AC-1 is proven by a merged PR, AC-2 is weak with an open PR, AC-3 is contradicted by a failed CI run, and AC-4 is missing. Notice AC-5 also shows proven because its linked PR merged—even though that PR only fixed login.”

---

### Scene 4 — `1:15–1:45` | Rovo Agent `DoneProof Reviewer`: `verify-criteria`
- **What is on screen:** Jira's Rovo Chat side panel open next to `DEMO-1` with the **DoneProof Reviewer** agent selected. Its three conversation starters appear (*“Is this work item really done?”*, *“Which acceptance criteria still lack evidence?”*, *“Draft testable acceptance criteria for this work item”*). After triggering a review, **DoneProof Reviewer** invokes the `verify-criteria` action (*Verify acceptance criteria*, `GET`), reads the returned evidence titles/content, outputs a short table (`criterion`, `verdict`, `one-line reason`), downgrades `AC-5` because a merged `"Fix login"` PR does not prove `"Export respects filters"`, and lists exactly who should attach what to close each gap.
- **Exact clicks:**
  1. Click the Rovo chat button in Jira and select **DoneProof Reviewer**.
  2. Click the conversation starter **Is this work item really done?**
  3. Wait for the `verify-criteria` action call to complete and scroll down the agent response to show the verdict table, the `AC-5` relevance downgrade, and the gap-closure checklist.
- **Caption (10 words):** DoneProof Reviewer runs verify-criteria and flags irrelevant merged pull requests.
- **Voice-over:** “So I ask DoneProof Reviewer whether this work item is really done. It always calls verify-criteria first, then evaluates relevance: it catches that the merged ‘Fix login’ PR does not prove export filtering, downgrades AC-5, and lists the exact evidence needed to close every gap.”

---

### Scene 5 — `1:45–2:10` | Rovo Agent & Panel: Confirmation-Gated `insert-criteria`
- **What is on screen:** Navigate to `DEMO-2` (`Export filtered analytics report to CSV`), an issue whose description has no acceptance criteria. First, briefly show the **DoneProof** panel on `DEMO-2` displaying the expected Given/When/Then format and the **Insert suggested criteria** option (noting 3–5 deterministic suggestions drafted from the summary and description, with no LLM or paid API). Then use **DoneProof Reviewer** in Rovo Chat: it proposes 3–5 testable criteria and asks for explicit confirmation before calling `insert-criteria` (*Insert suggested acceptance criteria*, `UPDATE`). After the user confirms, `insert-criteria` appends an **Acceptance criteria** heading and bullet list in native Atlassian Document Format (ADF). Refreshing `DEMO-2` shows the new ADF criteria in the description; re-checking confirms the resolver refuses to overwrite existing criteria.
- **Exact clicks:**
  1. Click **Projects** / issue search (or open a pre-opened tab) to navigate to `DEMO-2`.
  2. Open the **DoneProof** panel on `DEMO-2` to show the empty-criteria state and the **Insert suggested criteria** control.
  3. In Rovo Chat with **DoneProof Reviewer**, click the conversation starter **Draft testable acceptance criteria for this work item**.
  4. Review the proposed 3–5 criteria and the agent's confirmation request; type `Yes, please insert these acceptance criteria.` and press **Enter**.
  5. Wait for `insert-criteria` to complete, then click the browser **Reload** button (or Jira issue refresh) to show the appended **Acceptance criteria** heading and bullet list in `DEMO-2`'s description.
- **Caption (9 words):** Insert-criteria requires explicit confirmation and never overwrites existing criteria.
- **Voice-over:** “When an issue has no acceptance criteria, DoneProof drafts three to five deterministic suggestions from the issue text. Both the panel and DoneProof Reviewer require explicit confirmation before running insert-criteria, and the resolver re-reads the description first so existing criteria are never overwritten.”

---

### Scene 6 — `2:10–2:28` | Safety, Scopes, and Architecture
- **What is on screen:** `doneproof-app/manifest.yml` (clean editor view highlighting lines 70–79) alongside a concise visual callout of `doneproof-app/README.md` guarantees:
  - Only three Forge scopes: `read:jira-work`, `write:jira-work`, `read:page:confluence` (requests run `asUser()`; no `read:jira-user`).
  - Backend egress restricted strictly to `api.github.com` and `api.bitbucket.org` for public link metadata—no private Jira or Confluence content is sent externally.
  - Processing happens in Forge resolver memory with no separate app server, database, analytics, telemetry, or paid API/LLM for drafting or provider checks.
- **Exact clicks:**
  1. Switch to the editor window showing `doneproof-app/manifest.yml` scrolled to the `permissions:` block (`scopes:` and `external.fetch.backend:`).
  2. Briefly highlight `read:jira-work`, `read:page:confluence`, `write:jira-work`, and the two allowed egress hosts (`api.github.com`, `api.bitbucket.org`).
- **Caption (11 words):** Three Jira and Confluence scopes; egress limited to GitHub and Bitbucket.
- **Voice-over:** “DoneProof runs entirely on Atlassian Forge using `asUser()` permissions with three scopes: Jira work read/write and Confluence page read. Outbound requests go only to GitHub and Bitbucket public APIs—with no external database, telemetry, or paid model APIs.”

---

### Scene 7 — `2:28–2:40` | Close
- **What is on screen:** Return to Jira issue `DEMO-1` showing the **DoneProof** panel and **DoneProof Reviewer** side by side, making every evidence gap visible before work ships. End card with app title **DoneProof** and tagline.
- **Exact clicks:**
  1. Switch back to the Jira browser tab on `DEMO-1` with both the **DoneProof** panel and **DoneProof Reviewer** visible.
  2. Fade or cut cleanly to the closing title card at `2:36` and hold until `2:40`.
- **Caption (9 words):** DoneProof makes missing acceptance proof visible before work ships.
- **Voice-over:** “DoneProof connects what a ticket claims to evidence every teammate can inspect—making missing proof visible before Done becomes a guess.”

---

## Operator Pre-Recording Setup & Jira Test Data

> **Important constraints from `README.md` and `DONEPROOF_DEVPOST.md`:**
> - DoneProof does **not** create sample issues or fabricate provider responses.
> - GitHub and Bitbucket checks support **public repositories/runs only** (`api.github.com` and `api.bitbucket.org`, unauthenticated—subject to provider rate limits).
> - Jira issues and Confluence pages are checked using `asUser()`, so your recording account must have view access to every linked Jira issue and Confluence page.
> - Deploy and install on a **Jira Cloud test site with Rovo enabled** (`npm install`, `forge login`, `forge deploy --non-interactive --environment development`, `forge install --non-interactive --site https://YOUR-SITE.atlassian.net --product Jira --environment development`), approving `read:jira-work`, `write:jira-work`, and `read:page:confluence`.
> - *Recording check:* `doneproof-app/src/frontend/index.jsx` was not present in the task input set, so verify the exact inner-panel confirmation button label and refresh icon in the live **DoneProof** panel during dry-run rehearsal before capturing Scene 5.

### 1. Primary Issue: `DEMO-1` (All four verdicts + Rovo relevance downgrade)

| Field | Seed Value |
| --- | --- |
| **Issue Key** | `DEMO-1` |
| **Issue Type** | Story (or Task) |
| **Status** | `Done` |
| **Summary** | `User sign-in and filtered report export` |
| **Description** | Heading: **Acceptance criteria**<br>Numbered bullets:<br>`1. Given a user, when they sign in, then the dashboard loads`<br>`2. Given a report, when it is exported, then the selected date range is preserved`<br>`3. Given an automated build, when tests run on main, then the CI pipeline passes`<br>`4. Given an admin audit, when an export finishes, then an audit event is recorded`<br>`5. Given a filtered table, when exported to CSV, then export respects filters` |

**Comments to add on `DEMO-1`** (each on a single line with criterion ID + real accessible URL):

| Criterion | Comment Text (replace placeholders with real accessible URLs) | Expected Panel Verdict | Expected Rovo `DoneProof Reviewer` Behavior |
| --- | --- | --- | --- |
| `AC-1` | `AC-1 https://github.com/<OWNER>/<REPO>/pull/<MERGED_SIGNIN_PR_ID>` | `proven` | Confirms **proven** (PR is merged and title/details match sign-in/dashboard). |
| `AC-2` | `AC-2 https://github.com/<OWNER>/<REPO>/pull/<OPEN_EXPORT_PR_ID>` *(or public Bitbucket open PR URL `https://bitbucket.org/<WORKSPACE>/<REPO>/pull-requests/<OPEN_PR_ID>`)* | `weak` | Keeps **weak**; notes PR is still open and asks author to merge and pass CI. |
| `AC-3` | `AC-3 https://github.com/<OWNER>/<REPO>/actions/runs/<FAILED_RUN_ID>` *(or public Bitbucket failed pipeline link)* | `contradicted` | Keeps **contradicted**; flags failed CI run and states a passing run must be attached. |
| `AC-4` | *(Do not post any comment referencing `AC-4`)* | `missing` | Keeps **missing**; explains no evidence link was supplied for audit event logging. |
| `AC-5` | `AC-5 https://github.com/<OWNER>/<REPO>/pull/<MERGED_UNRELATED_FIX_LOGIN_PR_ID>` *(must be a real public **merged** PR whose title is `"Fix login"` or similarly unrelated to CSV/filters)* | `proven` *(provider state only)* | **Downgrades** verdict and explains why: merged PR `"Fix login"` does not prove `"export respects filters"`. |

*(Optional multi-provider additions if you want Confluence/Jira evidence visible in `DEMO-1`)*:
- Append a real accessible Confluence test plan URL on `AC-1` (e.g., `AC-1 https://<YOUR-SITE>.atlassian.net/wiki/spaces/<SPACE>/pages/<PAGE_ID>/Sign-in+Test+Plan`) or link `DEMO-3` (see below) to demonstrate `read:page:confluence` and linked Jira issue checks.

### 2. Secondary Issue: `DEMO-2` (Empty criteria for confirmation-gated insertion)

| Field | Seed Value |
| --- | --- |
| **Issue Key** | `DEMO-2` |
| **Issue Type** | Story (or Task) |
| **Status** | `In Progress` (or `To Do`) |
| **Summary** | `Export filtered analytics report to CSV` |
| **Description** | `Users need to filter analytics data by date range and export the matching rows as a CSV file without timing out.` *(Ensure there is **no** "Acceptance criteria" heading or numbered criteria before recording Scene 5.)* |
| **Comments** | None |

> **Rehearsal tip for Scene 5:** If you test `insert-criteria` on `DEMO-2` during dry run, delete the appended **Acceptance criteria** section from `DEMO-2`'s description before final recording so the issue starts without criteria again.

### 3. Optional Supporting Issue: `DEMO-3` (Only if demonstrating a linked Jira issue as evidence)

| Field | Seed Value |
| --- | --- |
| **Issue Key** | `DEMO-3` |
| **Issue Type** | Task |
| **Status** | `Done` |
| **Summary** | `Verify dashboard redirect after sign-in` |
| **Description** | `Validated redirect behavior in test environment.` |
| **Usage** | Reference `AC-1 https://<YOUR-SITE>.atlassian.net/browse/DEMO-3` in `DEMO-1` comments if you want to show a Done Jira issue alongside GitHub/Bitbucket/Confluence evidence. |
