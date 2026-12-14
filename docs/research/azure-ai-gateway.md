# Research: Azure AI Gateway as an optional backend for our products

Status: research note. It is not a decision and not a plan of work. It answers the owner's question of 2026-12-08:
can a company choose Azure AI Gateway (a PaaS) to fill gaps in our platform, for service-agent inference (where
we thought of Foundry), team inference (instead of Sand's gateway) or MCP (instead of Switchboard), and what must
our products expose so that the swap is plug and play? We keep building our own products. This note is about the
seams.

Since written (2026-12-13): sand `docs/inference-gateway.md` exists as a design (approved direction, not built;
sand@0.34.0 `docs/inference-gateway.md`, Sand ADR 0001). For row 4 of section 5, a run persona of Agent Plane can now
name its model (`model`, `models`), so the deployment-wide `AGENTPLANE_SAND_MODEL` is only the default
(agentplane@0.10.1 `src/registry/schema.ts`); there is still no inference endpoint for each agent.

| | |
| --- | --- |
| Written | 2026-12-08 |
| Against | Sand 0.21.1 (`19427d9`), Switchboard 0.11.1 (`b88134c`), Agent Plane 0.7.2 (`3169716`), platform `main` (`1ac906d`) |
| Sources | Microsoft Learn, the GA and preview announcements, the public `Azure/aigateway` repository (`ee5667c`, 2026-12-03), the Ignite 2026 session BRK425. All accessed 2026-12-08. The list is in [Sources](#10-sources). |
| Corrected | 2026-12-09: Entra on-behalf-of to MCP sources is now **verified** (the `Azure/aigateway` labs, lab 33), and per-person access to non-Entra SaaS was checked again (API Management credential manager, Connector Namespace). Sections 3, 4, 7 and 8 and the summary changed. |
| Not read | The in-product docs at `ai.gateway.azure.com/docs` (the page needs a browser; the fetch returned only the title). Facts that only those docs have are marked **not verified**. Nothing was created in Azure. |

## Summary and recommendation

- **What it is.** Azure AI Gateway is a managed gateway for model and MCP traffic. It is a separate Azure resource
  type, `Microsoft.ApiManagement/aigateways`, built on the API Management gateway. It became **generally available
  on 2026-11-17** (Ignite). Before that, it was a preview tier (`AIGateway` SKU) of API Management, which is now
  deprecated.
- **What it does well.** It has one endpoint for many model providers (Foundry, Azure OpenAI, OpenAI, Anthropic,
  Bedrock, Vertex, any OpenAI-compatible endpoint), stable model aliases with failover, and token, request and
  cost limits **per Entra caller**. It also federates MCP servers, OpenAPI APIs and connectors into one MCP endpoint
  and sends OpenTelemetry. Callers sign in with Entra (`https://ai.gateway.azure.com`) or a gateway key.
- **Where it fits for us.** It is a good **company-owned payer** for model use by service agents and by teams. A
  company could choose it instead of calling Foundry directly. It adds what plain Foundry lacks: limits and
  cost attribution per agent identity, failover across providers, and one audit stream. For MCP it can be an
  **upstream of Switchboard**, or a company's tool gateway on its own.
- **Per person on Entra upstreams: yes.** An MCP source can use Entra **on-behalf-of**: the gateway exchanges each
  caller's own Entra token for a token for the source, so the source sees that person and applies that person's
  permissions. This covers any upstream that accepts Entra delegated tokens (a company's own APIs, and by the same
  flow Microsoft Graph, Dataverse or Azure DevOps behind an MCP server). Here AI Gateway does what Switchboard's
  `entra` credential does. The feature shipped on 2026-11-06 and the labs call it "emerging" (section 3).
- **Per person on non-Entra SaaS (GitHub, Jira, Slack): not in AI Gateway.** Its own OAuth source credential is
  one shared connection. Per-user connections exist next to it, in API Management's credential manager and in
  Connector Namespace, but no source we read shows them working through AI Gateway. GitHub takes no Entra token,
  so OBO cannot reach it. For these, Switchboard's per-owner OAuth vault stays the documented path. Its rules by
  owner, Sand session and label, and its tiers, also have no match.
- **Where it does not fit.** It cannot carry a person's own subscription (GitHub Copilot, a Claude seat). Its backend
  credential belongs to the gateway and is shared by all callers. So Sand's per-developer gateway stays the path
  for a person's logins.
- **Recommendation.** Build **one seam**, "an OpenAI- or Anthropic-shaped endpoint with Entra or key auth". Sand's
  gateway and Agent Plane both use it. Then Foundry directly, AI Gateway, LiteLLM and OpenRouter are all the same
  configuration with a different URL and audience. Do not make AI Gateway a dependency or a default. Its cost floor
  ($500 a month for each gateway from 2027-01-01, above 10,000 requests a month) and its preview parts (private
  networking, tool threat protection, automatic model selection) make it a company's choice, not ours.
- **For MCP, the recommendation changes in one place.** A company whose tools all accept Entra can run AI Gateway
  alone and keep per-person access, through OBO. Switchboard stays the choice where people need their own GitHub,
  Jira or Slack connections, agents need to call as themselves, or rules must follow Sand sessions. Keep Switchboard
  able to sit in front of AI Gateway (section 5, row 5) and to be one of its sources (row 6), which OBO now makes
  workable for a person.

## 1. What the product is

| Fact | Value | Status and source |
| --- | --- | --- |
| Resource type | `Microsoft.ApiManagement/aigateways`, same resource provider as API Management, different type | GA. [Learn: concepts](https://learn.microsoft.com/en-us/azure/ai-gateway/concepts) (updated 2026-11-18) |
| Built on | "builds on the API Management gateway foundation", with its own portal, CLI, management API and roadmap | [Learn: compare with APIM](https://learn.microsoft.com/en-us/azure/ai-gateway/compare-api-management-service) |
| Earlier form | Public preview from 2026-07-27 as the AI Gateway **tier** of API Management (East US 2, Sweden Central, free) | [Preview post](https://techcommunity.microsoft.com/blog/integrationsonazureblog/ai-gateway-tier-of-api-management-now-in-public-preview/4540170). The `Microsoft.ApiManagement/service` with `sku.name: AIGateway` is "the deprecated resource type" (`Azure/aigateway` `skills/use-ai-gateway/references/connection.md`) and has a migration tool (`tools/migrate-apim`) |
| GA | 2026-11-17 | [GA post](https://techcommunity.microsoft.com/blog/integrationsonazureblog/azure-ai-gateway-is-now-generally-available-ship-faster-stay-in-control/4572644) (updated 2026-12-04); BRK425 at 4:12 |
| Regions | 17: East US, East US 2, East US 2 EUAP, West US, West US 2, Central US, North Central US, South Central US, Canada East, West Europe, North Europe, UK South, France Central, Sweden Central, Australia East, Japan East, Southeast Asia | GA post. BRK425 at 5:44 says 16 (probably without the EUAP canary region) |
| Scale | Scales by itself; no scale units | BRK425 at 5:44 |
| SKU | `Standard` (the CLI default) | `Azure/aigateway` `skills/manage-ai-gateway/SKILL.md` |
| SLA | Not stated in any source we read | — |
| Deploy | Portal (`ai.gateway.azure.com`), `az aigateway` CLI (**public preview**, Azure CLI 2.75.0 or later), Bicep, REST. Ready "in about a minute" | GA post; `Azure/aigateway` `README.md`. Gateway API version `2026-05-01`; child collections use `2025-09-01-preview`; aliases `2026-11-01` |

**Pricing** (GA post, accessed 2026-12-08; billing starts **2027-01-01**; prices in USD, "may vary by region"; regional
prices come when billing starts):

| Requests a month | Price |
| --- | --- |
| Up to 10,000 | Free |
| 10,001 to 10 million | $500 a month for each gateway, billed hourly |
| Above 10 million | $500 plus $20 for each additional million, billed in steps of 10,000 requests |

- The post is not consistent. The intro says the 10,000 free requests are "per gateway". A footnote says they are
  "per subscription… shared across all of its AI Gateway instances".
- The API Management pricing page still says AI Gateway pricing is "coming soon". It also says the gateway is "free
  for up to 100,000 requests when created as an AI Gateway in Azure AI Foundry" ([APIM pricing](https://azure.microsoft.com/en-us/pricing/details/api-management/)).
  That is probably the older, APIM-based "AI gateway in Foundry". Check this before a decision.
- Model use is billed by each backend at its own price. AI Gateway adds no token fee. Automatic model selection has
  no router fee while it is in preview ([Learn: model router with AI Gateway](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/model-router-ai-gateway)).

**The cost of an idle POC.** An idle gateway costs nothing. A gateway with fewer than 10,000 requests a month is
free. But one model turn of a coding harness is one request, and one tool call is one request. One developer can
make more than 10,000 requests in a few working days. So a POC that is really used costs about **$500 a month for
each gateway**. How "billed hourly" works below 10 million requests (a full month or prorated hours) is not stated.

## 2. Model inference

**APIs that callers use** (`Azure/aigateway` `skills/use-ai-gateway/references/models.md`; GA post):

| Shape | Path on the gateway | Notes |
| --- | --- | --- |
| OpenAI Chat Completions | `<runtime>/default/models/openai/v1/chat/completions` | OpenAI SDK base URL: `<runtime>/default/models/openai/v1` |
| OpenAI Responses | `<runtime>/default/models/openai/v1/responses` | Shown in the BRK425 demo at 8:12 |
| Anthropic Messages | `<runtime>/default/models/anthropic/v1/messages` | `anthropic-version: 2023-06-01`; the client sends `Authorization: Bearer`, not `x-api-key` |
| Embeddings | as advertised by the alias | — |

- The request's `model` is the **alias** name, not the backend deployment. An alias offers only the API shapes that
  all its models share. So Claude models and OpenAI models cannot share an alias ([Learn: model router with AI
  Gateway](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/model-router-ai-gateway), "Limitations").
- Streaming, `anthropic-beta` headers, prompt caching fields and tool-call fidelity through the gateway are **not
  documented** in what we read. The client skill says "for streaming APIs, require a completed response". This is
  the first thing to test (section 8).

**Backends** (GA post; `skills/manage-ai-gateway/references/models-and-routing.md`):

- **Foundry or Azure OpenAI** provider: the gateway's managed identity (role `Foundry User` on the account) or an API
  key. There is import and sync of deployments.
- **Custom** provider (OpenAI, Anthropic, Bedrock, Vertex, self-hosted OpenAI-compatible): **API key only**. A custom
  provider does not support a managed identity.

**Auth in** (`skills/use-ai-gateway/references/authentication.md`; `skills/manage-ai-gateway/references/keys-and-identities.md`):

- Entra: resource `https://ai.gateway.azure.com`. A delegated app asks for `https://ai.gateway.azure.com/Data.All`.
  A workload identity asks for `https://ai.gateway.azure.com/.default`.
- The caller needs a data-plane role: `AI Gateway Models User`, `AI Gateway Tools User` or `AI Gateway User`. The
  role can be on the gateway, the workspace or **one alias or one MCP server**. Management roles do not give runtime
  access.
- Gateway keys: named, with a primary and a secondary key, an expiry and rotation. A key "grants gateway-wide
  access" ([Learn: concepts](https://learn.microsoft.com/en-us/azure/ai-gateway/concepts)).

**Governance** (`skills/manage-ai-gateway/references/policies.md`):

| Policy | Where | Counter |
| --- | --- | --- |
| `tokenLimit` (per minute, hour, day) | workspace, model, alias | per identity, per IP, both, or pooled |
| `costLimit` (estimated spend per hour … year) | workspace, model, alias | per identity, with overrides for one Entra `oid` or one key |
| `requestRateLimit` | also MCP servers | as above |
| `ipFilter` | also MCP servers | — |
| Content safety (Azure AI Content Safety) | — | Announced in the preview post, the GA post and BRK425 at 27:25. **Not in the CLI policy reference**; not verified |

- "Per identity" means each Entra caller or each key. So **a service agent with its own Entra identity gets its own
  quota and its own cost limit**, and it appears by name in the telemetry.
- Telemetry: OpenTelemetry metrics, logs and traces to Application Insights or any OTLP endpoint. It records
  "caller, target, tokens, and outcome" for each call (GA post). Entra claims of the caller can be exported as
  attributes. A key caller has no claims (`telemetry-and-troubleshooting.md`).
- Routing: an alias has 1 to 30 backend models with a priority (0–100) and a weight (1–100), and failover.
  BRK425 shows more: session affinity from a CEL expression over the request (21:07, 22:17), conditional inclusion
  of backends (20:39), and failover rules that exclude a backend for a time (23:46). These three are **demos only**;
  we did not find them in the Learn pages.
- **Automatic model selection** (Foundry model router) is **preview** (Learn, model router page; BRK425 at 19:19).
- **Semantic caching**: not in AI Gateway's documentation. API Management **service** has it (with Redis)
  ([Learn: APIM AI gateway capabilities](https://learn.microsoft.com/en-us/azure/api-management/genai-gateway-capabilities)).

**Against the earlier Foundry plan.** Sand's design for agent inference (sand `docs/agent-host.md` §7, "the agent
identity pays") wants the agent identity to get an Entra token for a model resource "for example Azure OpenAI or
Foundry". Sand `docs/service-callers.md` (open question 4) and `docs/requirements.md` (INF-1, CON-3) say the same.
Today Agent Plane takes another way: the agent owner gets a model login, made by a person with a service account
(`sand admin agent-login <identity> github-copilot`, agentplane@0.7.2 `src/onboard.ts:27, 330`).

| | Foundry directly | AI Gateway in front of Foundry and others |
| --- | --- | --- |
| Agent identity calls with an Entra token | Yes (audience `https://cognitiveservices.azure.com`) | Yes (audience `https://ai.gateway.azure.com`) |
| Limits for each agent | The TPM limit is on the deployment; to share it among callers, Microsoft points to a gateway (APIM page above, "Token rate limiting") | Token, request and cost limits per identity |
| Cost for each agent | From our own usage records (Sand's `GatewayUsage`) | Estimated spend by caller in its telemetry |
| Providers | Foundry models, including Claude | Foundry and OpenAI, Anthropic, Bedrock, Vertex, self-hosted |
| Failover | No | Priority, weight, failover |
| Extra cost | None | $500 a month for each gateway (above 10,000 requests) |

The seam is the same for both: an OpenAI- or Anthropic-shaped URL, an Entra audience and a model name. If we build
it for Foundry, AI Gateway comes with no extra work, and the reverse is also true.

## 3. MCP

What AI Gateway offers (GA post; `skills/manage-ai-gateway/references/mcp.md`; BRK425 at 13:55–35:50):

- A **federated MCP server**: one endpoint `<runtime>/default/toolservers/<name>/mcp`. Its sources are remote MCP
  servers (Streamable HTTP or SSE), OpenAPI specs (by URL or inline), API Management APIs and more than 1,400 Power
  Platform and Logic Apps connectors. Each source has a namespace, and tools are named `<namespace>_<tool>`.
- Tool selection: `allowList` (only these tools are listed) and `blocked` (listed, but a call is refused).
- Credentials to a source: `none`, `header` (a static key), `managedIdentity`, `oauth2` with the authorization
  code grant (**shared**), or `oauth2` with the token exchange grant (**on-behalf-of, per caller**). Lab 04 of
  `Azure/aigateway` names the two OAuth choices: "a **Single shared application**, or **On behalf of** each caller
  with their Microsoft Entra permissions".
- The shared OAuth token is authorized once for each source (`az aigateway mcp authorize --endpoint-id`). So all
  callers share it: "With a shared backend connection, authorized callers use the permissions of that connection"
  ([Learn: concepts](https://learn.microsoft.com/en-us/azure/ai-gateway/concepts)).
- **Entra on-behalf-of to a source: verified.** The GA post says "With on-behalf-of (OBO) authentication, tools act
  with the signed-in user's own permissions". Lab 33 of `Azure/aigateway` (`labs/33-copilot-obo-mcp/README.md`,
  and the lab skill `labs/skills/azure-ai-gateway-labs/SKILL.md`) gives the configuration:
  - The source: `authentication.oauth2` with `grantType: "tokenExchange"` and `tokenExchange.profile:
    "entraOnBehalfOf"`, a `federatedClientApplication` (the client ID of a "token exchange" app registration, and
    the client ID of a user-assigned managed identity on the gateway as its credential), and full delegated
    `scopes` of the upstream (the portal rejects `.default`). The CLI has no flags for it; pass `--endpoints` JSON.
  - The exchange: the caller's token (audience AI Gateway, scope `Data.All`) → OBO to the token exchange app
    (`FederationApp.Access`, AI Gateway pre-authorized) → the gateway identity's assertion
    (`api://AzureADTokenExchange`) as the app's credential → OBO to the upstream's scope. "Each token keeps the
    user's object ID (`oid`), so the backend sees the same person". No client secret.
  - The upstream must accept an Entra delegated token for its own scope, requested by the token exchange app (its
    `azp`). Tenant-wide consent of the token exchange app to that scope is needed.
  - The caller must send a **delegated** user token and hold `AI Gateway Tools User` on the MCP server: "App-only
    tokens and runtime keys can't be used for OBO" (`labs/TROUBLESHOOTING.md`; error
    `ToolEvaluationIdentityRequired` in `skills/use-ai-gateway/references/diagnostics.md`).
  - Status: released 2026-11-06 ("November 6 release: on-behalf-of authentication for MCP backends", cited in lab
    04). The GA post lists it with no preview label. Lab 33 says "On-behalf-of backends are an emerging capability
    of Azure AI Gateway. Labels and behavior can change".
  - The gateway "doesn't publish OAuth protected resource metadata yet", so an MCP client cannot discover the
    sign-in by itself; it must be given a token for `https://ai.gateway.azure.com/Data.All` (lab 33, "Go further").
  - Which upstreams: lab 33 shows a custom Entra-protected MCP server, and says to "replace the demo server with an
    API that already accepts Microsoft Entra tokens for its own scope". Microsoft Graph, Dataverse and Azure DevOps
    accept Entra delegated tokens, so the same flow should reach them behind an MCP server, each person with their
    own permissions. No source we read shows those three by name. Every example uses `kind: "mcp"` sources; OBO on
    an OpenAPI source is not shown.
  - Agents: BRK425 at 33:38–34:32 names three cases: a user, "agents acting on behalf of themselves", and agents
    acting for a user. The docs we read cover only the user case, and an app-only agent token is refused. So the
    two agent cases are **demo only**.
- **Per-person access to non-Entra SaaS (GitHub, Atlassian, Slack, Salesforce): not found in AI Gateway.**
  - AI Gateway's own OAuth source credential is the shared one above. Lab 04 onboards GitHub's MCP server with one
    `Authorization: Bearer <your-github-token>` header, which is shared too.
  - API Management **service** has per-user connections: credential manager's "attended (user-delegated) scenario"
    lets "a configured user … sign in and provide consent only once, and the API Management instance will create and
    manage their connection" ([Learn: credential manager](https://learn.microsoft.com/en-us/azure/api-management/credentials-overview)).
    AI Gateway does not expose it. Its migration tool `tools/migrate-apim` says credential-manager connections are
    "never exported. The equivalent tool-server OAuth connection is re-authorized interactively"
    (`capabilities/rules.json`), that is, the shared connection.
  - **Connector Namespace** (GA at Ignite 2026; a source type of AI Gateway) has per-user connections:
    "Set an MCP connector to Per-user authentication and every tool call runs as the signed-in user… The namespace
    creates one connection per user on first use, for any connector that supports OAuth sign-in" ([GA
    post](https://techcommunity.microsoft.com/blog/integrationsonazureblog/connector-namespace-is-generally-available/4573019)).
    The mode (`OnBehalfOfUser`) takes the caller's Entra token by OBO; on first use the tool call returns a consent
    URL (JSON-RPC error `-32001`, or URL elicitation) ([OBO post](https://techcommunity.microsoft.com/blog/integrationsonazureblog/run-mcp-tools-as-the-signed-in-user-on-behalf-of-authentication-in-connector-nam/4573040)).
    That post names SharePoint Online and Office 365 Outlook only. Foundry's managed MCP servers on Connector
    Namespace (preview) list GitHub and Slack connectors and say "each end-user that calls the agent must complete a
    one-time OAuth consent" ([Learn: Foundry connectors](https://learn.microsoft.com/en-us/azure/foundry/agents/how-to/tools/connectors)).
  - AI Gateway can import a Connector Namespace MCP server as a source (lab 04: "authorize its connections in
    Azure, then choose **Import from Azure**"). No source says that a per-user connector works through AI Gateway:
    the gateway would have to do OBO to the namespace and pass the consent URL back to the client. So a per-person
    GitHub or Jira connection behind AI Gateway is **possible in principle and not verified**.
- **GitHub specifically.** GitHub's REST API takes personal access tokens, GitHub App tokens, OAuth app tokens and
  `GITHUB_TOKEN`; it names no external identity provider ([GitHub docs: authenticating to the REST
  API](https://docs.github.com/en/rest/authentication/authenticating-to-the-rest-api)). With Enterprise Managed
  Users and Entra OIDC, "users must authenticate on your IdP" and GitHub applies the IdP's Conditional Access
  ([GitHub docs: EMU](https://docs.github.com/en/enterprise-cloud@latest/admin/managing-iam/understanding-iam-for-enterprises/about-enterprise-managed-users)),
  but neither page says that the API takes an Entra token. So Entra OBO cannot reach GitHub. The only per-person
  routes are a per-user GitHub OAuth connection (Connector Namespace, not verified through AI Gateway) or
  Switchboard's per-owner `oauth`.
- Policies on an MCP server: `requestRateLimit`, `ipFilter`, `agentHooks` (an HTTP call before or after a tool call,
  fail closed by default) and `toolThreatProtection` (Defender and Purview through Agent 365; **preview**; it needs
  those licenses and delegated user tokens). BRK425 at 30:08 shows a tool result with a secret being withheld.
- Several MCP spec versions, "including the latest (July 2026)" (GA post).

Against Switchboard (switchboard@0.11.1 `docs/design.md`, `src/config.ts`, [contracts.md](../contracts.md)):

| | Switchboard | AI Gateway |
| --- | --- | --- |
| Tool discovery | `tool_search` and `call_tool`, `?load=` patterns, profiles | Full `tools/list` of the allow list; no search meta-tool documented |
| Who may call what | Rules by interface, owner, Sand sandbox and session, `label.*`; tiers read < write < destructive; argument filters; fail closed | Entra role on one MCP server; allow and block lists for each server; agent hooks |
| Upstreams that accept Entra | `entra`: OBO for a person, the agent's own token for an agent | **Entra OBO for each person**, with their own permissions (verified; "emerging"). Agents: demo only; app-only tokens are refused |
| Other upstreams (GitHub, Jira, Slack) | `oauth` and `per-user` **for each owner** (each person connects their own account), `static`, `github-app` | One credential for each source (header key, one shared OAuth token). Per-user connections only through a Connector Namespace source, not verified |
| Azure resources | `managed-identity` | `managedIdentity` |
| Agent identities | `agent:<identity>` owner with its own connections | An Entra caller like any other |
| Audit | `tool.call` with owner, person, interface, sandbox, session, labels, profile, tier, outcome; 90 days | OpenTelemetry with caller, tool, outcome, Entra claims |
| REST to MCP | No | Yes: OpenAPI, connectors, APIM APIs |
| Content checks of results | No (SG-34) | Tool threat protection (preview), agent hooks |
| Scale, SLA | One replica, scales to zero (SG-36) | Managed, scales by itself; SLA not stated |

Overlap: one endpoint for many MCP servers, Entra sign-in, **per-person access to Entra upstreams by OBO**, rate
limits, telemetry. For a company whose tools all accept Entra (its own APIs, Graph, Dataverse, Azure DevOps), the two
are equal on per-person access. Switchboard does more for **per-person non-Entra OAuth** (GitHub, Jira, Slack),
**agent identities** calling as themselves, **rules by owner and Sand session**, tiers and the Sand relay. AI
Gateway does more for **REST/OpenAPI to MCP**, connectors, **result inspection** and managed operations. It also
closes some rows of [switchboard-gaps.md](../switchboard-gaps.md) if a company puts it behind Switchboard: SG-34
(data controls, partly), SG-26 (Foundry surfaces), SG-36 (HA, for the tools behind it).

## 4. For teams: run it instead of Sand's gateway or Switchboard?

**Inference.**

- Gain: one company bill, limits and cost for each person or team, failover, the models of several clouds, no
  service of ours to operate for the shared path.
- Lose: **a person's own subscription**. AI Gateway calls a backend with the gateway's credential: a managed
  identity for Foundry, one key for a custom provider. Nothing we read lets each caller bring their own provider
  login, and GitHub Copilot is not a provider. So "my Copilot seat pays" ([ADR 0013](../adr/0013-agent-runs-typed-invoke-api.md),
  Footing's POC) stays with Sand's gateway.
- Also lose: Sand's per-sandbox usage record (`GatewayUsage` has the sandbox as `peer`, sand@0.21.1
  `src/control/gateway.ts:29-41`). The gateway would see only the identity that Sand sends.
- So for a team the answer is "both": Sand's gateway for personal logins, and AI Gateway as one more provider in
  Sand's gateway for company-paid models. With a person's Entra token (OBO, scope `Data.All`), the gateway counts
  each person.

**MCP.**

- A company whose tools accept Entra, and with no Sand, could use AI Gateway alone, **with each person's own
  permissions** on those tools (OBO). Shared-key and shared-OAuth tools also work, as one account for all callers.
  Its clients must fetch their own Entra token for the gateway; the gateway does not yet publish OAuth metadata.
- A company that needs each person's own GitHub, Jira or Slack connection, agent identities calling as themselves,
  rules for each Sand session, or tiers needs Switchboard. It can still put AI Gateway behind Switchboard for REST
  APIs, connectors and its Entra upstreams.
- One path to check before saying "AI Gateway alone" for SaaS too: a Connector Namespace source with per-user
  connections, imported into AI Gateway. Each part exists; together they are not documented (section 3).

## 5. Plug and play: the seams

The smallest set of changes, in order. None of them needs AI Gateway to exist; each one also serves Foundry,
LiteLLM and OpenRouter.

| # | Product | Change | Effort | Already planned? |
| --- | --- | --- | --- | --- |
| 1 | Platform | The shared `InferenceEndpoint` shape below, in [contracts.md](../contracts.md) as **proposed** | S | No |
| 2 | Sand | A provider type "endpoint": OpenAI- or Anthropic-shaped, a base URL, a model list, and auth `key` (sealed like a login) | M | **Yes**: the "custom endpoint" provider of the inference gateway direction (owner, 2026-12-08). Open, not scheduled |
| 3 | Sand | Auth `entra` for that provider: the agent identity's token (as for the gateway agent tokens) for an agent sandbox; a person's OBO token for a person's sandbox | S–M | Partly: roadmap item 3 and sand `docs/agent-host.md` §7, option 1 |
| 4 | Agent Plane | An `inference` field for each agent environment in the definition (an endpoint name and a model), passed to Sand on session create; replaces the deployment-wide `AGENTPLANE_SAND_MODEL` for that agent | M | Partly: [ADR 0013](../adr/0013-agent-runs-typed-invoke-api.md) notes that the harness and model are one setting for the whole deployment |
| 5 | Switchboard | A preset and a test for an AI Gateway MCP server as an upstream: `credential.kind: "entra"`, `resource: "https://ai.gateway.azure.com"` | S | No; the `entra` kind exists (switchboard@0.11.1 `src/config.ts:70-82`) |
| 6 | Switchboard | AI Gateway in front of Switchboard: accept the OBO token that AI Gateway sends for `Switchboard.Use`, and document what is lost | M (mostly testing) | No |

**Sand (rows 2–3).** Today a harness in a sandbox gets Sand's gateway URL and its sandbox token. Claude Code gets
`ANTHROPIC_BASE_URL=<control>/gateway` and `ANTHROPIC_AUTH_TOKEN=<sandbox token>`; omp gets a `models.yml` with the
pi-native transport (sand@0.21.1 `src/client/gateway.ts:174, 206-249`). Keep that. The new provider sits **behind**
Sand's gateway:

- The harness keeps calling Sand. Sand calls `https://<gateway>/default/models/anthropic/v1/messages` or
  `.../openai/v1/...` with `Authorization: Bearer <token>`.
- No harness changes. No gateway token goes into the sandbox. Sand keeps its per-sandbox usage. A person can choose
  the alias like any other model (`<endpoint>/<alias>`).
- One limit: the provider rules come from the OMP library (`@oh-my-pi/pi-catalog`). A custom endpoint needs its
  model list from the configuration, and an API shape for each model. AI Gateway lists its aliases through a
  management read; a runtime role does not include that read (`connection.md`). See open question 6.
- Not recommended: pointing a harness straight at AI Gateway (`ANTHROPIC_BASE_URL=<gateway>/default/models/anthropic`).
  The sandbox would then hold a gateway token, which goes against INF-7 (sand `docs/requirements.md`: the sandbox holds a placeholder only).

**Agent Plane (row 4).** A service agent's inference is "endpoint + audience + model, paid by the agent's identity":

```yaml
environments:
  dev:
    entraAgentId: "<client ID>"
    inference: { endpoint: company-ai, model: claude-agents }   # names from Sand's endpoint list
```

Sand resolves `company-ai` to the URL and the audience, and gets the token of `entraAgentId`. The company grants
that identity `AI Gateway Models User` on the alias (or `Foundry User` on a Foundry account) and sets a `costLimit`
override for its `oid`. No secret is stored for the agent, which is option 1 of sand `docs/agent-host.md` §7.

**Switchboard (rows 5–6).**

- AI Gateway as an **upstream** (row 5) keeps all of Switchboard's rules, tiers and audit. For a person, Switchboard
  does OBO to the resource `https://ai.gateway.azure.com`. For an agent, Sand sends the agent's token in
  `x-switchboard-upstream-token`, as for other Entra upstreams. Tool names become `<upstream>__<namespace>_<tool>`;
  check them against the 64-character limit.
- AI Gateway in **front** (row 6) makes Switchboard a source of a federated server. The handoff must be Entra OBO, so
  that Switchboard still sees the person. With `managedIdentity`, Switchboard sees only the gateway. That would need
  a service adapter, which [ADR 0005](../adr/0005-one-bot-for-each-team.md) rules out. Sand's `x-sand-*` facts do
  not pass through AI Gateway, so rules by Sand session do not work on this path. Use it only for clients outside
  Sand.

**The shared contract (row 1).** One shape that Sand, Agent Plane and the platform deploy all read. It covers
Foundry, AI Gateway, LiteLLM and OpenRouter:

```jsonc
{
  "name": "company-ai",                       // what Agent Plane and a person select
  "shapes": ["anthropic-messages", "openai-chat", "openai-responses"],
  "baseUrl": "https://<gateway-host>/default/models",   // the shape adds /anthropic/v1 or /openai/v1
  "auth": {
    "kind": "entra",                          // or "key" (a sealed secret name) or "none"
    "audience": "https://ai.gateway.azure.com",          // Foundry: https://cognitiveservices.azure.com
    "as": ["agent", "person"]                 // agent: the agent identity's token; person: OBO
  },
  "models": [ { "id": "claude-agents", "shape": "anthropic-messages" }, { "id": "gpt-chat", "shape": "openai-chat" } ]
}
```

For MCP, the contract already exists: a Switchboard upstream with `url` and `credential`. Nothing new is needed.

## 6. Video: BRK425 at Ignite 2026

"Secure and manage AI workloads at enterprise scale with AI Gateway | BRK425", Microsoft Events, published
2026-11-18, 45:47. We read the title, the description and the English closed captions (machine-quality; names in
them are misspelled). The video has no chapters. The description links only `aka.ms/ignite26/next-steps/cloud-ai`.
A Microsoft product manager, an engineer and a customer present.

What it adds to the Learn pages, or where it differs:

| Time | Claim | Kind |
| --- | --- | --- |
| 4:12 | GA "as of yesterday" | Announcement |
| 5:44 | Scales by itself, no scale units; 16 regions at GA (the GA post says 17) | Claim; differs |
| 6:14 | "Already supports" VNet outbound and Private Link inbound | **Differs**: the GA post marks both preview, and private endpoints need an access request (`networking.md`) |
| 8:12 | An alias imported from Foundry serves Chat Completions and Responses; the gateway calls Foundry with a managed identity | Demo |
| 9:14 | Entra roles on all assets or on one model or tool | Demo; matches the docs |
| 10:44–17:07 | The coding-agent plugin in GitHub Copilot finds models and MCP servers and writes an agent | Demo |
| 14:21 | MCP sources: MCP servers, OpenAPI, API Center and APIM APIs, connectors; several MCP spec versions | Demo |
| 19:19 | Automatic model selection across providers, with the Foundry router | **Preview** |
| 20:39 | Session affinity (to reuse cached tokens), conditional inclusion of backends by request values (for example EU only), failover that excludes a backend | Demo; not in the Learn pages we read |
| 22:17, 23:46 | Session affinity key and failover condition are CEL expressions | Demo |
| 27:25 | Policies: cost, token and request limits; IP filters; content safety; threat protection; agent hooks; at gateway, alias or backend level | Claim; content safety is not in the CLI reference |
| 29:13, 30:08 | The gateway enforces Agent 365 tool policies; Defender withheld a tool result with a secret | Demo; **preview** per the GA post |
| 33:38 | Entra OBO to an MCP source: a user, an agent for itself, an agent for a user | The user case is verified in lab 33 (section 3); the two agent cases are demo only |
| 37:11 | Callers may override the selection objective and the eligible models | Demo; **preview** feature |
| 39:12 | Dashboard of estimated spend and tokens, by model, key or Entra user | Demo |
| 40:14 | Foundry hub and spoke: Foundry projects use the gateway's models | Claim; the GA post marks the Foundry model connection preview |
| 42:46 | Customer: a team gives "the application identity, the model, the usage" and gets one endpoint; chargeback by team | Customer case |

## 7. Risks

- **Preview parts.** Private Link inbound (preview, by request), VNet integration for private backends (preview in
  the GA post), tool threat protection (preview, needs Agent 365, Defender and Purview), automatic model selection
  (preview), the Foundry prompt-agent model connection (preview), the `az aigateway` CLI (public preview). The core
  (aliases, Entra, limits, MCP federation, telemetry) is GA. On-behalf-of to MCP sources has no preview label in
  the GA post, but the labs call it "emerging" and say labels and behavior can change.
- **OBO setup.** Three Entra parts per company (a token exchange app with a federated credential, a user-assigned
  identity on the gateway, tenant-wide consent to each upstream scope), and a Tools User role for each person or
  group. A missing identifier URI on the token exchange app gives `502` on tool calls (lab skill).
- **Cost floor.** $500 a month for each gateway from 2027-01-01 once a subscription passes 10,000 requests a
  month. A dev and a prod gateway cost $1,000 a month. No SLA was found.
- **Fidelity of Anthropic-shaped calls.** Not documented: streaming events, `anthropic-beta` headers (fine-grained
  tool streaming, context management), `cache_control` and prompt cache use, `count_tokens`. Claude Code and omp
  need all of these. A request that the gateway changes or drops would break a harness without a clear error.
- **Claude on Foundry.** Some Claude models are "Hosted on Anthropic infrastructure", outside Azure. Others are
  "Hosted on Azure" (GA). Foundry has no built-in content filter for Claude ([Learn: Claude models in Foundry](https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/claude-models),
  updated 2026-11-24). Through a **custom** Anthropic provider, AI Gateway needs an Anthropic API key, not a managed
  identity.
- **Data residency.** The gateway's region is chosen, but a backend can be elsewhere. Anthropic-hosted Claude and
  Global Standard deployments send data outside the region.
- **Lock-in.** Low if we keep the seam generic (section 5): the same shapes and Entra. Aliases, policies and the MCP
  federation are AI Gateway configuration. A company that leaves must rebuild them in LiteLLM, APIM or our
  products.
- **Latency.** One more hop (Sand → gateway → provider). Not measured.
- **Identity.** With one managed identity for Sand, all callers count as one, so its limits mean nothing. Send the
  agent's or the person's token, not Sand's.
- **Documentation.** The configuration guidance is in the in-product docs, which we could not read. The public
  Learn pages are short (three pages, updated 2026-11-18).

## 8. Open questions

1. Does AI Gateway pass Anthropic Messages through as is: SSE events, `anthropic-beta`, `cache_control`, usage
   fields with cache tokens? Test with Claude Code and omp against a free gateway (fewer than 10,000 requests).
2. Is the free allowance for each gateway or for each subscription? Is "billed hourly" prorated?
3. Can a caller add attributes (for example a Sand sandbox ID) to the telemetry, other than Entra claims?
4. ~~How is Entra OBO to an MCP source configured?~~ Answered in section 3 (lab 33). Still open: does it work for
   an agent identity's token (BRK425 shows agents for themselves and for a user), for OpenAPI sources, and for
   Microsoft Graph, Dataverse and Azure DevOps MCP servers?
5. Is there an SLA for the GA product?
6. Can a runtime caller list aliases (for Sand's model picker), or only a management read?
7. Does a Connector Namespace MCP connector with per-user authentication work as an AI Gateway source: does the
   gateway pass the caller's identity on, and does the consent URL reach the client? If yes, a company could get
   per-person GitHub or Salesforce access without Switchboard.

## 9. Next

- Write sand `docs/inference-gateway.md` (already offered) with the "endpoint" provider type of section 5, rows 2
  and 3. Make its auth kinds `key` and `entra` from the start.
- If the owner wants rows 2–4, propose an ADR: "Company-paid inference is an endpoint: one shape, Entra or key, used
  by Sand and Agent Plane". It would decide that Foundry, AI Gateway, LiteLLM and OpenRouter are configuration, not
  code, and it would answer roadmap item 3 (inference funding from a bot owner).
- Before any ADR, test question 1 on a free gateway in a sandbox subscription. This note created no Azure resources.

## 10. Sources

All accessed 2026-12-08.

- [What is AI Gateway?](https://learn.microsoft.com/en-us/azure/ai-gateway/overview), Microsoft Learn, updated 2026-11-18
- [AI Gateway concepts](https://learn.microsoft.com/en-us/azure/ai-gateway/concepts), Microsoft Learn, updated 2026-11-18
- [AI Gateway and Azure API Management service](https://learn.microsoft.com/en-us/azure/ai-gateway/compare-api-management-service), Microsoft Learn, updated 2026-11-18
- [Use model router with AI Gateway](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/model-router-ai-gateway), Microsoft Learn, updated 2026-11-19
- [AI gateway capabilities in Azure API Management](https://learn.microsoft.com/en-us/azure/api-management/genai-gateway-capabilities), Microsoft Learn, updated 2026-06-25
- [Claude models in Microsoft Foundry](https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/claude-models), Microsoft Learn, updated 2026-11-24
- [Azure AI Gateway is now generally available](https://techcommunity.microsoft.com/blog/integrationsonazureblog/azure-ai-gateway-is-now-generally-available-ship-faster-stay-in-control/4572644), Microsoft Tech Community, 2026-11-17, updated 2026-12-04
- [AI Gateway tier of API Management now in public preview](https://techcommunity.microsoft.com/blog/integrationsonazureblog/ai-gateway-tier-of-api-management-now-in-public-preview/4540170), Microsoft Tech Community, 2026-07-27
- [Azure AI Gateway Reaches General Availability as a Standalone Service](https://www.infoq.com/news/2026/11/azure-ai-gateway-ga/), InfoQ, 2026-11-28 (secondary; pricing matches the GA post)
- [API Management pricing](https://azure.microsoft.com/en-us/pricing/details/api-management/), Microsoft
- [Azure/aigateway](https://github.com/Azure/aigateway) at `ee5667c` (2026-12-03): `README.md`, `skills/use-ai-gateway/` (`SKILL.md`, `references/authentication.md`, `connection.md`, `models.md`, `mcp.md`), `skills/manage-ai-gateway/` (`SKILL.md`, `references/keys-and-identities.md`, `models-and-routing.md`, `mcp.md`, `policies.md`, `networking.md`, `telemetry-and-troubleshooting.md`, `gateway-lifecycle.md`)
- [Secure and manage AI workloads at enterprise scale with AI Gateway | BRK425](https://www.youtube.com/watch?v=wK9o51K5yVg), Microsoft Events (Ignite 2026), published 2026-11-18: title, description and English captions
- Not readable: [in-product docs](https://ai.gateway.azure.com/docs) (needs a browser), including "Access MCP server backends with user credentials" (`/docs/toolservers/access-backends-with-user-credentials`) and the 2026-11-06 release note

Added 2026-12-09, all accessed 2026-12-09:

- [Azure/aigateway](https://github.com/Azure/aigateway) at `ee5667c`: `labs/33-copilot-obo-mcp/README.md` (on-behalf-of MCP backend), `labs/04-federate-mcp-tools/README.md` (backend auth choices, Connector Namespace import, GitHub by header), `labs/skills/azure-ai-gateway-labs/SKILL.md`, `labs/TROUBLESHOOTING.md`, `skills/use-ai-gateway/references/diagnostics.md`, `tools/migrate-apim/capabilities/rules.json`
- [About credential manager in Azure API Management](https://learn.microsoft.com/en-us/azure/api-management/credentials-overview), Microsoft Learn, updated 2026-06-25
- [What is Connector Namespace?](https://learn.microsoft.com/en-us/azure/connector-namespace/connector-namespace-overview), Microsoft Learn, updated 2026-11-29
- [Hosted MCP servers in Connector Namespace](https://learn.microsoft.com/en-us/azure/connector-namespace/connector-namespace-hosted-mcp) (preview), Microsoft Learn, updated 2026-11-29
- [Connector Namespace is generally available](https://techcommunity.microsoft.com/blog/integrationsonazureblog/connector-namespace-is-generally-available/4573019), Microsoft Tech Community, 2026-11-17
- [Run MCP tools as the signed-in user: on-behalf-of authentication in Connector Namespace](https://techcommunity.microsoft.com/blog/integrationsonazureblog/run-mcp-tools-as-the-signed-in-user-on-behalf-of-authentication-in-connector-nam/4573040), Microsoft Tech Community, 2026-11-17
- [Add managed MCP servers powered by connector namespaces (preview)](https://learn.microsoft.com/en-us/azure/foundry/agents/how-to/tools/connectors), Microsoft Learn, updated 2026-11-24
- [Authenticating to the REST API](https://docs.github.com/en/rest/authentication/authenticating-to-the-rest-api), GitHub Docs
- [About Enterprise Managed Users](https://docs.github.com/en/enterprise-cloud@latest/admin/managing-iam/understanding-iam-for-enterprises/about-enterprise-managed-users), GitHub Docs
- The GA post and BRK425 captions (33:38–34:32) were read again for the OBO wording
