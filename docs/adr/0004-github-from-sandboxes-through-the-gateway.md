# 0004: GitHub from sandboxes goes through the gateway; the owner selects the identity

**Status:** Accepted, 2026-12-03.

## Context

A sandbox has two ways to act on the GitHub API:

- **`sand-github`** (**exists**, `sand@0.16.3`, added in 0.9.3, `src/client/github-cli.ts`). It is a command in each
  sandbox. It calls `/github/v1` on the Sand control plane, and the control plane acts on GitHub as the Sand GitHub
  App. It permits only the repositories in `SAND_GITHUB_BOT` and only the repository of the session. It has about ten
  operations: pull requests, comments and reviews.
- **The MCP gateway** (**exists**, `sand@0.11.0` and later, `docs/mcp.md`). Each sandbox reaches Switchboard through
  the relay `/relay/<name>/mcp`. Switchboard has the full GitHub MCP server as `github__*` tools, with tiers and rules.

`sand-github` is older than the gateway. Sand did not change its hint when the gateway came. The hint that Sand
writes into each sandbox (`src/client/handoff.ts`) says that `sand-github` is "the only way to act on GitHub". This
contradicts `sand@0.16.3 docs/mcp.md`, which sends GitHub to the gateway.

On 2026-12-03 this caused two failures:

- A `pr create` got a GitHub 422. Sand added an inline-comment hint to the error and dropped GitHub's real reason
  (`src/control/github/client.ts`, `toApiError` and `messageOf`).
- A `pr create` in `nquandt/platform` was refused, because that repository is not in `SAND_GITHUB_BOT`.

Both sessions belonged to a person, but `sand-github` would have opened the pull requests as the bot.

Switchboard already selects a credential by owner (**exists**, `switchboard@0.7.0 docs/mcp-credentials.md`). Sand's
relay sends the owner of the sandbox in `x-sand-principal`: `user:<object ID>` or `agent:<identity>`. A credential
entry with `"owners": ["agent:*"]` and `"kind": "github-app"` gives agent sessions an installation token of a GitHub
App (section 2.2).

This decision does not depend on where Switchboard is deployed. With [ADR 0003](0003-switchboard-standalone-product.md),
Sand reaches Switchboard as an external gateway; the relay and `x-sand-principal` stay the same.

## Decision

- Do GitHub API work from a sandbox through the MCP gateway (`github__*` tools in Switchboard). Do not add a second
  GitHub API path in Sand.
- Let the owner of the session select the identity. The agent does not select it.

  | Session | Owner | Credential in Switchboard | GitHub shows |
  | --- | --- | --- | --- |
  | A person's session | `user:<object ID>` | The person's OAuth connection | The person |
  | An autonomous agent session | `agent:<identity>` | `github-app`: the App **sand-agents-dev** | The App's bot |

- Use one GitHub App, **sand-agents-dev** (id 5908635), for all agent identities for now. Sand already uses it for
  Git: the device-flow login of the Git proxy and the installation tokens of agent identities. Use the same App for
  the GitHub API in Switchboard, so that the Git pushes and the API calls of one agent show one bot. Do not make one
  App for each persona yet.
- Let an agent post review comments only. Deny APPROVE and REQUEST_CHANGES for `agent:*` with a Switchboard rule. A
  person approves.
- Let a person's session post a review or a comment when the person asks for it. It appears in the person's name, and
  the person is responsible for it.
- Leave merge rules to the policy of each repository (branch protection). Require "conversation resolution" where a
  repository wants each agent comment resolved before a merge.
- Remove `sand-github` from Sand: the command, the skill, the hint, `/github/v1`, `SAND_GITHUB_BOT` and the deploy flag
  `--github-bot`. Keep the Git proxy and its installation tokens for agent identities.

## Consequences

- **Sand:** the hint and the `sand-handoff` skill point to the gateway. If a sandbox has no gateway with GitHub
  tools, the agent pushes the branch and gives the person the pull request URL. The table `github_operations` stays
  but is not used. The removal is a breaking change with an upgrade note.
- **Switchboard, found on 2026-12-03:** the `github` upstream already has OAuth for `user:*` and a `github-app`
  credential for `agent:*`, but with another App, `switchboard-sand-poc` (id 6033527). Move that credential to
  sand-agents-dev, then delete switchboard-sand-poc. The `agent:*` rule has `maxTier: write`, so an agent cannot use
  `pull_request_review_write` (tier `destructive`). That denies approvals, and also a review of type COMMENT; plain
  comments work.
- **Switchboard:** the `github` upstream needs two credential entries: OAuth for `user:*` and `github-app`
  (sand-agents-dev) for `agent:*`. It also needs a rule that denies the approval review events for `agent:*`. Check
  that `user:*` callers get the `write` tier for the pull request tools. Without these, a sandbox loses GitHub
  access when `sand-github` goes.
- **Done 2026-12-03 (Switchboard config version 10, Sand 0.17.0):** `pull_request_review_write` has the tier `write`.
  The `agent:*` rule for `github` has an argument filter that denies `event` APPROVE and REQUEST_CHANGES. The test
  passed: an agent posted a COMMENT review as `sand-agents-dev[bot]`, and APPROVE, REQUEST_CHANGES and a pending
  review submitted with APPROVE were refused. A person's pull request shows the person. Rollback: config version 9.
- **Orchestra:** a pull request review by an agent needs a trigger. This is not decided. See
  [docs/ideas/pr-review-agent.md](../ideas/pr-review-agent.md).
- **Harder:** GitHub sees one shared bot for all agent identities. It cannot show which agent or which person asked
  for the work. Switchboard's audit has the owner, but GitHub does not (`docs/factory-identity.md`, section on
  attribution; AB#5).
- **Lost:** these features of `sand-github` have no replacement yet:
  - the "requested through Sand" footer;
  - idempotency keys for writes;
  - the check of a stale head before a review;
  - the placement of review findings on diff lines.

  If an agent reviewer needs them, put them in its skill or in Switchboard, not in a new Sand API.
