# 0002: Work items in Azure Boards, code in GitHub

**Status:** Accepted, 2026-12-03. Replaces the "Tracking" part of [0001](0001-cross-product-docs-live-here.md).

## Context

ADR 0001 put the work items in GitHub issues, on one GitHub Project. The setup that the products target is different:

- Projects, boards and tickets are in Azure DevOps.
- Code moves to GitHub, and agents (GitHub Copilot, OMP, Claude) work there.

The products must serve that setup, so our own work should use it too:

- Sand serves Azure DevOps repositories through its Git proxy.
- Switchboard has an `ado` upstream (the Azure DevOps MCP server) for people and agent identities.

When we track our work the same way, we use those paths every day and find their gaps early.

## Decision

- Keep all work items in Azure Boards: organization `nquandt`, project **Platform**. This project was `demo`; it was
  renamed on 2026-12-03 and keeps its ID, permissions and repositories.
- Keep code, pull requests and CI in GitHub. Keep cross-product docs in `nquandt/platform`.
- Do not open GitHub issues for planned work. The 14 Stage 1 issues moved to Boards and are closed in GitHub with a
  link to their work item.
- Refer to a work item from GitHub as `AB#<id>` in commit messages and pull request descriptions.

## Consequences

- `AB#<id>` becomes a link only after the Azure Boards app for GitHub connects the repositories to the project. Until
  then it is plain text.
- The GitHub Project of 0001 is not made.
- Agent identities cannot write work items through Switchboard today: the `agent:*` rule for `ado` denies
  `ado__wit_work_item_write`. People can. Change that rule only on purpose; it is a test case for persona scope.
