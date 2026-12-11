# Agent Plane: architecture and plan

Status: proposal, 2026-12-03; phases 0, 1 and the agent-owned runs of phase 4 are built (Agent Plane 0.9.3 runs in
the POC, [releases.md](releases.md); the state of each boundary is in [contracts.md](contracts.md)). Decisions:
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

## 9. What moves out of Sand

| Today in Sand (0.17.0) | Moves to | Stays in Sand |
| --- | --- | --- |
| `AgentIdentity.users` (who may use an identity) | Agent Plane: `invoke`, `maintainers` | — |
| `AgentIdentity.local` | Withdrawn: identities only on shared pools | Pool placement policy |
| `--identity` on `sand new`, `sand agent --new` | Agent Plane creates agent sandboxes | Deprecated, then removed |
| `sand identities` | Agent Plane: the agents you may invoke | Removed |
| Identity name → client ID, Git policies, App names | Generated from the definition into Sand settings, later read from Agent Plane | Token brokering, Git proxy, Azure forward, gateway agent tokens |
| A sandbox owner is always a person | Agent Plane owns agent sessions (`Sand.AgentHost`) | Owner kinds `user:` and `agent:`, actor apart from owner (roadmap item 2) |

## 10. Contracts

| Boundary | Contract | Status |
| --- | --- | --- |
| Registry → Agent Plane | YAML files, schema in `nquandt/agentplane`, checked by `agentplane check` | Exists (`nquandt/agents` publishes to Agent Plane's file share on a push to `main`) |
| Agent Plane → Sand | App role `Sand.AgentHost`; create a sandbox and session with owner `agent:<name>`; `x-sand-actor` on each command; read logs and events of owned sessions | Exists (Sand 0.19.1, [contracts.md](contracts.md)) |
| Services and Orchestra → Agent Plane | The run contract of [ADR 0013](adr/0013-agent-runs-typed-invoke-api.md): `POST /v1/runs` with input, actor, correlation ID → status; result; artifacts; log | Exists for agent-owned runs (Agent Plane 0.8.0); Orchestra does not use it yet |
| Agent Plane → Switchboard | Agent Plane as an MCP upstream; tools `<agent>__ask`; rules from definitions | Proposed |
| Switchboard → Agent Plane callers | Caller facts (`x-switchboard-*`, roadmap item 10); the callee checks invoke again | Proposed |
| Teams SDK → Agent Plane | Authenticated activities, channel bindings, threads, cards | Proposed |

## 11. Phases

| Phase | Work | Exit condition |
| --- | --- | --- |
| 0. Scaffold | Schema, loader, `agentplane check`, invoke and A2A decisions, read API (`GET /v1/agents`), Entra and dev auth, tests | Done when `bun test` passes and an example registry checks clean |
| 1. Agent sessions on Sand | Sand: `Sand.AgentHost`, owner `agent:`, actor apart (roadmap item 2), deprecate `--identity`. Agent Plane: conversation store, `POST /v1/agents/{id}/conversations`, relay of events and logs | Two people talk to one agent conversation; an unauthorized person is refused; no personal credential is used |
| 2. Agents as tools | Agent Plane MCP endpoint; Switchboard `group` attribute and rules from definitions | A person's harness calls `supply__ask` through Switchboard; a person outside the invoke group does not see the tool |
| 3. Teams and M365 Copilot | Teams SDK connector in Agent Plane | One agent in a channel and in private chat, with correct visibility |
| 4. Runs | The run contract for services and Orchestra ([ADR 0013](adr/0013-agent-runs-typed-invoke-api.md)); Orchestra invokes agents through it; decide personal leads (AP-4) | A service gets typed output from an agent run; Orchestra has no agent-session calls to Sand |
| 5. Pools, retention, governance | Sand pools and placement; retention contract; elevation check; break-glass; embedded chat | An agent runs on a team pool; an undeclared elevation makes an alert |

## 12. Open decisions

| ID | Question |
| --- | --- |
| AP-1 | **Decided (2026-12-04):** a new repository, `nquandt/agents`. Open: who approves its pull requests (CODEOWNERS for each agent folder is the proposal). |
| AP-2 | Group checks: from the token's `groups` claim, or from Microsoft Graph (the claim has a limit on the number of groups)? |
| AP-3 | **Decided (2026-12-04):** SQLite first (`bun:sqlite`, one instance). Move to Postgres before more than one replica. |
| AP-4 | Orchestra's personal lead sessions: drop them, or keep a narrow Sand path for a person's own sandbox? |
| AP-5 | Inference funding for agent sessions (roadmap item 3): one account for each agent, for each team, or for the platform? The Sand design (sand `docs/agent-host.md` §7) recommends that the agent identity pays through an Entra token. |
| AP-6 | When do we add real A2A behind the Switchboard tool, and which version of the protocol? |
| AP-7 | Retention: how long, who are auditors, and does Sand keep logs or export them? |
| AP-8 | **Decided (2026-12-04), changed by [ADR 0008](adr/0008-each-product-deploys-alone.md):** Agent Plane deploys alone in `rg-agentplane`: its own registry, environment `agentplane-env`, one replica, SQLite and the agent registry on the Azure Files share `agentplane` (`/data`). Managed identity `agentplane-id` (client `<agentplane-id-client-id>`) has `AcrPull` on its own registry and the Sand app role `Sand.AgentHost`. Entra app "Agent Plane (POC)" (`<agentplane-app-id>`) (scope `AgentPlane.Use`, role `AgentPlane.Auditor`). A tag deploys it (`release.yml`, Entra app `agentplane-deploy`). `nquandt/agents` publishes the registry to the share (`publish.yml`, Entra app `agents-publish`). |
