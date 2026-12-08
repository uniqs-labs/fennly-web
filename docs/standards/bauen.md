# How we build here

Applies to every contributor and every coding agent (Claude Code, Codex or any other model).

Version: 2026-12-08.

## 1. Spec
Every change starts with a short spec in `docs/specs/`, with these sections in this order:
- **Goal:** what is different afterwards.
- **Read:** the files, sources and data you actually read, with paths or links. A spec without this section goes
  back without further review.
- **What gets built.**
- **Checks:** tests, trials, review.
- **Rollback:** how to undo it.
- **Acceptance:** how the owner sees that it is done.

## 2. Branch and pull request
- Work on your own branch, never directly on the default branch.
- One pull request per change, linked to its spec.

## 3. Tests
- New logic gets tests. The full test suite passes before merge.
- Trials use made-up data only, never real customer data.

## 4. Review
- A second reviewer checks the diff against the spec. That can be a person or a second agent session.
- The reviewer looks for the "Read" section first.

## 5. Merge
- Merge when the checks are green and the review has no blocking findings.
- Documentation only (README, CHANGELOG, LICENSE and files under `docs/`; never agent instructions such as
  `AGENTS.md` or `CLAUDE.md`, nothing in code, configuration or shipped folders, nothing that looks like a secret):
  merge right away without the full test run. The spec and the short CI check still apply. A short review reads the
  change in parallel, and its findings come as a second commit.
