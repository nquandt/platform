# 0013: Typed runs: one contract; Agent Plane runs an agent's work, Sand runs a person's work

**Status:** Accepted, 2026-12-09, by the owner, with the [amendments](#amendments-2026-12-09) below. Proposed
2026-12-08. Extends [ADR 0007](0007-agent-plane-owns-agents.md) (Agent Plane owns agents) and phase 4 of
[agent-plane.md](../agent-plane.md#11-phases). Follows
[ADR 0006](0006-private-work-is-the-person-shared-work-is-the-agent.md) (the owner of the work selects the identity)
and [ADR 0011](0011-sand-is-for-sandboxes.md) (Sand is for sandboxes).

Status of the build (2026-12-13): the run API exists in Agent Plane since 0.8.0: run personas with input and output
schemas, output tools and hints, webhooks, resume, the `AgentPlane.Invoke` role and the OpenAPI document
(agentplane@0.10.1 `docs/runs.md`, `CHANGELOG.md`). Artifacts always give 404. R-7 (runs for a person) is built:
agentplane@0.10.0 and sand@0.33.0. S5 (sand 0.23.0) and S7 (sand 0.32.0) are built. Footing's judge runs on Agent
Plane as the agent `footing` (agents@d15c3d3 `agents/footing.yaml`). So the "today" column of "Footing's contract"
and the "Footing keeps its own host until runs exist" consequence are out of date.

## Context

- **Agent Plane has one way to use an agent: a conversation.** Its API has chats and threads, messages, a long poll
  and interrupt (agentplane@0.7.2 `docs/api.md`). The result is Markdown text in Sand's transcript. There is no
  input schema, output schema, artifact, usage per call or deadline.
- **Only people call Agent Plane.** Sign-in is a delegated token with scope `AgentPlane.Use`. There is no app role
  for a service (agentplane@0.7.2 `README.md`, `src/auth.ts`).
- **The definition does not say how an agent runs.** It has identities, personas, grants, invoke lists and pools
  (agentplane@0.7.2 `src/registry/schema.ts`). The harness and the model are one setting for the whole deployment
  (`AGENTPLANE_SAND_HARNESS`, `AGENTPLANE_SAND_MODEL`). Tools such as the shell cannot be turned off for one agent.
- **A generic invoke API is planned but not designed.** [agent-plane.md](../agent-plane.md) §10 has
  "Orchestra → Agent Plane: `invoke(agent, persona, input, actor, correlationId)` → run; events; result; artifacts;
  log" (proposed), and phase 4 has it for Orchestra only, with no date.
- **A second consumer asks for it.** Footing (a repo health platform) needs two agent jobs:
  - **Judge:** grade a file against a rubric. The inputs are files, there is no repo access, and the output is JSON
    against a schema.
  - **Propose:** clone one repo at a commit, read-only; edit the workspace with a shared skill; return a git diff
    and JSON. The agent never pushes.

  Its contract is an async run API: `POST /v1/runs` → `202`, poll `GET /v1/runs/{id}`, read the output and the
  artifacts (footing@c4c1753 `docs/specs/agent-run-api.md`; Footing's decisions on it are its ADR-0018). Our answer
  to its questions is [footing-platform-report.md](../research/footing-platform-report.md). Most fields are gaps.
- **Footing splits a run's definition in two.** The host keeps an **agent definition**: harness, tools, limits,
  default model, a Git policy and a preamble, reviewed by pull request (`repo-reader`, `repo-author`; footing
  `docs/specs/agent-host.md`). The caller sends an **agent task** with each run: the prompt, the skills (inline,
  ≤ 32 KiB), the input files, the output schema and the artifacts (footing `docs/specs/agent-tasks.md`). The agent
  ends a run by calling a `submit_output` tool whose parameters are the output schema; the host checks it again.
- **The same job can be a person's work or an agent's work.** In Footing's POC, an engineer asks for a proposal for
  their team. The changes must show the engineer as author and committer, and the engineer's GitHub Copilot seat pays
  for the model. Later, Footing could propose changes across many repositories with no engineer asking. That is
  shared work for a team.
  - ADR 0006: the first is owned by `user:<object ID>`, with the person's grants and logins. The second is owned by
    `agent:<name>`, with the agent's identity.
  - A bundle of skills and defaults that runs as a person is a **profile**, not an agent (ADR 0006).
  - Agent Plane already has one channel where the person owns the work: an embedded chat, where "the agent uses the
    person's grants" ([agent-plane.md](../agent-plane.md) §8).
- **Sand runs a person's work for a service today, with gaps.** A service with the app role `Sand.Service` sends
  `x-sand-on-behalf-of: <person>`, after the person granted it with `sand services grant` (90 days). The session uses
  the person's model logins and Git login, and only the person sees it (sand@0.19.7 `docs/service-callers.md`). It
  is preview and off by default.
- **Sand cannot fill the gaps of a run alone, and should not own their meaning.**
  - Sand clones only the default branch, with a plain `git clone`, at most 5 repositories, GitHub only
    (sand@0.19.7 `src/control/service.ts` `CLONE_SCRIPT`, `src/control/sessions/api.ts`).
  - A service cannot write files into a sandbox (sand@0.19.7 `docs/service-callers.md`).
  - Agent-owned sessions refuse exec, file access and `sand pull` for everyone (sand@0.19.7 `docs/agent-host.md`).
  - There is no structured output, no export of a diff, and no server deadline (`--max-time` is in the CLI)
    (sand@0.19.7 `docs/turns.md`).
  - A person's sandbox is not read-only: the Git proxy refuses pushes to the default branch only. A repository list
    and a read-only option for each sandbox are next steps GIT-3 and GIT-5; the engineer's author identity is GIT-4
    (sand@0.19.7 `docs/git.md`, "Next steps"). An agent identity's Git policy can be read-only today (preview).
  - Sand does not interpret what a run means (ADR 0011).
- **Teams will want more of this.** They will want to call an agent as a step of an integration or a low-code flow:
  inputs in, outputs out. ADR 0007 names Copilot Studio and Foundry hosted agents as possible replacements of Agent
  Plane. Copilot Studio is a low-code builder.

## Decision

1. **A run is one call with typed input and typed output. It has a definition and an owner.** A run is an agent
   runtime with a restricted input and a restricted output. An agent with an unrestricted input and output is a
   chatbot, not a run (amendment 5).
   - The **definition** has two parts:
     - the **agent definition**, reviewed and kept by the host: the harness, the tool profile (for example no
       shell, no web), the Git policy (targets and `read` or `write`), the MCP servers it may have, the default
       model, the maximum limits (time, turns, size) and a preamble. It holds every limit that matters for
       security (layers 1 and 2 below);
     - the **task**, sent by the caller with each run: the prompt, the skills (inline, at most 32 KiB), the input
       files, the repositories and their commits, the output schema (JSON Schema) and the artifacts it wants
       (`git-diff`, `file`). A task is instructions and data. It can narrow the agent definition and never widen
       it. **Amended (amendment 5):** the run persona declares the input schema and the output schema. The caller
       sends only input that matches the input schema.
   - The **owner** says whose work it is (ADR 0006): an agent (`agent:<name>`) or a person (`user:<object ID>`).
     The owner selects the identity, the Git access, the model funding and who can read the run.
   - The same definition can run with either owner. A definition with a person owner is a profile, not an agent: it
     never carries the name of a team agent.
2. **One run contract, two hosts.**
   - The paths: `POST /v1/runs` → `202` with the run; `GET /v1/runs/{id}`, with `Retry-After` and an optional long
     poll `?wait=` (at most 25 s, as for messages); `POST /v1/runs/{id}/cancel`; `GET /v1/runs/{id}/artifacts/{name}`.
   - An idempotency key on the create, and a correlation ID and the caller's metadata that come back on the run.
   - Use Footing's Agent Run API as the first draft. Orchestra's invoke (phase 4) uses the same contract. There is
     one run contract, not one for each client.
3. **Agent Plane runs an agent's work.**
   - An agent that can run has run personas in its registry file. A run persona is an agent definition of
     decision 1 (tool profile, limits, MCP servers); the agent gives the identity and the Git policy, and a persona
     can only narrow them. A caller names the agent and the persona (`agent`, `persona`). The caller sends the
     task: a caller can narrow the definition (one repository of the list, a shorter limit) and never widen it.
   - A persona can also carry a task that is reviewed with it (instructions, schemas, skills), for callers that
     do not bring their own, such as a low-code tool or the web UI's form.
   - The run uses the agent's identity, Git policy and model funding. The caller is the actor. A caller can name the
     person who asked (`requestedBy`) for the record; this gives no credentials. A run is recorded: the caller, the
     agent's sponsors and the auditors can read it.
   - Services can call runs. Add an app role for services (proposed name `AgentPlane.Invoke`). The invoke list of an
     agent can name a service principal. The same invoke check applies to people and services.
4. **Sand runs a person's work, for now.** A service runs a person-owned run as a Sand service caller
   (`Sand.Service`, `x-sand-on-behalf-of`, the person's grant), with the definition held by the service and sent as
   instructions and session settings. The person's model login pays, the person's Git login is used, and only the
   person sees the session. Whether Agent Plane also takes person-owned runs, as it plans for an embedded chat, is
   open item R-7.
5. **Agent Plane and the service check the meaning; Sand gives the means.** The host of the contract (Agent Plane,
   or the service for a person's run) checks the input and the output against the schemas and keeps the result and
   the artifacts. Sand gets generic session features, for every service caller and for the agent host, that know
   nothing about agents or runs (the IDs are for the roadmap):
   - **S1** clone at a commit, with a depth;
   - **S2** input files before the harness starts (at most 1 MB in all);
   - **S3** paths that the agent may write;
   - **S4** the harness, the model and a tool profile for each session, with no discovery of the repository's
     context files;
   - **S5** a server deadline and a limit of turns;
   - **S6** export of named files and of the workspace diff against its base commit, with a SHA-256 digest, to the
     caller;
   - **S7** a repository list and a read-only option for each sandbox (GIT-3, GIT-5). A person-owned run needs it,
     so that the agent cannot push with the person's rights;
   - **S8** usage (tokens, requests) for each session, to the caller.
6. **Limits are enforced outside the loop; the output is checked by the host.**
   - Layer 1, the platform: Git policy (Sand's Git proxy), MCP servers and their rules (Switchboard), egress,
     writable paths, deadline and turns. The agent cannot get around them.
   - Layer 2, the harness: the tool profile, and no discovery of the repository's own context files (a repo's
     `AGENTS.md` is data, not instructions). Layer 1 is the backstop.
   - Layer 3, the output: the harness gives the agent a local `submit_output` tool whose parameters are the output
     schema; the run ends with that call. The host checks the value again. No call, or no valid value after one
     follow-up, fails the run (`no_output`, `output_invalid`). The tool has no network. **Amended (amendment 6):**
     output tools of the host set the outputs one at a time, and the host sends at most 3 hints.
   - Layer 4, the instructions: quality, not control.
7. **A person's run uses the person's credentials, made safe by the platform.** Sand does not put a service's
   credential into a person's session (ADR 0006). The clone of a person-owned run uses the person's Git login
   through Sand's Git proxy, read-only by S7, and the person must be able to read the repository. A caller that
   needs a clone with its own read credential runs the work as an agent, or on its own host.
8. **Reversed (amendment 4): the agent pushes its branch, and opens the pull request with a tool.** ~~The agent
   never pushes; the caller opens the pull request.~~ The agent pushes its work branch with the identity of the run
   (the agent's identity, or the person's login for a person-owned run). The branch keeps the work in the cloud, also
   when the run fails, and the host keeps no workspace state. The agent opens a pull request with the pull-request
   MCP tool. An agent that must not open pull requests does not get the tool. The guard is the Git policy: no push
   to the default branch, and the repository limits. A commit trailer names the agent or the profile that wrote the
   change (ADR 0006).
9. **Agent Plane offers an API, not a builder.** Publish the run contract as an OpenAPI document, with the schemas of
   each agent, so that a low-code tool can call an agent like any other connector. Do not build a flow designer or
   an agent editor in Agent Plane.
10. **Footing's Agent Run API is the contract.** Adopt its paths, fields, statuses (`queued`, `running`,
   `succeeded`, `failed`, `cancelled`, `timed_out`) and error codes, with RFC 9457 problem+json for the run API
   (the conversation API keeps its error format). Add `persona`. Its conformance suite runs against a non-prod host
   when one exists, and tests both hosts. The mapping is in "Footing's contract" below.

## Consequences

- **Agent Plane.**
  - **A1** Registry schema: run personas (tool profile, limits, MCP servers, an optional reviewed task), checked by
    `agentplane check`. Schemas and skill files are files in the agent's folder, with a size limit.
  - **A2** API: Footing's contract (decision 10) with `persona`, `requestedBy`, the correlation ID and the caller's
    metadata (to Sand labels and the record). `GET /v1/agents` gives each agent's run personas and features.
  - **A3** The service app role, and service principals in invoke lists.
  - **A4** The output check against the schema, and the store of runs, outputs and artifacts. Run artifacts need
    storage that is not SQLite rows.
  - **A5** The OpenAPI document.
  - ~~A run is finished when someone reads it, as a conversation is today, so Agent Plane can still scale to zero.
    Callbacks or webhooks would need background work; leave them out of the first version.~~ **Amended
    (amendment 7):** a caller polls, or gets a signed webhook. Agent Plane advances a run on each read, on each
    output tool call, and from a background sweep while runs are active.
  - Phase 4 becomes "Runs: the run contract for services and Orchestra".
- **Sand.** S1 to S8, each in Sand's own design. S7 is needed before a service runs a person's work that must not
  push. The harness setting moves from Agent Plane's deployment into each request (S4); "no shell" needs a second
  harness or a tool profile for omp. Agent sessions still give people no exec or file access: S6 is a caller path.
  The service-caller path leaves preview before an outside service depends on it.
- **Switchboard.** No change now. Later, an agent's `run` could also be a tool (`<agent>__run`), next to
  `<agent>__ask`.
- **Orchestra.** Phase 4 uses runs for dispatch, not a separate invoke contract.
- **Footing.** It keeps its own host until runs exist, with both owners in its contract (`identity.mode`
  `on-behalf-of` and `service`). Its contract changes with amendments 4 to 8: an input schema for each persona,
  output tools, webhooks and pushed branches. Its first runs are agent-owned: the agent `footing`, personas `reader` and `author`
  (R-8). A person-owned run goes to Sand as a service caller after S7. Footing makes no direct model calls: Judge is
  a run of the persona `reader` on Agent Plane (R-2).
- **Harder.**
  - The definition becomes a larger review surface: schemas, tool profiles and repository lists are security
    choices. CODEOWNERS for each agent folder (AP-1) matters more.
  - Each run is a sandbox: minutes of cold start, and funding from a login. Agent-owned runs at volume need quotas
    for each caller (R-5). One Copilot login has the rate limits of one seat; Entra-token inference (AP-5) can come
    later. Person-owned runs need each person to be a Sand user with a model login and a grant to the service.
  - Two hosts of one contract can drift. One conformance suite tests both.
  - Two products must change before a client sees value. Order the work so that the run contract works first with
    what Sand has (default branch, output in the transcript), then add S1 to S8 one at a time.

## Amendments (2026-12-09)

The owner accepted this ADR with these changes:

1. **Judge is an agent run (R-2).** Footing makes no direct model calls. Judge and Propose both run on Agent Plane
   as the agent `footing` (personas `reader` and `author`, R-8). A model call in Sand with no sandbox is a later
   optimization, not the default.
2. **The inference of an agent-owned run is the agent's Sand login.** An administrator signs in a GitHub Copilot
   login for the agent's Sand identity (`sand admin agent-login <identity> github-copilot`, sand `docs/agent-host.md`
   §12, option 2 of §7). Use a service account, not a person. The run does not wait on AP-5 (an Entra token for a
   model endpoint), and Footing does not get an Azure OpenAI resource.
3. **The first cut works with what Sand has.** (The output part is replaced by amendment 6.) Agent Plane takes the
   output from the agent's last message and checks it against the schema. It sends one follow-up prompt when the
   output is not valid, then fails the run (`no_output`, `output_invalid`). The `submit_output` tool (decision 6,
   layer 3) replaces this when Sand has S4. Artifacts come with S6; until then a request for an artifact gets
   `unsupported_feature`. The input files go into the prompt until S2.

These amendments came later the same day, and change the decisions above where they say so:

4. **The agent can push, and can open pull requests with a tool (reverses decision 8).** A pushed work branch keeps
   the work in the cloud, also when the run fails, and keeps the workspace state off the host. The agent opens a pull
   request with the pull-request MCP tool. A `git-diff` artifact (S6) is then optional: the branch is the result.
   Push and "open a pull request" are **capabilities** on the persona (`git`, `pullRequest`). The Footing judge
   (`reader`) gets neither. See "Capabilities" below.
5. **A run persona declares an input schema and an output schema.** A run is an agent runtime with a restricted
   input and a restricted output. The input shape is part of the persona: a prompt, a prompt with files, or other
   fields. For example, the Footing judge takes `rulePackId`, `repoUrl` and an optional `branch` or `ref`; the agent
   clones the repository and works from there. Agent Plane checks the input against the schema (`invalid_input`) and
   gives the input to the agent as JSON in the prompt. A caller cannot send its own instructions, skills or output
   schema. The reviewed task of the persona holds them.
6. **The agent sets its outputs with tools.** Decided after the research note [typed-agent-
   runs.md](../research/typed-agent-runs.md) (2026-12-09). Agent Plane gives the session an MCP server with one
   setter for each top-level output field (`set_<field>`) and a read tool (`get_outputs`), and a hint in the
   instructions that names them. A setter checks the value against its part of the schema and answers with the exact
   errors ("set failed: …") or the fields still missing. Setting a field again replaces it. There is no submit tool:
   the end of a turn is the check point. At the end of each turn Agent Plane also checks the whole object (rules that
   cross fields). If a field is missing or not valid, it sends a hint that names the missing fields and the last
   error of each. At most 3 hints for each run (a persona setting); only a hint after which no new valid field was
   set counts. At the cap the run fails (`no_output` when nothing is set, else `output_invalid`), and the partial
   outputs are kept. A run returns `outputs`, `missing` and `invalid` in every state, also `failed`. The agent
   reasons in free text and sets outputs with tools; the harness gets no native JSON format. This replaces the last-
   message parse of amendment 3, the one `submit_output` call of decision 6, and R-3. Output schemas use a portable
   subset (R-13).
7. **Async: polling, plus a thin signed webhook.** Polling (`GET /v1/runs/{id}`, `?wait=`) stays the base. A caller
   can give a `callback` URL on the create call; its host must be registered for the caller (no SSRF). The webhook
   uses Standard Webhooks (`webhook-id`, `webhook-timestamp`, `webhook-signature`). The body has only the run ID, the
   status and `updatedAt`; the caller reads the run with its own token. Retries with backoff (R-9). The caller
   deduplicates on `webhook-id`. This reverses "leave callbacks out of the first version". A queue that the caller
   reads is another option, not built now.
8. **Durable runs.** The Sand session store is the record of the agent's work; the output store of Agent Plane is the
   record of the outputs. Agent Plane finds stale runs itself: Sand session activity is the heartbeat, and a
   `running` run with no activity for a set time (R-11) is checked, then resumed or failed. When the agent or the
   sandbox fails in the middle of a run, Agent Plane resumes it: a resume prompt in the same session (or a new
   session on the pushed branch, if the sandbox is gone), with the outputs that are set (`get_outputs`). A restart
   after a half-set output works, because each output is set on its own and is kept. Side effects run at least once:
   a setter call and a push are idempotent, and the pull-request tool does not open a second pull request for the
   same branch. The caller's stale rule (for example Footing's "retry") is the last backstop. The run states and the
   resume rules are in "Run states" below. Each run states `expiresAt` (R-4).
9. **Agent Plane is where the org sees and tests its agents.** It shows every agent, its definition and what it
   has. The chat is for testing, not for use. Real use comes from Teams, Orchestra, Footing and other services. The
   web UI gets a form that renders a persona's input schema and starts a test run (build it when the run API
   exists). A Teams ingress endpoint comes later.

## Capabilities

Named levers on the run persona (and the conversation persona), enforced outside the model (decided after the
research note, 2026-12-09):

| Lever | Values | Default | Enforced by |
| --- | --- | --- | --- |
| `git` | `none`, `read`, `push-branch` | `read` | Sand's Git proxy (layer 1). `push-branch` pushes only to a fixed prefix (`agent/<agent>/`), never to the default branch. |
| `pullRequest` | `none`, `draft`, `open` | `none` | The tool: `none` gives no pull-request tool; `draft` gives a tool that opens draft pull requests only (a Switchboard rule). |
| `mcp` | servers, each with a tool allowlist | none | Switchboard rules and the session's tool patterns. |

The Footing judge (`reader`) has `git: read` and `pullRequest: none`. The proposer (`author`) has
`git: push-branch` and `pullRequest: draft`.

Where they are set, from the strongest to the weakest. A weaker level can only narrow a stronger one:

1. **The platform guard (layer 1).** Sand's Git proxy refuses a push to the default branch, and the repository
   limits of the deployment (the org allow-list) hold for every agent.
2. **The agent's Git policy** of its Sand identity (targets, `read` or `write`). `read` means no push.
3. **The agent definition** in the registry: the most that any persona of the agent can have. A sponsor approves it
   in review.
4. **The run persona or the conversation persona.**
5. **A profile** (a person-owned run, decision 4): the same levers, held by the service; the person's own Git rights
   are the upper bound.

Until Sand takes a Git policy for each session (R-15), `push-branch` is the identity's `write` policy plus an
instruction for the prefix, and `agentplane check` warns. Not giving the pull-request MCP server at all is the
strongest lever below the platform. A new capability (for example "comment on an issue") is one more lever with the
same levels.

## Run states

| State | Meaning | Next |
| --- | --- | --- |
| `queued` | Stored. No Sand session yet, or the prompt is not sent. | `running`, `cancelled`, `failed` |
| `running` | The prompt is in Sand. The outputs are being set. Sand session activity is the heartbeat. | `succeeded`, `failed`, `cancelled`, `timed_out`, `resuming` |
| `resuming` | The session or the sandbox failed; Agent Plane sends a resume prompt (new in amendment 8). | `running`, `failed` |
| `succeeded` | Every required output is set and valid at the end of a turn. | — |
| `failed` | `no_output`, `output_invalid` (stuck after the hints), `provider_error`, `internal`, or the resume limit. | — |
| `cancelled` | The caller cancelled. | — |
| `timed_out` | The deadline or the turn limit. | — |

Resume rules:

- Agent Plane resumes a run when the Sand prompt ends as `failed` or `interrupted` with no cancel and no limit, or
  when the session is gone. It does not resume a run that hit a limit or was cancelled.
- A resume prompt names the outputs that are set and the outputs that are missing. The outputs that are set stay.
- At most 2 resumes for each run (R-10). Then the run is `failed` with the code of the last error.
- A resume counts toward the deadline. It does not reset it.
- Agent Plane checks a `running` run with no Sand session activity for the inactivity time (R-11): it resumes the
  run if the session is gone or failed, else it waits until the deadline.
- The caller's stale rule is the last backstop (no change of `updatedAt` until the deadline plus 10 minutes). It
  offers a new run. A retry is a new run, with a new idempotency key.

## Open items

| ID | Question |
| --- | --- |
| R-1 | **Decided (2026-12-08):** yes. Skills are instructions (layer 4) and cannot widen a limit; inline skills total at most 32 KiB. A skills registry can come later. |
| R-2 | **Decided (2026-12-09, by the owner):** a definition with no tools and no workspace (Judge) is an agent run too. Footing makes no direct model calls and has no model resource of its own. Judge runs on Agent Plane as the agent `footing` with the persona `reader`, in a Sand sandbox, with the GitHub Copilot inference of the agent's Sand login. The work is small, but the platform runs agent work in one way. A model call in Sand with no sandbox (a gateway one-shot) stays a possible later optimization. It is not the default. |
| R-3 | **Replaced by amendment 6 (2026-12-09):** output tools for each field, and at most 3 hints with no progress. ~~The `submit_output` tool; one follow-up from the harness, then the run fails.~~ |
| R-4 | How long are runs, outputs and artifacts kept (with AP-7)? **Decided (2026-12-09, after the research):** keep outputs at least until the calling service has pulled them, and at least 7 days after the end of the run; each run states `expiresAt`; artifacts are given as short-lived download links. Open: how long to keep them after that for the record, and when to delete. |
| R-5 | Quotas and cost: for each caller, each agent or each team; and how a caller learns the usage of a run (S8). |
| R-6 | Who checks a diff before it is used: only the caller, or the host too (paths, size, binary files)? |
| R-7 | Does Agent Plane also take person-owned runs (delegated, as for an embedded chat), so that one definition and one API serve both owners? Decide when Footing and a second consumer show the need. Then a person-owned run in Agent Plane is private to the person and is not shown to sponsors. |
| R-9 | The webhook signature. **Decided (2026-12-09):** Standard Webhooks (`webhook-id`, `webhook-timestamp`, `webhook-signature`, HMAC-SHA256), a thin body (ID, status, `updatedAt`), dedupe on `webhook-id`, registered callback hosts only. Open: how a caller gets its secret (proposed: one for each caller, in Key Vault), and the retry time (proposed 24 hours with backoff; OpenAI uses 72). |
| R-10 | Resume limits: how many resumes (proposed 2), and whether a resume may make a new sandbox on the pushed branch. |
| R-11 | Stale time. **Decided (2026-12-09):** Agent Plane checks inactivity on Sand session activity first (proposed: 5 minutes with no event); the caller's rule (the deadline plus 10 minutes) is the backstop. Open: the exact times. |
| R-13 | The schema subset of an output schema, checked by `agentplane check`: an object at the root, `additionalProperties: false`, no recursion, no `oneOf` at the top, so that the setters' parameters work on every harness and model. Open: which more keywords to allow (we validate ourselves). |
| R-14 | A waiting state (`input_required`, as A2A, MCP, Copilot and Jules have). Not now. |
| R-15 | A Git policy for each session (Sand), so that `push-branch` and its prefix are enforced in layer 1, not only as instructions. |
| R-12 | The path of the output tools into the sandbox. First cut: Agent Plane is a gateway of Sand (`SAND_GATEWAYS`, Entra, identity headers), and the session's `mcp.servers` names it. Later: a relay with `mcp: true` for an agent host (a Sand change), so that only the host's own sandboxes reach it. |
| R-8 | **Decided (2026-12-08):** one agent `footing`, personas `reader` and `author` (Footing open question 38). Footing names host definitions (`repo-author`), and Agent Plane names agents with identities. Does Footing's `agent-plane` adapter map `repo-author` to `footing` + persona `author`, or does Footing register one agent with two personas? Proposed: one agent `footing`, personas `reader` and `author`; the adapter maps the names. |

## Footing's contract

Each field of footing@c4c1753 `docs/specs/agent-run-api.md`, and the item that gives it on each host. "Today"
means the platform has it now.

| Field or behavior | Agent Plane run (agent-owned) | Sand service caller (person-owned) |
| --- | --- | --- |
| `GET /v1/agents` | A2 (run personas and features) | The caller's own list |
| `POST /v1/runs`, `Idempotency-Key`, `202` + `Location` + `Retry-After` | A2 | The caller (Sand has `clientRequestId` today) |
| `agent`, `prompt`, `persona` (new) | A1, A2. **Amended:** `input` against the persona's input schema replaces `prompt` | Sand `prompt` today |
| `skills[]` inline | A2 → Sand `instructions` (≤ 32 KiB today). **Amended:** the persona's reviewed skills only | Sand `instructions` today |
| `workspace.repositories[]` at `ref`, `depth` | S1 | S1 |
| `workspace.files[]` (≤ 1 MB) | S2 | S2 |
| `workspace.writablePaths[]` | S3 | S3 |
| `connections[]` `git`, `access` | The agent's Git policy (today, preview); the run narrows it | The person's Git login; read-only and a repo list by S7 |
| `mcpServers[]` | The persona's MCP servers and Switchboard rules (today) | Sand `mcp.servers` (today) |
| `identity.mode` `service` | This host | — |
| `identity.mode` `on-behalf-of`, `subject`, `login_required` | — (R-7) | `x-sand-on-behalf-of` + the person's grant (today, preview) |
| `output.schema`, `submit_output`, `no_output`, `output_invalid` | A4 + S4 (the tool in the harness). **Amended:** the persona's output schema; output tools of Agent Plane over MCP; at most 3 hints | The caller checks; S4 |
| `output.artifacts[]` `git-diff`, `file`, `sha256` | S6 + A4. **Amended:** the agent pushes its branch; the branch and the pull request are outputs | S6 |
| `callback` (new) | **Amended:** a signed webhook with retries (R-9) | The caller |
| `model` hint, `model_not_allowed` | S4 | S4 |
| `limits.timeoutSeconds`, `maxTurns`, `timed_out` | S5 | S5 |
| `metadata` echo, `correlationId` | A2 (Sand labels) | Sand `labels` today |
| `?wait=` long poll (≤ 25 s) | A2 | Sand's prompt wait (≤ 25 s) today |
| `cancel` | A2 → Sand interrupt (today) | Sand interrupt today |
| Statuses, problem+json codes | A2 | The caller maps Sand's errors |
| `result.usage` | S8 | S8 |
| Retention ≥ 7 days | R-4 | R-4 |

