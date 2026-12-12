# Copilot instructions for this repository

Start with the repository [README](../README.md), then use the
[project navigation map](../docs/project-navigation.md) to find relevant code,
tests, and contracts. Before changing anything, check the current branch and
worktree.

## Source of truth

- Code, tests, and Alembic migrations describe implemented behavior. A product
  specification, interview, old test report, or open PR description is not proof
  that a feature is implemented or deployed.
- Keep implemented behavior, agreed product rules, candidate-branch behavior,
  and open questions clearly distinguished.
- Trace changes across the active frontend screen, API adapter, backend route,
  service, model, migration, and tests when those layers are involved.

## Documentation

- Update the relevant maintained document in the same change when behavior,
  API, schema, architecture, setup, or verification status changes.
- Keep `README.md` as the first entry point and
  `docs/project-navigation.md` as the detailed navigation index; link to focused
  contracts instead of copying their contents.
- Refresh generated API, ER, and migration documents with
  `backend/scripts/export_demo_docs.py`; do not edit those generated inventories
  by hand.
- Preserve interview transcripts and historical audit/test reports as sources.
  Do not rewrite old results to appear current; add a dated, commit-specific
  verification record instead.
- Do not create planning or progress Markdown files unless requested.

## Repository boundaries

- Do not expand task scope or change frontend code unless the request asks for
  frontend work.
- Preserve existing user changes. Do not commit, push, merge, or switch branches
  unless requested.
- Never read or copy secrets from `.env`; use `.env.example` for configuration
  names and placeholders only.

## Completion

Run the smallest relevant checks and report what ran, what passed, and what was
not verified. Do not describe a rehearsal candidate as a deployed stand.
