# Test DoneProof in Jira Cloud

[Watch the 2:40 submission demo][demo]. It shows the installed Jira panel checking real public evidence and saving reviewed criteria. The demo site has no Rovo Chat.

## Install for judging

1. Sign in as a Jira Cloud site admin and open the [DoneProof production installation link][install]. Choose your authorized test site for Jira, select **Get app**, and approve the requested permissions. [Forge sharing and installation](https://developer.atlassian.com/platform/forge/distribute-your-apps/#start-sharing-your-app)
2. In Jira, use a project where your test account can create, browse, edit, transition and comment on issues. Open an issue and select **DoneProof** under the title or in the issue's **More actions** menu. If Jira prompts for user consent, choose **Allow access** and reopen the panel.
3. The basic walkthrough uses Jira only. The optional CI check uses public GitHub Actions metadata without a GitHub account or token. Confluence checks require app access to Confluence on the same site and permission to read the linked page. Rovo testing requires Rovo Chat on the site.

## Reproduce the panel workflow

1. Create a task named **Update footer copyright year** with no description. Transition it to **Done** (or a status in the Done category) and copy its issue URL. Return to this task for the insertion check.
2. Create a second task named **Export filtered invoices**. Add **Acceptance criteria** as a heading in its description, followed by these three bulleted criteria:
   - Given an invoice list filtered by status, when a user exports CSV, then the file contains only matching invoices.
   - The linked pandas GitHub Actions Unit Tests run completed successfully.
   - Given an invoice with Vietnamese customer names, when a user exports CSV, then the names retain their accents.
3. On **Export filtered invoices**, open **DoneProof**. Copy the stable tag next to the status-filter criterion. In a comment, paste that tag, a space, and the actual Jira URL of the footer task on the same line. Save and select **Re-check**. With a complete scan and access to the linked task, the row should display **Proven**. Open the citation and verify what it covers. The task is Done and its title is about a footer change. The CSV status filter still needs a relevant test. Rows without linked evidence should show **No evidence**.
4. To exercise **Contradicted**, copy the stable tag next to the pandas run criterion. Post a new comment with that tag followed on the same line by the URL of the [failed pandas Unit Tests run][failed-run]. Select **Re-check**. If GitHub returns the completed failure, the panel should show **Contradicted** for that criterion. If GitHub restricts or rate-limits the lookup, expect **Weak** and check the linked run directly. Leave the accents criterion without a comment to retain a **No evidence** example.
5. Return to **Update footer copyright year**, open **DoneProof**, and select **Preview suggested criteria**. Review the three to five suggestions. Select **Cancel** and refresh the issue to verify the description stayed empty. Open the preview again, select **Confirm and insert**, and reload the Jira issue. Verify that **Description** now contains one **Acceptance criteria** heading and its bullets. Reopen the panel and select **Re-check**. It should show the new rows and no longer offer insertion.

## Optional Rovo review

On an authorized Jira Cloud site with Rovo Chat, open **Export filtered invoices** and select **Review with Rovo**. If the button cannot open chat, open **Ask Rovo**, select **DoneProof Reviewer**, and ask it to review your issue by its actual Jira key and explain what evidence would demonstrate that the CSV status filter works. The prompt instructs the agent to cite the retrieved evidence and assess whether it covers each criterion. Check any response against the issue and its links. The submitted video covers the Jira panel only.

## Review limits

- Use the current panel tag for each new comment. Reordering preserves tags. Edits to criterion wording require copying the current tag and reattaching any evidence that still applies.
- The panel inspects public GitHub pull requests, commits and Actions runs, public Bitbucket pull requests, and accessible same-site Jira issues and Confluence pages. It leaves private repository links, Bitbucket Pipelines and general web URLs unchecked.
- A review scans at most five pages of Jira comments and checks up to 24 distinct supported links. The panel displays up to 100 criteria and 12 links per criterion. Read any partial-review warnings before relying on the result.
- **Proven** and **Contradicted** describe provider signals. Review the linked item to determine whether the result covers the criterion. Permission errors and rate limits can leave the result **Weak**.

## Automated tests

From the repository root, with Node.js 22.16:

```sh
cd doneproof-app
node --test --experimental-test-isolation=none
cd ../doneproof
node --test --experimental-test-isolation=none
```

The app tests use mocked Forge and provider APIs and exercise the panel resolver and Rovo action handlers. The core tests cover parsing, tag matching, drafting and verdict logic.

[demo]: https://youtu.be/8Bcf1XhX8BA
[failed-run]: https://github.com/pandas-dev/pandas/actions/runs/47741760358
[install]: https://developer.atlassian.com/console/install/7a9069cb-7f52-4c88-8dba-e7059b4abedc?signature=AYABeLnTzVlIyrHjflcUlFrA0EUAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBuxoO7GuTx2kNTr9n%2BD3DPQAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDBgE6ogitg%2FpxQq2lQIBEIA7rk0OsWt73%2B6wYjve24qlEM6EnCHQ7eaDvEm2D1MFRZe9GppjolYaNNH6HAlM9j0eOrJkLJiEzi%2B6ZPEAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgE8oXUkQBxpOsN16UJHnMARAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMwqVWsP1zH8wc%2BHnEAgEQgDvEEh0%2BofOqq8xZ1t%2BtL0V%2BVdUPQo5KMXjB702VhBjyk90fqIzwoIqFPGqeIzICzeudIiQ8EdoNRQ7fjwAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAY64LobvcmSomRpHjDIwWiQAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAyfn8kXESewRVZlkqYCARCAO0H7JRhPI4%2Fx3DSXgqQJYxBOPvl9QLplKElIHIYcewwwVPNw9MP%2BoHBgbUe%2B4VuOLeBXbjq3afJ%2BELgkAgAAAAAMAAAQAAAAAAAAAAAAAAAAABgUH1tZQdQ3AZE2zo6sUln%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADI5BvVAaHBq0D1F4LzG5FgA%2FDQweESdZkwKoCS40vi5BZKGyIF6tcllDg%2B52%2BBwOXuGw1ta2VhQssXgAz9mJkwBwQE%3D&product=jira
