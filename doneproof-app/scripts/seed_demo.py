#!/usr/bin/env python3
"""Seed Jira Cloud demo issues and evidence comments for DoneProof.

Usage:
  # Print Jira Cloud REST v3 payloads without making network requests:
  python doneproof-app/scripts/seed_demo.py --dry-run

  # Seed real issues into project DEMO (uses JIRA_SITE, FORGE_EMAIL, FORGE_API_TOKEN):
  python doneproof-app/scripts/seed_demo.py --project DEMO \
    --ac1-url https://github.com/OWNER/REPO/pull/12 \
    --ac2-url https://github.com/OWNER/REPO/pull/15 \
    --ac3-url https://github.com/OWNER/REPO/actions/runs/123456789 \
    --ac5-url https://github.com/OWNER/REPO/pull/9

  # Optionally also create the supporting Done Jira issue (DEMO-3) and link it on AC-1:
  python doneproof-app/scripts/seed_demo.py --project DEMO --with-demo3 ...

Environment variables:
  JIRA_SITE        Jira Cloud hostname, e.g. doneproof-dev.atlassian.net (required unless --dry-run)
  FORGE_EMAIL      Atlassian account email for Basic auth (required unless --dry-run)
  FORGE_API_TOKEN  Atlassian API token for Basic auth (required unless --dry-run)
  DONEPROOF_AC1_URL, DONEPROOF_AC2_URL, DONEPROOF_AC3_URL, DONEPROOF_AC5_URL,
  DONEPROOF_AC1_CONFLUENCE_URL  Optional URL defaults when CLI flags are omitted.
"""

from __future__ import annotations

import argparse
import base64
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass
from typing import Any

DEFAULT_DRY_RUN_SITE = "doneproof-dev.atlassian.net"
DEFAULT_EVIDENCE_URLS = {
    "ac1": "https://github.com/example-org/doneproof-demo/pull/101",
    "ac2": "https://github.com/example-org/doneproof-demo/pull/102",
    "ac3": "https://github.com/example-org/doneproof-demo/actions/runs/1000000001",
    "ac5": "https://github.com/example-org/doneproof-demo/pull/103",
}


@dataclass(frozen=True)
class IssueSpec:
    """Declarative specification for one seeded Jira issue."""

    label: str
    summary: str
    preferred_issue_types: tuple[str, ...]
    target_status: str | None
    description: dict[str, Any]
    evidence_lines: tuple[tuple[int, str], ...] = ()


def adf_doc(*blocks: dict[str, Any]) -> dict[str, Any]:
    """Wrap block nodes into a Jira Cloud REST v3 ADF document."""
    return {"type": "doc", "version": 1, "content": list(blocks)}


def adf_heading(text: str, level: int = 2) -> dict[str, Any]:
    """Create an ADF heading node."""
    return {
        "type": "heading",
        "attrs": {"level": level},
        "content": [{"type": "text", "text": text}],
    }


def adf_paragraph(text: str) -> dict[str, Any]:
    """Create a plain-text ADF paragraph node."""
    return {
        "type": "paragraph",
        "content": [{"type": "text", "text": text}],
    }


def adf_ordered_list(items: list[str], order: int = 1) -> dict[str, Any]:
    """Create an ADF orderedList whose items render as 1., 2., ..."""
    return {
        "type": "orderedList",
        "attrs": {"order": order},
        "content": [
            {"type": "listItem", "content": [adf_paragraph(item)]}
            for item in items
        ],
    }


def adf_evidence_comment(criterion_id: int, url: str) -> dict[str, Any]:
    """Build an ADF comment payload pairing AC-<n> and an evidence URL on one line.

    Matches doneproof/src/core.js: matchEvidence requires AC-n and an http(s)://
    URL on the same line, and putting the URL in both text and a link mark makes
    it work for both plain-text ADF extractors and clickable Jira links.
    """
    return {
        "body": adf_doc(
            {
                "type": "paragraph",
                "content": [
                    {"type": "text", "text": f"AC-{criterion_id} "},
                    {
                        "type": "text",
                        "text": url,
                        "marks": [{"type": "link", "attrs": {"href": url}}],
                    },
                ],
            }
        )
    }


def normalize_site(raw_site: str) -> str:
    """Strip scheme and trailing slashes from JIRA_SITE."""
    site = raw_site.strip()
    if site.startswith("https://"):
        site = site[len("https://"):]
    elif site.startswith("http://"):
        site = site[len("http://"):]
    return site.rstrip("/")


def validate_http_url(url: str, flag_name: str) -> str:
    """Ensure an evidence URL is a valid http(s) URL without whitespace."""
    cleaned = url.strip()
    parsed = urllib.parse.urlparse(cleaned)
    if parsed.scheme not in ("http", "https") or not parsed.netloc or any(c.isspace() for c in cleaned):
        raise ValueError(f"{flag_name} must be a valid http(s) URL without whitespace.")
    return cleaned


def jql_quote(value: str) -> str:
    """Escape a string literal for double-quoted JQL."""
    return value.replace("\\", "\\\\").replace('"', '\\"')


def build_issue_specs(
    ac1_url: str,
    ac2_url: str,
    ac3_url: str,
    ac5_url: str,
    ac1_confluence_url: str | None = None,
    with_demo3: bool = False,
) -> list[IssueSpec]:
    """Construct issue specs aligned with VIDEO_SCRIPT.md, core.js, and inspect.js."""
    demo1_criteria = [
        "Given a user, when they sign in, then the dashboard loads",
        "Given a report, when it is exported, then the selected date range is preserved",
        "Given an automated build, when tests run on main, then the CI pipeline passes",
        "Given an admin audit, when an export finishes, then an audit event is recorded",
        "Given a filtered table, when exported to CSV, then export respects filters",
    ]
    demo1_evidence: list[tuple[int, str]] = [
        (1, ac1_url),
        (2, ac2_url),
        (3, ac3_url),
        # AC-4 is intentionally omitted so DoneProof reports verdict "missing".
        (5, ac5_url),
    ]
    if ac1_confluence_url:
        demo1_evidence.append((1, ac1_confluence_url))

    specs = [
        IssueSpec(
            label="DEMO-1",
            summary="User sign-in and filtered report export",
            preferred_issue_types=("Story", "Task"),
            target_status="Done",
            description=adf_doc(
                adf_heading("Acceptance criteria", level=2),
                adf_ordered_list(demo1_criteria, order=1),
            ),
            evidence_lines=tuple(demo1_evidence),
        ),
        IssueSpec(
            label="DEMO-2",
            summary="Export filtered analytics report to CSV",
            preferred_issue_types=("Story", "Task"),
            target_status=None,
            description=adf_doc(
                adf_paragraph(
                    "Users need to filter analytics data by date range and export "
                    "the matching rows as a CSV file without timing out."
                )
            ),
        ),
    ]

    if with_demo3:
        specs.append(
            IssueSpec(
                label="DEMO-3",
                summary="Verify dashboard redirect after sign-in",
                preferred_issue_types=("Task", "Story"),
                target_status="Done",
                description=adf_doc(
                    adf_paragraph("Validated redirect behavior in test environment.")
                ),
            )
        )

    return specs


def build_search_payload(project_key: str, summary: str) -> dict[str, Any]:
    """Build JQL search request body to check whether an issue already exists."""
    jql = f'project = "{jql_quote(project_key)}" AND summary ~ "{jql_quote(summary)}"'
    return {
        "jql": jql,
        "maxResults": 20,
        "fields": ["summary", "status"],
    }


def build_create_payload(
    project_key: str,
    spec: IssueSpec,
    issue_type_name: str,
) -> dict[str, Any]:
    """Build Jira Cloud REST v3 POST /rest/api/3/issue payload."""
    return {
        "fields": {
            "project": {"key": project_key},
            "summary": spec.summary,
            "issuetype": {"name": issue_type_name},
            "description": spec.description,
        }
    }


class JiraClient:
    """Minimal Python stdlib Jira Cloud REST v3 client (never logs credentials)."""

    def __init__(self, site: str, email: str, token: str, timeout: int = 30) -> None:
        self.base_url = f"https://{normalize_site(site)}"
        raw_auth = f"{email}:{token}".encode("utf-8")
        encoded_auth = base64.b64encode(raw_auth).decode("ascii")
        self._headers = {
            "Authorization": f"Basic {encoded_auth}",
            "Accept": "application/json",
            "Content-Type": "application/json",
        }
        self.timeout = timeout

    def request(
        self,
        method: str,
        path: str,
        body: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        data = json.dumps(body).encode("utf-8") if body is not None else None
        req = urllib.request.Request(
            f"{self.base_url}{path}",
            data=data,
            method=method,
            headers=self._headers,
        )
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as resp:
                raw = resp.read()
                return json.loads(raw.decode("utf-8")) if raw else {}
        except urllib.error.HTTPError as exc:
            err_body = exc.read().decode("utf-8", errors="replace").strip()
            detail = err_body[:400] if err_body else exc.reason
            raise JiraHttpError(exc.code, method, path, detail) from None
        except urllib.error.URLError as exc:
            raise RuntimeError(f"Network error calling {method} {path}: {exc.reason}") from None

    def resolve_issue_type(self, project_key: str, preferred: tuple[str, ...]) -> str:
        """Pick the best available non-subtask issue type name for the project."""
        available: list[str] = []
        try:
            meta = self.request(
                "GET",
                f"/rest/api/3/issue/createmeta/{urllib.parse.quote(project_key)}/issuetypes",
            )
            items = meta.get("issueTypes") or meta.get("values") or []
            available = [
                it["name"]
                for it in items
                if isinstance(it, dict) and it.get("name") and not it.get("subtask", False)
            ]
        except JiraHttpError:
            try:
                proj = self.request("GET", f"/rest/api/3/project/{urllib.parse.quote(project_key)}")
                items = proj.get("issueTypes") or []
                available = [
                    it["name"]
                    for it in items
                    if isinstance(it, dict) and it.get("name") and not it.get("subtask", False)
                ]
            except JiraHttpError:
                return preferred[0]

        if not available:
            return preferred[0]
        by_lower = {name.lower(): name for name in available}
        for candidate in preferred:
            if candidate.lower() in by_lower:
                return by_lower[candidate.lower()]
        return available[0]

    def find_issue_by_summary(self, project_key: str, summary: str) -> str | None:
        """Return existing issue key matching project and exact summary, or None."""
        payload = build_search_payload(project_key, summary)
        try:
            resp = self.request("POST", "/rest/api/3/search/jql", payload)
        except JiraHttpError as exc:
            if exc.status in (404, 405, 410):
                resp = self.request("POST", "/rest/api/3/search", payload)
            else:
                raise
        for issue in resp.get("issues", []):
            fields = issue.get("fields") or {}
            if fields.get("summary") == summary:
                return issue.get("key")
        return None

    def create_issue(self, payload: dict[str, Any]) -> str:
        resp = self.request("POST", "/rest/api/3/issue", payload)
        key = resp.get("key")
        if not key:
            raise RuntimeError("Jira create issue response did not include an issue key.")
        return key

    def add_comment(self, issue_key: str, payload: dict[str, Any]) -> None:
        self.request(
            "POST",
            f"/rest/api/3/issue/{urllib.parse.quote(issue_key)}/comment",
            payload,
        )

    def transition_to_status(self, issue_key: str, target_status: str) -> bool:
        """Transition issue to target_status (or matching statusCategory). Returns True if transitioned."""
        data = self.request(
            "GET",
            f"/rest/api/3/issue/{urllib.parse.quote(issue_key)}/transitions",
        )
        transitions = data.get("transitions") or []
        target_lower = target_status.lower()
        chosen_id: str | None = None

        for tr in transitions:
            to_obj = tr.get("to") or {}
            if str(to_obj.get("name", "")).lower() == target_lower:
                chosen_id = str(tr["id"])
                break
        if chosen_id is None and target_lower == "done":
            for tr in transitions:
                to_obj = tr.get("to") or {}
                cat = (to_obj.get("statusCategory") or {}).get("key", "")
                if str(cat).lower() == "done":
                    chosen_id = str(tr["id"])
                    break
        if chosen_id is None:
            for tr in transitions:
                if str(tr.get("name", "")).lower() == target_lower:
                    chosen_id = str(tr["id"])
                    break

        if chosen_id is None:
            return False

        self.request(
            "POST",
            f"/rest/api/3/issue/{urllib.parse.quote(issue_key)}/transitions",
            {"transition": {"id": chosen_id}},
        )
        return True


class JiraHttpError(RuntimeError):
    """HTTP error raised by JiraClient without exposing auth headers."""

    def __init__(self, status: int, method: str, path: str, detail: str) -> None:
        super().__init__(f"Jira API {method} {path} failed with HTTP {status}: {detail}")
        self.status = status
        self.method = method
        self.path = path


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Seed DoneProof demo issues and evidence comments via Jira Cloud REST v3."
    )
    parser.add_argument(
        "--project",
        default="DEMO",
        help="Jira project key to seed (default: DEMO).",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Print Jira Cloud REST v3 JSON payloads without making network calls.",
    )
    parser.add_argument(
        "--ac1-url",
        default=os.environ.get("DONEPROOF_AC1_URL") or DEFAULT_EVIDENCE_URLS["ac1"],
        help="Public merged GitHub PR URL for AC-1 (proven).",
    )
    parser.add_argument(
        "--ac2-url",
        default=os.environ.get("DONEPROOF_AC2_URL") or DEFAULT_EVIDENCE_URLS["ac2"],
        help="Public open GitHub/Bitbucket PR URL for AC-2 (weak).",
    )
    parser.add_argument(
        "--ac3-url",
        default=os.environ.get("DONEPROOF_AC3_URL") or DEFAULT_EVIDENCE_URLS["ac3"],
        help="Public failed GitHub Actions run URL for AC-3 (contradicted).",
    )
    parser.add_argument(
        "--ac5-url",
        default=os.environ.get("DONEPROOF_AC5_URL") or DEFAULT_EVIDENCE_URLS["ac5"],
        help="Public merged unrelated GitHub PR URL (e.g. 'Fix login') for AC-5.",
    )
    parser.add_argument(
        "--ac1-confluence-url",
        default=os.environ.get("DONEPROOF_AC1_CONFLUENCE_URL") or None,
        help="Optional accessible Confluence page URL to also attach to AC-1.",
    )
    parser.add_argument(
        "--with-demo3",
        action="store_true",
        help="Also create supporting Done issue (DEMO-3) and link it as AC-1 evidence on DEMO-1.",
    )
    return parser.parse_args(argv)


def build_dry_run_output(
    site: str,
    project_key: str,
    specs: list[IssueSpec],
    with_demo3: bool,
) -> dict[str, Any]:
    """Assemble JSON payloads that would be sent in a live run."""
    plan: list[dict[str, Any]] = []
    for spec in specs:
        comments = [
            {
                "endpoint": "/rest/api/3/issue/{issueKey}/comment",
                "method": "POST",
                "criterion": f"AC-{cid}",
                "payload": adf_evidence_comment(cid, url),
            }
            for cid, url in spec.evidence_lines
        ]
        if with_demo3 and spec.label == "DEMO-1":
            comments.append(
                {
                    "endpoint": "/rest/api/3/issue/{issueKey}/comment",
                    "method": "POST",
                    "criterion": "AC-1",
                    "note": "Links supporting Done Jira issue created in this run.",
                    "payload": adf_evidence_comment(1, f"https://{site}/browse/{{DEMO-3_KEY}}"),
                }
            )
        plan.append(
            {
                "label": spec.label,
                "search": {
                    "endpoint": "/rest/api/3/search/jql",
                    "method": "POST",
                    "payload": build_search_payload(project_key, spec.summary),
                },
                "create": {
                    "endpoint": "/rest/api/3/issue",
                    "method": "POST",
                    "payload": build_create_payload(
                        project_key, spec, spec.preferred_issue_types[0]
                    ),
                },
                "target_status": spec.target_status,
                "comments": comments,
            }
        )
    return {
        "dry_run": True,
        "site": site,
        "project": project_key,
        "issues": plan,
    }


def warn_if_default_urls(args: argparse.Namespace) -> None:
    """Warn on stderr if default example GitHub URLs are in use."""
    defaults_used = [
        name
        for name, val in (
            ("--ac1-url", args.ac1_url),
            ("--ac2-url", args.ac2_url),
            ("--ac3-url", args.ac3_url),
            ("--ac5-url", args.ac5_url),
        )
        if val == DEFAULT_EVIDENCE_URLS[name.lstrip("-").split("-")[0]]
    ]
    if defaults_used:
        print(
            "Note: using default example URL(s) for "
            + ", ".join(defaults_used)
            + ". Supply real public GitHub/Bitbucket URLs via flags or DONEPROOF_AC*_URL for live DoneProof checks.",
            file=sys.stderr,
        )


def main(argv: list[str] | None = None) -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    if hasattr(sys.stderr, "reconfigure"):
        sys.stderr.reconfigure(encoding="utf-8")

    args = parse_args(argv)
    project_key = args.project.strip()
    if not project_key:
        print("Error: --project must not be empty.", file=sys.stderr)
        return 2

    try:
        ac1_url = validate_http_url(args.ac1_url, "--ac1-url")
        ac2_url = validate_http_url(args.ac2_url, "--ac2-url")
        ac3_url = validate_http_url(args.ac3_url, "--ac3-url")
        ac5_url = validate_http_url(args.ac5_url, "--ac5-url")
        ac1_conf_url = (
            validate_http_url(args.ac1_confluence_url, "--ac1-confluence-url")
            if args.ac1_confluence_url
            else None
        )
    except ValueError as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 2

    warn_if_default_urls(args)

    specs = build_issue_specs(
        ac1_url=ac1_url,
        ac2_url=ac2_url,
        ac3_url=ac3_url,
        ac5_url=ac5_url,
        ac1_confluence_url=ac1_conf_url,
        with_demo3=args.with_demo3,
    )

    raw_site = os.environ.get("JIRA_SITE", "")
    site = normalize_site(raw_site) if raw_site.strip() else DEFAULT_DRY_RUN_SITE

    if args.dry_run:
        output = build_dry_run_output(site, project_key, specs, args.with_demo3)
        print(json.dumps(output, indent=2, ensure_ascii=False))
        return 0

    email = os.environ.get("FORGE_EMAIL", "").strip()
    token = os.environ.get("FORGE_API_TOKEN", "").strip()
    missing_env = [
        name
        for name, val in (
            ("JIRA_SITE", raw_site.strip()),
            ("FORGE_EMAIL", email),
            ("FORGE_API_TOKEN", token),
        )
        if not val
    ]
    if missing_env:
        print(
            f"Error: missing required environment variable(s): {', '.join(missing_env)}",
            file=sys.stderr,
        )
        return 2

    client = JiraClient(site=site, email=email, token=token)
    created_keys: list[str] = []
    issue_keys_by_label: dict[str, str] = {}
    newly_created_labels: set[str] = set()

    for spec in specs:
        existing_key = client.find_issue_by_summary(project_key, spec.summary)
        if existing_key:
            issue_keys_by_label[spec.label] = existing_key
            print(f"Skipped existing {existing_key}: {spec.summary}")
            continue

        issue_type_name = client.resolve_issue_type(project_key, spec.preferred_issue_types)
        create_payload = build_create_payload(project_key, spec, issue_type_name)
        issue_key = client.create_issue(create_payload)
        created_keys.append(issue_key)
        issue_keys_by_label[spec.label] = issue_key
        newly_created_labels.add(spec.label)

        for cid, url in spec.evidence_lines:
            client.add_comment(issue_key, adf_evidence_comment(cid, url))

        if spec.target_status:
            transitioned = client.transition_to_status(issue_key, spec.target_status)
            if not transitioned:
                print(
                    f"Warning: could not find transition to '{spec.target_status}' for {issue_key}.",
                    file=sys.stderr,
                )

        print(f"Created {issue_key}: {spec.summary}")

    if args.with_demo3 and "DEMO-1" in newly_created_labels and "DEMO-3" in issue_keys_by_label:
        demo1_key = issue_keys_by_label["DEMO-1"]
        demo3_key = issue_keys_by_label["DEMO-3"]
        demo3_url = f"https://{site}/browse/{demo3_key}"
        client.add_comment(demo1_key, adf_evidence_comment(1, demo3_url))

    if created_keys:
        print(f"Created issue keys: {', '.join(created_keys)}")
    else:
        print("Created issue keys: (none; all issues already existed)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
