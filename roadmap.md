# Roadmap

The delivery stages of [docs/factory-identity.md](docs/factory-identity.md#10-delivery-stages). The work items are in
Azure Boards, project [Platform](https://dev.azure.com/nquandt/Platform/_boards/board/t/Platform%20Team/Issues)
(see [ADR 0002](docs/adr/0002-work-items-in-azure-boards.md)). This page is the overview; Boards is the source for
the state of each item.

## Stage 1: shared identity contracts ([AB#1](https://dev.azure.com/nquandt/Platform/_workitems/edit/1))

Exit condition: two authorized actors contribute to one bot-owned session with no personal credentials; an
unauthorized actor is refused; Switchboard refuses a principal that the session does not prove.

### Sand (area `Platform\Sand`)

| Item | Work | Depends on |
| --- | --- | --- |
| [AB#2](https://dev.azure.com/nquandt/Platform/_workitems/edit/2) | Bot session owner, with actors apart from the owner | — |
| [AB#3](https://dev.azure.com/nquandt/Platform/_workitems/edit/3) | Inference funding from a bot owner | AB#2 |
| [AB#4](https://dev.azure.com/nquandt/Platform/_workitems/edit/4) | Input version and `basedOn` check on session commands | — |
| [AB#5](https://dev.azure.com/nquandt/Platform/_workitems/edit/5) | Bot attribution for Git and GitHub work | AB#2 |
| [AB#6](https://dev.azure.com/nquandt/Platform/_workitems/edit/6) | Gateway relay: proof of session provenance | — (pair: AB#8) |
| [AB#7](https://dev.azure.com/nquandt/Platform/_workitems/edit/7) | Bind the Switchboard profile (persona) to the session | AB#6 (pair: AB#9) |

### Switchboard (area `Platform\Switchboard`)

| Item | Work | Depends on |
| --- | --- | --- |
| [AB#8](https://dev.azure.com/nquandt/Platform/_workitems/edit/8) | Verify session provenance from Sand | AB#6 |
| [AB#9](https://dev.azure.com/nquandt/Platform/_workitems/edit/9) | Sand interface: take the profile from Sand, not the path | AB#8, AB#7 |
| [AB#10](https://dev.azure.com/nquandt/Platform/_workitems/edit/10) | Caller facts to upstreams (`x-switchboard-*`) | — |
| [AB#11](https://dev.azure.com/nquandt/Platform/_workitems/edit/11) | Grants with an expiry | — |
| [AB#12](https://dev.azure.com/nquandt/Platform/_workitems/edit/12) | Close the argument filter bypass | — |
| [AB#13](https://dev.azure.com/nquandt/Platform/_workitems/edit/13) | Audit records for agent credential and configuration changes | — |

### Orchestra (area `Platform\Orchestra`)

| Item | Work | Depends on |
| --- | --- | --- |
| [AB#14](https://dev.azure.com/nquandt/Platform/_workitems/edit/14) | Shared project leads with a bot owner | AB#2, AB#3 |
| [AB#15](https://dev.azure.com/nquandt/Platform/_workitems/edit/15) | Decide where the agent registry lives (ADR here) | — |

The GitHub issues sand#151–156, switchboard#23–28 and orchestra#255–256 are closed, each with a link to its item.

## Stages 2 to 5

Not split into work items yet. Make an Epic for each stage when Stage 1 is near its exit condition. See the stage
table in [docs/factory-identity.md](docs/factory-identity.md#10-delivery-stages).

## Switchboard as a product ([ADR 0003](docs/adr/0003-switchboard-standalone-product.md), accepted)

A long-term track apart from the stages. It is not split into work items yet. ADR 0003 is accepted and the
standalone deployment is done (Switchboard 0.13.0 runs alone in `rg-switchboard`); make the two Epics in area
`Platform\Switchboard` when the remaining items are planned. Stage 1 items for Switchboard (AB#8 to AB#13) stay where they are.

| Epic (to make) | Work | Source |
| --- | --- | --- |
| Switchboard: standalone deployment | Decisions SD-1 to SD-9, then phases 1 to 4: Switchboard deploys itself in full, stands up in its own resource group with its state moved, Sand moves to a gateway object, and the bundled mode is settled | [docs/switchboard-standalone.md](docs/switchboard-standalone.md) |
| Switchboard: gateway research and decisions | One Issue for each open item SG-01 to SG-38 (identity and sign-in, tool exposure, skills, clients and distribution, governance, operations) | [docs/switchboard-gaps.md](docs/switchboard-gaps.md) |

## Typed runs ([ADR 0013](docs/adr/0013-agent-runs-typed-invoke-api.md), accepted with amendments)

The foundation for services that call agents with typed input and output (first consumer: Footing). Not split into
work items yet. The agent-owned runs are built (Agent Plane 0.8.0 and later; Footing's judge uses them, see
[contracts.md](docs/contracts.md)); make one Epic in each product area for the rest. The IDs are those of the ADR.

| Product | Item | Work | Needed by |
| --- | --- | --- | --- |
| Sand | S1 | Clone at a commit, with a depth | Both owners |
| Sand | S2 | Input files before the harness starts | Both owners |
| Sand | S3 | Paths that the agent may write | Both owners |
| Sand | S4 | The harness and a tool profile (no shell, no web) for each session | Both owners |
| Sand | S5 | A server deadline and a limit of turns | Both owners |
| Sand | S6 | Export of named files and of the workspace diff to the caller | Both owners |
| Sand | S7 | A repository list and a read-only option for each sandbox (GIT-3, GIT-5) | Person-owned runs |
| Sand | S8 | Usage of each session to the caller | Both owners |
| Sand | — | The service-caller path leaves preview | Person-owned runs |
| Agent Plane | A1 | The `run` block in the registry schema and `agentplane check` | Agent-owned runs |
| Agent Plane | A2 | The run paths, `requestedBy`, correlation ID and metadata | Agent-owned runs |
| Agent Plane | A3 | The service app role (`AgentPlane.Invoke`); service principals in invoke lists | Agent-owned runs |
| Agent Plane | A4 | Output check against the schema; store of runs, outputs and artifacts | Agent-owned runs |
| Agent Plane | A5 | The OpenAPI document of the run contract | Both owners (low-code callers) |

Order: A1 to A4 first with what Sand has (default branch, output in the transcript); then S7 and S6, which Footing's
Propose needs most; then the rest.

## Agent Plane ([ADR 0006](docs/adr/0006-private-work-is-the-person-shared-work-is-the-agent.md) and [ADR 0007](docs/adr/0007-agent-plane-owns-agents.md))

The phases of [docs/agent-plane.md](docs/agent-plane.md#11-phases). ADR 0006 and ADR 0007 are still proposed, but
Agent Plane is built and deployed (0.9.3 in the POC, [releases.md](docs/releases.md)). Not split into work items
yet. When the ADRs are accepted, make one Epic for each phase. Agent Plane items go in a new area `Platform\AgentPlane`; Sand, Switchboard
and Orchestra items go in their own areas.

| Epic (to make) | Work | Relation to Stage 1 |
| --- | --- | --- |
| Agent Plane 0: scaffold | Registry schema, `agentplane check`, invoke and A2A decisions, read API (started 2026-12-03) | Answers AB#15 |
| Agent Plane 1: agent sessions on Sand | `Sand.AgentHost`, owner `agent:`, actor apart, deprecate `--identity`; conversation store and relay | Builds on AB#2, AB#3 |
| Agent Plane 2: agents as tools | MCP endpoint, `<agent>__ask`, Switchboard `group` attribute, rules from definitions | Uses AB#10 |
| Agent Plane 3: Teams and M365 Copilot | Teams SDK connector | Replaces Stage 2 "Orchestra (Teams adapter)" |
| Agent Plane 4: runs | The run contract for services and Orchestra ([ADR 0013](docs/adr/0013-agent-runs-typed-invoke-api.md), accepted): A1 to A5 above; Orchestra invokes agents through it | Changes AB#14 |
| Agent Plane 5: pools, retention, governance | Sand pools, retention contract, elevation check, break-glass, embedded chat | — |
