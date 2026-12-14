# Roadmap

The delivery stages of [docs/factory-identity.md](docs/factory-identity.md#10-delivery-stages). The work items are in
a private Azure Boards project (see [ADR 0002](docs/adr/0002-work-items-in-azure-boards.md)). This page is the overview; Boards is the source for
the state of each item. The Status columns were checked on 2026-12-13 against Sand 0.34.0, Switchboard 0.14.1,
Agent Plane 0.10.1, Footing 0.7.1 and Orchestra 5.4.0, and on 2026-12-14 again against Sand 0.35.0, Switchboard 0.15.0,
Agent Plane 0.11.0, Footing 0.8.0 and Orchestra 5.5.0, the versions in the POC ([docs/contracts.md](docs/contracts.md),
[docs/releases.md](docs/releases.md)). A citation with a version (`sand@0.34.0`) is of that version; each cited claim
still holds at the new version. Nothing is unreleased on `main` of a product.

## Stage 1: shared identity contracts (item 1)

Exit condition: two authorized actors contribute to one bot-owned session with no personal credentials; an
unauthorized actor is refused; Switchboard refuses a principal that the session does not prove.

### Sand (area `<project>\Sand`)

| Item | Work | Depends on | Status |
| --- | --- | --- | --- |
| 2 | Bot session owner, with actors apart from the owner | — | Built: the agent owner `agent:<identity>` of an agent host, and `x-sand-actor` (sand@0.18.0; sand@0.34.0 `docs/agent-host.md` §13) |
| 3 | Inference funding from a bot owner | item 2 | Partial: an administrator signs in a model login for the agent owner, `sand admin agent-login` (sand@0.18.0). The agent identity paying with an Entra token is a direction (sand@0.34.0 `docs/inference-gateway.md` §9) |
| 4 | Input version and `basedOn` check on session commands | — | Not built: "`basedOn` is not required at first" (sand@0.34.0 `docs/agent-host.md` §12) |
| 5 | Bot attribution for Git and GitHub work | item 2 | Partial: an agent sandbox uses the Git policy of its identity (a GitHub App installation token; sand@0.34.0 `docs/agent-identity.md`). The commit trailer `On-behalf-of: <actor>` is later work (sand@0.34.0 `docs/agent-host.md` §6) |
| 6 | Gateway relay: proof of session provenance | — (pair: item 8) | Not built (sand@0.35.0) |
| 7 | Bind the Switchboard profile (persona) to the session | item 6 (pair: item 9) | Not built (sand@0.35.0) |

### Switchboard (area `<project>\Switchboard`)

| Item | Work | Depends on | Status |
| --- | --- | --- | --- |
| 8 | Verify session provenance from Sand | item 6 | Not built (switchboard@0.15.0) |
| 9 | Sand interface: take the profile from Sand, not the path | items 8, 7 | Not built (switchboard@0.15.0) |
| 10 | Caller facts to upstreams (`x-switchboard-*`) | — | Built: opt-in `callerHeaders` on an upstream gives `x-switchboard-owner`, `-user`, `-interface` and `-profile` (switchboard@0.15.0, switchboard #20) |
| 11 | Grants with an expiry | — | Built: rule `expires`, reason `grant_expired`, check `rule_expired` (switchboard@0.15.0, switchboard #14 and #22) |
| 12 | Close the argument filter bypass | — | Built: switchboard@0.12.0 (`CHANGELOG.md`: overlapping rules with different argument filters are refused) |
| 13 | Audit records for agent credential and configuration changes | — | Built: switchboard@0.12.0 (`admin.credential.put`, `admin.credential.delete`, `admin.config.save`); switchboard@0.15.0 also `admin.credential.connect` (switchboard #13) and `admin.credential.delete_all` (switchboard #19) |

### Orchestra (area `<project>\Orchestra`)

| Item | Work | Depends on | Status |
| --- | --- | --- | --- |
| 14 | Shared project leads with a bot owner | items 2, 3 | Not built: a lead is person-owned, and shared project leads stay reserved (orchestra@5.5.0 `docs/architecture.md`) |
| 15 | Decide where the agent registry lives (ADR here) | — | Partial: [ADR 0007](docs/adr/0007-agent-plane-owns-agents.md) puts it in Agent Plane (still proposed); the registry is built there (agentplane@0.11.0 `src/registry/schema.ts`) |

The GitHub issues sand#151–156, switchboard#23–28 and orchestra#255–256 are closed, each with a link to its item.

## Stages 2 to 5

Not split into work items yet. Make an Epic for each stage when Stage 1 is near its exit condition. See the stage
table in [docs/factory-identity.md](docs/factory-identity.md#10-delivery-stages).

## Switchboard as a product ([ADR 0003](docs/adr/0003-switchboard-standalone-product.md), accepted)

A long-term track apart from the stages. It is not split into work items yet. ADR 0003 is accepted and the
standalone deployment is done (Switchboard 0.15.0 runs alone in `rg-switchboard`); make the two Epics in area
`<project>\Switchboard` when the remaining items are planned. Stage 1 items for Switchboard (items 8 to 13) stay where they are.

| Epic (to make) | Work | Source | Status |
| --- | --- | --- | --- |
| Switchboard: standalone deployment | Decisions SD-1 to SD-9, then phases 1 to 4: Switchboard deploys itself in full, stands up in its own resource group with its state moved, Sand moves to a gateway object, and the bundled mode is settled | [docs/switchboard-standalone.md](docs/switchboard-standalone.md) | Done: Switchboard deploys alone (switchboard@0.10.0, ADR 0008), Sand has no bundled mode (sand@0.19.0). A few steps of phases 1 and 3 stay open in the source |
| Switchboard: gateway research and decisions | One Issue for each open item SG-01 to SG-38 (identity and sign-in, tool exposure, skills, clients and distribution, governance, operations) | [docs/switchboard-gaps.md](docs/switchboard-gaps.md) | Open |

## Typed runs ([ADR 0013](docs/adr/0013-agent-runs-typed-invoke-api.md), accepted with amendments)

The foundation for services that call agents with typed input and output (first consumer: Footing). Not split into
work items yet. The agent-owned runs are built (Agent Plane 0.8.0 and later; Footing's judge uses them), and so are
runs for a person (Agent Plane 0.10.0 with Sand 0.33.0, R-7; Footing's Draft uses them); see
[contracts.md](docs/contracts.md). Make one Epic in each product area for the rest. The IDs are those of the ADR.

| Product | Item | Work | Needed by | Status |
| --- | --- | --- | --- | --- |
| Sand | S1 | Clone at a commit, with a depth | Both owners | Built: `repos: [{ repo, ref, depth }]` on `POST /v1/sessions` (sand@0.22.0, slice R1) |
| Sand | S2 | Input files before the harness starts | Both owners | Not built |
| Sand | S3 | Paths that the agent may write | Both owners | Not built |
| Sand | S4 | The harness and a tool profile (no shell, no web) for each session | Both owners | Not built (agentplane@0.11.0 `docs/runs.md`: "Sand has no tool profile yet") |
| Sand | S5 | A server deadline and a limit of turns | Both owners | Built: `limits: { timeoutSeconds, maxTurns }` (sand@0.23.0). Orchestra 5.5.0 sends `timeoutSeconds: 43200` |
| Sand | S6 | Export of named files and of the workspace diff to the caller | Both owners | Not built (Agent Plane's run artifacts are always 404) |
| Sand | S7 | A repository list and a read-only option for each sandbox (GIT-3, GIT-5) | Person-owned runs | Built: `policy.repositories` and `policy.git: "read"` (sand@0.32.0; `policy.git` sand@0.23.0). Orchestra 5.5.0 sends the policy (orchestra #8); Sand 0.35.0 still has `APP_RUN_POLICY_REQUIRED = false` |
| Sand | S8 | Usage of each session to the caller | Both owners | Partial: usage rows per session, `GET /v1/usage?session=` (sand@0.9.8); no usage in a run result |
| Sand | — | The service-caller path leaves preview | Person-owned runs | Not done: still preview (sand@0.35.0 `docs/service-callers.md`). Runs for a person go through the agent host instead (R-7, sand@0.33.0) |
| Agent Plane | A1 | The `run` block in the registry schema and `agentplane check` | Agent-owned runs | Built: `runPersonas` (agentplane@0.8.0) |
| Agent Plane | A2 | The run paths, `requestedBy`, correlation ID and metadata | Agent-owned runs | Built (agentplane@0.8.0; `docs/runs.md`) |
| Agent Plane | A3 | The service app role (`AgentPlane.Invoke`); service principals in invoke lists | Agent-owned runs | Built (agentplane@0.8.0) |
| Agent Plane | A4 | Output check against the schema; store of runs, outputs and artifacts | Agent-owned runs | Partial: output check and the store of runs and outputs (agentplane@0.8.0); artifacts wait for S6 |
| Agent Plane | A5 | The OpenAPI document of the run contract | Both owners (low-code callers) | Built: `GET /v1/openapi.json` (agentplane@0.8.0). From agentplane@0.11.0, with a token it also has the input, output and request schemas of each run persona that the caller may invoke (agentplane #16) |

Order: A1 to A4 first with what Sand has (default branch, output in the transcript); then S7 and S6, which Footing's
Propose needs most; then the rest.

## Agent Plane ([ADR 0006](docs/adr/0006-private-work-is-the-person-shared-work-is-the-agent.md) and [ADR 0007](docs/adr/0007-agent-plane-owns-agents.md))

The phases of [docs/agent-plane.md](docs/agent-plane.md#11-phases). ADR 0006 and ADR 0007 are still proposed, but
Agent Plane is built and deployed (0.11.0 in the POC, [releases.md](docs/releases.md)). Not split into work items
yet. When the ADRs are accepted, make one Epic for each phase. Agent Plane items go in a new area `<project>\AgentPlane`; Sand, Switchboard
and Orchestra items go in their own areas.

| Epic (to make) | Work | Relation to Stage 1 | Status |
| --- | --- | --- | --- |
| Agent Plane 0: scaffold | Registry schema, `agentplane check`, invoke and A2A decisions, read API (started 2026-12-03) | Answers item 15 | Done (agentplane@0.11.0 `README.md`, "What it has": the registry schema, `agentplane check`, the access checks of invoke and A2A). From agentplane@0.11.0 `check` refuses one Sand identity or Entra agent ID for two agents (agentplane #17) |
| Agent Plane 1: agent sessions on Sand | `Sand.AgentHost`, owner `agent:`, actor apart, deprecate `--identity`; conversation store and relay | Builds on items 2, 3 | Done: Sand side sand@0.18.0; Agent Plane side agentplane@0.11.0 `docs/design.md` "Next phases" (open there: a test against the real Sand agent host). agentplane@0.11.0 adds the questions of the agent in chats and threads (Sand E6, route `parent`; agentplane #18), not tested against a real Sand |
| Agent Plane 2: agents as tools | MCP endpoint, `<agent>__ask`, Switchboard `group` attribute, rules from definitions | Uses item 10 | Not built (agentplane@0.11.0) |
| Agent Plane 3: Teams and M365 Copilot | Teams SDK connector | Replaces Stage 2 "Orchestra (Teams adapter)" | Not built (agentplane@0.11.0 `README.md`: no Teams connector yet) |
| Agent Plane 4: runs | The run contract for services and Orchestra ([ADR 0013](docs/adr/0013-agent-runs-typed-invoke-api.md), accepted): A1 to A5 above; Orchestra invokes agents through it | Changes item 14 | Partial: typed runs are built (agentplane@0.8.0; runs for a person agentplane@0.10.0); Orchestra does not call Agent Plane (orchestra@5.5.0). agentplane@0.11.0 adds a run test form on the agent page of the web app (agentplane #19) |
| Agent Plane 5: pools, retention, governance | Sand pools, retention contract, elevation check, break-glass, embedded chat | — | Not built. Parts exist: the registry's pools file and a 7-day retention of runs (agentplane@0.8.0) |
