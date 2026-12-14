# 0006: Private work uses the person's identity; shared work uses the agent's identity

**Status:** Proposed, 2026-12-03.

Status of the build (2026-12-13): the Sand consequences are built, but the ADR is still proposed.
`sand new --identity` was deprecated in sand 0.18.0 and removed in 0.20.0 (sand@0.34.0 `CHANGELOG.md`). Agent Plane
makes agent-owned sandboxes with the app role `Sand.AgentHost` (sand@0.34.0 `src/contract/service.ts`), and exec,
terminal and file access to them are refused for everyone; break-glass is not built (sand@0.34.0
`docs/agent-host.md`). Agent Plane has invoke lists, sponsors and declared elevations (agentplane@0.10.1
`src/registry/schema.ts`). Not built: a `group` attribute in Switchboard rules.

## Context

- A Sand agent identity is an Entra Agent ID, one for each team and environment. A person in its `users` list can
  bind it to their own sandbox with `sand new --identity` (sand@0.17.0 `src/control/agents.ts`,
  `src/control/service.ts` `usableIdentity`, `boundIdentity`). That sandbox belongs to the person and is private
  to them, but it uses the agent's credentials.
- [factory-identity.md](../factory-identity.md) §4 says: "An agent may have downstream access that a person does
  not have; the permission to invoke or approve that use must be explicit." Nothing enforces this except the
  `users` list.
- [ADR 0005](0005-one-bot-for-each-team.md) says that an agent gets the access of a person in the same role, and no
  more. Nothing checks this.
- Sand's decisions (sand `docs/next-version-topics.md` §8): a session has one owner, a person or a bot. A
  person's session is never shared. Work by more than one person uses bot sessions.
- A persona that a person applies to their own sandbox looks like the agent, but it is not the agent. People then
  say "I work with the supply agent" about a private sandbox with their own credentials, and the results are mixed.

## Decision

- **The owner of the work selects the identity.** Every session and every tool call records four facts: the owner
  (whose work, whose credentials), the actor (who asked), the approver (who approved one operation) and the
  audience (who sees the result).
- **Private work uses the person's identity.** A person's sandbox, a person's own harness (Claude on a laptop, a
  Copilot cloud sandbox) and an embedded chat in an app all have the owner `user:<object ID>`. They use the
  person's own grants: OAuth, on-behalf-of, or the person's logins. A profile can only narrow them.
- **Shared work uses the agent's identity.** A session with the owner `agent:<name>` is visible to the agent's
  invoke group by default ([agent-plane.md](../agent-plane.md) §5). Each person who sends input is recorded as an
  actor.
- **An agent-identity session is never unrecorded.** A private conversation with an agent is allowed only as
  "private but kept": the actor sees it in the normal UI, and the agent's sponsors and auditors can read it.
- **"Agent" means a thing with an identity and a recorded transcript.** A persona exists only inside an agent. A
  bundle of connections, skills and defaults for a person's sandbox is a **profile**. A profile never carries the
  name of a team agent.
- **An identity runs only on compute that no single person controls.** A person's own Docker host or computer
  cannot host an agent identity, because root on the host can read its tokens. The Sand flag `local: true` on an
  identity is withdrawn.
- **Who may invoke an agent is explicit.** Each agent has an invoke list (Entra groups first). Every entry point
  checks it: Agent Plane, Teams, A2A and the Switchboard tool of the agent.
- **Elevation is declared.** If an agent has access that its invoke group does not have, the agent definition must
  declare it, with a sponsor and a reason. An undeclared difference is an alert.

## Consequences

- **Sand.** `--identity` on `sand new` and `sand agent --new` is deprecated. A person can no longer bind an agent
  identity to their own sandbox. Agent Plane makes agent-owned sandboxes through a service role
  ([ADR 0007](0007-agent-plane-owns-agents.md)). A shell (`sand attach`, `sand exec`) into an agent-owned sandbox
  is refused, except through an audited break-glass path for the agent's sponsors. `sand list` and the web UI show
  the owner of each sandbox.
- **Switchboard.** Rules need a `group` attribute, so that an invoke list can name an Entra group and not each
  object ID. Rules for an agent's tool (for example `supply__ask`) come from the agent definition.
- **Orchestra.** A person's lead session is private work. Work that a team shares goes to an agent through Agent
  Plane.
- **People.** The rule to teach: "Your sandbox and your harness are you: private, your grants. A team agent is the
  team: shared, its grants. To change something that a team owns, ask its agent."
- **Harder.**
  - A private question that needs data that only the agent can read must become a shared session or an approval.
    This is on purpose.
  - The elevation check needs the access of both the agent and its invoke group. Start with the grants that the
    definitions declare and with Switchboard rules. Add Entra and GitHub data later.
  - People who used `--identity` for experiments use a dev identity through Agent Plane (`supply-dev`). Its
    sessions are visible to the team.
