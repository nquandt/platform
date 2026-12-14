# Agent onboarding

Status: design, 2026-12-04. The registry step is built (`agentplane agent new`, Agent Plane 0.3.0). The other steps
are by hand.

Status of the build (2026-12-13), checked against `agentplane@0.10.1 src/onboard.ts` and `agents@d15c3d3 README.md`:
the command, its flags and the steps that it prints match this page. Only step 0 (and the publish after the merge in
step 4) is automated; steps 1 to 3, the pull request of step 4 and step 5 are still by hand. §4 is still all
proposed. Two differences in these versions: the printed Switchboard deploy command has no `--ref` (step 3a), and the
bundle's `tools/VERSION` is out of date (§3). Both are fixed: agentplane #17 prints
`--ref v<version>` (released in Agent Plane 0.11.0, `src/onboard.ts`), and agents #7 sets `tools/VERSION` to v0.10.1
(on agents `main`; agents has no releases). Context: [agent-plane.md](agent-plane.md), [ADR 0005](adr/0005-one-bot-for-each-team.md),
[ADR 0007](adr/0007-agent-plane-owns-agents.md), [releases.md](releases.md).

## 1. What an agent needs

An agent is one YAML file in `nquandt/agents` and one Entra agent identity for each environment. Four products must
know the identity before a conversation works:

| Product | What it needs | Where it lives |
| --- | --- | --- |
| Entra | An agent identity (Microsoft Entra Agent ID: a service principal with no credential) of the environment's blueprint. `agent-sandbox-dev` is an identity of the blueprint `sand-agents-dev`, not an app registration. | The tenant |
| Sand | The identity in `SAND_IDENTITIES` (name, blueprint, client ID, optional Git policy), the name in `agentHost.identities` of the `agentplane` entry of `SAND_SERVICES`, and a model login for the owner `agent:<identity>`. | `~/.sand/identities-poc.json` and `~/.sand/deploy-poc.json` on the owner's computer; the `poc` secrets `SAND_POC_IDENTITIES` and `SAND_POC_PROFILE` of `nquandt/sand`; the login in Sand's store |
| Switchboard | Rules for the owner `agent:<identity>` (today `agent:*` rules cover every agent). Optional: the identity in `SWITCHBOARD_IDENTITIES`. | The admin area (config versions); the `poc` secret of `nquandt/switchboard` |
| Agent Plane | `agents/<id>.yaml` and its persona files, with `entraAgentId` and `sandIdentity`. | `nquandt/agents`; `publish.yml` copies it to Agent Plane's file share on a merge |

Facts found in the code and docs (2026-12-04):

- Sand's `scripts/setup-identities.ts` (draft) makes or finds the blueprint, its principal and the agent identities
  with Microsoft Graph, and writes the identities file. No `az` command makes an agent identity. The blueprint `dev`
  already trusts Sand's managed identity (federated credential from `deploy-control.ts --identities`), so a new
  identity of that blueprint needs no new credential. A new environment needs a new blueprint and one deploy with
  `--identities` from a computer.
- Sand refuses to start when `agentHost.identities` names an identity that is not in `SAND_IDENTITIES`.
  `sand admin agent-login` answers 404 for an identity that no host lists, so the login comes after the Sand deploy.
- An identity in a host's list is refused for a person (403 `identity_hosted`). Its `users` list only satisfies the
  file format; `local` should be `false`.
- Switchboard learns the owner `agent:<identity>` from Sand's relay header. It does not need the identity in
  `SWITCHBOARD_IDENTITIES` for calls through Sand. With it, an agent's upstream token must belong to that client ID,
  and the identity can call Switchboard directly (with the app role `Switchboard.Agent`).
- **Azure DevOps access is not per agent.** Azure DevOps cannot add an agent identity as a user (`VS403283`). Every
  agent calls Azure DevOps as the shared managed identity `switchboard-ado-id`; its Azure DevOps groups are the outer
  limit for all agents. Only Switchboard rules tell agents apart, and the audit records the agent.
- **GitHub access is not per agent either.** The `github` upstream's `github-app` credential has one installation for
  `agent:*` (the App `sand-agents-dev`, ADR 0004). Sand's Git proxy uses the identity's Git policy, which is per
  identity.
- Switchboard rules are a union. The POC has rules for `agent:*` (Switchboard docs, config versions 9 and 13), so a
  new agent gets the same tools as every other agent at once, whatever its `grants` say. A rule for one agent can
  only add. Agent Plane narrows the tool list of a session to `<upstream>__*` of its grants, but that is not a
  security boundary.

## 2. The steps

| # | Step | Product owner | Who does it | Manual or automated |
| --- | --- | --- | --- | --- |
| 0 | Scaffold the definition and persona; check the registry; print the rest | Agent Plane | The agent's maintainer | **Automated**: `agentplane agent new` |
| 1 | Make the agent identity of the environment's blueprint (sponsor set) | Entra (platform) | A person with Agent ID Developer or Agent ID Administrator | **Manual**: needs the owner's approval. The command is printed |
| 1b | Optional: Azure roles for the identity, small scope | Entra / Azure | Owner or User Access Administrator at the scope | Manual |
| 2a | Add the identity to the identities file (`setup-identities --out` does it; Git policy by hand) | Sand | Sand operator | Semi-automated |
| 2b | Add the identity to `agentHost.identities` of `agentplane` in the profile | Sand | Sand operator | Manual (one line, printed) |
| 2c | Update the secrets `SAND_POC_IDENTITIES`, `SAND_POC_PROFILE`; run `deploy-poc.yml` on the current tag | Sand | Sand operator | Manual trigger, automated deploy |
| 2d | Model login: `sand admin agent-login <identity> github-copilot` | Sand | A Sand admin, with a service account | **Manual**: a device code |
| 3a | Optional: add `{ name, clientId }` to `SWITCHBOARD_IDENTITIES`; run `release.yml` on the current tag (`gh workflow run release.yml --ref v<tag> -f tag=v<tag>`: the environment `poc` accepts only tag refs, `switchboard@0.14.1 docs/deploy.md`; the command that `agent new` prints has no `--ref`) | Switchboard | Switchboard operator | Manual trigger |
| 3b | Rules for `agent:<identity>` (only when the `agent:*` rules are not enough) | Switchboard | Switchboard admin (`Switchboard.Admin`) | Manual, admin area |
| 3c | GitHub App installation for the owner (only for an App other than `sand-agents-dev`, ADR 0005) | Switchboard, GitHub | GitHub org owner, Switchboard admin | Manual, may need the App's install consent |
| 3d | Azure DevOps | Switchboard | — | Nothing per agent (shared `switchboard-ado-id`) |
| 4 | Pull request to `nquandt/agents` with a CODEOWNERS line; merge | Agent Plane | Maintainer; review by CODEOWNERS | Manual PR; the merge publishes and restarts Agent Plane (automated) |
| 5 | Check: `GET /v1/agents` lists it for an invoker; one chat works | Agent Plane | Sponsor | Manual |

Order: 0 (without the client ID), 1, 0 again (with it), 2, 3, then merge 4. A merge before step 2 publishes an agent
whose conversations fail: Sand refuses an owner that its host does not list.

## 3. `agentplane agent new`

In `nquandt/agentplane` (since 0.3.0; checked against 0.10.1), and in `nquandt/agents` as
`bun tools/agentplane.js agent new`. The bundle has the command since `agents@d15c3d3` (built from Agent Plane 0.10.0,
commit message); its `tools/VERSION` says v0.8.0 at `agents@d15c3d3` and v0.10.1 on `main` (agents #7). The synopsis:

```bash
agentplane agent new <id> --registry <agents repo> --description <text> --team <id> --sponsor <object ID> \
  --invoke-group <group ID> [--grant github:read] [--grant ado:read] [--github-app sand-agents-dev] \
  [--git-repo owner/name] [--tenant <tenant ID>] [--entra-agent-id <client ID>] [--dry-run]
```

`--registry` defaults to the current folder. `--invoke-user <object ID>` can replace `--invoke-group`. More options
(`--maintainer-group`, `--maintainer-user`, `--visibility`, `--env`, `--sand-identity`, `--pool`, `--persona`,
`--blueprint`, `--blueprint-key`) are in `agentplane agent new --help` (`agentplane@0.10.1 src/onboard.ts` `USAGE`).

- Input is flags only, no prompts. Defaults: display name from the ID, `--env dev`, `--sand-identity <id>-<env>`, the
  one pool that hosts agents, a persona `default`, the blueprint `sand-agents-<env>` with the key `<env>`.
- With no `--entra-agent-id` it writes nothing. It checks the rest with a placeholder ID and prints the
  `setup-identities.ts` command (dry run first).
- With the client ID it writes `agents/<id>.yaml` and `agents/<id>/personas/<persona>.md`, but only after the whole
  registry with the new files checks with no error (in a temporary copy).
- It refuses an agent that exists, and a Sand identity or Entra agent ID that another agent has.
- It prints the Sand identities entry, the `agentHost.identities` line, the secret and deploy commands, the
  `agent-login` command, the Switchboard entry and rules for each grant, and the git and `gh pr create` commands.
- It executes nothing outside the registry folder: no identity, no login, no deploy.

## 4. What could be automated later

Status (2026-12-13): none of these is built. Sand still reads its identities and profile from deploy secrets
(`sand@0.34.0 .github/workflows/deploy-poc.yml`), and `setup-identities.ts` is still marked "DRAFT"
(`sand@0.34.0 scripts/setup-identities.ts`).

| Step | How | Blocker |
| --- | --- | --- |
| 1 | A platform pipeline runs `setup-identities.ts` after an approved issue or PR | An identity with Agent ID rights in a pipeline; the owner's approval of each identity is the control |
| 2a, 2b | Generate the Sand identities file and `agentHost.identities` from the registry (agent-plane.md §9: "generated from the definition") | Sand reads them from env secrets at deploy; a deploy for each new agent. Later Sand could read them from Agent Plane |
| 3a, 3b | Generate per-agent Switchboard rules from `grants` through `/api/admin/*` | The `agent:*` rules must go first, or a per-agent rule changes nothing |
| 2d | Option 1 of sand `docs/agent-host.md` §7: the agent identity pays with an Entra token | Model endpoint that takes an Entra token (AP-5) |

## 5. Open questions for the owner

Each question is an Issue in Azure Boards, with the tag `decision`.

1. **Per-agent grants.** Replace the `agent:*` rules in Switchboard with one rule set for each agent, generated from
   its `grants`? Until then every agent has the tools of every other agent.
2. **Azure DevOps.** One shared `switchboard-ado-id` for all agents. Is that acceptable, or one managed identity
   (and Azure DevOps group) for each team, as ADR 0005 does for GitHub?
3. **Model login account.** Which service account signs in `github-copilot` for each agent (one for all, or one for
   each team), and who holds it? AP-5 is still open.
4. **Who may make identities.** Is the sponsor's approval in the registry PR enough to run step 1, or must the
   platform owner approve each identity?
5. **Registry check.** Answered in code: from Agent Plane 0.11.0 `agentplane check` refuses one Sand identity or
   Entra agent ID for two agents (agentplane #17; agentplane@0.11.0 `src/registry/check.ts`). In agentplane@0.10.1
   only `agent new` checks it. The release shipped on 2026-12-14: the owner can close the Issue.
6. **Sand config source.** Keep the identities file and profile on the owner's computer, or move them into a repo
   so that step 2 is a PR?
