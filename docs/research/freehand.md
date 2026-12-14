# Research: Freehand, and a bash-only agent in a Sand sandbox

Status: research note. It records what we learned and open questions. It is not a decision and not a plan of work.
Revisit it before any work starts.

Since written (2026-12-13): one case of the "policy-driven credential relay" of section 3 is built: package feeds
([ADR 0014](../adr/0014-package-feeds-are-credentialed-routes.md); sand@0.34.0 `docs/package-feeds.md`). Still true at
sand@0.34.0: `omp` is the only harness that a person can select (`src/harness/registry.ts`), and Azure has no egress
allow-list (`src/backends/azure.ts`).

| | |
| --- | --- |
| Written | 2026-12-03 |
| Against | Sand 0.16.0 (`aac7ca2`, branch `feat/switchboard-ado-sidecar`). Switchboard and Orchestra were not inspected. |
| Sources | Paper [arXiv 2612.02442](https://arxiv.org/abs/2612.02442) (v1, 1 Dec 2026), repo [microsoft/FreeHand](https://github.com/microsoft/FreeHand) (`README.md`, `docs/security.md`, `docs/container.md`, `docs/gateway.md`), [project page](https://microsoft.github.io/FreeHand/) |

**Source quality.** The abstract, introduction, sections 2 and 3 and the start of the results were read word for
word. The PDF text did not extract. The Limitations, the Impact Statement, the conclusion and most tables come from a
summary of the HTML version, not from the source text. All benchmark numbers are the authors' own. Not read:
`docs/usage.md`, `docs/config.md`, `docs/copilot.md`, `docs/benchmarks.md`.

## 1. What Freehand is

Paper: "Freehand: The Bitter Lesson Comes to Agent Harnesses" (Microsoft Research Asia and others). Code: Python,
MIT, Alpha, PyPI `freehand-ai`. Runs on Linux and macOS (native Windows "coming soon").

The thesis is about the harness, not the sandbox. Each agent turn decides three things: strategy (what to do next),
execution (how to act and how long to wait) and memory (what to carry forward). Mainstream harnesses decide all
three in advance, with long prompts, preset tools, fixed timeouts and compaction at a fixed threshold. For weaker
models these presets are "a crutch". For frontier models "they become a cage". Freehand gives the model "a shell, its
own memory, and a meter, and let[s] it decide everything else."

| Part | What Freehand does |
| --- | --- |
| Prompt | About 200 words. It describes the runtime and prescribes nothing: "Nothing else is decided for you." Static prefix about 0.35K tokens (Codex: about 15.1K). |
| Tools | One: `bash(command, timeout_s?)`. The model sets the timeout (1 s to 86,400 s) and can detach jobs. |
| Memory | The conversation is an editable `transcript.json` in the provider's native schema. The model prunes it with bash. Automatic compaction is off by default. |
| Meter | A footer after each turn: context size, tokens (cached share), cost, elapsed time. It informs; it does not instruct. |
| Sub-agents | None. Future work. |
| Approval | None. The only gate is a `pre_bash` hook in `~/.freehand/config.json` that can refuse a command. |
| MCP | Still supported: MCP servers in `config.json`. So it is not strictly "bash only". |

**Environment as boundary.** This follows from the thesis. The paper says that permissions, sandboxes and budgets
"limit what an agent may do, not how it should solve the task", so the host must supply them. `docs/security.md`:
"Freehand has no sandbox and no approval prompt: you draw the boundary around Freehand, and inside it every decision
is the model's." The project's own answer is a Docker container (`docs/container.md`). That container still has open
network access, and its docs say anything in the mounted folder can be sent out. The paper has no design for agent
identity, credential brokering, API proxies or audit. It lists OS-level sandboxes and permissions as future work. The
Impact Statement reportedly recommends containers or VMs with "scoped credentials" (summary only).

**Inference.** Freehand calls provider HTTP APIs directly: OpenAI (default), Anthropic, GitHub Copilot (experimental,
optional SDK), any OpenAI-compatible Chat Completions endpoint, or a gateway:

```json
{"gateway": {"api_base": "http://127.0.0.1:4000/v1", "api_key_env": "GATEWAY_API_KEY"}, "model": "gw-gpt-6-astra"}
```

The model name selects the API: `claude-*` goes to Messages (at the base without `/v1`, or at
`gateway.anthropic_api_base`), `gemini-*` goes to Chat Completions, others go to Responses. It does not wrap
`claude -p` or another vendor CLI. Headless mode is `freehand -p "<task>"` (activity on stderr, summary on stdout).

**Results (self-reported).** Five benchmarks (Terminal-Bench 4, Terminal-Bench Science, Agents' Last Exam, OSWorld 2.1,
AutomationBench) with GPT-6-astra, Claude Opus 5.5 and Gemini 4 Carbon. Freehand beat each model's first-party harness
in all 11 settings: +5.1 points on average at 49% lower cost, and fastest on average. Example, Terminal-Bench 4 with
Opus 5.5: Freehand 61.9% at $3.38 a task, Claude Code 54.9% at $4.91. **With lower-tier models (Sonnet 5.5, GPT-6 Sol,
DeepSeek V4.1 Flash) the first-party harnesses win.** One case: a fixed 30 s timeout in another harness caused 334
polling calls at more than ten times the cost.

## 2. How it maps to Sand today

Sand already supplies most of the boundary that Freehand leaves to the host. Status marks follow the rules in the
[README](../../README.md#rules-for-these-docs).

| Freehand needs from the host | Sand 0.16.0 | Status |
| --- | --- | --- |
| Isolation | A container per sandbox: Docker (`src/backends/docker.ts`) or Azure Container Apps Sandbox (`src/backends/azure.ts`) | exists |
| Inference endpoint | The control-plane gateway (`src/control/gateway.ts`) serves `/gateway/v1/{messages,responses,chat/completions}` from a sealed subscription login (Copilot or Claude) | exists |
| No secrets in the sandbox | "Credentials outside": the sandbox holds the placeholder `outside`; the egress proxy adds the real token (`docs/agent-identity.md`) | exists |
| Git access | Git proxy, smart-HTTP only, pushes to the default branch refused (`src/control/git.ts`, `docs/git.md`) | exists |
| Cloud APIs | `management.azure.com` and `graph.microsoft.com` rewritten to `/azure/forward` (`src/control/forward.ts`) | exists |
| Other APIs | Service relay `/relay/<name>/<path>` with sand's identity and `x-sand-principal` (`src/control/relay.ts`) | partial: per named service, not general |
| Egress limits | `open`, `deny`, `allow-list`. Default `open`. Azure has no `allow-list` (`src/backends/azure.ts:123`) | partial |
| Agent identity | GitHub App installation tokens scoped by a `git` policy; Entra Agent IDs (`SAND_IDENTITIES`) | partial: Git and Azure only |
| Audit | `relay.call`, `git.push`, `identity.token` and others (`src/control/service.ts`) | exists |
| Harness | `src/harness/registry.ts`: `omp` only; `claude` disabled (decided 2026-11-30) | Freehand: proposed |

**Inference does not need `claude -p`.** Freehand's `gateway` block can point at the Sand gateway, with
`api_key_env` set to a variable that holds the `outside` placeholder. Open points:

- Freehand removes `/v1` for `claude-*` models. Sand's paths are `/gateway/v1/...`, so `gateway.anthropic_api_base`
  may be necessary.
- Freehand only helps with frontier models. If the routed models (for example through Copilot) are lower tier, the
  paper predicts that omp does as well or better.
- `claude -p` would conflict with the decision that disabled the `claude` harness.

**Chat and approval need an adapter.** `sand-bridge` drives omp through `omp -p --mode json`. No JSON stream mode for
Freehand was found (`docs/usage.md` was not read). Sand's `ask` approval mode could map to the `pre_bash` hook.

## 3. The idea: "the agent can call any API"

With bash, the agent uses `curl`, `gh`, `az` and other CLIs. MCP and Switchboard's tool allow-lists stop being a
control point for that traffic. The egress proxy becomes the only control point. A general form of what Sand does
for Git and Azure would be (proposed):

1. **A policy-driven credential relay.** A table of host → token source → allowed methods and paths, applied at the
   egress proxy. The sandbox never holds a token. Each call is audited with the principal.
2. **Capability discovery.** In Freehand's style (describe, do not prescribe): extend `GET /v1/me`, or add an
   endpoint, to report the hosts, identities and scopes that the sandbox can use. Write a short descriptive
   `AGENTS.md` into the sandbox.
3. **Egress default.** For a bash-only agent, use `deny` or `allow-list` with the relay as the way out. Close the
   Azure `allow-list` gap.

## 4. The scoping concern

The aim is that an agent has the permissions that we choose for an agent, not all of the permissions of the person.
Today two paths give the agent the person's full rights:

- Person-mode Git uses the engineer's GitHub user-to-server token.
- Switchboard's ADO sidecar uses delegated `user_impersonation`, which has no tool scopes. Only Switchboard's tool
  rules limit it. Through bash and a general relay, those rules do not apply.

The agent-identity path matches the aim: a GitHub App installation token scoped to repos and `contents:read|write`,
or an Entra Agent ID, limited again by control-plane policy. For a bash-only harness, make agent identity the
default, and allow delegated user tokens only with an explicit opt-in. This fits decisions 3 and 7 of
[factory-identity.md](../factory-identity.md).

## 5. Suggested next steps (when we revisit)

1. **Spike (small).** Add `freehand-ai` to the base image as an opt-in harness. Point it at the Sand gateway. Run
   `freehand -p` against a few real tasks next to omp, with the models that we actually route. This answers the
   gateway-path and model-tier questions.
2. **Design (larger, useful for any harness).** The general credential relay with agent identity as the default,
   plus capability discovery and a closed egress default. This is what makes "just give it bash" safe.

## 6. Open questions

- Which models does the Sand gateway route, and are they frontier tier?
- Does Freehand have a structured stream mode that `sand-bridge` can use?
- What is the policy language for the general relay (host, method, path, identity), and who owns it: Sand or a new
  shared registry?
- Is Switchboard still necessary for a bash-only agent, or only for MCP-native harnesses and for people?
- How does the `pre_bash` hook map to Sand's `ask` approval and to audit?
