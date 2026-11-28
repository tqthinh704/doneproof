# Privacy Policy for DoneProof

Last updated: November 2026

This Privacy Policy explains how DoneProof ("the app"), developed and provided by the DoneProof developer ("we", "us", or "our"), accesses, processes, and handles information when installed in your Atlassian Jira Cloud instance.

## 1. Overview and Architecture

DoneProof is built as a native Atlassian Forge application for Jira Cloud. It runs entirely within Atlassian's secure cloud infrastructure (the Atlassian Forge runtime environment). DoneProof does not operate separate external servers, databases, or analytics tracking services to store your organization's data.

## 2. Information We Access

To evaluate acceptance criteria against attached evidence links, DoneProof requests specific Atlassian OAuth scopes and reads only the information required for its core functionality:

* **Jira Issue Data (`read:jira-work`, `write:jira-work`):**
  * Issue summary, description, and issue keys to identify acceptance criteria (e.g., Given/When/Then or bulleted criteria).
  * Issue comments to identify evidence links associated with criteria (such as links to pull requests, CI runs, Confluence pages, or related Jira issues).
  * With explicit user confirmation, DoneProof uses `write:jira-work` strictly to append suggested acceptance criteria to the issue description when no criteria exist.
* **Jira User Context (`read:jira-user`):**
  * Basic user identity within your Atlassian site to ensure actions (such as reading issues and writing criteria updates) execute under appropriate user permissions via Atlassian standard `asUser()` invocations.
* **Confluence Data (`read:page:confluence`):**
  * When a criterion references a Confluence page link as proof, DoneProof inspects the linked Confluence page title and status within your authorized Atlassian tenant to verify whether the documentation exists.
* **External Provider Metadata (Egress to `api.github.com` and `api.bitbucket.org`):**
  * When users explicitly include GitHub or Bitbucket links in issue comments as evidence for acceptance criteria, DoneProof queries public APIs (`api.github.com` and `api.bitbucket.org`) solely to inspect metadata related to those specific links (e.g., pull request status, merge state, or workflow/Actions CI run results).

## 3. How Data is Processed and Stored

* **In-Memory Forge Execution:** All data extraction, criteria parsing, and evidence evaluation occur in volatile memory during the execution of Forge resolvers and Rovo agent actions.
* **No External Storage:** We do not maintain external databases or servers. No issue content, comments, user information, or evidence metadata is transferred to or stored on servers outside of Atlassian's Forge infrastructure.
* **No Tracking or Telemetry:** DoneProof does not collect tracking cookies, usage analytics, personal identifiers, or behavioral telemetry.

## 4. Third-Party Sharing and Disclosure

* **No Data Selling or Commercial Sharing:** We do not sell, rent, license, or share your data with advertisers, data brokers, or any third parties.
* **External API Calls:** Network requests outside Atlassian are strictly limited to the external endpoints declared in the app manifest (`api.github.com` and `api.bitbucket.org`). These requests are only triggered when inspecting GitHub or Bitbucket links explicitly attached by users. No private Jira or Confluence content is transmitted in these inspection calls.

## 5. Security and Data Retention

Because DoneProof does not store customer data outside the Atlassian Forge environment:
* Data retention and storage policies are governed directly by your Atlassian Cloud administration and Atlassian's platform security standards.
* Uninstalling DoneProof instantly terminates the app's access to your Jira workspace. Any criteria previously appended to Jira issue descriptions remain as standard issue content within your Jira site under your control.

## 6. Children's Privacy

DoneProof is a software engineering productivity tool intended for business and organizational use. It is not directed to children under 13, and we do not knowingly process personal data from children.

## 7. Contact Us

If you have questions, feedback, or concerns regarding this Privacy Policy or DoneProof's data handling practices, please contact the DoneProof developer by opening an issue on the public project repository at REPO_URL.
