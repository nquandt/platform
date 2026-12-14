# Factory identity model and Teams SDK integration

Status: cross-product proposal for Sand, Orchestra and Switchboard. It records the agreed product direction. It is
not a claim of shipped functionality, a final API, or permission to deploy.

| | |
| --- | --- |
| First written | 2026-12-02, against Sand 0.10.0, an Orchestra v4 checkout, and no inspection of Switchboard |
| Revised | 2026-12-03, against Sand 0.13.0 (`e90805a`), Switchboard 0.5.0 (`6c84872`), Orchestra `main` v5 (`1380568c`) |
| Current state of each boundary | [contracts.md](contracts.md) |
| Status of the build | 2026-12-13, against Sand 0.34.0, Switchboard 0.14.1, Orchestra 5.4.0 and Agent Plane 0.10.1: dated notes in sections 2, 3, 4, 8, 9, 10 and 12 |

**What the revision changed.** The Sand → Switchboard path now exists, and section 3 describes Switchboard from its
code. The Orchestra evidence comes from v5, which has none of the factory concepts; in this proposal they are new
work. Section 2 maps the terms of the proposal to the terms of the products. Section 4 marks each invariant with
its status. Section 10 gives the Stage 1 work for each product. Section 12 records two partial answers.

**Since then (2026-12-13).** The registry, agent definitions, personas and agent conversations are now a product of
their own, Agent Plane ([ADR 0007](adr/0007-agent-plane-owns-agents.md), [agent-plane.md](agent-plane.md); where
the two pages disagree, agent-plane.md applies). Sand has an agent owner `agent:<identity>` for the sessions of an
agent host, with the actor apart (sand 0.18.0). Orchestra 5.4.0 still has none of the factory concepts and does not
call Agent Plane. Each section below keeps its text; the dated notes give the status.

## 1. Direction

Teams should be able to define agents, give them bounded access, apply personas for functional roles, and compose
those roles into software factories. People should use the same agents through Orchestra, Teams and Microsoft 365
Copilot, with no replacement of the agent runtime.

The default factory uses one team or product agent with several bounded personas. Cross-team work composes agents.
Operations that need independent credential boundaries or separation of duties use separate identities.

Decisions:

1. Use **Teams SDK** for the Microsoft integration and the collaborative experiences.
2. Agents are independent of projects. A project can have several agents. An agent can take part in several
   projects, or run without one.
3. Agent identity sets accountability and the maximum access envelope. Personas narrow that envelope; they are not
   only prompts.
4. Projects give work context. Factories define how work progresses. Neither owns the agent's identity.
5. Agent definitions belong to a platform-level registry and policy domain. A separate domain does not require a new
   deployed product at first.
6. Orchestra owns factory workflows and project assignments. Sand owns execution, sessions, inference and
   credential boundaries. Switchboard is the MCP gateway, not an inference router.
7. Shared work has a non-human owner, and records the human actors and approvers apart. It must not run under the
   personal credentials of the first participant.
8. Identity is shared across executions. Private context, project knowledge and session memory are not shared
   automatically.
9. *(New in the revision.)* The execution identity binding of an agent is a Sand **agent identity** (a Microsoft
   Entra Agent ID, one for each team and environment; sand `docs/agent-identity.md`). Do not make a second
   identity mechanism.

## 2. Vocabulary

| Concept | Meaning |
| --- | --- |
| Agent definition | Stable logical identity, purpose, sponsor, lifecycle, maximum grants, available personas and runtime defaults. Not a process that runs all the time. |
| Execution identity binding | The non-human principal for one environment, used for external work. One logical agent need not use the same credentials in development and production. In Sand: an agent identity. |
| Persona | Functional role with instructions, allowed capabilities, model and harness defaults, and approval requirements. It cannot widen the agent's grants. |
| Project | Goals, resources, knowledge, participants and operating constraints. Resources include more than repositories. |
| Project assignment | The explicit relation of an agent to a project: purpose, permitted personas, context access and more restrictions. An assignment does not grant every resource of the project. |
| Factory definition | Intake, stages, dependencies, role requirements, artifact contracts, gates, budgets and completion criteria. |
| Factory role binding | A factory slot bound to an agent and persona, tool implementations, and narrower resource and action scopes. |
| Factory run | One durable execution of a factory for a work item or event, with the stage state and references to artifacts and sessions. |
| Session | One isolated discussion or execution with an owner, actors, context, effective grants, and an optional project. In Sand: a chat session. |
| Approval request | A pending decision about one concrete operation or pinned artifact. Orchestra shows it to people as a needs-you card; Teams shows it as an adaptive card. *(The first version said "approval card".)* |
| Channel binding | An approved Teams or Copilot conversation entry point, mapped to an agent and persona, and optionally to a project or factory. |

```text
Agent definition ── has ──> Personas
       │
       ├── assigned to ──> Project A
       ├── assigned to ──> Project B
       └── invoked without a project

Factory role + Agent/Persona + Scope
       │
       └── executes for a Factory run ──> Isolated session(s)
```

A factory role is a slot; a persona is a reusable implementation of that slot. Do not make personas of personas.
Resolve defaults and restrictions into one execution policy that a person can inspect.

A cross-cutting agent can have approved resource grants without membership in every project that it reads. Access
and participation are different relations. A session without a project still needs an explicit authorized scope; it
is not unrestricted.

### Terms in the products

The products already use some of these words. Where the meaning differs, the product meaning applies inside that
product, and this table maps it.

| Product term | Product | Meaning | Relation to this proposal |
| --- | --- | --- | --- |
| Agent identity | Sand | An Entra Agent ID with no credential; one for each team and environment. Its sponsor is recorded in Entra. Settings name the people who may use it. | The execution identity binding. Sand forbids "profile" and "persona" as names for an identity. |
| Owner, `x-sand-principal` | Sand, Switchboard | `user:<object ID>`, or `agent:<identity>` for a sandbox with an agent identity. | The principal for rules and credentials at the gateway. A bot owner of a session exists since sand 0.18.0: an agent host (Agent Plane) makes sessions with the owner `agent:<identity>` (`sand@0.34.0 docs/agent-host.md` §3). |
| Profile | Switchboard | A named narrowing of the rules, from the path `/mcp/<profile>`. | Candidate mechanism for persona restrictions at the gateway, but the caller chooses it today. See section 4. |
| Labels | Sand, Switchboard, Orchestra | Key and value pairs on a Sand session. Switchboard rules can match `label.<key>`; Orchestra finds capabilities by `orchestra.*` labels. | Carries project and factory context. Sand sets them; the sandbox cannot. |
| Capability | Orchestra | A row that lets one session use Orchestra tools for one project, person and work item, for 12 or 24 hours. | The nearest existing thing to an effective grant for a session, for Orchestra tools only. |
| Lead, delegation | Orchestra | A person's lead session for a project plans and delegates to child sessions. A person approves a proposed delegation. | A coordinator in section 4. Leads belong to a person; "shared project leads" are reserved. |
| Needs-you card | Orchestra | A person must act: `return_limit`, `timed_out`, `dispatch_held`, `sand_grant`. | Where an approval request appears in Orchestra. |
| Factory, stage, role, gate | Orchestra v4 (archived) | v4 defined them, and banned "persona" and "bot". v5 has none of them. | v4 terms do not bind. This proposal defines them again. |

## 3. Product boundaries

| Component | Owns | Does not own |
| --- | --- | --- |
| Agent registry and policy domain | Definitions, sponsors, personas, identity bindings, maximum grants, entitlement to invoke and configure, versions, retirement | Project backlogs, factory progression, sandbox execution |
| Orchestra | Projects, assignments, factories, role bindings, work items, dependencies, artifacts, participant authorization, gates, budgets, project knowledge | Agent loop, sandbox credentials, a second execution transcript |
| Orchestra's Teams integration | Teams SDK endpoint, authenticated channel events, installation and publication mappings, threads, cards, mentions, notifications, Copilot presentation, delivery state | Shell tools, execution of repository code, a separate prompt queue |
| Sand | Isolated execution, session state, harness connection, lifecycle and recovery, inference, execution identity binding, credential brokering, egress controls, the relays to gateways | Projects, factory stages, team backlogs, Microsoft collaboration semantics |
| Switchboard | MCP discovery and calls, rules for downstream tools, upstream credentials, connector access, the audit of tool calls | Inference routing, factory progression, project ownership |

**Switchboard today** (switchboard@0.5.0; details in [contracts.md](contracts.md)):

- It authenticates four kinds of caller: Sand's relay, a person, an agent identity, and dev.
- It keys its rules and credentials on an owner principal (`user:`, `agent:`).
- It filters discovery, and checks every call again, also a call through `call_tool`.
- It fails closed, and gives a reason code for each denial.
- It has tiers (read, write, destructive) and argument filters.
- It audits each call, and keeps no reusable credential in the sandbox.
- It does **not** have:
  - a persona or project concept
  - grants by resource and operation
  - grants with an expiry
  - an outside policy authority
  - attribution of the person to the upstream
  - approval of destructive calls
  - write receipts

  Still true at switchboard 0.14.1 (2026-12-13), with one change: since 0.12.0 Switchboard refuses a configuration
  where rules with overlapping callers open the same upstream with different argument filters, and it audits the
  admin changes of an agent identity's credential (`switchboard@0.14.1 CHANGELOG.md`, 0.12.0).

**Orchestra today** (orchestra `main`, v5):

- It has projects, work items with dependencies, manual dispatch, leads and delegation, capabilities, needs-you
  cards and project memory.
- It runs no runtime of its own; Sand runs all sessions.
- It has no factories, stages, personas, role bindings, gates, budgets, artifacts, Teams integration or agent
  registry. The Orchestra rows in the table above are new work.
- Still true at orchestra 5.4.0 (2026-12-13): leads are `owner_kind = 'person'` and shared project leads remain
  reserved (`orchestra@5.4.0 docs/architecture.md`); Orchestra does not call Agent Plane
  (`services/orchestra-control/src/app.ts`).

The registry can start as a bounded module and API next to Orchestra. Its identifiers and contracts must work
without a project. Make a separate service only when independent consumers, administration, or release and
availability needs justify it. Do not make another credential store or authorization convention by default.
*(2026-12-13: the registry is in Agent Plane, not next to Orchestra: [ADR 0007](adr/0007-agent-plane-owns-agents.md),
`agents@d15c3d3`, schema `agentplane@0.10.1 src/registry/schema.ts`.)*

The Teams adapter can deploy on its own for ingress and SDK compatibility, and still belong to Orchestra. Keep it
outside the sandboxes.

```text
Teams / Microsoft 365 Copilot / Orchestra UI
                      │
           Channel adapter where needed
                      │
       Orchestra authorization and work routing
               │                 │
       Agent registry/policy     Factory state and project knowledge
               │
        Sand session / runtime
             │           │
      Sand inference   Switchboard MCP gateway
                         │
           Databricks / Power BI / Datadog / ServiceNow / PR APIs / ...
```

Sand's Git and identity proxies stay the path for access that is not MCP. Switchboard does not replace every
credential boundary.

## 4. Authorization and identity invariants

Three decisions must be made on the server:

1. May this actor invoke this agent and persona?
2. May the agent take part in this project or conversation?
3. May this session do this operation on this resource, and may its result go to the destination audience?

For a scoped operation:

```text
Effective permission = Agent grants
                     ∩ Persona restrictions
                     ∩ Assignment restrictions, when applicable
                     ∩ Explicit session scope
                     ∩ Platform policy
```

Actor entitlement is a separate check. An agent may have downstream access that a person does not have; the
permission to invoke or approve that use must be explicit. A valid channel request does not prove downstream
authorization or an OAuth delegated grant.

| Invariant | Status today |
| --- | --- |
| Enforce persona restrictions at tool and credential boundaries. Instructions and hidden tools are not security controls. | **Partial** (2026-12-13). Agent Plane has personas (`agentplane@0.10.1 src/registry/schema.ts`). For a run, the persona's `capabilities` become the Sand session policy, which Sand enforces in the Git proxy (agentplane 0.8.0, sand 0.23.0 R-15). The persona's `switchboardProfile` is not sent: Sand's session has no field for it (`agentplane@0.10.1 src/sand.ts`), and Switchboard still takes the profile from the path (`switchboard@0.14.1 docs/design.md`). |
| Filter MCP discovery and authorize every MCP call. Bind grants to an authenticated session, not a name that the agent supplies. | **Partial.** Switchboard filters and checks every call. The session comes from `x-sand-session`, which Switchboard trusts from any `Switchboard.Relay` caller; nothing proves the session. |
| Scope capabilities by resource and operation, not only by MCP server name. | **Partial.** Tiers and argument filters exist. Since switchboard 0.12.0 a configuration where a second matching rule would make a filter useless is refused. There are no grants by resource and operation. |
| Prevent shell or API paths that go around Switchboard. | **Partial.** Sand's egress proxy and Git proxy control a sandbox with the credentials outside. Verify each connector that has a non-MCP path. |
| Missing grants fail closed. Never fall back to a participant's credentials. | **Exists** in Switchboard (`no_rule`, `credential_missing`). Sand never gives a service an agent identity. |
| Store the policy and definition version of a session. Check current entitlement and revocation at each protected operation. | **Partial.** Switchboard reads the current configuration version on every call, but it does not record it on the session. |
| Distinguish work owner, human actor, approver and service caller. External writes use the agent identity, with human attribution where possible. | **Partial.** Sand records the prompt `author` and the owner; for an agent host, `x-sand-actor` on each change (sand 0.18.0) and the `x-via` service chain (sand 0.33.0). Switchboard audits owner and person, but `managed-identity` and `github-app` upstreams see one shared identity with no person. |
| Shared inference uses approved team or platform funding. | **Partial** (2026-12-13). Every Sand session uses its owner's model logins. An agent owner has its own model login, which an administrator signs in (`sand admin agent-login`, sand 0.18.0), never a person's. Orchestra has no project inference account. |
| An approval authorizes one concrete operation or pinned artifact, by an authorized responder, with a stable request ID. | **Partial.** Sand approvals: the first answer wins, a closed request gets 409. Switchboard has no approval step yet. |
| A coordinator starts approved role bindings and reads permitted results without every downstream grant. | **Partial.** An Orchestra lead delegates through capabilities and gets no child grants. The lead belongs to a person. |
| Read-only security research means no changes to inspected assets. Notifications and ticket writes are separate capabilities. | **Proposed** (as policy). The tiers support it. |
| Logical identity continuity does not require credential reuse across environments. | **Exists.** Sand has one agent identity for each team and environment, and one blueprint for each environment. |

## 5. Context and collaboration

### Shared Teams channels

An approved binding selects an agent, a persona, an optional project and a response policy.

- A top-level post starts an independent discussion session; replies continue it.
- Record each participant as an actor. Do not use the personal session of the first author as the owner of shared
  work.
- A dedicated agent channel can start work on each new post. A general channel can start work on a mention.
- Receiving context and responding are separate policies. A passive observation must not make model work.
- Read only approved channels and threads for the context. Reconcile missing events and relevant edits and
  deletions. Do not treat partial history as complete.
- Publish progress, approvals and results into the discussion. Factory stages can have separate execution sessions
  under that discussion.
- Keep the discussion binding after compute stops. A follow-up resumes durable work, or starts an explicitly linked
  execution.

Microsoft documents `channelData.replyChain.id` as the thread root where supported, together with the chat or
channel ID. Treat `conversation.id` as opaque. New threading capabilities are preview; prove them with a pinned SDK
and the target clients.

Unmentioned channel messages need resource-specific consent such as `ChannelMessage.Read.Group`. That permission is
for the whole team, not a wall around one channel. Apply allow lists of channels in the application, and disclose
observation and retention. Teams does not deliver messages of other bots this way; reconciliation can need a Graph
history reader.

Start with standard Teams channels. Private and shared channels need separate validation; Microsoft documents limits
on posts in private channels.

### Private Teams and Copilot conversations

The same agent definition can be used in private, with no history shared with other users or projects.

- Authorize private ownership on the server. A user ID from the browser does not prove ownership.
- Show the active persona. Make its selection explicit.
- A persona change starts a separately scoped context by default. Removing a tool does not remove sensitive data
  already in memory or files.
- Sharing publishes an authorized summary or artifact, never the private transcript by default.
- Do not assume that Teams and Copilot conversation IDs name the same session. Continuation across surfaces needs
  an explicit authorized mapping or session selection.

### Project and agent knowledge

A stable identity is not a global memory. Project knowledge follows project authorization. A cross-project agent
must not combine or disclose everything that it can read. Keep private, project and explicitly shared agent
knowledge apart, including files, summaries and tool results. Orchestra v5 has project memory (`memory_add`); its
"Knowledge" tab is not built. Orchestra's `main` (not released) adds a read path: `GET /v1/projects/{id}/memory` for
project members, and the agent tool `memory_list`.

Permission to retrieve evidence does not always permit posting it to every reader of a channel. The destination
audience is part of the release decision.

## 6. Factory scenarios

### A. Warehouse feature factory: one agent, several personas

A warehouse project has an infrastructure repository, a web application repository, and approved product and
architecture knowledge.

```text
Work item → Refinement → Implementation → Verification → Review → Merge/release gate
```

| Role | Scope and output |
| --- | --- |
| Refiner | Read the item, relevant source and project knowledge; write a bounded brief |
| Implementer | Change an isolated checkout and push permitted work branches; give a pinned change |
| Verifier | Run approved checks and capture evidence; no production writes |
| Reviewer | Read the pinned change and evidence in a fresh context; return findings |
| Publisher | Publish approved results through narrowly scoped operations |

All roles can use the Warehouse Agent with different personas. A fresh reviewer context reduces inherited reasoning,
but it is not an independent identity. Use a separate reviewer agent if stronger separation is necessary.

### B. Warehouse incident factory: same agent, different bindings

```text
Alert/Teams post → Triage → Diagnosis → Proposal → Approval → Execution → Verification
```

Triage and diagnosis use approved telemetry and deployment reads. A proposer returns a concrete remediation. An
executor gets only the authorized operation scope. A verifier checks the resulting state. Each discussion stays
isolated; the software delivery factory does not get incident privileges because it uses the same agent.

### C. Shared infrastructure change: several agents

A warehouse change needs application work and shared platform work. Warehouse and Platform agents fill separate
roles, return pinned artifacts, and pass integration verification and owner gates.

Do not widen the warehouse identity to do a platform task. Orchestra submits bounded work and routes the results;
A2A is not necessary.

### D. Cross-cutting security assessment

A security agent can fill a release-assessment role across projects, or run an independent CVE research factory.
Each assessment narrows the agent's broad read grants to the relevant assets. Findings go only to authorized
audiences. A ticket is a separate grant; code changes stay forbidden.

The agent does not need hundreds of project assignments to use a centrally approved read grant.

### E. Production release with separate identities

A Development Agent proposes changes; a Production Operator Agent does approved deployments; an Audit Agent reads
evidence. Use separate execution identities where shared credentials or revocation domains break separation of
duties. Do not rely only on a deployment persona inside the broad envelope of a development identity.

## 7. Plug-and-play factories

A factory template declares the capabilities and artifact contracts that it needs, not vendors or agent names.
Teams bind roles to agents and personas, and to tools from Switchboard or from Sand's other access paths.

For example, an incident template needs a telemetry reader, a deployment-state reader, a remediation proposer, an
approval gate and an outcome verifier. Different teams can bind different observability tools if their semantics
and output contracts meet the requirements. MCP transport alone does not make tools interchangeable.

Activation must validate bindings, capabilities, resource scopes, artifact compatibility, approval authorities and
budgets before unattended execution starts. Runtime failures still need explicit stage outcomes.

Factory progression must be durable outside the LLM context. Persist stage attempts, dependencies, artifacts and
gates. Agent output is evidence; it does not bypass transition rules. A retry of a stage must not repeat an
uncertain external effect. Use idempotency for each operation, and an explicit unresolved-effect state where
necessary. Orchestra v5 already has the patterns to reuse: transitions and audit in one transaction, event receipts,
and tool receipts keyed by capability and client ID.

## 8. Integration contracts

These are responsibilities, not final endpoint or schema names. The current state is in
[contracts.md](contracts.md).

| Boundary | Required contract | Status |
| --- | --- | --- |
| Registry/policy → consumers | Stable agent and persona IDs, versioned definitions, identity bindings for each environment, entitlement and effective-grant resolution | Partial (2026-12-13): Agent Plane has the agent and persona IDs, identity bindings and the invoke check (`agentplane@0.10.1 src/registry/schema.ts`, `src/access.ts`, `GET /v1/agents`); definitions are versioned by git only, and there is no effective-grant resolution |
| Orchestra → Sand | Start and resume work with a non-human owner, validated actor attribution, approved runtime, bounded policy, funding and correlation IDs | Partial: Orchestra uses a person owner only (`Sand.Service` + `x-sand-on-behalf-of`, orchestra 5.4.0). The non-human owner exists for an agent host (`Sand.AgentHost`, sand 0.18.0), which Agent Plane uses and Orchestra does not |
| Sand → Switchboard | Prove execution and session provenance with no reusable gateway credential in the sandbox | Partial: the relay exists and nothing reusable is in the sandbox; the headers are trusted, not proved |
| Policy authority → Switchboard | Resolve resource and action grants, with expiry and revocation. Labels and names from the agent are not authorization. | Proposed: grants come only from Switchboard's own configuration |
| Teams adapter → Orchestra | Normalize authenticated events, authorize actors and bindings, deduplicate input, submit durable work | Proposed |
| Orchestra/Sand → Teams adapter | Deliver ordered progress and results, and concrete approval requests, with durable delivery state and the correct destination | Proposed |

Use the existing authorization conventions. Sand's gateway relay (`SAND_GATEWAYS`, `auth.kind: "entra"`) is now the
Sand → Switchboard path, not only a candidate. Sand's service relay with `Orchestra.SandRelay` is the Sand →
Orchestra tools path.

Sand stays the authority for execution sessions, transcripts and command receipts. Orchestra owns project knowledge
and factory state. The adapter stores channel bindings, inbound receipts, cursors and outbound delivery state; it
must not make a competing transcript or prompt queue.

Persist admission before you acknowledge an incoming event. Long work continues asynchronously; it must not depend
on an open webhook. Deduplicate retries and use an outbox for results. Streaming, progress and final messages in a
channel need serialized delivery and verification on pinned clients.

## 9. Evidence

### Sand (0.13.0)

- `docs/requirements.md` puts projects, orchestration and review workflows above Sand.
- `docs/agent-identity.md`: an agent identity is an Entra Agent ID, one for each team and environment, one
  blueprint for each environment. The settings name the people who may use an identity. A sandbox has one identity
  or none.
- `docs/service-callers.md`: a service acts for a person (`via`). `src/control/service.ts:2494-2496` refuses an
  agent identity, `env` and `egress` from a service. `src/control/sessions/api.ts:650` makes the calling person the
  owner. Do not go around these limits to simulate team ownership.
- `docs/next-version-topics.md` §8 (decisions of 2026-11-30): a session has one owner, a person or a bot; a
  person session is never shared; multiplayer uses bot sessions with project inference; actor apart from owner;
  `basedOn` input versions. Decided, not built. *(2026-12-13: that file is not in the public Sand repository. The
  owner and actor rules are built as the agent host: `sand@0.34.0 docs/agent-host.md` §3 and §5; `basedOn` is not
  required, §12.)*
- `docs/mcp.md`, "Gateways" (0.11.0–0.13.0): `SAND_GATEWAYS`, `x-sand-principal`, `tokenResources`, `?load=`
  tool patterns, Switchboard deployed by default with its own Key Vault.
- `docs/ui-architecture.md:609`: the earlier team-agent proposal is not built.

### Switchboard (0.5.0)

- `docs/design.md`: interfaces, the Sand relay, "Orchestra (later)", and "Next" (direct sign-in, write receipts,
  approval for destructive tools).
- `docs/rules.md`, `src/policy.ts`: rules, tiers, profiles, argument filters, denial reasons.
- `docs/mcp-credentials.md`, `src/credentials.ts`, `src/tokens.ts`: credential kinds, owners, agent upstream
  tokens.
- `src/auth.ts`: the adapters; a profile comes from `/mcp/<profile>`.

### Orchestra (v5, `main` `1380568c`)

- `docs/architecture.md`: projects with owner, member and viewer roles; work items and dependencies; manual dispatch
  through `HttpSandApi` with `Sand.Service` and `x-sand-on-behalf-of`; leads with `owner_kind = 'person'` and
  "shared project leads remain reserved"; agent tools at `/sand-relay/mcp` with capabilities; the global event
  feed.
- No ADRs in v5. The v4 ADRs, glossary and invariants are archived on the tag `orchestra-v4-final`; they are
  background, not current design.

### Local examples

Two local experiments were inspected for the first version, on a different computer:

- `agentone`: a Microsoft 365 Agents SDK Activity endpoint.
  - Its manifest is personal-only.
  - It refuses production channel turns until a thread reader exists.
  - Its conversation state is in memory.
- `agenttwo`: Microsoft Agent Framework and Foundry Responses hosting, with a development Activity bridge.

Reuse their architectural lessons, not their runtimes. Teams SDK adoption does not need Foundry hosting or another
agent loop.

### Microsoft SDK choice

- The [Teams SDK overview](https://learn.microsoft.com/en-us/microsoftteams/platform/teams-sdk-overview) says that
  Teams SDK agents can run in Teams and Microsoft 365 Copilot. It documents threads, mentions, cards, citations,
  feedback and authentication.
- [Custom engine agents](https://learn.microsoft.com/en-us/microsoft-365/copilot/extensibility/overview-custom-engine-agent)
  also lists both surfaces. Compatibility does not mean the same features, the same context, or inherited
  downstream permissions.
- The [Agent 365 SDK](https://learn.microsoft.com/en-us/microsoft-agent-365/developer/faq) is a different
  integration, for governance of existing agents. It is not the basic Teams SDK connection. Assess its licensing
  and preview prerequisites separately.

## 10. Delivery stages

The Microsoft adapter is only one part. Shared ownership, persona enforcement, durable delivery and
audience-aware authorization are the main platform work. The work items for each stage are in
[roadmap.md](../roadmap.md) and in Azure Boards.

| Stage | Lead | Deliverable and exit condition |
| --- | --- | --- |
| 1. Shared identity contracts | Sand, Switchboard, Orchestra | See below. Two authorized actors contribute to one bot-owned session with no personal credentials; an unauthorized actor is refused; Switchboard refuses a principal that the session does not prove. |
| 2. Microsoft vertical slice | Orchestra (Teams adapter) with Sand | One warehouse agent, one read-only persona, one standard Teams channel and private Copilot chat. Real publication, thread isolation, durable bindings, recovery, and private and shared authorization are shown. |
| 3. Configurable definitions | Registry domain and Orchestra | Sponsors, personas, assignments, resources, channel bindings, budgets, retention and publication status. Creation, granting and publication are separate audited operations. |
| 4. Factory composition and writes | Orchestra with the enforcement owners | Role bindings, artifact contracts, durable gates, code, review and operational roles, and concrete approval requests. Denied actions and uncertain external effects cannot bypass policy through retries. |
| 5. Broader tools and governance | Switchboard, Orchestra, registry domain | More connectors, scheduled work, cross-project security agents, optional Agent 365 governance. Each capability has an explicit scope and verified enforcement. |

Status of the build (2026-12-13): **Stage 1 is partial.** Two actors contribute to one agent-owned session with no
personal credential through Agent Plane threads (agentplane 0.6.0 on sand 0.18.0); Switchboard does not yet refuse a
principal that the session does not prove (the Stage 1 lists below). **Stage 2 is not started** (no Teams connector,
`agentplane@0.10.1 README.md`). **Stage 3 is partial:** Agent Plane's registry has sponsors, personas, invoke and
maintain lists, and changes by reviewed pull request (`agents@d15c3d3`); assignments, channel bindings, budgets and
publication status do not exist. Stages 4 and 5 are not started.

### Stage 1 work for each product

**Sand**

- A bot (non-human) session owner, with the access rule of `docs/next-version-topics.md` §8: an actor uses a bot
  session only if the bot's service authorizes that actor. **Exists** (sand 0.18.0, agent host; Agent Plane
  authorizes the actor).
- The actor of each command, recorded apart from the owner. Per-actor approval records. **Exists** for the actor
  (sand 0.18.0, `x-sand-actor`, `prompts.author`); per-actor approval records not verified.
- Inference funded by the bot owner, not by a person's login. **Partial:** a model login for the agent owner
  (sand 0.18.0); no team or platform funding.
- The input version and the `basedOn` check on all commands. **Proposed:** not required
  (`sand@0.34.0 docs/agent-host.md` §12).
- On-behalf-of attribution in the Git proxy and GitHub operations of a bot session. **Proposed:** "later work"
  (`sand@0.34.0 docs/agent-host.md` §6).
- A proof of session provenance on the gateway relay that Switchboard can verify. **Proposed.**
- The Switchboard profile bound to the session (the persona), so that the sandbox cannot choose it. **Proposed.**

**Switchboard**

- Verify session provenance from Sand, not only the `Switchboard.Relay` role. **Proposed** (switchboard 0.14.1
  trusts the `x-sand-*` headers after the token check, `src/auth.ts`).
- Take the profile from Sand for the sand interface; refuse a path profile that does not agree. **Proposed.**
- The `x-switchboard-*` caller facts to upstreams. (The `service:` adapter is dropped: [ADR 0005](adr/0005-one-bot-for-each-team.md).) **Built on
  `main`, not released** (opt-in `callerHeaders`, switchboard #20; not in switchboard 0.14.1).
- Grants with an expiry. **Built on `main`, not released** (rule `expires`, switchboard #14; not in switchboard
  0.14.1).
- Close the filter bypass: a rule with an argument filter must not be made useless by another matching rule.
  **Exists** (switchboard 0.12.0).
- Audit records for the credential changes of agent identities. **Exists** (switchboard 0.12.0,
  `admin.credential.put`, `admin.credential.delete`).

**Orchestra**

- Shared project leads with a bot owner (the reserved case), on top of the Sand bot owner. **Proposed**
  (orchestra 5.4.0: still reserved).
- The registry boundary: where agent definitions and personas live, with IDs that work without a project.
  **Decided:** Agent Plane ([ADR 0007](adr/0007-agent-plane-owns-agents.md)); Orchestra does not call it yet.

A factory template is configuration, not an authorization shortcut. Do not enable write workflows before the
execution and tool boundaries enforce their restrictions.

## 11. Acceptance scenarios

Track these as end-to-end proofs, not as tests of source wiring:

- [ ] One agent takes part in two projects with different restrictions; one project uses two agents; a scoped
  standalone invocation needs no synthetic project.
- [ ] SRE can read approved telemetry but cannot invoke PR-write tools; the reviewer cannot read telemetry through
  MCP or another credentialed path.
- [ ] A security assessment cannot change inspected assets; notification and ticket writes need separate grants.
- [ ] Two users contribute to one agent-owned Teams thread with distinct attribution and agent-funded inference.
- [ ] Different roots stay independent; private Teams and Copilot context, files and tool results never leak into
  shared sessions.
- [ ] A persona change cannot silently reuse broader sensitive context.
- [ ] A sandbox cannot choose a broader Switchboard profile than its persona, or leave the profile out.
- [ ] A relay call that names a session or principal that is not the calling sandbox's is refused.
- [ ] Missing consent, a revoked assignment or grant, a disabled actor and agent retirement refuse further
  protected operations. The behavior of operations in progress is documented.
- [ ] Adapter restart, sandbox stop and resume, duplicated delivery and interrupted result delivery do not duplicate
  accepted work or lose the session binding.
- [ ] Thread reconciliation handles unmentioned replies, pagination, edits and deletions, missing history and
  explicit context limits.
- [ ] An approval is bound to the current operation or artifact; unauthorized, duplicate or stale responses cannot
  authorize other work.
- [ ] Cross-team factory roles work with distinct identities and permitted artifacts, with no A2A and no broader
  coordinator credentials.
- [ ] A failed and retried stage does not repeat an uncertain external write; pinned evidence decides if a gate can
  advance.
- [ ] Real Teams and Copilot clients show supported message and card placement; unsupported channel features fail
  explicitly.
- [ ] Publication, observation consent, target-user access, licensing, retention and budget controls are validated
  in the target tenant.

## 12. Decisions still required

- Which component first hosts the registry and policy API, and who owns its integration? Keep a contract that is
  independent of projects, wherever it is hosted. **Answered (2026-12-13):** Agent Plane
  ([ADR 0007](adr/0007-agent-plane-owns-agents.md)), registry `nquandt/agents`.
- ~~What authenticated provenance and grant model does Switchboard support? Can the Sand relay carry it without a
  second credential model?~~ **Partly answered.** Switchboard authenticates Sand's relay with the app role
  `Switchboard.Relay` and takes the principal, session and labels from `x-sand-*` headers. Grants are its own
  rules. The relay carries this with no second credential model. **Still open:** how Sand proves the session, and
  if an outside policy authority is necessary or Switchboard's rules are enough.
- How does Sand represent a bot owner, actor authorization and inference funding, and keep private sessions as they
  are? §8 of `next-version-topics.md` gives the rules; the data model and API are open. **Answered (2026-12-13):**
  the agent host (sand 0.18.0, `sand@0.34.0 docs/agent-host.md` §3, §5 and §7): a synthetic owner
  `agent:<identity>`, the actor that the host authorized, and a model login for the agent owner. Funding by the agent
  identity is the direction (`docs/inference-gateway.md` §9), not built.
- Which integrations enforce operation and resource scope downstream, and which need a broker to enforce it?
  Switchboard's argument filters are the first broker; since switchboard 0.12.0 a configuration with a second
  matching rule that would bypass a filter is refused.
- What is the default Microsoft publication granularity: one discoverable team agent with personas, or distinct
  published agents where names and mentions justify them? Validate registrations and routing first.
- Which channel and client versions support the threading, cards, streaming and history APIs that we need?
- How are membership changes and audience-based disclosure enforced, including published messages and retention
  copies?
- Who approves maximum grants, persona changes, factory activation and production identity bindings? Which changes
  make pending approvals invalid?
- What does revocation do to operations in progress and to work restored from checkpoints?

These are implementation decisions within the agreed model, not reasons to merge agents into projects.

## 13. Scope exclusions and references

This proposal does not require A2A, automatic backlog population, a new agent loop, Foundry hosting, or every Agent
365 capability. It does require private and shared isolation, enforceable persona restrictions, and durable
non-human work ownership.

Microsoft references:

- [Teams SDK overview and Copilot compatibility](https://learn.microsoft.com/en-us/microsoftteams/platform/teams-sdk-overview)
- [Custom engine agents and SDK comparison](https://learn.microsoft.com/en-us/microsoft-365/copilot/extensibility/overview-custom-engine-agent)
- [Channel and group conversation behavior and limits](https://learn.microsoft.com/en-us/microsoftteams/platform/bots/how-to/conversations/channel-and-group-conversations)
- [Resource-specific consent and unmentioned messages](https://learn.microsoft.com/en-us/microsoftteams/platform/agents-in-teams/enable-receive-all-chat-messages)
- [Thread identifiers, placement and preview requirements](https://learn.microsoft.com/en-us/microsoftteams/platform/bots/how-to/conversations/agent-chat-threads)
- [Agent 365 SDK distinction and prerequisites](https://learn.microsoft.com/en-us/microsoft-agent-365/developer/faq)
- [Licensing and cost planning](https://learn.microsoft.com/en-us/plugins/cost-considerations)

The research was source and document inspection, not live tenant verification. Validate SDK support and preview
details against pinned dependencies and the real target surfaces before delivery.
