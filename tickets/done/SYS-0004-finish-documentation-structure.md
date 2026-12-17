# SYS-0004 — Finish the repository-owned documentation structure

| Field | Value |
| --- | --- |
| Status | Done |
| Type | Refactor / Documentation |
| Owner | System |
| Priority | Medium |
| Created | 2026-10-11 |
| Updated | 2026-10-11 |

## Problem

The documentation has been rehomed into the two application repositories, but
the local workspace still has an accidental empty Git wrapper and the Dental
SaaS documentation contains a few redundant entry documents, stale paths, and
workspace-prefixed paths that weaken standalone repository use.

## Desired outcome

The local workspace is only a lightweight AI routing folder, and each
application repository provides an unambiguous, self-contained documentation
path without redundant top-level documents or stale current references.

## Scope

- Remove the empty, no-remote Git wrapper and obsolete root `.gitignore`.
- Remove redundant Dental SaaS overview documents while preserving their useful
  architectural rules in the canonical system overview.
- Correct stale and workspace-prefixed paths in maintained Dental SaaS docs.
- Verify repository entry points and local Markdown links.

## Out of scope

- Application-code, schema, configuration, deployment, or production changes.
- Rewriting historical documents whose old paths are part of dated evidence.
- Creating or pushing commits.

## Acceptance criteria

- [x] `fewa_demo` is a normal local folder rather than a third Git repository.
- [x] Root `AGENTS.md` still routes AI work to both application repositories.
- [x] Redundant Dental SaaS overview documents are removed or consolidated.
- [x] Maintained documentation contains no known stale workspace-relative paths.
- [x] All local Markdown links resolve.
- [x] No application source or configuration files are changed.

## Impact and dependencies

- Frontend: None.
- Backend/API: None.
- Data/migrations: None.
- Authorization/security: Existing safety boundaries remain documented.
- Operations/deployment: No deployment or live mutation.
- Documentation: Root routing and Dental SaaS maintained documentation only.
- Dependencies or decisions: Follows completed ticket `SYS-0003`.

## Implementation plan

Remove the accidental root Git metadata recoverably, consolidate the duplicate
overview material, normalize current repository-local paths, then run link and
Git-diff checks.

## Verification

- Confirmed root `.git` and the obsolete root `.gitignore` are absent.
- Confirmed root `AGENTS.md`, `dental-saas/AGENTS.md`, and
  `super-admin/AGENTS.md` form the intended AI entry chain.
- Checked 143 Markdown files across the workspace: zero broken relative links.
- Searched maintained documentation for the removed overview paths, the stale
  rollout path, and inappropriate `dental-saas/` prefixes: zero findings.
- Ran `git diff --check` in both application repositories: passed.
- Inspected full untracked-file status in both repositories: zero non-Markdown
  changed or untracked files.

## Delivery record

- Code status: Documentation cleanup committed and pushed with the broader restructure.
- Commits: Dental SaaS `36551e6`; related Super Admin commit `980cc99`.
- Pull requests: Dental SaaS PR #20; Super Admin PR #2.
- Staging: Not requested / Not deployed
- Production: Not requested / Not deployed

## Status history

- 2026-10-11 — Proposed and approved by the user's direct finishing-pass request.
- 2026-10-11 — In Progress: cleanup and verification started.
- 2026-10-11 — Verification: scoped cleanup completed; repository and link checks started.
- 2026-10-11 — Done: all acceptance criteria and verification checks passed.
- 2026-10-11 — Delivery: branches pushed and pull requests opened against `production`.

## Remaining work

None for this ticket. PR review and merge are separate delivery decisions.
