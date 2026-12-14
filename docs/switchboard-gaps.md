# Switchboard: gaps that need research and decisions

Status as of 2026-12-13, against switchboard@0.14.1 and sand@0.34.0; SG-05, SG-30, SG-32 and SG-33 as of 2026-12-14,
against switchboard@0.15.0 (below). First written 2026-12-03 against Switchboard
0.7.0 (`ca1a128`) and Sand 0.16.3 (`6ff4de8`); §7 (MCP hosts) was added 2026-12-04. The status column of each table
is the state in 0.14.1, and a path in it is a path of that version unless it names another product. Since 0.7.0 one
gap is closed (SG-35, 0.12.0) and one is built (SG-43, 0.9.0); the others are as before, with new evidence. SD-7 and
SG-36 (HA) are still open. Switchboard deploys alone in `rg-switchboard`
([ADR 0008](adr/0008-each-product-deploys-alone.md), [switchboard-standalone.md](switchboard-standalone.md)); the
deployed version is in [releases.md](releases.md).

**Switchboard 0.15.0 (released and deployed on 2026-12-14).** The release partly closes SG-05 (a connect link in
`credential_missing`, switchboard #18) and SG-33 (the kill switch of an upstream, #19), and so adds to SG-32. It adds
grants with an expiry (roadmap item 11, #14 and #22), which SG-30 names; SG-30 stays absent. It also adds caller facts
to upstreams (`callerHeaders`, roadmap item 10), which no row names. These four rows were checked again against
switchboard@0.15.0, and each has a note "Since 0.15.0". The other rows were not checked again: their status and paths
are of 0.14.1, as the column header says.

This register compares Switchboard with a reference design of a central MCP gateway for an organization (called
"the proposal" below; the design itself is not in this repository) and lists what is missing or different. Each
item is a question for research, a decision, or both. It is a long-term list, not a plan for a release.
[ADR 0003](adr/0003-switchboard-standalone-product.md)
(accepted) makes Switchboard a standalone product: "a central MCP and skills gateway for people and agents". This
register is the backlog of that product.

**Exists**: shipped in Switchboard. **Partial**: shipped, but less than the proposal. **Absent**: not built.
**Differs**: built, but on another model than the proposal. **R**: needs research. **D**: needs a decision.

## How we track it

- Until the Epic exists, this page is the list. Change it with a pull request.
- ADR 0003 is accepted (2026-12-03). The next step is to make the Epic "Switchboard: gateway research and
  decisions" in Azure Boards (area `<project>\Switchboard`, tags `switchboard` and `research`). Make one Issue for
  each open item, with the ID in the title (`SG-07: ...`), and link the Issue here.
- A decision that binds only Switchboard goes in the Switchboard repository. A decision that binds Sand or Orchestra
  too goes in [docs/adr/](adr/). Then set the item to its outcome and link the record.
- Items that are already Stage 1 work keep their work item. They are listed here only as "see roadmap item <n>".

## 1. Identity and sign-in

| ID | Gap | Switchboard 0.14.1 | Kind | Question |
| --- | --- | --- | --- | --- |
| SG-01 | The gateway as its own OAuth authorization server, federated to Entra | **Differs.** Switchboard only checks tokens. Its protected resource metadata names Entra as the authorization server (`src/server.ts:177`). | R+D | Do we put an authorization server in front of Entra? Alternatives: our own, a product (Agentgateway, Entra features), or Entra only. This choice decides SG-02, SG-03 and SG-05. |
| SG-02 | Sign-in for clients that need dynamic client registration (DCR) or another way to register a client | **Partial.** Entra has no DCR. The public client ID and the `switchboard login` / `switchboard connect` CLI are still "Next" (`docs/design.md:79-82, 316`; `README.md`: "public client ID and CLI fallback are next"). No CLI is in the repository. | R | Which clients need DCR, client ID metadata documents, or a fixed client ID today? Does the CLI fallback cover the rest? |
| SG-03 | Enterprise-Managed Authorization (ID-JAG) from clients | **Absent.** No ID-JAG in `src/` (the only `jwt-bearer` grant is Entra on-behalf-of, `src/tokens.ts:255`). | R+D | Can our Entra tenant issue ID-JAGs, and which clients send them? Does EMA need SG-01 first? |
| SG-04 | EMA toward upstreams (Atlassian Rovo, Supabase) | **Absent.** On-behalf-of exists for `entra` upstreams on the direct interface (`docs/mcp-credentials.md` 2.1, `src/tokens.ts`). | R | Which of our upstreams accept an ID-JAG, and what does that replace in the per-person connect flow? |
| SG-05 | Connect an upstream from the first call: URL elicitation, or a link in the tool result | **Absent.** An upstream with no credential for the owner is left out of `tools/list` (`docs/design.md:140`). A call gets `credential_missing` with the text "connect it in switchboard first" and no link (`src/credentials.ts:41`). No elicitation (`docs/adapter.md:81`: the adapter answers elicitation with "method not found"). **Since 0.15.0: Partial** (switchboard #18). The tool result of `credential_missing` has `upstream`, `connectUrl` and `connectBy`: a person gets the connections page of the web app, an agent or service owner the admin page (`src/gateway.ts` `connectLink`; base `SWITCHBOARD_PUBLIC_URL`). Still no elicitation, and the upstream is still left out of `tools/list` (`docs/design.md:140`). | D | Do we list the tools of an upstream that is not connected? Do we return a connect URL, as an elicitation and in the tool result? |
| SG-06 | Long-lived refresh for Copilot Studio with manual OAuth | **Absent.** The refresh lifetime is Entra's (no authorization server of its own, SG-01). | R | Does the Copilot Studio refresh issue need SG-01, or does DCR or dynamic discovery avoid it? |
| SG-07 | Service identities for headless agents (Copilot cloud agent, scheduled jobs), each with a named owner and a narrow profile | **Partial.** Agent identities exist (`Switchboard.Agent`, `agent:<name>`, per-owner credentials, `denyTools`, argument filters). An agent identity can call the direct interface with its own app token and the role `Switchboard.Agent` (`src/auth.ts:228`, `docs/deploy.md` "Before the first deploy"); a service account is an agent identity (`docs/mcp-credentials.md`, "Words"). No `service:` owner kind is planned (`docs/design.md:95`, [ADR 0005](adr/0005-one-bot-for-each-team.md)). | R+D | How does a headless client outside Sand, such as the Copilot cloud agent or a scheduled job, authenticate to Switchboard? Who owns its credential, and who may issue one? Which upstreams may it use (the proposal's open question)? |

## 2. Tool exposure

| ID | Gap | Switchboard 0.14.1 | Kind | Question |
| --- | --- | --- | --- | --- |
| SG-08 | Profiles as named sets of *visible* tools, with the rest reachable by search | **Differs.** A Switchboard profile narrows the grants: tools outside it are refused (`docs/design.md:109-110`). Visibility is `?load=<patterns>`, and Sand keeps the patterns, not Switchboard (`docs/design.md:198-212`; sand@0.34.0 `docs/mcp.md` "Tools of a gateway"). | D | Do we add named tool sets on the server, apart from profiles? What are the words and the URL (`/p/<name>` or `/mcp/<profile>`)? How does a set relate to a persona ([factory-identity.md](factory-identity.md) §2)? |
| SG-09 | Full mode with `listChanged` | **Partial.** `load=*` lists every allowed tool, and the design advises against it (`docs/design.md:209-212`). `listChanged` is `false` (`src/mcp.ts:85`). | D | Do we offer a full mode? Do we send list-changed notifications on a stateless endpoint? |
| SG-10 | Destructive tools always listed as real tools, also in discovery mode | **Absent.** Tiers exist and are in `_meta` (`switchboard/tier`, `src/mcp.ts:77`). The toolbox lists only the `load` patterns and the meta-tools. | D | Do we always list destructive tools? Or is the gateway's own confirmation (SG-11) enough? |
| SG-11 | Confirmation of write and destructive calls by the gateway | **Absent** on `/mcp`. The explorer asks before a write (`docs/design.md:259-260`). "Approval for destructive tools" is still "Next" (`docs/design.md:318-319`). | R+D | Do we ask by elicitation on the direct interface and by a Sand session request on the sand interface? Which clients support elicitation? How does this meet approval requests ([factory-identity.md](factory-identity.md) §2)? |
| SG-12 | Tool names | **Differs.** The names are `<upstream>__<tool>`, chosen for the `[A-Za-z0-9_-]{1,64}` rule (`docs/design.md:13-14`). The proposal writes `jira_search_issues`. | D | Keep `__` and correct the proposal. Our starting position: keep `__`. |
| SG-13 | `describe_tool` meta-tool | **Differs.** `tool_search` returns the schema and tier of each tool, so there is no separate describe step (`docs/design.md:204-206`). | D | Do we add `describe_tool` for clients that expect three meta-tools? Our starting position: no. |
| SG-14 | Default mode for the company entry | **Exists** as a default: with no `load`, a caller sees only the meta-tools (`docs/design.md:209`). | D | Is the default the meta-tools only, or a small default set (SG-08)? This is the proposal's open question. |

## 3. Skills

Switchboard serves no skills today (no skill in switchboard@0.14.1 `src/`). Sand copies its own skills
(`sand-handoff`, `sand-tools`) into the home folder of each sandbox (sand@0.34.0 `src/client/handoff.ts:12, 135`).
`sand-github` is removed, as [ADR 0004](adr/0004-github-from-sandboxes-through-the-gateway.md) decided: Sand deletes
its old files (sand@0.34.0 `src/client/handoff.ts:141`, `RETIRED_PATHS`).

| ID | Gap | Switchboard 0.14.1 | Kind | Question |
| --- | --- | --- | --- | --- |
| SG-15 | The MCP Skills extension (`skills/list`, `skills/get`, `skill://` resources, digests, `ttlMs`, `cacheScope`) | **Absent.** The endpoint has only tools (`src/mcp.ts:85`). | R | How stable is the extension (Beta on 2026-07-28)? Does the MCP TypeScript SDK support it, so that we keep the rule "the SDK carries the protocol" (`docs/design.md:176-181`)? Which clients load it? |
| SG-16 | The fallback for clients without the extension: `get_skill` and `search_skills` | **Absent.** | D | Are they meta-tools next to `tool_search`, in the same toolbox? |
| SG-17 | The source of truth and publishing: a `skills-catalog` repository, with CI checks of format, owner and review date | **Absent.** | D | Which repository, who reviews, and how does Switchboard get a release: by pull, or by a push from CI? |
| SG-18 | Visibility, lifecycle and audit of skills: opt-in by profile, sponsored and community, deprecation stubs, retirement, `skills/get` in the audit | **Absent.** | D | Do skills use the same rules and profiles as tools, or another model? |
| SG-19 | Trust: serve only skills that CI published; keep the origin of upstream skills in `_meta`; scripts in skills | **Absent.** | R+D | Do we pass through the skills of upstream servers at all? Do we allow scripts in sponsored skills? |
| SG-20 | Sand's own skills | **Differs.** Sand copies them (above). | D | Do Sand's skills move to the gateway, and how does a sandbox without a gateway get them? This binds Sand: make it an ADR here. |

## 4. Clients and distribution

| ID | Gap | Switchboard 0.14.1 | Kind | Question |
| --- | --- | --- | --- | --- |
| SG-21 | Verified clients | **Partial.** The explorer's setup page has snippets for Claude Code, Cursor and other `mcpServers` files, and VS Code (`web/src/pages.tsx`). No harness is recorded as checked end to end on the direct interface. Sand runs only omp (sand@0.34.0 `src/harness/registry.ts:116-121`, Claude disabled). | R | Test each client in the proposal's matrix against the direct interface: Claude Code, VS Code Copilot, Copilot CLI, Pi, Cursor, Copilot Studio, Microsoft 365 Copilot. Record what works. |
| SG-22 | One server name in every harness | **Differs.** The setup page uses `switchboard` or `switchboard-<profile>` (`web/src/pages.tsx:185`). Sand writes Switchboard as its gateway `default` (`docs/deploy.md` "After the deploy: Sand"; Sand has no bundled gateway since 0.19.0). The proposal uses `company`. | D | Which name? It binds Sand (the gateway name), the setup page and every plugin. |
| SG-23 | Distribution by plugins and managed settings (`agent-plugins`, Claude Code and Copilot managed settings, Pi MDM) | **Absent.** | D | Who owns the plugin repository: Switchboard, a separate repository, or the company IT setup? What is the stable URL that every plugin carries (see ADR 0003, "Address")? |
| SG-24 | Setup page for every client | **Partial** (SG-21). | D | Add Copilot Studio wizard values, Pi, Copilot CLI and deep links once SG-21 says what works. |
| SG-25 | A private MCP registry with the gateway as its one entry | **Absent.** | R | Which clients read a registry (Copilot), and what does an entry for each profile need? |
| SG-26 | Microsoft surfaces: a declarative agent, a Copilot Studio template, Foundry | **Absent.** Foundry sends its managed identity, not the person. | R | Which of them need SG-01 or SG-02? How does this meet the Teams work of [factory-identity.md](factory-identity.md) Stage 2? |

## 5. Governance and observability

| ID | Gap | Switchboard 0.14.1 | Kind | Question |
| --- | --- | --- | --- | --- |
| SG-27 | The client in the audit (MCP client info, OAuth client ID) and the size of the result | **Absent.** The audit record has the event, owner, person, interface, attributes, profile, request ID, upstream, tool, tier, outcome, time and detail, and no client or size (`src/audit.ts:10-40`). | D | Add `client` and `bytes`? Note that client info is set by the client, so it is not proof. |
| SG-28 | Export to the SIEM | **Partial.** The audit goes to SQLite and as JSON lines to the log (`src/audit.ts:51`). [INFERENCE] The JSON lines reach Log Analytics through Container Apps logs. | R | Which SIEM? What schema and retention does it need? |
| SG-29 | A credential inventory for admins: connections by person, scopes, last use, expiry | **Partial.** A person sees their own (`/api/me/connections`). An admin sees and sets the credentials of agent identities and service owners (`GET /api/admin/owners/<owner>/connections`), never a person's (`src/admin.ts:23-25`). There is no view of everyone's connections. | D | What may an admin see about a person's connections? |
| SG-30 | Automatic removal of stale grants (90 days without use) | **Absent.** The 90 days in Switchboard are the audit retention (`SWITCHBOARD_AUDIT_DAYS`, `src/main.ts:91`). Grants with an expiry are roadmap item 11. **Since 0.15.0:** a rule can have `expires` (item 11, switchboard #14; `src/policy.ts`), and the check warns `rule_expired` (`src/lint.ts`). Nothing removes a rule or a stored connection after a time without use. | D | Do we remove a stored connection after N days without use? |
| SG-31 | Policy by Entra groups | **Differs.** Rules match caller attributes: interface, owner, Sand session and labels (`docs/design.md:37, 100-101`). No group claim is read. | R+D | Groups claim or app roles? What happens with group overage? How does this meet the outside policy authority ([factory-identity.md](factory-identity.md) §8)? |
| SG-32 | Global blocks: switch off a tool, an upstream, a client ID or a person's whole vault, in one action | **Partial.** A configuration change takes effect without a restart (`docs/design.md:292-294`): an admin can remove an upstream or add `denyTools`. There is no block by client, and no action that removes all of one person's connections. **Since 0.15.0:** one action deletes every stored connection of one upstream (SG-33). Still no block by client and no action for one person's connections. | D | Which blocks need their own action, apart from a configuration change? |
| SG-33 | Kill switch per upstream: revoke all stored tokens and force a new consent | **Absent.** A refresh that the upstream refuses removes one connection (`docs/design.md:155`); there is no action for all of them. **Since 0.15.0: Partial** (switchboard #19). `DELETE /api/admin/upstreams/<name>/connections` and the admin button "Delete all connections" delete the stored connection of every owner for one upstream, and the open connects; the audit record is `admin.credential.delete_all` (`src/admin.ts`). Switchboard does not revoke the tokens at the upstream (`docs/design.md:289-294`). | D | Do we also revoke the tokens at the upstream where it supports revocation? The delete is decided. |
| SG-34 | Data controls: response size caps, PII redaction per upstream | **Absent.** Argument filters exist on the way in ([docs/rules.md](https://github.com/nquandt/switchboard/blob/v0.14.1/docs/rules.md)). No cap or redaction of results. | R+D | Do caps and redaction belong in the gateway? What do they cost in latency and in correctness of results? |
| SG-35 | Audit of credential and configuration changes for agent identities | **Exists** since 0.12.0. Each admin set or delete of an agent identity's credential (`admin.credential.put`, `admin.credential.delete`) and each saved configuration version (`admin.config.save`) is an audit record, with the admin, the target and the time, never a value (`docs/design.md:276-288`, `CHANGELOG.md` 0.12.0). Roadmap item 13. | — | — |

## 6. Operations

| ID | Gap | Switchboard 0.14.1 | Kind | Question |
| --- | --- | --- | --- | --- |
| SG-36 | HA and an SLO, since every agent depends on the gateway | **Differs.** It scales to zero, with at most one replica, SQLite with Litestream, a cold start of some seconds, and up to `syncInterval` of writes lost after a crash (`docs/design.md:227-246`, `infra/switchboard.bicep` `maxReplicas: 1`, `docs/deploy.md` "Cost and limits"). | R+D | What SLO do we set? Do we need more than one replica, and so another store (Orchestra's Postgres work is a reference)? This is also a decision in ADR 0003. |
| SG-37 | Vault and key management | **Partial.** Each value is sealed with AES-256-GCM, bound to its owner and upstream, with one seal key in Key Vault. The seal key can never change: a new key makes every stored connection unreadable (`docs/design.md:168-170`, `docs/deploy.md` "Cost and limits"). No rotation in `src/`. | R+D | Do we rotate the seal key (re-seal, or envelope keys for each owner)? This answers the proposal's open question on the vault backend. |
| SG-38 | Build or buy | **Decided in practice:** Switchboard is built. | D | Record the decision, and the trigger to look again. SG-01 and SG-03 are the most likely trigger (Agentgateway supports ID-JAG). |

## 7. MCP hosts

Switchboard v0.8.0 adds MCP hosts: it runs an upstream MCP server in an Azure Container Apps sandbox, one for each
identity, and reaches it over an iroh tunnel through a tunnel gateway (switchboard@0.14.1 `docs/mcp-hosts.md`). These
items are not in the gateway proposal. They come from the MCP hosts design. The column gives the state in 0.14.1.

| ID | Gap | Switchboard 0.14.1 | Kind | Question |
| --- | --- | --- | --- | --- |
| SG-39 | The iroh relay | **Differs.** The tunnel uses the public n0 relays (`tunnel/src/main.rs:210`, `presets::N0`; `docs/mcp-hosts.md` "Security notes": a relay of your own is open). | R+D | Do we keep the public n0 relays, or run our own relay? What does each cost, and what does a company network permit? |
| SG-40 | Egress inspection for host sandboxes | **Absent.** A host sandbox has egress default Allow with traffic inspection None (`src/hosts.ts:180`; `docs/mcp-hosts.md`: "to be narrowed"). | R+D | Which egress policy does a host sandbox need, and where do we enforce it? |
| SG-41 | HA of the tunnel gateway | **Partial.** There is one gateway process (a sidecar of the one replica). A host reconnects only to that process (`docs/mcp-hosts.md` "Security notes"). | R+D | Do we need more than one gateway? How does a host find a second gateway, and how does a call find the gateway that holds the tunnel? |
| SG-42 | The cost of host sandboxes | **Partial.** There is one ACA sandbox for each identity. A sandbox suspends when idle, and `autoDelete` removes it after N days without use: `host.deleteAfterDays`, 1 to 365, default 14 (`src/config.ts:141`, `src/hosts.ts:184`). | D | What is N? What is the cost for each identity at rest and in use, and what is the limit on the number of identities? |
| SG-43 | The MCP host deploy in the POC | **Exists** since 0.9.0. The deploy makes the sandbox group, the tunnel gateway sidecar and the disk image (profile field `mcpHosts`); the POC test passed with v0.9.0, and the `ado` upstream of the POC moved to a host on 2026-12-04 (`docs/mcp-hosts.md` "Plan", `docs/deploy.md`). Open: turn off the ADO sidecar (`azureDevOpsSidecar`). | D | The deploy is done with the answers of today to SG-39 to SG-42. When do we turn off the ADO sidecar? |
