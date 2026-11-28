# DoneProof — proof of done for Jira

**Demo video (84 s):** https://youtu.be/H9bPwbqeM6E

"Done" should mean every acceptance criterion is actually met. DoneProof checks each criterion of a Jira work item against real evidence and says what is still missing:

- **Jira issue panel** (Forge UI Kit): parses the acceptance criteria, matches criterion-numbered evidence links in comments, and inspects them: GitHub pull requests and Actions runs, Bitbucket pull requests, Confluence pages, Jira issues. Each criterion gets a verdict: *proven*, *weak*, *contradicted* or *missing*, with the reason and the next step.
- **Rovo agent "DoneProof Reviewer"** with two actions: `verify-criteria` (the evidence check) and `insert-criteria` (drafts 3–5 testable criteria when an issue has none; confirmation required, never overwrites existing criteria). The agent reads the returned evidence details, so a merged but unrelated PR is not counted as proof.

## Layout

| Path | What |
|---|---|
| `doneproof/` | Pure JavaScript core: criteria parsing, ADF to text, evidence classification and inspection, criteria drafting. `node --test` (30 tests). |
| `doneproof-app/` | Forge app: `manifest.yml`, resolvers, UI Kit frontend, Rovo agent prompt and actions. See its README for install steps. |
| `doneproof-site/` | Privacy, terms and support pages. |
| `DONEPROOF_DEVPOST.md` | Project write-up. |

## Run the tests

```sh
cd doneproof && node --test
```

## Deploy your own copy

```sh
npm install -g @forge/cli   # Forge CLI needs Node 22+
cd doneproof-app && npm install
forge register              # creates your own app id
forge deploy -e development
forge install -e development --site <your-site>.atlassian.net --product jira
```

Scopes: `read:jira-work`, `write:jira-work` (only for confirmed criteria insertion), `read:page:confluence`. External egress: `api.github.com`, `api.bitbucket.org` (public, unauthenticated reads).

Built for Atlassian Codegeist 2026. License: MIT.
