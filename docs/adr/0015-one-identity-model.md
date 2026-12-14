# 0015: One identity model for people, agents and services

**Status:** Proposed, 2026-12-11. Follows [ADR 0005](0005-one-bot-for-each-team.md) (one bot for each team),
[ADR 0006](0006-private-work-is-the-person-shared-work-is-the-agent.md) (the owner of the work selects the identity),
[ADR 0007](0007-agent-plane-owns-agents.md), [ADR 0013](0013-agent-runs-typed-invoke-api.md) and Sand's ADR 0001
(one login for every app; the owner pays). It is the frame for two slices that the owner approved on 2026-12-11:
R-7 (Agent Plane runs work for a person, as a Sand service caller in `app` mode, after the person's grant) and
Sand S7 (a repository list for each sandbox).

Status of the build (2026-12-13): the two approved slices are built, but the ADR is still proposed. S7 (gap 1,
`policy.repositories`): sand 0.32.0. R-7, Sand part (gap 2, an agent host with mode `app`, `x-via`): sand 0.33.0.
R-7, Agent Plane part (gaps 3 and 4, `identity.mode: on-behalf-of`, `x-via`, private runs): agentplane@0.10.0. Source:
each `CHANGELOG.md`. So the Context items "Sand cannot take it today" and "the repository list does not [exist]" are
out of date. Not built: ID-1 to ID-8 (no `x-owner`, `x-actor`, `x-run-id`, `x-correlation-id` or `GET /v1/grants` in
sand@0.34.0, switchboard@0.14.1 or agentplane@0.10.1 `src/`).

## Context

Citations are `path:line` in sand 0.31.0 (`51b9b33`), agentplane 0.9.3 (`76cb6c1`), switchboard 0.13.0 (`1cf112b`)
and footing 0.5.0 (`9cdf736`), checked against the code on 2026-12-11.

- **R-7 is the first request that crosses three products for one person.** A Footing Draft is the engineer's work
  (footing `docs/adr/0018-*.md`, amendment of 2026-12-11): Footing → Agent Plane → Sand → Git, the model gateway and
  Switchboard. Each product names the person, the agent and the caller in its own way (decision 2, gaps 4 to 8).
- **Sand cannot take it today.** An agent host can have no other mode (sand `src/control/identity.ts:246-249`). Every
  app-only call of an agent host goes to the host path (`src/control/service.ts:2586`), and the host path refuses
  `x-sand-on-behalf-of` (`src/control/service.ts:2633`). Agent Plane refuses every `identity.mode` but `service`
  (agentplane `src/runs/api.ts:307-308`).
- **The chain is lost after one hop.** For a service's run, Agent Plane tells Sand that the actor is the agent, and
  keeps the service only as a display name (agentplane `src/runs/engine.ts:79-80`); it does not send `requestedBy`.
  Sand records one `via` (sand `src/control/service.ts:5416`) and sends none to a gateway (`src/control/relay.ts:103-111`).
  Switchboard records `owner` and `userId` only (switchboard `src/audit.ts:26-29`).
- **The read-only half of S7 exists; the repository list does not.** A session policy `git: read` (R-15) on a new
  sandbox (sand `src/contract/session.ts:181-186`, `src/control/session-policy.ts:21-30`) is the first check of the
  Git proxy (`src/control/service.ts:2211-2216`). The only repository list is the deployment's
  (`src/control/git-list.ts:30-44`); outside it, a person's sandbox asks the person for approval
  (`src/control/git-access.ts:385`). Sand's `docs/git.md` ("Next steps") and ADR 0013 still say both halves are
  not built.
- **Grants are in three places and have no scope.** A service grant is one row for a person and an app
  (sand `src/control/store.ts:420-423`). Its end is computed from the setting of today, not stored
  (`src/control/service.ts:2571`; 90 days, `src/contract/service.ts:87`). Git grants and connection grants are in
  other tables (`src/control/sessions/schema.ts:64-67`, `src/control/store.ts:429-438`), and connection grants have
  no route for the person.

## Decision

### 1. Four kinds of principal, one ID form

| Kind | What it is | How it authenticates | ID |
| --- | --- | --- | --- |
| Person | An Entra user | A delegated Entra token: `oid`, `tid`, `scp` | `user:<oid>` |
| Agent | An Agent Plane agent in one environment: its Sand identity, Entra agent ID and GitHub App | The app token of its Entra agent identity (`azp` is its client ID); inside a sandbox, through Sand | `agent:<identity>` |
| Service | An app with its own registration or managed identity: Footing, Orchestra, Agent Plane, Sand | An app-only token: `idtyp` `app` (or no `scp`), `azp` or `appid`, `roles` | `service:<appId>` |
| Team agent (later) | An agent that a team owns ([ADR 0005](0005-one-bot-for-each-team.md)) | As an agent | `agent:<team>-<env>` |

- IDs are lower case. `<oid>` and `<appId>` are GUIDs. `<identity>` is the name of the identity in its environment,
  for example `agent:footing-dev`: it is what holds credentials. Agent Plane maps its agent ID and environment to it
  (agentplane `src/runs/api.ts:150-153`).
- Use the ID form on every wire, header, body field and audit record. A product may keep a raw object ID as a key in
  its own tables.
- A team agent is an agent, not a new kind. The team is in the definition (sponsors, invoke list), not in the ID.
- A persona, a profile, a sandbox, a session and a run are not principals. Record them as `persona`, `sandboxId`,
  `sessionId` and `runId`.
- Work that no caller started (a timer, a sweep) has the actor `system:<product>`, for example `system:sand`. It
  cannot authenticate.
- A person or an agent owns work. A service owns only its own inference (Sand ADR 0001). Work with tools,
  repositories or a transcript is never owned by a service; this keeps ADR 0005's rule.

### 2. Delegation: "is" and "acts for"

- A caller **is** the principal that its token proves. Nothing else proves identity.
- A caller **acts for** an owner when it names one. Every request between products carries three facts:
  - `owner`: whose work, whose credentials, who pays (the subject);
  - `actor`: who asked, a person or an agent. Recorded only; it never gives access;
  - `via`: the services that the request passed, first to last.
- Each receiver verifies the token of its caller and appends the caller to `via` before it calls the next product.
  It takes `owner`, `actor` and `via` only from a caller with a role for that (`Sand.Service`, `Sand.AgentHost`,
  `Switchboard.Relay`, `AgentPlane.Invoke`), and it checks `owner`:
  - `user:<oid>`: a grant of that person to the first service in `via` holds (decision 3), and the person is admitted;
  - `agent:<identity>`: the caller hosts that identity;
  - the caller itself: no more check.
- A service with the person present may use the person's delegated token (on-behalf-of); the owner is then the
  token's `oid`. Background work uses an app token and a grant. A service never keeps a person's refresh token.
- No signed chain and no token service of our own: each hop answers for what it sends on. If Entra can later put the
  actor in the token (token exchange, `act`), move to it with the same field names.

**The one form.** These names replace the product-specific ones on every hop between our products:

| Fact | Header | Body and record field | Value |
| --- | --- | --- | --- |
| Owner | `x-owner` | `owner` | a principal |
| Actor | `x-actor`, `x-actor-name` | `actor`, `actorName` | a principal; a name of at most 200 characters |
| Via | `x-via` | `via` | principals, comma-separated; an array in a body |
| Run | `x-run-id` | `runId` | at most 200 characters |
| Correlation | `x-correlation-id`, `traceparent` | `correlationId` | at most 128 characters |

A receiver drops these headers from a caller that it does not trust for them. No product sends them to a host
outside the stack (a Git host, a model provider, an MCP upstream that is not ours). Sand's place headers
(`x-sand-sandbox`, `x-sand-session`, `x-sand-labels`, `x-sand-policy`) stay: they are not identity.

**Today.** Each product takes the old name and the new one for one minor release, then only the new one.

| Hop | Owner | Actor | Via | Run and correlation |
| --- | --- | --- | --- | --- |
| Footing → Agent Plane | body `identity.mode` and `identity.subject`, a raw object ID (footing `packages/agent-run-contract/src/schemas.ts:58-61`, `apps/server/src/proposal-service.ts:140`) | body `requestedBy: user:<oid>`, record only (`packages/agent-tasks/src/propose.ts:90`) | the token only: `service:<appId>` (agentplane `src/auth.ts:143`) | body `correlationId` |
| Agent Plane → Sand | `x-sand-owner: agent:<identity>` (agentplane `src/sand.ts:615`); from a service, `x-sand-on-behalf-of: <oid>` (sand `src/contract/service.ts:103`) | `x-sand-actor`, `x-sand-actor-name` (agentplane `src/sand.ts:617-621`) | none | labels `agentplane.run` and `agentplane.correlation-id` (agentplane `src/runs/api.ts:162-165`) |
| Sand → Switchboard | `x-sand-principal` (sand `src/control/relay.ts:105`) | `x-sand-user`, a raw object ID (`src/control/relay.ts:106`, `src/control/service.ts:2033-2035`) | none | inside `x-sand-labels`; `x-sand-request-id` is new for each call (`src/control/relay.ts:108-109`) |
| Sand → Git host | the owner's login or the identity's App token (sand `src/control/service.ts:2261-2285`) | the commit trailer (ADR 0013, decision 8) | Sand's audit | Sand's audit |
| Sand → model provider | the owner's logins (sand `src/control/service.ts:1537`) | none | usage `via` (`src/control/service.ts:824`) | usage has the session, no run |
| Switchboard → upstream | the owner's credential (switchboard `src/config.ts:190`; on-behalf-of only with a live person token, `src/tokens.ts:244-250`) | none sent (`src/credentials.ts:59`) | none | none |

### 3. Grants: one store, one list, in Sand

- A grant is a person's consent that one principal acts for them. It has an `id`, `owner` (`user:<oid>`), `grantee`
  (`service:<appId>`, or `agent:<identity>` for A2A later), `scope`, `createdAt`, `expiresAt`, `revokedAt` and
  `endReason`.
- **Sand keeps every grant.** It holds the person's credentials, and its grants are already there. One route lists
  them all: `GET /v1/grants` (service grants, Git grants of a sandbox, connection grants); `DELETE /v1/grants/<id>`
  revokes one. Sand web has one "Access" page with the grants and the person's Switchboard connections (read with
  the person's token from switchboard `GET /api/me/connections`, `src/api.ts:157-172`).
- **The person grants the service that they use:** the first service in `via`, for example Footing for a Draft. A
  platform carrier (Agent Plane, with `Sand.AgentHost` and a person mode) needs no grant of its own; it sends the
  origin in `via`. When Agent Plane is itself the origin (its test form, an embedded chat), it needs the grant.
- **Scope** is the most that the grantee can make the platform do as the person: `sessions`, `inference`,
  `git` (`read` or `push-branch`) and `pullRequest` (`none` or `draft`). Sand applies it as a level of the session
  policy (decision 4).
- **Expiry** is 90 days by default, stored at the time of the grant. A new setting changes only new grants.
- **Revoke** takes effect at once: the open streams and sessions of the grantee for the person end, as for a
  service revoke today (sand `src/control/service.ts:2873`).
- A Switchboard connection is a credential, not a grant (decision 5). The `grants` of an agent definition
  (agentplane `src/registry/schema.ts:47`) are the agent's tool access; rename them `upstreams`.

### 4. Capabilities narrow at each hop

From the strongest level to the weakest. Each level can only narrow the ones above it:

1. **Deployment:** Sand's repository list and protected branches (sand `src/control/git-list.ts:30-44`,
   `src/control/git.ts:110-111`).
2. **Credential:** the person's own rights (their Git login), or the Git policy of the agent's identity.
3. **Grant scope:** for work that a person owns.
4. **Agent definition:** `capabilities`, reviewed by a sponsor.
5. **Persona:** `capabilities` of the run persona.
6. **Run:** the input narrows (one repository, a shorter limit).

Agent Plane computes levels 4 to 6 (agentplane `src/runs/policy.ts:28-33`) and sends the result as the Sand session
`policy` of every run. Sand applies levels 1 to 3 on top. **A run never gets more than the person and the agent both
allow.**

Example: a Footing Draft runs the persona `author` with `git: read` and a list of one repository. The engineer can
push to that repository, but the run cannot push, and it cannot read the engineer's other repositories. The Apply
run (`publish`) gets `push-branch` under `agent/footing/` and draft pull requests only.

**This is why S7 comes first.** `git: read` exists. Without a repository list, a read-only run still reads every
repository that the person can read, and its outputs can carry that out. So a session that a service or an agent
host makes for a person must carry `policy.git` and `policy.repositories`; Sand refuses one without them (400).
Outside the list the Git proxy refuses, with no approval request: no person is there to approve.

### 5. Credentials stay at the edges

- **Sand** holds the person's Git, model and feed logins, and the logins of agent identities, sealed
  (sand `src/control/store.ts:392-397`). The Git proxy adds the login (`src/control/service.ts:2261-2285`); the model
  gateway takes the owner's logins (`src/control/service.ts:1537`).
- **Switchboard** holds the connections (OAuth tokens and secrets) of each owner (switchboard `src/db.ts:49-56`) and
  never returns them (`src/api.ts:157-172` gives only metadata).
- Apps and sandboxes get a sandbox token, an egress ticket, a short-lived Entra token of their own identity for one
  resource, or egress injection. Never a provider token, never a person's refresh token.
- Footing and Agent Plane hold no person's credential (footing ADR-0018 amendment, point 4).
- A new kind of credential goes to one of the two edges: Git, models and feeds to Sand; tool and API connections to
  Switchboard.

### 6. Audit: the same fields everywhere

Every product writes each action with these fields:

| Field | Value |
| --- | --- |
| `at` | ISO 8601 time |
| `action` | `<area>.<verb>`, for example `run.create`, `git.push`, `tool.call` |
| `owner` | a principal |
| `actor` | a principal, or `system:<product>` |
| `via` | an array of principals, maybe empty |
| `approver` | a principal, when a person approved the action ([ADR 0006](0006-private-work-is-the-person-shared-work-is-the-agent.md)) |
| `runId`, `correlationId`, `requestId` | when known |
| `outcome` | `ok`, `refused` or `failed` |
| `detail` | the product's own facts; no secret and no prompt content |

Sand copies `runId` and `correlationId` from the session into every record of the session (audit, usage, relayed
calls), as Sand's `docs/inference-gateway.md` §10.2 plans.

### 7. The owner pays

- The payer is the owner, always. There is no separate payer field.
- A person pays with their logins and the endpoints assigned to them; an agent with its login or endpoint; a service
  with its endpoint, for its own inference only (Sand ADR 0001, §9).
- Never fall back to the login of another owner. A person-owned run with no login fails with `login_required`; it
  does not use the agent's login.
- Usage rows carry `owner`, `via`, `runId` and `correlationId`. A run gives its usage to the caller (S8). Quotas are
  for each owner.
- No code fixes the owner of a job. Configuration selects it (footing `agent.propose.owner`,
  `packages/config/src/index.ts:279`).

### 8. Registrars (later)

Today Agent Plane reads every definition from one registry folder (agentplane `src/main.ts:102`,
`src/registry/load.ts:68`), and its API only reads agents (`src/api.ts:930`, `:936`). Later a product may keep its own
agent definition in its own repository and register it when it deploys, as products register with the platform
dashboard (platform `dashboard/src/auth.ts:62-76`: role `Platform.Register`, an app in `PLATFORM_REGISTRARS`, which
the deploy fills from `DASHBOARD_REGISTRARS`; `dashboard/src/app.ts:104-108` refuses another product's name).

- **A registrar is a service principal:** the deploy identity of the product (`service:<appId>`), with an app role
  of Agent Plane for it. It registers with `PUT /v1/agents/<name>` and a version, for example `footing@<version>`.
- **A registrar owns only its names.** An administrator maps each registrar to its names (`footing`, `footing/*`).
  A `PUT` of another name is refused (403), as on the dashboard.
- **An administrator sets a capability maximum for each registrar** (Git, pull requests, MCP servers, identities,
  model endpoints). It sits between the deployment and the agent definition in decision 4. A definition can only
  narrow it; one that asks for more is refused, not cut down.
- **Each definition records its source and version:** the registrar, the version, the repository and commit, and the
  time. A run records the version of the definition that it used. A registration is an audit record (decision 6)
  with the registrar as the actor.
- Definitions in the registry folder keep their pull-request review. A name is in the folder or with a registrar,
  never both.

## Gaps

| # | Product | Today | Fix | Slice |
| --- | --- | --- | --- | --- |
| 1 | Sand | A session policy has no repository list (`src/contract/session.ts:181-186`); outside the deployment list a sandbox asks for approval (`src/control/git-access.ts:385`) | `policy.repositories`; required with `policy.git` for a session that a service or host makes for a person; no approval outside it | **S7** |
| 2 | Sand | An agent host has one mode (`src/control/identity.ts:246-249`), goes to the host path (`src/control/service.ts:2586`), which refuses `x-sand-on-behalf-of` (`:2633`); a person's record never matches a host (`:2561`) | An agent host may also have mode `app`; dispatch on the owner kind; take `x-via` from a host and check the grant of its first service | **R-7** (Sand part) |
| 3 | Agent Plane | Only `identity.mode: service` (`src/runs/api.ts:307-308`); sponsors read every run (`src/runs/api.ts:264-269`); the output tools skip the owner check when `x-sand-principal` is missing (`src/runs/tools.ts:182`) | Take `on-behalf-of`; call Sand with `x-sand-on-behalf-of`, `x-via` and an S7 policy; only the caller and the person read the run; the output tools need the run's owner | **R-7** |
| 4 | Agent Plane | A service's run has the Sand actor `agent:<identity>`; the service is only a name (`src/runs/engine.ts:79-80`); `requestedBy` is not sent | Actor is `requestedBy` (else the agent); the caller goes in `x-via` | **R-7** |
| 5 | Sand | Raw object IDs and other prefixes: prompt author (`src/control/sessions/api.ts:86`), `host:<appId>` (`:88`), `service:session-limits` (`:451`), `app:<appId>` (`src/control/service.ts:2545`), raw `via` (`:5416`), `x-sand-user` (`src/control/relay.ts:106`) | The principal form; `system:sand` | ID-1 |
| 6 | Footing | `identity.subject` is a raw object ID (`apps/server/src/proposal-service.ts:140`); audit actor is a raw ID or `footing` (`:480`); `mode: service` means the agent owns the run (`packages/agent-run-contract/src/schemas.ts:58-61`) | `subject: user:<oid>`; `system:footing`; mode `agent`, with `service` as an alias for one release (also in Agent Plane) | ID-1, ID-4 |
| 7 | All | No `via` chain: Sand one app ID (`src/control/service.ts:5416`); Switchboard none, and its `attributes.via` means `web` or `admin` (`src/api.ts:98`); Agent Plane's `chain` is dev-only (`src/auth.ts:107`) | `x-via` on every hop; `via` in every record and as a Switchboard rule attribute; rename Switchboard's attribute to `channel` | ID-2 |
| 8 | All | Run and correlation IDs only as Agent Plane labels (agentplane `src/runs/api.ts:162-165`); none in Sand's audit and usage (sand `src/control/store.ts:410-418`) or Switchboard's audit | `x-run-id`, `x-correlation-id`, `traceparent`; session fields `runId` and `correlationId` in Sand | ID-2 |
| 9 | Sand | Grant end computed, no scope (`src/control/store.ts:420-423`, `src/control/service.ts:2571`); three stores, two routes (`:2832`, `:4072`); no route for connection grants | Stored `expiresAt` and `scope`; the scope is a policy level; `GET /v1/grants`; the Access page | ID-3 |
| 10 | All | Audit fields differ: Sand `actor, action, detail, via` (`src/control/store.ts:410-413`); Switchboard `owner, userId, requestId` (`src/audit.ts:26-29`); Footing `actor, action, target, data` (`packages/adapters/store-sqlite/migrations/0005_suggestions.sql:19-26`); Agent Plane has no audit table | The fields of decision 6 | ID-5 |
| 11 | Sand | `sessions.payer` has no reader or writer (`src/control/sessions/schema.ts:16`); a service cannot use the gateway (`src/control/service.ts:1536`, `:2522`) | Drop `payer`; Sand ADR 0001 slices for service and host callers | ID-6 |
| 12 | Switchboard | Sends only the credential to an upstream (`src/credentials.ts:59`) | Send `x-owner`, `x-actor`, `x-via`, `x-correlation-id` to upstreams marked as ours | ID-7 |
| 13 | Agent Plane | Registry `grants` are tool access (`src/registry/schema.ts:47`) | Rename to `upstreams` | ID-7 |
| 14 | Agent Plane | Definitions only from the registry folder (`src/main.ts:102`, `src/registry/load.ts:68`); no write API for agents (`src/api.ts:930`, `:936`) | Registrars (decision 8): `PUT /v1/agents/<name>` by a deploy identity, its names only, under its capability maximum, with source and version recorded | ID-8 (later) |

**Order.** Each slice is small and ships alone:

1. **S7** (sand, gap 1). Needed before any person-owned author run.
2. **R-7, Sand part** (sand, gap 2). Uses the name `x-via` from the start.
3. **R-7** (agentplane, gaps 3 and 4). Footing's Draft then runs end to end; the person grants Footing in Sand.
4. **ID-1** principal form everywhere (sand, footing, switchboard).
5. **ID-2** the headers of decision 2, with the old names as aliases (all).
6. **ID-3** grants with scope and stored expiry, one list, the Access page (sand).
7. **ID-4** run contract `identity.mode: agent` and `subject: user:<oid>` (footing, agentplane).
8. **ID-5** one audit shape (all).
9. **ID-6** the owner pays: drop `payer`, usage with run and correlation (sand, with Sand ADR 0001).
10. **ID-7** caller facts to our own upstreams, and the rename of agent `grants` (switchboard, agentplane).
11. **ID-8** registrars (agentplane, decision 8). Later: not part of R-7 or S7.

## Consequences

- **Sand** is the home of grants and of the person's credentials, and checks the grant of the origin on every
  person-owned call. An app can be an agent host and act for people.
- **Agent Plane** runs work for a person as a carrier: private run, the person's credentials through Sand, the
  narrowed policy, the chain in `x-via`.
- **Switchboard** records and matches on `via`, and passes the caller facts to our own upstreams.
- **Footing** sends principals, not raw IDs. Its engineers grant Footing in Sand, not Agent Plane (this changes the
  wording of point 4 of footing ADR-0018's amendment).
- **Harder.**
  - Header renames touch every product. The alias window keeps old and new callers working, but each product must
    remove the old names on time.
  - A carrier is trusted for the `via` it sends. A bug in Agent Plane could name the wrong origin. Its tests must
    cover it, and Sand records the carrier next to the origin.
  - A person-owned run needs a Sand account, a model login, a Git login and a grant. Each missing step is a clear
    error (`login_required`, `grant_required`), not a fallback.
