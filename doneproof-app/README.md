# DoneProof

DoneProof brings evidence review into the Jira issue. Copy a criterion's stable tag from the panel and put it before a supported evidence URL on the same line in a comment. **Proven** means a linked provider reported a positive result, such as a merged pull request. Open the citation to check whether it covers the criterion.

[Watch the 2:40 live Jira demo][demo] | [Install DoneProof for Jira Cloud (production)][install] | [Follow the judge walkthrough](TESTING.md)

## Try the production app

A Jira Cloud site admin opens the production link, selects a test site for Jira and approves the requested permissions. Open a Jira issue, select **DoneProof**, and use **Re-check** after adding evidence. The walkthrough uses two issues on the same site and includes a public CI check.

On an issue without acceptance criteria, the panel previews three to five rule-based suggestions using its summary and description. **Confirm and insert** appends them as native Jira description content. The resolver reads the issue again, checks that criteria are still absent, and rejects a stale draft. The write requires permission to edit the issue.

The manifest declares **DoneProof Reviewer** with a read action and a versioned insert action. Its prompt instructs the agent to assess the relevance of returned evidence and ask for confirmation before invoking the insert action. Trying this path requires Rovo Chat. The video shows the Jira panel and the panel's confirmed insertion. The demonstration site does not expose Rovo Chat.

## Attach evidence

Add a recognized heading such as **Acceptance criteria** to the issue description, followed by bullets, a numbered list, Given/When/Then scenarios, or a table. Copy the stable tag from the panel. Tags use `AC-` followed by eight hexadecimal digits. Reordering and whitespace-only edits preserve tags. After changing the wording, copy the current tag and reattach any evidence that still applies.

The panel displays provider results and warnings for incomplete reviews. Use stable tags for new comments. Older positional tags are accepted only when the app can verify from Jira history that the comment is newer than any description edit.

## Permissions and network access

| Permission | Purpose |
| --- | --- |
| `read:jira-work` | Read issue descriptions and summaries, issue comments (including comment author display names), linked Jira issue summaries/statuses, and issue history when verifying legacy positional tags. |
| `write:jira-work` | Append suggested acceptance criteria to an issue description after explicit confirmation and a fresh check that criteria are still absent. |
| `read:page:confluence` | Read a linked Confluence page's title and body when checking evidence, subject to the current user's access. |

The app uses `asUser()` for Jira and Confluence requests, so the user's product permissions apply. It does not use `read:jira-user` or call a user-profile endpoint. The manifest allows backend egress only to **`api.github.com`** and **`api.bitbucket.org`**, for metadata requests triggered by evidence links in issue comments. No private Jira or Confluence issue content is sent to those hosts.

## Data handling

DoneProof processes issue text, comments, issue history for legacy tags, evidence metadata, and linked Confluence content in Forge resolver memory while handling a request. It has no separate app server, database, analytics, or telemetry service. GitHub and Bitbucket requests are limited to the specific public links supplied as evidence. Jira and Confluence data remain within Atlassian requests; suggested criteria that a user confirms are stored as ordinary issue description content in that Jira site. See the [privacy policy](../doneproof-site/PRIVACY.md) for the full policy.

## Limits

- Provider checks support public GitHub PRs, commits and Actions runs, and public Bitbucket PRs. The app uses unauthenticated APIs for these checks, so private repository links cannot be inspected.
- Public provider APIs can rate-limit or deny lookups. The panel marks these lookups Weak and can report a partial review.
- Confluence pages and Jira issues are read on the installation site using the current user's access. Evidence verdicts reflect provider signals, and teams make the final acceptance decision.
- Criteria drafting uses deterministic heuristics, so suggestions need human review.
- The panel runs on Forge in Jira Cloud. The agent uses Atlassian Rovo.

## License

The app package declares MIT in `package.json`. Third-party packages carry their own licenses. Atlassian Forge and Rovo are governed by Atlassian's terms. The drafting and provider-inspection code uses rules and the listed provider APIs.

[demo]: https://youtu.be/8Bcf1XhX8BA
[install]: https://developer.atlassian.com/console/install/7a9069cb-7f52-4c88-8dba-e7059b4abedc?signature=AYABeLnTzVlIyrHjflcUlFrA0EUAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBuxoO7GuTx2kNTr9n%2BD3DPQAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDBgE6ogitg%2FpxQq2lQIBEIA7rk0OsWt73%2B6wYjve24qlEM6EnCHQ7eaDvEm2D1MFRZe9GppjolYaNNH6HAlM9j0eOrJkLJiEzi%2B6ZPEAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgE8oXUkQBxpOsN16UJHnMARAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMwqVWsP1zH8wc%2BHnEAgEQgDvEEh0%2BofOqq8xZ1t%2BtL0V%2BVdUPQo5KMXjB702VhBjyk90fqIzwoIqFPGqeIzICzeudIiQ8EdoNRQ7fjwAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAY64LobvcmSomRpHjDIwWiQAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAyfn8kXESewRVZlkqYCARCAO0H7JRhPI4%2Fx3DSXgqQJYxBOPvl9QLplKElIHIYcewwwVPNw9MP%2BoHBgbUe%2B4VuOLeBXbjq3afJ%2BELgkAgAAAAAMAAAQAAAAAAAAAAAAAAAAABgUH1tZQdQ3AZE2zo6sUln%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADI5BvVAaHBq0D1F4LzG5FgA%2FDQweESdZkwKoCS40vi5BZKGyIF6tcllDg%2B52%2BBwOXuGw1ta2VhQssXgAz9mJkwBwQE%3D&product=jira
