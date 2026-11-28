# DoneProof

DoneProof is a Jira Cloud issue panel and Rovo agent for checking whether acceptance criteria have supporting evidence. The panel reports each numbered criterion as **proven**, **weak**, **contradicted**, or **missing**, based on facts it can inspect. **DoneProof Reviewer** then uses the returned evidence details to judge whether that evidence is relevant to the criterion. A provider status is a signal for a reviewer, not an automatic acceptance decision.

When an issue has no criteria, DoneProof can draft three to five deterministic suggestions from its summary and description. The panel requires an explicit confirmation click before appending them. The Rovo agent is instructed to request confirmation before invoking its insert action; the resolver also rereads the description and refuses to insert if criteria now exist.

## Install for testing

You need Node.js, npm, the Atlassian Forge CLI, a Forge developer account, and a Jira Cloud test site where your account can install apps. From this directory:

```sh
npm install
forge login
forge deploy --non-interactive --environment development
forge install --non-interactive --site https://YOUR-SITE.atlassian.net --product Jira --environment development
```

Replace `YOUR-SITE` with your Jira site's actual tenant name. Approve the requested scopes during installation. To pick up a later scope or permission change, deploy again and reinstall/upgrade the app. In Jira, open an issue and select the DoneProof issue panel; the Rovo agent is available in sites with Rovo enabled. Do not use these commands against a production site unless you intend to install there.

## Permissions and network access

| Permission | Purpose |
| --- | --- |
| `read:jira-work` | Read issue descriptions and summaries, issue comments (including comment author display names returned in those records), and linked Jira issue summaries/statuses. |
| `write:jira-work` | Append suggested acceptance criteria to an issue description after explicit confirmation and a fresh check that criteria are still absent. |
| `read:page:confluence` | Read a linked Confluence page's title and body when checking evidence, subject to the current user's access. |

The app uses `asUser()` for Jira and Confluence requests, so the user's product permissions apply. It does not use `read:jira-user` or call a user-profile endpoint. The manifest allows backend egress only to **`api.github.com`** and **`api.bitbucket.org`**, for metadata requests triggered by evidence links in issue comments. No private Jira or Confluence issue content is sent to those hosts.

## Data handling

DoneProof processes issue text, comments, evidence metadata, and linked Confluence content in Forge resolver memory while handling a request. It has no separate app server, database, analytics, or telemetry service. GitHub and Bitbucket requests are limited to the specific public links supplied as evidence. Jira and Confluence data remain within Atlassian requests; suggested criteria that a user confirms are stored as ordinary issue description content in that Jira site. See the [privacy policy](../doneproof-site/PRIVACY.md) for the full policy.

## Limits

- Repository and CI inspection supports **public GitHub and Bitbucket** links only. Private repositories need authentication that this app does not provide.
- Public unauthenticated provider APIs enforce rate limits and can return incomplete or unavailable results. A failed lookup is not proof that work is absent.
- Confluence pages and Jira issues are read only when available to the current user. Evidence verdicts reflect inspected signals; teams make the final acceptance decision.
- Criteria drafting uses deterministic heuristics, so suggestions need human review.
- This is a Forge-hosted Jira Cloud app and Rovo agent; it is not an offline local model or a standalone local application.

## License

The package metadata declares MIT (`package.json`), but this repository does not contain a project-wide license file. Check the repository owner's licensing terms before redistribution. Third-party package licenses remain with their respective authors; Atlassian Forge and Rovo are hosted services governed by Atlassian's terms. No paid model/API is used by DoneProof's criteria drafting or evidence inspection.
