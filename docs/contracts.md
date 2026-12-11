# Contracts between the products

Status as of 2026-12-09. Versions: Sand 0.23.1, Switchboard 0.11.1, Agent Plane 0.9.0, Footing 0.1.3, Orchestra
5.2.0. Checked again 2026-12-11 against the POC of [releases.md](releases.md) (Sand 0.30.0, Switchboard 0.13.0,
Agent Plane 0.9.3, Footing 0.3.0, Orchestra 5.2.1): the releases between name no change to these boundaries, except
that Footing registers with the platform dashboard only from 0.4.0 (last row). The Orchestra → Sand section was written at Sand 0.16.3; its code
references are of that version.

**Exists**: shipped and documented in the product. **Partial**: shipped, with a known gap. **Proposed**: not built.

## Summary

| Boundary | Status | Where it is defined |
| --- | --- | --- |
| Orchestra → Sand: start and control sessions | Exists | sand `docs/service-callers.md`; orchestra `docs/architecture.md`, "Work-item dispatch sessions" |
| Sand → Orchestra: the event feed | Exists | sand `docs/service-callers.md` (A7, `GET /v1/events`) |
| Sand → Orchestra: agent tools (relay MCP) | Exists | orchestra `docs/architecture.md`, "Agent tools" (`POST /sand-relay/mcp`) |
| Sand → Switchboard: the gateway relay | Partial | sand `docs/mcp.md`, "Gateways"; switchboard `docs/deploy.md`, "After the deploy: Sand" |
| Sand → Switchboard: agent tokens for upstreams | Exists | sand `docs/mcp.md`, "Agent identities and the gateway" (since 0.12.1) |
| Orchestra → Switchboard | Proposed | switchboard `docs/design.md`, "Orchestra (later)" |
| Switchboard → Orchestra (Orchestra as an upstream) | Proposed | switchboard `docs/design.md`, "Orchestra (later)" |
| Non-human (bot) owner of a Sand session | Exists: the agent owner `agent:<identity>` of an agent host (Sand 0.18.0) | sand `docs/agent-host.md` |
| Policy authority → Switchboard | Proposed | [factory-identity.md](factory-identity.md) §8 |
| Teams adapter ↔ Orchestra | Proposed; replaced by Teams SDK → Agent Plane | [factory-identity.md](factory-identity.md) §8, [agent-plane.md](agent-plane.md) §10 |
| Agent Plane → Sand: agent-owned sandboxes (`Sand.AgentHost`) | Exists (Sand 0.19.1, Agent Plane 0.7.x; added 2026-12-08). Session limits, the session Git policy and the end-of-run sandbox delete: Sand 0.23.0, Agent Plane 0.9.0 | sand `docs/agent-host.md` §11, §13, §14 |
| Services → Agent Plane: runs (agent-owned, `POST /v1/runs`, app role `AgentPlane.Invoke`) | Exists (Agent Plane 0.8.0; Footing 0.1.x calls it for the judge) | [ADR 0013](adr/0013-agent-runs-typed-invoke-api.md); agentplane `docs/runs.md` |
| Sand → Agent Plane: the run tools (the host's relay, `/v1/run-tools/mcp`) | Exists (Sand 0.23.0, Agent Plane 0.8.0). Sand's managed identity needs `AgentPlane.Invoke` | sand `docs/agent-host.md` §14 |
| Agent Plane → services: run webhooks (Entra token of Agent Plane's identity) | Exists (Agent Plane 0.8.0) | agentplane `docs/runs.md`, "Webhooks" |
| Sand: an agent identity that is also a service of Agent Plane (one shared identity) | Exists as a POC choice; the deny list `tokenAudienceDeny` (Sand 0.23.0) closes the token risk | sand `docs/agent-identity.md`, "A managed identity as an agent identity" |
| Services → Sand: runs owned by a person (service caller) | Partial: the session path exists (preview); S1 to S8 of ADR 0013 are proposed | sand `docs/service-callers.md`; [ADR 0013](adr/0013-agent-runs-typed-invoke-api.md) |
| Agent Plane → Switchboard: agents as tools | Proposed | [agent-plane.md](agent-plane.md) §7 |
| Each product → platform dashboard: deploys (`POST /v1/deployments`) and status (iroh `platform/status/1`) | Exists for Sand, Switchboard, Agent Plane and Orchestra (each version in [releases.md](releases.md)); Footing: from 0.4.0 (with `GET /v1/version`) | [ADR 0009](adr/0009-platform-dashboard.md), [dashboard/README.md](../dashboard/README.md) |

## Orchestra → Sand

- **Caller.** Orchestra's managed identity, app-only, with the Sand app role `Sand.Service`. It is in Sand's
  `SAND_SERVICES` with mode `app`.
- **Owner of the work.** A person. Each session call sends `x-sand-on-behalf-of: <person>`. Sand acts only while
  that person's service grant is active (`sand services grant orchestra`). The service can read, change and
  interrupt only the sessions that it made.
- **Inference.** The person's own model logins. There is no inference account for a project.
- **Idempotency.** `clientRequestId` on each create and each prompt. A retry gets the first result.
- **Limits that matter for shared work.** Sand refuses an agent identity, `env` and `egress` from a service
  (sand@0.16.3 `src/control/service.ts:2607-2610`). The owner of a session is always the calling person
  (`src/control/sessions/api.ts:650`).

## Sand → Orchestra

- **Event feed.** `GET /v1/events?after=<n>&wait=<s>`, app-only, filtered by the `via` of the service. Orchestra
  keeps one durable cursor and moves it in the same transaction as the dispatch change.
- **Agent tools.** A sandbox calls Orchestra tools through Sand's relay. Sand sends its own app token (app role
  `Orchestra.SandRelay`) and `x-sand-user`, `x-sand-session`, `x-sand-sandbox`, `x-sand-labels`,
  `x-sand-request-id`. Orchestra finds a capability row by the `orchestra.*` labels, checks the person, and pins
  the first session. A capability lasts 24 hours (lead) or 12 hours (child, dispatch). No Orchestra token goes into
  the sandbox.

## Sand → Switchboard

- **Relay.** `SAND_GATEWAYS` entry with `auth.kind: "entra"`. A sandbox with the credentials outside calls
  `<control>/relay/<name>/mcp`. Sand adds a token of its managed identity (app role `Switchboard.Relay`) and
  `x-sand-principal`, `x-sand-user`, `x-sand-sandbox`, `x-sand-session`, `x-sand-labels`, `x-sand-request-id`.
- **Principal.** `x-sand-principal` is `user:<object ID>`, or `agent:<identity>` for a sandbox with an agent
  identity. The sandbox cannot set it. Switchboard uses it as the owner for rules and credentials.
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
send any `user:` or `agent:` principal. A proof of session provenance is Stage 1 work; see
[factory-identity.md](factory-identity.md) §8.

## Switchboard: what a caller gets

Reference for the other contracts (switchboard@0.7.0; the argument filters: switchboard `main` after 0.11.1).

- **Adapters** (`src/auth.ts`): `sand` (app role `Switchboard.Relay`), person (scope `Switchboard.Use`, with
  on-behalf-of for `entra` upstreams), agent identity (app role `Switchboard.Agent`), dev. There is no `service:`
  adapter, and none is planned ([ADR 0005](adr/0005-one-bot-for-each-team.md)).
- **Rules** (`src/policy.ts`, `docs/rules.md`): `{match, upstreams, maxTier, denyTools, arguments}`. `match` uses
  `interface`, `owner`, `sand.sandbox`, `sand.session` and `label.<key>`. A caller gets the union of the matching
  rules. Tiers: read < write < destructive. A tool with no annotation counts as destructive.
- **Profiles.** A caller can name a profile. A profile can only narrow the grants. An unknown profile gives nothing.
- **Argument filters.** Allow or deny the values of one argument of a tool. A filter limits only its own rule. Up to
  0.11.1, a second matching rule with no filter makes it useless (the linter warns `filter_bypassed`). From 0.12.0
  (switchboard #56, roadmap item 12; in the POC since 2026-12-09), Switchboard refuses a configuration in which rules
  with overlapping callers open the same upstream with different argument filters.
- **Fail closed.** No rule: no tools. No credential for the owner: `credential_missing`. A denial has a reason code.
- **Audit.** `tool.call` with owner, person, interface, sandbox, session, labels, profile, tool, tier and outcome.
  No arguments, results or credentials. Kept 90 days.
- **Not there.** Grants with an expiry, an outside policy authority, grants by resource and operation, attribution
  of the person to the upstream, approval of destructive calls, write receipts.
