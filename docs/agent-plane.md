# Agent Plane: architecture and plan

Status: proposal, 2026-12-03. Status of the build (2026-12-13): phases 0, 1 and 4 are built; phases 2, 3 and 5 are
not (§11). The current release is Agent Plane 0.11.0 ([releases.md](releases.md); the state of each boundary is in
[contracts.md](contracts.md)). Decisions:
[ADR 0006](adr/0006-private-work-is-the-person-shared-work-is-the-agent.md) (identity rule) and
[ADR 0007](adr/0007-agent-plane-owns-agents.md) (product boundaries). Code: `nquandt/agentplane`; the registry is
`nquandt/agents`. This page refines [factory-identity.md](factory-identity.md) §3 and §8; where
they disagree, this page applies.

## 1. Products and clients

```text
Registry (git)       What agents exist: definitions, personas, invoke lists, sponsors
     │
Agent Plane          Run an agent: identity binding, invocation APIs, conversations, visibility, retention
     ▲        ▲            ▲                ▲
  Web UI   Teams /     Orchestra      Switchboard tool (<agent>__ask), A2A, embedded chats
           Copilot     (workflows)
     │
Sand API             Compute: sandboxes on pools, credential brokering, execution logs
     ▲
  Sand CLI, Sand web (clients for people)

Switchboard          Tools: discovery and call checks by caller, credentials, audit (every harness)
```

| Product | Question it answers | Clients | Possible replacement |
| --- | --- | --- | --- |
| Registry | What is this agent, and who may use it? | Agent Plane, CI checks | Entra agent registry, Agent 365 |
| Agent Plane | How do I talk to this agent, and who can see the conversation? | Its web UI, Teams, M365 Copilot, Orchestra, Switchboard, A2A, embedded chats | Foundry hosted agents, Copilot Studio |
| Orchestra | What work happens in what order? | Its web UI | Other workflow tools |
| Sand | Where does it run, on what compute? | Sand CLI, Sand web, Agent Plane | Other sandbox providers |
| Switchboard | What tools can this caller use? | Every harness | Agent Gateway, LiteLLM |

Each layer calls only the layer below it. Orchestra does not call Sand to run agents. Sand does not know Orchestra.

## 2. The identity rule

From ADR 0006:

| | A person's work | An agent's work |
| --- | --- | --- |
| Owner | `user:<object ID>` | `agent:<name>` |
| Credentials | The person's grants (OAuth, on-behalf-of, logins) | The agent's identities |
| Who sees it | The person | The invoke group, or "private but kept" |
| Where | Sand CLI or web sandbox, the person's own harness, an embedded chat | Agent Plane, on a shared pool |
| Personas | None. A profile can narrow the person's grants. | Yes, inside the agent |

Every session and tool call records the owner, the actor, the approver and the audience.

## 3. The agent definition

One YAML file for each agent, in a registry repository, changed by pull request. `agentplane check <dir>` checks
the files in CI. The schema is `src/registry/schema.ts` in `nquandt/agentplane`.

```yaml
id: supply
displayName: Supply
description: Supply-chain planning services. Ask about inventory, the planner APIs and supply data.
team: supply
sponsors: ["<object ID>"]            # accountable people; they approve elevations and break-glass
maintainers: { groups: ["<group ID>"] }   # change the definition, test with the dev environment
invoke: { groups: ["<group ID>"] }        # may talk to the agent and see team conversations
visibility: team                     # default for new conversations: team | private
environments:
  dev:
    entraAgentId: "<client ID>"
    githubApp: supply-dev            # name of the App credential in Sand and Switchboard
    pools: [cloud-shared]
personas:
  - id: reviewer
    description: Reviews pull requests in the supply repositories.
    switchboardProfile: reviewer
    instructions: personas/reviewer.md
grants:                              # the declared maximum, for review and the elevation check
  - { upstream: github, maxTier: write }
elevations: []                       # grants that the invoke group does not have, with a reason
a2a:
  mayCall: [platform]
  acceptsFrom: [payments]
```

Rules that `agentplane check` enforces:

- IDs are unique and lower case. Persona IDs are unique in an agent.
- Each agent has at least one sponsor and a non-empty invoke list.
- An A2A edge is valid only when both sides declare it: `a.mayCall` has `b`, and `b.acceptsFrom` has `a`.
- An environment names at least one pool. A pool of one person cannot host an agent (§6).
- An elevation names a grant in `grants` and has a reason.
- One identity belongs to one agent: a Sand identity or an Entra agent ID of two agents is an error (Agent Plane
  0.11.0; see below).

**Exists** (2026-12-13): `agentplane@0.10.1 src/registry/schema.ts` and `src/registry/check.ts` enforce these rules;
an elevation also needs `approvedBy`, a sponsor. The schema has more fields than the example above: `sandIdentity`
for each environment, `invoke.services`, `capabilities`, and `runPersonas` with `repositories` (agentplane
`docs/runs.md`). `check` also refuses an agent identity that is an invoking service. agentplane@0.10.1 does not check
that one identity belongs to one agent; only `agentplane agent new` checks that. From agentplane@0.11.0 (agentplane
#17) `check` does: a Sand identity (`sandIdentity`, default `<agent>-<environment>`) or an Entra agent ID of
two agents is an error; one agent can use one identity in two environments (`src/registry/check.ts`;
[agent-onboarding.md](agent-onboarding.md) §5, question 5).

## 4. Access

Three separate checks, each on the server:

1. **Invoke.** May this person or agent talk to this agent? The invoke list, by group or object ID. Every entry
   point checks it: the Agent Plane API, Teams, A2A and Switchboard. The callee checks again, also when the gateway
   already checked.
2. **Visibility.** May this person read this conversation? Team conversations: the invoke group. Private
   conversations: the actor, plus sponsors and auditors.
3. **Maintain.** May this person change the agent, use its dev environment, or see its configuration? Maintainers
   and sponsors.

**Elevation check (later phase).** For each declared grant, compare it with the access of the invoke group. A
difference that `elevations` does not declare is an alert. Start with the declared grants and Switchboard rules.

Status of the build (2026-12-13): checks 1 to 3 **exist** for the Agent Plane API (`agentplane@0.10.1
src/access.ts`; A2A edges and one hop too). The Teams and Switchboard entry points do not exist yet (§8). The elevation
check is **proposed**: `agentplane check` only checks that an elevation names a grant and a sponsor.

## 5. Conversations, logs and retention

- **Agent Plane owns the conversation:** threads across channels, actors, visibility, retention, search, and
  references to the Sand sessions that did the work.
- **Sand owns the execution log:** harness events, tool calls, turns. Agent Plane reads it through the Sand API
  and relays live events. It does not copy them.
- **Agent Plane is the access check for agent data.** Sand trusts Agent Plane for the sessions that Agent Plane
  owns.
- **Retention contract.** Sand keeps the execution logs of agent-owned sessions until Agent Plane releases them,
  also after the sandbox is deleted. The alternative is an export to an archive that Agent Plane names. Decide
  before the first agent goes to production (AP-7).
- **Visibility levels:** `team` (the invoke group) and `private` (the actor, plus sponsors and auditors). There is
  no unrecorded level for an agent.
- **The feed shows only promoted results.** All conversations are recorded and searchable. Only results that a
  person promotes go to a channel or the team feed.

Status of the build (2026-12-13): the conversation store and the relay of Sand's transcript **exist**
(`agentplane@0.10.1`, README "What it has"). The retention contract is **proposed**: Sand lists "retention release"
as not in scope (`sand@0.34.0 docs/agent-host.md` §1). Agent Plane keeps a run record for 7 days after its end
(`expiresAt`, `AGENTPLANE_RUN_RETENTION_DAYS`, agentplane 0.8.0) and deletes the run's sandbox at its end (0.9.0). A
run for a person (R-7, 0.10.0) is private to its caller and the person, not to the sponsors and auditors (agentplane
`docs/runs.md`, "A run for a person").

## 6. Pools

A pool is a Sand backend with an owner and a placement policy.

| Pool | Owner | Who places work | Agent identities |
| --- | --- | --- | --- |
| A person's Docker host | `user:<id>` | That person | No |
| Cloud, personal | Platform | Each person, for their own sandboxes | No |
| Team shared | A team | Agent Plane, for the team's agents | Yes |
| On-prem | Platform or a team | Agent Plane, for the agents that list it | Yes |

- Whoever controls the host controls the credentials. An identity runs only on a pool that no single person
  controls.
- The agent definition lists its pools for each environment.
- A move between pools moves the workspace, not the credentials. The target pool gets new credentials that are bound
  to the new sandbox. An agent sandbox moves only between the pools of its definition.
- Start with two pools: the existing backends for people, and one shared cloud pool. Add on-prem only for a real
  agent that needs it.

Status of the build (2026-12-13): **partial**. The registry declares pools (`agents@d15c3d3 pools.yaml`: one pool,
`cloud-shared`, the cloud backend of Sand), and `agentplane check` refuses a pool of one person for an agent. Sand
has no pools and no placement policy (`sand@0.34.0 docs/agent-host.md` §1, "Not in scope: pools").

## 7. Agent-to-agent calls

- **First as a Switchboard tool.** Agent Plane serves an MCP endpoint. Switchboard has it as an upstream, and each
  agent is a tool `<agent>__ask`, with the agent's description as the tool description. Every harness can use it
  with no A2A client. Switchboard's rules, discovery filter and audit apply. Real A2A can come later behind the same
  tool.
- **Deny by default.** An agent calls another agent only when both definitions allow it (§3).
- **One hop.** An agent that another agent called cannot call a third agent. Raise the limit only for a real case.
- **Record the chain** on each call: person → agent → agent. Later carry it in a signed token (RFC 8693 `act`).
- **Access never grows across a hop.** The callee acts with its own identity in its own space.
- **Company-wide agents** (for example a security agent) are agents that many definitions accept. Use a platform
  group that a team accepts once, and review that group with care.

Status of the build (2026-12-13): the A2A access rules (both sides, one hop) **exist** in `agentplane@0.10.1
src/access.ts`. The MCP endpoint with `<agent>__ask` tools is **proposed**: Agent Plane serves only the run output
tools (`/v1/run-tools/mcp`), and Switchboard has no Agent Plane upstream.

## 8. Channels

| Channel | Owner of the conversation | Notes |
| --- | --- | --- |
| Agent Plane web UI | The agent | Agent list, access, conversations, approvals, audit, simple chat. Not a second Teams. |
| Teams channel | The agent | Channel members should be the invoke group. |
| Teams 1:1, M365 Copilot | The agent, `private` | "Private but kept." |
| Teams group chat | The agent | Answer only if every member may invoke, or use only data that all members can read. |
| Switchboard tool, A2A | The agent | The caller is the actor. |
| Orchestra | The agent | The run carries Orchestra's correlation ID. |
| Embedded chat in an app | The person (delegated) | The agent uses the person's grants. Page tools run in the browser with the person's app session (for example WebMCP; check its status first). |

External (public) agents are out of scope. Agent Plane is for internal use only.

Status of the build (2026-12-13): only the Agent Plane web UI **exists** (chats, rooms and threads with mentions,
agentplane 0.6.0). Services call typed runs (§10), not a chat channel. Teams, M365 Copilot, the Switchboard tool, A2A,
Orchestra and embedded chat are **proposed** (`agentplane@0.10.1 README.md`: "no Teams connector yet";
`orchestra@5.4.0 services/orchestra-control/src/app.ts`: "Orchestra does not call Agent Plane").

## 9. What moves out of Sand

| Today in Sand (0.17.0) | Moves to | Stays in Sand |
| --- | --- | --- |
| `AgentIdentity.users` (who may use an identity) | Agent Plane: `invoke`, `maintainers` | — |
| `AgentIdentity.local` | Withdrawn: identities only on shared pools | Pool placement policy |
| `--identity` on `sand new`, `sand agent --new` | Agent Plane creates agent sandboxes | Deprecated, then removed |
| `sand identities` | Agent Plane: the agents you may invoke | Removed |
| Identity name → client ID, Git policies, App names | Generated from the definition into Sand settings, later read from Agent Plane | Token brokering, Git proxy, Azure forward, gateway agent tokens |
| A sandbox owner is always a person | Agent Plane owns agent sessions (`Sand.AgentHost`) | Owner kinds `user:` and `agent:`, actor apart from owner (roadmap item 2) |

Status of the build (2026-12-13), Sand 0.34.0:

- **Done:** the agent host (`Sand.AgentHost`, owner `agent:<identity>`, `x-sand-actor`; sand 0.18.0); a person gets
  403 `identity_hosted` for a hosted identity (0.18.0); `--identity` is removed from `sand new` and `sand agent --new`
  (0.20.0). Since 0.33.0 (R-7) a host with the mode `app` can also make a session that a person owns
  (`sand@0.34.0 docs/agent-host.md` §15).
- **Not done:** `sand identities` is still there, marked "Preview ... They move to Agent Plane"
  (`sand@0.34.0 src/cli/usage.ts`). `AgentIdentity.users` and `local` are still in the settings
  (`src/control/agents.ts`). The identities file and `agentHost.identities` are still written by hand, not generated
  from the definition ([agent-onboarding.md](agent-onboarding.md), steps 2a to 2c).

## 10. Contracts

| Boundary | Contract | Status |
| --- | --- | --- |
| Registry → Agent Plane | YAML files, schema in `nquandt/agentplane`, checked by `agentplane check` | Exists (`nquandt/agents` publishes to Agent Plane's file share on a push to `main`) |
| Agent Plane → Sand | App role `Sand.AgentHost`; create a sandbox and session with owner `agent:<name>`; `x-sand-actor` on each command; read logs and events of owned sessions | Exists (Sand 0.19.1, [contracts.md](contracts.md)) |
| Services and Orchestra → Agent Plane | The run contract of [ADR 0013](adr/0013-agent-runs-typed-invoke-api.md): `POST /v1/runs` with input, actor, correlation ID → status; result; artifacts; log | Exists for agent-owned runs (Agent Plane 0.8.0) and for runs for a person (R-7, Agent Plane 0.10.0 with Sand 0.33.0). Orchestra does not use it (orchestra 5.5.0); Footing does (`footing@0.7.1 packages/adapters/agent-run-http`) |
| Agent Plane → Switchboard | Agent Plane as an MCP upstream; tools `<agent>__ask`; rules from definitions | Proposed |
| Switchboard → Agent Plane callers | Caller facts (`x-switchboard-*`, roadmap item 10); the callee checks invoke again | Proposed. Switchboard 0.15.0 sends the caller facts to an upstream that opts in (`callerHeaders`); Agent Plane reads none (no `x-switchboard-` in agentplane@0.11.0 `src/`) |
| Teams SDK → Agent Plane | Authenticated activities, channel bindings, threads, cards | Proposed |

## 11. Phases

| Phase | Work | Exit condition | Status (2026-12-13) |
| --- | --- | --- | --- |
| 0. Scaffold | Schema, loader, `agentplane check`, invoke and A2A decisions, read API (`GET /v1/agents`), Entra and dev auth, tests | Done when `bun test` passes and an example registry checks clean | **Done.** `agentplane@0.10.1 src/registry/`, `src/access.ts`, `src/auth.ts`; `agents@d15c3d3` checks in CI (`.github/workflows/check.yml`) |
| 1. Agent sessions on Sand | Sand: `Sand.AgentHost`, owner `agent:`, actor apart (roadmap item 2), deprecate `--identity`. Agent Plane: conversation store, `POST /v1/agents/{id}/conversations`, relay of events and logs | Two people talk to one agent conversation; an unauthorized person is refused; no personal credential is used | **Done.** Sand 0.18.0 (agent host, actor) and 0.20.0 (`--identity` removed); Agent Plane chat API, rooms and threads with mentions (0.6.0). Agent Plane `docs/design.md` "Next phases" still lists a test against the real Sand agent host as to do |
| 2. Agents as tools | Agent Plane MCP endpoint; Switchboard `group` attribute and rules from definitions | A person's harness calls `supply__ask` through Switchboard; a person outside the invoke group does not see the tool | **Not started.** No `<agent>__ask` endpoint in agentplane 0.10.1; Switchboard 0.14.1 rules match `interface`, `owner`, `label.*`, `sand.*`, no `group` (`docs/rules.md`) |
| 3. Teams and M365 Copilot | Teams SDK connector in Agent Plane | One agent in a channel and in private chat, with correct visibility | **Not started.** `agentplane@0.10.1 README.md`: "no Teams connector yet" |
| 4. Runs | The run contract for services and Orchestra ([ADR 0013](adr/0013-agent-runs-typed-invoke-api.md)); Orchestra invokes agents through it; decide personal leads (AP-4) | A service gets typed output from an agent run; Orchestra has no agent-session calls to Sand | **Partial.** Typed runs, output tools, webhooks and resume (0.8.0), sandbox delete at the end (0.9.0), runs for a person (R-7, 0.10.0); Footing uses them. Orchestra does not call Agent Plane (orchestra 5.4.0), and AP-4 is open |
| 5. Pools, retention, governance | Sand pools and placement; retention contract; elevation check; break-glass; embedded chat | An agent runs on a team pool; an undeclared elevation makes an alert | **Not started.** Only the registry `pools.yaml` (§6) and run retention (`expiresAt`, 0.8.0). Sand has no pools, retention release or break-glass (`sand@0.34.0 docs/agent-host.md` §1) |

## 12. Open decisions

| ID | Question |
| --- | --- |
| AP-1 | **Decided (2026-12-04):** a new repository, `nquandt/agents`. Open: who approves its pull requests (CODEOWNERS for each agent folder is the proposal). Today (2026-12-13) `agents@d15c3d3 .github/CODEOWNERS` has a default owner and a line for `agent-sandbox`, none for `footing`. |
| AP-2 | Group checks: from the token's `groups` claim, or from Microsoft Graph (the claim has a limit on the number of groups)? Today (2026-12-13): the `groups` claim only; with a group overage a group entry gives no access (`agentplane@0.10.1 src/auth.ts`, `src/access.ts` `memberOf`). |
| AP-3 | **Decided (2026-12-04):** SQLite first (`bun:sqlite`, one instance). Move to Postgres before more than one replica. Changed (2026-12-14): SQLite only; no move to Postgres; more than one replica is not planned, see nquandt/sqliteless for the one-writer patterns. |
| AP-4 | Orchestra's personal lead sessions: drop them, or keep a narrow Sand path for a person's own sandbox? |
| AP-5 | Inference funding for agent sessions (roadmap item 3): one account for each agent, for each team, or for the platform? The Sand design (sand `docs/agent-host.md` §7) recommends that the agent identity pays through an Entra token. Today (2026-12-13): an administrator signs in a model login for each agent owner (`sand admin agent-login`, sand 0.18.0); a run for a person uses the person's logins (sand 0.33.0). Sand's direction (2026-12-11) is an `endpoint` provider with `entra` auth for the agent identity (`sand@0.34.0 docs/inference-gateway.md` §9). |
| AP-6 | When do we add real A2A behind the Switchboard tool, and which version of the protocol? |
| AP-7 | Retention: how long, who are auditors, and does Sand keep logs or export them? Open. Only run records have a retention today (7 days after the end, agentplane 0.8.0). |
| AP-8 | **Decided (2026-12-04), changed by [ADR 0008](adr/0008-each-product-deploys-alone.md):** Agent Plane deploys alone in `rg-agentplane`: its own registry, environment `agentplane-env`, one replica, SQLite and the agent registry on the Azure Files share `agentplane` (`/data`). Managed identity `agentplane-id` (client `<agentplane-id-client-id>`) has `AcrPull` on its own registry and the Sand app role `Sand.AgentHost`. Entra app "Agent Plane (POC)" (`<agentplane-app-id>`) (scope `AgentPlane.Use`, role `AgentPlane.Auditor`). A tag deploys it (`release.yml`, Entra app `agentplane-deploy`). Changed by [ADR 0016](adr/0016-images-in-ghcr.md) (Agent Plane 0.10.1): the image is `ghcr.io/nquandt/agentplane:<tag>`; there is no own registry and no `AcrPull` role. `nquandt/agents` publishes the registry to the share (`publish.yml`, Entra app `agents-publish`). |
