# Idea: agents as code, three ways to make one, and the system helps build the system

Status: idea, from the owner, 2026-12-08. Not planned and not a decision. Kept so that it is not lost. Revisit it
with the platform charter and before Agent Plane phase 4 ([ADR 0013](../adr/0013-agent-runs-typed-invoke-api.md)).

Since built (2026-12-13): the typed run contract that section 6 asks for, and run personas with input and output
schemas in the registry, exist in Agent Plane since 0.8.0 (agentplane@0.10.1 `docs/runs.md`; agents@d15c3d3
`agents/footing.yaml`). Footing's agent definition is in `nquandt/agents`, not in Footing's repository. Namespaces
and many publish points (section 4) are "Registrars" in [ADR 0015](../adr/0015-one-identity-model.md) decision 8:
proposed, not built. Agent Plane has no write API for agents (agentplane@0.10.1 `src/api.ts`).

## 1. Everything is configuration in git

- An agent, a persona, a run definition, a tool grant and (later) a workflow is a file in a git repository: YAML or
  JSON with a schema. People review it in a pull request. Tools and other agents read it.
- A definition shows its inputs, outputs, parameters, identity, connections and limits. Automation can use it
  without a person who explains it.
- What exists: the agent registry `nquandt/agents` (YAML, `agentplane check` in CI, published to Agent Plane) and
  Footing's agent definitions and tasks (footing `docs/specs/agent-host.md`, `docs/specs/agent-tasks.md`).

## 2. The triangle: three ways to make an agent

| Level | Who | What they make | How it is reviewed |
| --- | --- | --- | --- |
| Top (few decisions) | Anyone | An agent that is credentials and a persona, made in a UI | The UI opens a pull request with the YAML; an engineer reviews it |
| Middle (codify) | Engineers, or an agent for them | The YAML: personas, run personas with input and output schemas, grants, limits | Pull request and `agentplane check` |
| Bottom (primitives) | Teams like Footing | Their own harness or loop, built and deployed as a pinned artifact | Pull request on the code and the pin; supply-chain rules (see "Custom harness" below) |

The middle level matters most: each level above it writes YAML, and each level below it is named from YAML.

## 3. The system helps build the system

- A person says "I want an agent that does X". An agent (Claude, Copilot, or an agent in Agent Plane for making
  agents) writes the YAML.
- To do it well, that agent reads the system: the schema of a definition, the upstreams and tools that Switchboard
  has, the pools, the existing agents. Ways to give it this:
  - an MCP server of Agent Plane (list agents, schemas, check a definition, test it);
  - Switchboard's tool discovery for the tools that a grant would give;
  - or Agent Plane lists the Switchboard tools in its own MCP server.
- **Test before approval.** A draft definition runs in the dev environment, with the author as the only invoker,
  before the pull request merges. Open: what a draft may reach, and who pays.

## 4. Namespaces and many publish points

- Agents can be defined in the repository of the app that owns them (Footing defines its own), not only in
  `nquandt/agents`. Each repository publishes to Agent Plane.
- A namespace shows where an agent comes from and who owns its definition, for example `footing/reader` or
  `platform/docs-helper`.
- Open: who may publish into a namespace, and how two publish points cannot overwrite each other.

## 5. A personal agent with approval

- A person has a team or worker agent for daily work, with safe permissions, which runs on its own.
- A second agent (for example "Nick's agent") has wide permissions, near admin. The worker agent asks it to do a
  task. It asks the person to approve each sensitive tool call: an elicitation, or a remote "ask" tool that sends
  an email or a Teams message and waits.
- Tension with [ADR 0006](../adr/0006-private-work-is-the-person-shared-work-is-the-agent.md): work with a
  person's permissions is that person's work, and an identity must not run on compute that one person controls.
  This idea fits as "a person's profile with approvals", not as a shared agent. The approver is already one of the
  four facts of ADR 0006. Switchboard has no approval of destructive calls yet
  ([contracts.md](../contracts.md), "Not there").

## 6. Workflows are a different system, but they use the same definitions

- A workflow: a webhook brings data; a step transforms it and looks it up in a database; the agent gets it as its
  input; the agent makes a file; a step sends the file in an email. This is n8n-like and low-code.
- Workflows are not Agent Plane (Orchestra, n8n, Logic Apps or similar). They need the agent's definition to be a
  typed function: input schema, output schema, artifacts. That is ADR 0013's run contract.
- Workflows should be code too (a file in git), whatever the tool.

## 7. Custom harness (bottom of the triangle)

From the discussion of 2026-12-08: a team uploads a pinned artifact (an image by digest, built from a reviewed
commit) that holds its own loop. Sand runs it with a fixed contract: input files and `/run/input.json` before start,
`/run/output.json` and `/run/artifacts/` after, a local model endpoint and a local MCP endpoint (credentials outside
the sandbox), a deadline as a signal, progress as JSON lines. The built-in harness is one implementation of the same
contract. Open: supply chain, egress (`deny` by default), and whether Foundry hosted agents already do this.
