# 0007: Agent Plane owns agents; Sand is compute; Orchestra calls Agent Plane

**Status:** Proposed, 2026-12-03.

Status of the build (2026-12-13): Agent Plane is built and deployed (agentplane@0.10.1), and reads its definitions
from the registry repository `nquandt/agents` (agents@d15c3d3), but the ADR is still proposed. `Sand.AgentHost`
exists (sand@0.34.0 `src/contract/service.ts`). Not built: Orchestra does not call Agent Plane
(orchestra@5.4.0 `services/orchestra-control/src/app.ts`); Sand has no pools, break-glass or retention release
(sand@0.34.0 `docs/agent-host.md`).

## Context

- Sand owns sandboxes, sessions, harnesses, inference, credential brokering and agent identities ([README](../../README.md)).
  Its CLI and web UI make sandboxes for people, and its API makes sessions for services (Orchestra).
- [factory-identity.md](../factory-identity.md) §3 puts agent definitions in a "registry and policy domain" and
  says: "Make a separate service only when independent consumers, administration, or release and availability needs
  justify it." Roadmap item 15 asks where the registry lives.
- Several clients now need agents: a web UI, Teams and M365 Copilot (Teams SDK), Orchestra, Switchboard (an agent as
  a tool), embedded chats in internal apps, and people's own harnesses through A2A or MCP.
- [ADR 0006](0006-private-work-is-the-person-shared-work-is-the-agent.md) separates private work (a person) from
  shared work (an agent). The authority for shared work must not be the Sand CLI, which is a client for people.
- We want each layer replaceable: Agent Plane by Foundry hosted agents or Copilot Studio, Sand by another sandbox
  provider, Switchboard by Agent Gateway or LiteLLM.

## Decision

- **Make Agent Plane a product** (repository `nquandt/agentplane`). It owns:
  - the agent definitions, read from a registry in git;
  - the binding of each agent to its identities for each environment (Entra agent ID, GitHub App, Teams bot);
  - who may invoke, maintain and sponsor an agent;
  - the invocation APIs and channels (its web UI, Teams, M365 Copilot, A2A, embedded chats);
  - conversations: threads, actors, visibility, retention and search.
- **Keep the registry apart from Agent Plane.** Definitions are files in a git repository, changed by pull request.
  Agent Plane reads them. A replacement of Agent Plane generates its agents from the same files.
- **Sand is compute.** It owns sandboxes, pools, the move of a sandbox between pools, credential brokering into a
  sandbox, and the execution log of each session. The Sand CLI and Sand web are clients of the Sand API, for
  people. Agent Plane is another client.
- **Agent Plane is the only client that makes agent-owned sandboxes.** It uses a Sand app role for this (proposed
  name `Sand.AgentHost`) and sends the actor of each command. It uses the public Sand API, with no private path.
- **Orchestra calls Agent Plane, not Sand,** to run agents. Its calls are generic: invoke an agent and persona with
  an input, an actor and a correlation ID; read the events, result, artifacts and log of a run. Agents call
  Orchestra through Switchboard tools (`orchestra__*`), as ADR 0005 says.
- **One copy of each record.** Agent Plane keeps the conversation and references to Sand sessions. Sand keeps the
  execution log. Agent Plane reads it from Sand when needed and relays live events. Agent Plane checks access to
  agent data. Sand trusts Agent Plane for the sessions that Agent Plane owns.
- **Keep the name Sand** for the compute product. Separate the clients from the API in code.

## Consequences

- **Sand.**
  - A `Sand.AgentHost` app role. With it, a service can create a sandbox and session with the owner
    `agent:<name>` and an identity bound, and send `x-sand-actor` on each command. This builds on roadmap item 2 (bot session
    owner).
  - Pools: a backend with an owner and a placement policy. A pool that one person controls cannot host an agent
    identity.
  - A retention contract: the execution logs of agent-owned sessions stay until Agent Plane releases them, also
    after the sandbox is deleted.
  - The agent identity settings (`users`, `local`) move to Agent Plane. Sand keeps the binding of an identity to a
    sandbox and the brokering of its tokens.
  - The CLI and web client code moves apart from the control plane in the workspace.
- **Orchestra.** Dispatch of agent work moves from `Sand.Service` + `x-sand-on-behalf-of` to Agent Plane. Personal
  lead sessions need a decision: drop them, or keep a narrow Sand path for a person's own sandbox (open item AP-4 in
  [agent-plane.md](../agent-plane.md)). Roadmap item 14 (shared project leads with a bot owner) becomes "a lead is an agent
  in Agent Plane".
- **Switchboard.** Each agent can be an upstream tool (`<agent>__ask`), with rules generated from the agent
  definition. It needs a `group` match attribute (ADR 0006).
- **Roadmap item 15** is answered: the registry is a git repository, and Agent Plane is its first reader.
- **Harder.**
  - One more product to deploy and operate.
  - A run of an agent now crosses two services (Agent Plane and Sand). Correlation IDs must go through both.
  - Agent Plane's web UI must not become a second Teams. It shows agents, access, conversations, approvals and
    audit. Teams and M365 Copilot are where people talk to agents together.
