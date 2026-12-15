# DoneProof

Review the evidence behind a Jira issue’s acceptance criteria. Copy a stable criterion tag from the panel and put it before an evidence URL on the same line in a Jira comment. A **Proven** badge reports a positive provider signal. Open the citation to see whether it covers the criterion.

[Watch the 2:40 submission demo](https://youtu.be/8Bcf1XhX8BA) · [Install DoneProof for Jira Cloud (production)](https://developer.atlassian.com/console/install/7a9069cb-7f52-4c88-8dba-e7059b4abedc?signature=AYABeLnTzVlIyrHjflcUlFrA0EUAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBuxoO7GuTx2kNTr9n%2BD3DPQAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDBgE6ogitg%2FpxQq2lQIBEIA7rk0OsWt73%2B6wYjve24qlEM6EnCHQ7eaDvEm2D1MFRZe9GppjolYaNNH6HAlM9j0eOrJkLJiEzi%2B6ZPEAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgE8oXUkQBxpOsN16UJHnMARAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMwqVWsP1zH8wc%2BHnEAgEQgDvEEh0%2BofOqq8xZ1t%2BtL0V%2BVdUPQo5KMXjB702VhBjyk90fqIzwoIqFPGqeIzICzeudIiQ8EdoNRQ7fjwAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAY64LobvcmSomRpHjDIwWiQAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAyfn8kXESewRVZlkqYCARCAO0H7JRhPI4%2Fx3DSXgqQJYxBOPvl9QLplKElIHIYcewwwVPNw9MP%2BoHBgbUe%2B4VuOLeBXbjq3afJ%2BELgkAgAAAAAMAAAQAAAAAAAAAAAAAAAAABgUH1tZQdQ3AZE2zo6sUln%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADI5BvVAaHBq0D1F4LzG5FgA%2FDQweESdZkwKoCS40vi5BZKGyIF6tcllDg%2B52%2BBwOXuGw1ta2VhQssXgAz9mJkwBwQE%3D&product=jira) · [Run the judge walkthrough](doneproof-app/TESTING.md)

The demo shows the working Jira panel and confirmed criteria insertion. The Forge manifest declares DoneProof Reviewer. Testing the Rovo agent requires Rovo Chat, which the demo site does not expose.

See the [app README](doneproof-app/README.md) for permissions and limits. The [testing guide](doneproof-app/TESTING.md#automated-tests) lists the app and core test commands.

## Repository layout

| Path | Contents |
| --- | --- |
| [doneproof-app/](doneproof-app/) | Forge app, Jira issue panel, Rovo module and actions, and app tests. |
| [doneproof/](doneproof/) | Standalone JavaScript core and tests. |
| [doneproof-site/](doneproof-site/) | Privacy, terms, and support pages. |

Built for Atlassian Codegeist 2026. [MIT license](LICENSE).
