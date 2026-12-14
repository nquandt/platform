# Contracts between the products

Status as of 2026-12-14. Versions: Sand 0.35.0, Switchboard 0.15.0, Agent Plane 0.11.0, Footing 0.8.0, Orchestra
5.5.0, platform dashboard 0.1.3 (the release tags, all deployed; see [releases.md](releases.md)). Each row and section
below was checked on 2026-12-13 against the versions before (Sand 0.34.0, Switchboard 0.14.1, Agent Plane 0.10.1,
Footing 0.7.1, Orchestra 5.4.0). On 2026-12-14 the rows that the release batch changed were checked again against the
new tags, and nothing is unreleased on `main` of a product. A code reference with a version (`sand@0.34.0`) is of that
version. The boundaries that changed since the check of 2026-12-11 (Sand 0.30.0, Agent Plane 0.9.3) are runs for a
person (Sand 0.33.0, Agent Plane 0.10.0), the session repository list S7 (Sand 0.32.0, sent by Orchestra 5.5.0) and the
questions of the agent (Sand 0.33.0; Agent Plane 0.11.0, Orchestra 5.5.0). The Orchestra → Sand section was written at
Sand 0.16.3; a code reference marked `sand@0.16.3` is of that version, and the claim still holds at 0.35.0.

**Exists**: shipped and documented in the product. **Partial**: shipped, with a known gap. **Proposed**: not built.

## Summary

| Boundary | Status | Where it is defined |
| --- | --- | --- |
| Orchestra → Sand: start and control sessions | Exists. From Orchestra 5.5.0 each create sends the S7 policy (`policy.git`, `policy.repositories`), `questions: { route: "human" }`, and for a dispatch try or a delegated child `limits: { timeoutSeconds: 43200 }`; `requires.sand.version` is `>=0.32.0`. Sand 0.35.0 still accepts a create with no policy, with the header `x-sand-deprecation: policy-required-next-minor` | sand `docs/service-callers.md`; orchestra `docs/architecture.md`, "Work-item dispatch sessions" |
| Sand → Orchestra: the event feed | Exists. From Orchestra 5.5.0 it reads the feed with `include=requests` (Sand 0.33.0, E4) and shows the open requests | sand `docs/service-callers.md` (A7, `GET /v1/events`) |
| Sand → Orchestra: agent tools (relay MCP) | Exists. From Orchestra 5.5.0 the deploy turns it on only with the profile fields `sand.relayAudience` and `sand.relayCaller` | orchestra `docs/architecture.md`, "Agent tools" (`POST /sand-relay/mcp`) |
| Sand → Switchboard: the gateway relay | Partial: no proof of session provenance (below) | sand `docs/mcp.md`, "Gateways"; switchboard `docs/deploy.md`, "After the deploy: Sand" |
| Sand → Switchboard: agent tokens for upstreams | Exists | sand `docs/mcp.md`, "Agent identities and the gateway" (since 0.12.1) |
| Orchestra → Switchboard | Proposed (switchboard@0.15.0 `README.md`: Switchboard calls no Orchestra API) | switchboard `docs/design.md`, "Orchestra (later)" |
| Switchboard → Orchestra (Orchestra as an upstream) | Proposed | switchboard `docs/design.md`, "Orchestra (later)" |
| Non-human (bot) owner of a Sand session | Exists: the agent owner `agent:<identity>` of an agent host (Sand 0.18.0) | sand `docs/agent-host.md` |
| Policy authority → Switchboard | Proposed: grants come only from Switchboard's own configuration (switchboard@0.14.1 `docs/rules.md`) | [factory-identity.md](factory-identity.md) §8 |
| Teams adapter ↔ Orchestra | Proposed; replaced by Teams SDK → Agent Plane, which is not built (agentplane@0.10.1 `README.md`: no Teams connector yet) | [factory-identity.md](factory-identity.md) §8, [agent-plane.md](agent-plane.md) §10 |
| Agent Plane → Sand: agent-owned sandboxes (`Sand.AgentHost`) | Exists (Sand 0.19.1, Agent Plane 0.7.x; added 2026-12-08). Session limits, the session Git policy and the end-of-run sandbox delete: Sand 0.23.0, Agent Plane 0.9.0 | sand `docs/agent-host.md` §11, §13, §14 |
| Agent Plane → Sand: the agent host acts for a person (R-7, `"modes": ["agent-host", "app"]`, `x-sand-on-behalf-of`, `x-via`) | Exists (Sand 0.33.0, Agent Plane 0.10.0) | sand `docs/agent-host.md` §15; sand `docs/service-callers.md`, "An agent host that acts for a person (R-7)" |
| Agent Plane → Sand: the questions of the agent (Sand E6, `questions.route`) | Exists (Agent Plane 0.11.0, Sand 0.33.0): a chat or a thread sets `route: "parent"` and reads and answers Sand's requests (`GET /v1/sessions/<id>/requests?status=open`, `POST /v1/sessions/<id>/requests/<request ID>`); a run sets `route: "off"`. Needs Sand 0.33.0 (`requires.sand.questions`); an older Sand ignores the field. Not tested against a real Sand | agentplane `docs/api.md`, "Questions of the agent"; sand `docs/agent-host.md` |
| Services → Agent Plane: runs (`POST /v1/runs`, app role `AgentPlane.Invoke`) | Exists. Agent-owned runs: Agent Plane 0.8.0 (Footing's judge). Runs for a person (`identity: { mode: "on-behalf-of", subject }`, feature `identity.on-behalf-of`): Agent Plane 0.10.0 with Sand 0.33.0 (Footing's Draft, footing@0.8.0 `packages/agent-tasks/src/propose.ts`). Artifacts (S6) are not there: `GET /v1/runs/{id}/artifacts/{name}` is always 404. From Agent Plane 0.11.0, `GET /v1/openapi.json` with a token also has the schemas of each run persona that the caller may invoke (A5). From Footing 0.8.0, `requires.agentplane` is `>=0.10.0` for a Draft as the engineer (the default), else `>=0.8.0`, and the run error codes of R-7 (`grant_required`, `login_required`, `policy_required`, `forbidden`) are in the contract | [ADR 0013](adr/0013-agent-runs-typed-invoke-api.md); agentplane `docs/runs.md`, "A run for a person (R-7)" |
| Sand → Agent Plane: the run tools (the host's relay, `/v1/run-tools/mcp`) | Exists (Sand 0.23.0, Agent Plane 0.8.0). Sand's managed identity needs `AgentPlane.Invoke`. From Agent Plane 0.10.0 the principal must be the run's owner (`agent:<identity>` or `user:<object ID>`) | sand `docs/agent-host.md` §14 |
| Agent Plane → services: run webhooks (Entra token of Agent Plane's identity) | Exists (Agent Plane 0.8.0) | agentplane `docs/runs.md`, "Webhooks" |
| Sand: an agent identity that is also a service of Agent Plane (one shared identity) | Exists as a POC choice; the deny list `tokenAudienceDeny` (Sand 0.23.0) closes the token risk | sand `docs/agent-identity.md`, "A managed identity as an agent identity" |
| Services → Sand: runs owned by a person (service caller, ADR 0013 S1 to S8) | Partial. The service-caller path is still preview (sand@0.34.0 `docs/service-callers.md`). Exists: S1 (`repos` with `ref` and `depth`, Sand 0.22.0), S5 (Sand 0.23.0), S7 (`policy.repositories`, Sand 0.32.0). Partial: S8 (usage rows per session, `GET /v1/usage?session=`, for the service's own sandboxes; no usage in a run result). Proposed: S2, S3, S4 (agentplane@0.10.1 `docs/runs.md`: "Sand has no tool profile yet"), S6 | sand `docs/service-callers.md`, `docs/git.md` "The policy of a session", `docs/control-plane.md`; [ADR 0013](adr/0013-agent-runs-typed-invoke-api.md) |
| Agent Plane → Switchboard: agents as tools | Proposed (Agent Plane phase 2; agentplane@0.10.1 `README.md`: Agent Plane calls Switchboard only to wake it) | [agent-plane.md](agent-plane.md) §7 |
| Each product → platform dashboard: deploys (`POST /v1/deployments`) and status (iroh `platform/status/1`) | Exists for Sand, Switchboard, Agent Plane, Orchestra, and Footing from 0.4.0 (with `GET /v1/version`; each version in [releases.md](releases.md)); dashboard 0.1.3 | [ADR 0009](adr/0009-platform-dashboard.md), [dashboard/README.md](../dashboard/README.md) |

## Orchestra → Sand

- **Caller.** Orchestra's managed identity, app-only, with the Sand app role `Sand.Service`. It is in Sand's
  `SAND_SERVICES` with mode `app`.
- **Owner of the work.** A person. Each session call sends `x-sand-on-behalf-of: <person>`. Sand acts only while
  that person's service grant is active (`sand services grant orchestra`). The service can read, change and
  interrupt only the sessions that it made.
- **Inference.** The person's own model logins. There is no inference account for a project.
- **Idempotency.** `clientRequestId` on each create and each prompt. A retry gets the first result.
- **Limits that matter for shared work.** Sand refuses an agent identity, `env` and `egress` from a service
  (sand@0.16.3 `src/control/service.ts:2607-2610`; at sand@0.34.0 `src/control/service.ts:3692-3696`). The owner of a
  session is always the calling person (sand@0.16.3 `src/control/sessions/api.ts:650`).
- **The repository list (S7).** From Sand 0.32.0 an app-only service that makes a session with a sandbox must send
  `policy.git` and `policy.repositories`. Sand 0.35.0 still makes the session without them and answers with
  `x-sand-deprecation: policy-required-next-minor` (`APP_RUN_POLICY_REQUIRED` is `false`, sand@0.35.0
  `src/control/sessions/api.ts:234`; sand@0.35.0 `docs/service-callers.md`, "The window"). The release that ends
  this window breaks the dispatch of an Orchestra older than 5.5.0. Orchestra 5.5.0 sends the policy: a
  dispatch try and a delegated child get `git: "push-branch"`, `branchPrefix: "orchestra/<work item id>/"`,
  `pullRequest: "open"` and the repositories of the project; a lead gets `git: "read"`; a project with no repository
  gets `git: "none"` (orchestra `docs/architecture.md`; `services/orchestra-control/src/sand.ts`). A permanent 4xx
  refusal of a create holds the dispatch as `sand_<code>`.
- **Questions and limits (Orchestra 5.5.0).** Each create sends `questions: { route: "human" }`:
  the person who started the work answers in Sand. A dispatch try and a delegated child send
  `limits: { timeoutSeconds: 43200 }`. A Sand deployment with `SAND_SESSION_MAX_TIMEOUT_SECONDS` below 43200 refuses
  that create (`400`, sand `src/control/sessions/api.ts`). A session that Sand ends at `deadline` or `turn_limit` holds
  the dispatch.

## Sand → Orchestra

- **Event feed.** `GET /v1/events?after=<n>&wait=<s>`, app-only, filtered by the `via` of the service. Orchestra
  keeps one durable cursor and moves it in the same transaction as the dispatch change. From Orchestra 5.5.0 it adds
  `include=requests` (Sand 0.33.0, E4) and keeps the open requests of each session (table
  `sand_requests`); Sand 0.32.0 ignores the parameter.
- **Agent tools.** A sandbox calls Orchestra tools through Sand's relay. Sand sends its own app token (app role
  `Orchestra.SandRelay`) and `x-sand-user`, `x-sand-session`, `x-sand-sandbox`, `x-sand-labels`,
  `x-sand-request-id`. Orchestra finds a capability row by the `orchestra.*` labels, checks the person, and pins
  the first session. A capability lasts 24 hours (lead) or 12 hours (child, dispatch). No Orchestra token goes into
  the sandbox. From Orchestra 5.5.0 the deploy sets the relay only with the profile fields `sand.relayAudience` and
  `sand.relayCaller` (orchestra `docs/architecture.md`).

## Sand → Switchboard

- **Relay.** `SAND_GATEWAYS` entry with `auth.kind: "entra"`. A sandbox with the credentials outside calls
  `<control>/relay/<name>/mcp`. Sand adds a token of its managed identity (app role `Switchboard.Relay`) and
  `x-sand-principal`, `x-sand-user`, `x-sand-sandbox`, `x-sand-session`, `x-sand-labels`, `x-sand-request-id`.
- **Principal.** `x-sand-principal` is `user:<object ID>`, or `agent:<identity>` for a sandbox with an agent
  identity. A sandbox that an agent host makes for a person (R-7, Sand 0.33.0) is the person's, so its principal is
  `user:<object ID>`. The sandbox cannot set it. Switchboard uses it as the owner for rules and credentials.
- **Agent tokens.** With `tokenResources`, Sand gets a token of the sandbox's agent identity for each Entra resource
  and sends it as `x-switchboard-upstream-token`. Switchboard checks that the token is for the agent identity of
  the owner. Entra has no on-behalf-of exchange for an app token, so this is the only way. Azure DevOps cannot add
  an agent identity as a user, so its presets use a `managed-identity` credential for `agent:*` instead
  (switchboard@0.7.0 `docs/mcp-credentials.md` 2.2a).
- **Tool loading.** The `tools` patterns of a gateway entry go as `?load=`. Switchboard lists only those tools,
  plus `tool_search` and `call_tool`. Each call is checked again, whatever the list shows.
- **Deploy.** Switchboard deploys alone, from its own repository (ADR 0008). Sand no longer deploys it: the value
  `gateway: "bundled"` was removed in Sand 0.19.0 and stops a deploy. Sand's deploy profile has the `gateway` object
  of the Switchboard that runs, `{ "url", "auth": { "kind": "entra", "audience": "api://<Switchboard API app>" },
  "tokenResources": [...] }`, which the deploy writes into `SAND_GATEWAYS` (name `default`). Sand's managed identity
  needs the app role `Switchboard.Relay` on Switchboard's API app (sand `docs/mcp.md`; switchboard `docs/deploy.md`,
  "After the deploy: Sand").

**The gap (partial).** Switchboard trusts the `x-sand-*` headers from any caller with `Switchboard.Relay`. Nothing
proves that a call came from the sandbox and the session that the headers name. A faulty or compromised relay can
send any `user:` or `agent:` principal. A proof of session provenance is Stage 1 work (roadmap items 6 and 8); see
[factory-identity.md](factory-identity.md) §8. Checked 2026-12-14: neither sand@0.35.0 nor switchboard@0.15.0 has it
(no provenance code in `src/`). The egress tickets of Sand 0.32.0 bind a sandbox's calls to Sand's own paths; they do
not reach Switchboard.

## Switchboard: what a caller gets

Reference for the other contracts. Written at switchboard@0.7.0; checked again at switchboard@0.14.1, where each item
below still holds. The items that switchboard 0.15.0 added were checked at switchboard@0.15.0.

- **Adapters** (`src/auth.ts`): `sand` (app role `Switchboard.Relay`), person (scope `Switchboard.Use`, with
  on-behalf-of for `entra` upstreams), agent identity (app role `Switchboard.Agent`), dev. There is no `service:`
  adapter, and none is planned ([ADR 0005](adr/0005-one-bot-for-each-team.md)).
- **Rules** (`src/policy.ts`, `docs/rules.md`): `{match, upstreams, maxTier, denyTools, arguments}`. `match` uses
  `interface`, `owner`, `sand.sandbox`, `sand.session` and `label.<key>`. A caller gets the union of the matching
  rules. Tiers: read < write < destructive. A tool with no annotation counts as destructive.
- **Profiles.** A caller can name a profile. A profile can only narrow the grants. An unknown profile gives nothing.
- **Argument filters.** Allow or deny the values of one argument of a tool. A filter limits only its own rule. Up to
  0.11.1, a second matching rule with no filter makes it useless (the linter warns `filter_bypassed`). From 0.12.0
  (switchboard #56, roadmap item 12), Switchboard refuses a configuration in which rules
  with overlapping callers open the same upstream with different argument filters.
- **Fail closed.** No rule: no tools. No credential for the owner: `credential_missing`. A denial has a reason code.
  From switchboard 0.15.0 (switchboard #18): the `credential_missing` tool result also has `upstream`,
  `connectUrl` and `connectBy` (`user` or `admin`). A person gets `<switchboard>/app/#/connections`; an agent identity
  or a service owner gets the admin page `<switchboard>/app/#/admin/agents/<owner>`. A `static`, `github-app` or
  `managed-identity` credential gets no link. The base is `SWITCHBOARD_PUBLIC_URL` (`src/gateway.ts` `connectLink`).
- **Grants with an expiry** (switchboard 0.15.0, switchboard #14 and #22). A rule takes `expires` (ISO
  8601 with a time zone). From that time it grants nothing. A call that only that rule opened gets `grant_expired`;
  the checks warn `rule_expired` (`src/policy.ts`, `src/lint.ts`).
- **Caller facts to upstreams** (switchboard 0.15.0, switchboard #20; roadmap item 10). An upstream
  with `callerHeaders` (`true`, or a list of `owner`, `user`, `interface`, `profile`) gets `x-switchboard-owner`,
  `x-switchboard-user`, `x-switchboard-interface` and `x-switchboard-profile`. Off by default. The values come from
  the checked caller, never from a request header, and a credential `header` that starts with `x-switchboard-` is
  refused (`src/config.ts`, `src/gateway.ts`). The upstream must trust the headers only from Switchboard.
- **Audit.** `tool.call` with owner, person, interface, sandbox, session, labels, profile, tool, tier and outcome.
  No arguments, results or credentials. Kept 90 days (`SWITCHBOARD_AUDIT_DAYS`). From 0.12.0 (roadmap item 13) an
  admin change is also an audit record: `admin.credential.put`, `admin.credential.delete` (the credential of an agent
  identity) and `admin.config.save` (each configuration version), never a value. From 0.15.0:
  `admin.credential.connect` (an admin's OAuth connect for an agent or service owner, switchboard #13) and
  `admin.credential.delete_all` (the kill switch of an upstream, `DELETE /api/admin/upstreams/<name>/connections`,
  with the upstream and the count; switchboard #19).
- **Not there** (checked at switchboard@0.15.0): an outside policy authority, grants by resource and operation, attribution of the person to the
  upstream, approval of destructive calls (switchboard `docs/design.md`, "Next", item 3), write receipts (item 2).
