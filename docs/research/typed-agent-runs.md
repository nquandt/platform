# Research: typed, reliable results from autonomous agents

Status: research note. It is not a decision. It answers the owner's request of 2026-12-09: before we choose the
pattern for typed runs ([ADR 0013](../adr/0013-agent-runs-typed-invoke-api.md), accepted with amendments 4 to 9),
see how other companies, products and open-source projects get typed and reliable results from agents. The owner
said that forcing determinism on agents is an unsolved problem. This note says which parts the industry has solved,
which parts it has not, and what we should copy.

Since built (2026-12-13): the owner took the recommendation as amendments 6 to 8 of ADR 0013, and Agent Plane builds
it since 0.8.0: a `set_<field>` tool for each output field and `get_outputs`, a check at each turn end, at most
`limits.hints` hints with no progress (default 3), webhooks with an Entra token on each try (the Standard Webhooks
signature is an optional second check), resume and stale runs (agentplane@0.10.1 `docs/runs.md`,
`src/runs/tools.ts`).

| | |
| --- | --- |
| Written | 2026-12-09 |
| Against | platform `main` (`a5b5c76`, ADR 0013 accepted with amendments) |
| Sources | Official docs, specifications, source code on GitHub, vendor blogs and two papers. All accessed 2026-12-09. The list is in [Sources](#8-sources). |
| Not verified | Items marked **not verified** came from search summaries or from pages we could not open. Do not build on them without a check. |

## Summary and recommendation

**What is solved and what is not.**

- **The shape of one model reply is solved.** Constrained decoding (OpenAI Structured Outputs, Anthropic structured
  outputs and strict tools) gives JSON that always parses against the schema. OpenAI measured 100% against under 40%
  for an older model with prompts only (2024-08-06).
- **The shape of an agent's result is not solved by decoding.** An agent takes many turns and calls tools. No
  framework constrains the whole run. Every agent framework we read does the same thing: it gives the model an
  **output tool** (or a native format on the last turn), checks the value, sends the error back, and stops after a
  **small cap** of retries (1 to 3). Then it raises an error. This is the pattern of amendment 6.
- **The content is not solved anywhere.** A valid object can still be wrong. Nobody publishes how much a retry or a
  hint improves an agent's result. Frameworks pick their caps by judgment: Pydantic AI 1, Instructor 3, Aider 3,
  SWE-agent 3.
- **Completion is an engineering problem, and it is solved with durable execution.** Temporal, Restate, DBOS,
  Inngest, LangGraph and Cloudflare all keep each step's result, replay to the first step that is not done, run
  side effects at least once, and detect stuck work with a timeout on activity (heartbeat or inactivity), not only
  with a deadline.

**Recommendation for Agent Plane runs.** Keep amendments 6 to 8. Add these details:

1. **Output tools: one setter for each top-level output field, plus a read tool.** `set_<field>` checks the value
   against its part of the schema and answers with the exact errors ("set failed: …") or the fields still missing.
   Add `get_outputs`, so that an agent can see what is set after a resume. Setting a field again replaces it. No
   `submit` tool: the end of a turn is the check point (as the Claude Agent SDK and SWE-agent end on a tool call
   or a turn).
2. **Check the whole object at the end of the turn too.** Some rules cross fields (`required`, `if`/`then`). A
   field check alone cannot see them.
3. **Use a portable subset of JSON Schema for output schemas,** checked by `agentplane check`: an object at the root,
   `additionalProperties: false`, no recursion, no `oneOf` at the top. The strict modes of OpenAI and Anthropic
   reject much more (JSONSchemaBench: OpenAI's strict mode covered only 9% of hard real-world schemas). We validate
   ourselves, so we can allow more, but the tool parameters must still work on every harness and model.
4. **Hints: at most 3 in a run (a persona setting, default 3), and count only hints with no progress.** A hint after
   which the agent set at least one more valid field is not "stuck". This is the idea of OpenHands' stuck detector
   (the same action and error 3 times). Each hint names the missing fields and the last error of each. After the
   cap: `no_output` or `output_invalid`, with the partial outputs kept.
5. **Let the agent reason in free text and set outputs with tools.** "Let Me Speak Freely?" (EMNLP 2024) shows that
   strict formats hurt reasoning, and that free text first, then the format, recovers most of it. Output tools give
   this for free. Do not ask the harness for a native JSON response format.
6. **Partial outputs are part of the run.** `GET /v1/runs/{id}` returns `outputs` (what is set and valid),
   `missing` and `invalid`, in every state, also `failed`. Devin and Copilot's agent tasks API already return the
   structured output and the branch or pull request on the run resource.
7. **Async: polling first, plus a thin signed webhook.** Use Standard Webhooks (as OpenAI does): `webhook-id`,
   `webhook-timestamp`, `webhook-signature`. The body carries the run ID, the status and `updatedAt`, not the
   outputs; the caller then reads the run with its own token. Retry with backoff (OpenAI: up to 72 hours). Callers
   deduplicate on `webhook-id`. Allow only callback hosts that are registered for the caller (A2A §13.2 warns of
   SSRF). Most agent products (Copilot agent tasks, Jules, Devin, Cursor v1) still offer polling only.
8. **Resume: the host detects stale runs too.** Treat Sand session activity as a heartbeat. When a `running` run has
   no event for a set time (as Restate's 1-minute inactivity and 10-minute abort, or Temporal's heartbeat timeout),
   Agent Plane checks the session and resumes or fails it. The caller's stale rule (R-11) is the last backstop, not
   the first. Output tool calls and pushes are idempotent, so a replay is safe.
9. **Retention: say it on the run.** Return `expiresAt` on each run (MCP tasks return a `ttl`). Keep runs and outputs
   at least 7 days after the end (Footing's need), and longer for audit if storage allows. Give artifacts as
   short-lived download links (Cursor: 15 minutes). The branch and the pull request outlive the run anyway.
10. **Capabilities: named levers on the persona, enforced outside the model.** `git`: `none`, `read`, `push-branch`
    (to a fixed prefix such as `agent/<name>/`, never the default branch); `pullRequest`: `none`, `draft`, `open`
    (the tool is given or not); `mcp`: servers with a **tool allowlist** each (Switchboard rules). Copilot's coding
    agent pushes to one `copilot/` branch only, needs a person to approve its workflow runs, and needs an explicit
    tool list for each MCP server. That is the model to copy.

## 1. Typed output from agents

### 1.1 Three ways to get typed output

| Way | How | Guarantee | Used by |
| --- | --- | --- | --- |
| Output tool | The schema is the parameters of a tool. The framework validates the arguments and sends errors back as a tool error. | Valid after a retry, or an error. Works with other tools in the same run. | Pydantic AI (default), Claude Agent SDK, LangChain `ToolStrategy`, Google ADK `set_model_response` fallback, SWE-agent `submit` |
| Native format | `response_format` / `output_config.format` with JSON Schema; constrained decoding. | Parses on every reply (except a reply cut off by the token limit, or a refusal). Only a subset of JSON Schema. | OpenAI Agents SDK, Microsoft Agent Framework, Mastra (default), Vercel AI SDK, Pydantic AI `NativeOutput`, LangChain `ProviderStrategy`, Codex `exec --output-schema` |
| Prompt and parse | The schema is in the prompt; the reply is parsed; sometimes a second model call restructures it. | None. A parse error ends or retries the run. | Pydantic AI `PromptedOutput`, DSPy `ChatAdapter`, Mastra with `model`, LangGraph `create_react_agent` (deprecated), AutoGen `reflect_on_tool_use` |

### 1.2 Survey

| Product (version, date) | Request | Enforcement | On a validation failure | Cap and the error at the cap | Partial output |
| --- | --- | --- | --- | --- | --- |
| OpenAI Structured Outputs (2024-08-06) | `response_format` `json_schema`, `strict: true` | Constrained decoding (schema compiled to a grammar) | — | — | Stream |
| OpenAI Agents SDK (Python) | `Agent(output_type=…)`, `strict_json_schema` true by default | Native format on the Responses call | `ModelBehaviorError`, no built-in retry | No retry | Stream events |
| Anthropic API (beta 2025-11-14, now stable) | `output_config.format` `json_schema`; `strict: true` on a tool | Constrained decoding; grammars cached 24 h | "no retries needed" | — | Stream |
| Claude Agent SDK | `outputFormat` / `output_format` (JSON Schema draft-07) | Injected `StructuredOutput` tool; `is_error: true` on a mismatch | The agent calls the tool again | Result subtype `error_max_structured_output_retries`; default count not stated (**not verified**) | No |
| Pydantic AI 2.80.0 | `output_type`; `ToolOutput`, `NativeOutput`, `PromptedOutput`, `TextOutput` | Output tool by default; one tool for each member of a union | "N validation errors: … Fix the errors and try again." `ModelRetry` from validators | **1** by default (`retries={'output': N}`); `UnexpectedModelBehavior` | `stream_output()` with partially validated objects |
| Instructor (v2) | `response_model` | The provider's tool or JSON mode, then Pydantic | "Reask" with the validation errors | **3** (`max_retries`); `InstructorRetryException` | `create_partial` |
| LangChain v1 `create_agent` | `response_format`: `ToolStrategy`, `ProviderStrategy`, or auto (1.1) | Tool, or native (`strict` from 1.2) | `handle_errors` true: the error goes back in a ToolMessage | `StructuredOutputValidationError`, `MultipleStructuredOutputsError` | — |
| LangGraph `create_react_agent` (deprecated) | `response_format` | A separate model call after the loop | — | — | — |
| Google ADK | `LlmAgent(output_schema=…, output_key=…)` | Native; with tools (from 1.11.0, 2025-08-14) an injected `set_model_response` tool, "may not work reliably" | — | — | — |
| Vercel AI SDK 6 | `generateText`/`streamText` with `output: Output.object(…)` (`generateObject` deprecated) | Native; the output is one step, so `stopWhen` must leave a step for it | `NoObjectGeneratedError`, `NoOutputGeneratedError`; no reask | — | `partialOutputStream` |
| Mastra | `structuredOutput: {schema, errorStrategy, fallbackValue}` | Native, or a second structuring model | `errorStrategy` `strict` (throw), `warn`, `fallback` | — | Stream |
| DSPy 2.6+ | Signatures; `ChatAdapter`, `JSONAdapter` | Parse; falls back to `JSONAdapter` (native strict format) on a parse error | `Refine` writes feedback as a hint; `BestOfN` samples again (they replace `Assert`/`Suggest`) | `N`, `threshold`, `fail_count` | — |
| AutoGen | `AssistantAgent(output_content_type=…)` | Native JSON output; a last structured call after tools | A Pydantic error, no retry (from the code) | — | — |
| Microsoft Agent Framework (docs 2026-11-03) | `response_format` (Python), `RunAsync<T>` (.NET) | Native; a sample wraps a second call for other agents | — | — | — |
| Azure AI Foundry Agent Service | `ResponseFormat` at agent creation | Native (**not verified**; a user reports a server error with json_schema plus Bing grounding) | — | — | — |
| SWE-agent 1.1.0 | `submit` command | The command ends the run; `review_on_submit_m` asks to submit again to confirm | `max_requeries` 3 for format errors | Autosubmit of the diff on a cost or context error | The diff |
| Aider | Edit formats | Parse and lint | Reflection with the error | `max_reflections` 3 | — |

### 1.3 What we take from it

- The agent frameworks that mix tools and typed output in one run converge on an **output tool with validation
  feedback**. The native format alone does not fit agents: ADK, Mastra and Foundry warn that tools plus a schema do
  not work on every model.
- **The cap is small everywhere.** 1 (Pydantic AI) to 3 (Instructor, Aider, SWE-agent). Our 3 hints is in the range.
- **Nobody sets fields one at a time.** Every framework has one final object. Our setters are new. They fit our case
  better: our runs are long, can resume, and must keep partial work. Pydantic AI's partial validation of a streamed
  object and A2A's artifact chunks (`append`, `lastChunk`) are the nearest patterns.
- **"The agent stopped without an answer" is handled with a follow-up.** The Claude Agent SDK answers with a tool
  error; SWE-agent asks to submit again; OpenHands benchmark runners send "Please continue working on the task …
  then finish" (**not verified** in the official repository). This is our hint.
- **A final valid shape can hide an empty result.** The Claude Agent SDK warns that a `success` result can lack
  `structured_output`. Check the presence of each required field, not only the status.

## 2. Run and task APIs for long agent jobs

| Product (version, date) | States | Result | Polling or push | Retention | Notes |
| --- | --- | --- | --- | --- | --- |
| A2A 1.0.0 | `SUBMITTED`, `WORKING`, `INPUT_REQUIRED`, `AUTH_REQUIRED`, `COMPLETED`, `FAILED`, `CANCELED`, `REJECTED` | Artifacts with parts (`text`, `raw`, `url`, `data`); chunks with `append` | Get, List, SubscribeToTask (stream); push config with `url`, `token`, Bearer or Basic | The agent decides; clients must not rely on it | No webhook signature scheme; at-least-once; SSRF guidance (§13.2) |
| MCP 2025-11-25 Tasks (experimental, SEP-1686) | `working`, `input_required`, `completed`, `failed`, `cancelled` | `tasks/result` returns what the request would have returned | `tasks/get` with `pollInterval`; status notifications optional | `ttl` set by the server; deleted after it | No idempotency key; bound to the auth context |
| MCP 2025-06-18 tools | — | `outputSchema` and `structuredContent` (MUST conform) | — | — | `isError: true` for execution errors |
| OpenAI Responses background mode | `queued`, `in_progress`, then a terminal status | The response | Poll; resume a stream with `starting_after`; webhooks | Stored for a time also with `store=false` (the length is **not verified**) | Webhooks: Standard Webhooks signing, retries up to 72 h, dedupe on `webhook-id` |
| GitHub Copilot agent tasks API (preview, 2026-05-13) | `queued`, `in_progress`, `waiting_for_user`, `idle`, `completed`, `failed`, `timed_out`, `cancelled` | `artifacts[]` of type `pull` or `branch`; usage for each session | Poll only | — | `create_pull_request` false by default; sessions capped at 59 min on Actions |
| Cursor Cloud Agents API v1 (beta) | Run: `CREATING`, `RUNNING`, `WAITING_FOR_BACKGROUND_WORK`, `FINISHED`, `ERROR`, `CANCELLED`, `EXPIRED` | Artifacts with presigned links (15 min) | Poll and stream; v1 webhooks "coming soon"; v0 had HMAC-signed `statusChange` (**not verified**) | — | `cursor/…` branch; `autoCreatePR` |
| Devin API v1 / v3 | v3: `new`, `claimed`, `running`, `suspended`, `resuming`, `exit`, `error`; detail `waiting_for_user`, `waiting_for_approval`, `finished` | `structured_output` (schema ≤ 64 KB), `pull_requests[]` | Poll | — | `idempotency_key` with `is_new_session`; `max_acu_limit` |
| Google Jules API v1alpha | `QUEUED`, `PLANNING`, `AWAITING_PLAN_APPROVAL`, `AWAITING_USER_FEEDBACK`, `IN_PROGRESS`, `PAUSED`, `FAILED`, `COMPLETED` | `outputs[].pullRequest`; activities with a git patch | Poll | — | `automationMode: AUTO_CREATE_PR` (off by default) |
| OpenAI Codex cloud | — | Pull requests from finished tasks | No public task API found (**not verified**) | — | — |
| Factory `droid exec` | Process exit | `-o json`, `stream-json` | — | — | Read-only by default; `--auto low|medium|high` |
| AWS Bedrock AgentCore Runtime | Session: Active, Idle, Stopped; `/ping` `Healthy` or `HealthyBusy` | No result store: your own | — | Session up to 8 h, stops after 15 min idle | `HealthyBusy` keeps a session alive during async work |
| Azure AI Foundry Agent Service | Classic run: `queued`, `in_progress`, `requires_action`, `cancelling`, `cancelled`, `failed`, `completed`, `expired` | Thread messages | Poll | — | The new service moves to Conversations and Responses with background mode (2026-11-24) |

What we take from it:

- **A run resource that carries its typed outputs and its branch or pull request** is now common (Copilot, Devin,
  Jules, Cursor). Our run resource with `outputs` and artifacts fits.
- **Almost all agent products have a waiting-for-a-person state** (`input_required`, `waiting_for_user`,
  `AWAITING_USER_FEEDBACK`). Our states have none. That is right for a typed run (no person is in the loop), but name
  it as a later state, so that the state set can grow without a breaking change.
- **Webhooks are rare for agent products and common for model APIs.** OpenAI's webhook design (Standard Webhooks,
  72 h of retries) is the best documented. A2A leaves authentication to a bearer token and has no signature.
- **Retention is mostly not stated.** MCP's `ttl` on each task is the clearest model. State ours on the run.

## 3. Durable execution for agents

| Product | Unit that is kept | Resume | A half-done step | Stuck detection | Waiting | Limits |
| --- | --- | --- | --- | --- | --- | --- |
| Temporal + OpenAI Agents SDK plugin (`temporalio.openai_agents`; Python SDK ≥ 1.36.0) | Activity (each model call) | Replay the history; only unfinished activities run | The call runs again after a timeout (defaults: start-to-close 60 s, heartbeat 10 s) | Start-to-close, schedule-to-close, heartbeat timeout; heartbeat details carry progress | Signals, Updates | 51,200 events or 50 MB of history; Continue-As-New |
| Restate | Journal entry (`ctx.run`) | Replay to the first entry that is not journaled | Runs again if not journaled | Inactivity timeout (1 min, then suspend) and abort timeout (10 min) | Awakeables with a timeout | — |
| Inngest (`step.run`, `step.ai`, AgentKit) | Step result | Replay; saved steps return their result | Runs again ("a refund can succeed before Inngest saves the step result") | — ; AgentKit `maxIter` against loops | `step.waitForEvent` | 1,000 steps, 4 MiB a step, 32 MiB of state |
| DBOS | Step, in Postgres or SQLite | From the last completed step | At least once; never again after completion | Workflow timeouts that survive restarts | `DBOS.recv` with a timeout | — |
| LangGraph | Checkpoint for each super-step, by `thread_id`; modes `exit`, `async`, `sync` | `invoke(None, config)` loads the last checkpoint; pending writes of nodes that succeeded are kept | The node runs again from its start | — | `interrupt()` and `Command(resume=…)` | Prune checkpoints |
| Cloudflare Workflows | `step.do` result | Cached results are reused | Retries (default 5, 10-minute timeout); steps "should (ideally) be idempotent" | Step timeout | `waitForEvent` (24 h default) | 1 MB a step; 10,000 steps (Paid) |
| Cloudflare Agents SDK (page 2026-12-08) | `runFiber` row and `stash()` snapshot | `onFiberRecovered` with the last snapshot | An LLM stream cut by eviction "is severed permanently" | `keepAlive` alarm every 30 s | `waitForApproval` | Rows older than 24 h dropped |
| OpenAI Agents SDK v0.26.2 | Session history | `RunState` resumes a paused run | Lost: not durable by itself | `max_turns` (default 10), `MaxTurnsExceeded` | Approval interruptions | — |
| Claude Agent SDK | Session transcript (JSONL, or a `SessionStore`) | `resume`, `continue`, `fork_session` | Lost turn | `maxTurns`: `error_max_turns`; budget: `error_max_budget_usd` | — | The file system is not in the session |
| OpenHands SDK v1.67.0 | Events | `mark_resumed()` | — | `StuckDetector`: the same action and observation 4 times, action and error 3 times, 6 alternations, 3 messages with no user input | — | — |

What we take from it:

- **Keep each result at the step where it happens.** Our steps are output tool calls (kept by Agent Plane) and
  pushes (kept by Git). This is the same idea as Temporal's activity and Cloudflare's `stash()`. The Claude Agent
  SDK docs say the same: capture results as application state, and pass them to a fresh session; this is "often
  more robust" than moving transcripts.
- **Side effects run at least once.** So `set_<field>` replaces, a push to the same branch is safe, and the
  pull-request tool must find an open pull request for the branch before it makes one.
- **Detect stuck work by inactivity, not only by the deadline.** Every engine has a timeout on activity. A run that
  waits for its full deadline before anyone notices wastes the sandbox and the caller's time.
- **Loops are a separate failure from crashes.** A turn limit (OpenAI 10, Claude `maxTurns`) and a repetition
  detector (OpenHands) catch them. Our hint cap catches "does not produce outputs"; S5's turn limit catches loops.

## 4. Capabilities and guardrails

| Product | Push and pull requests | Tools |
| --- | --- | --- |
| GitHub Copilot coding agent | Pushes to one branch only: a new `copilot/` branch, or the branch of its pull request. Branch protection applies. Workflows run only after a person with write access approves them. The person who asked cannot approve the pull request (**not verified** in detail). | MCP config needs a `tools` allowlist for each server; tools run with no approval; secrets need the `COPILOT_MCP_` prefix; the default GitHub MCP server is read-only and limited to the repository. |
| Claude Code GitHub Action v1 | Short-lived token for the triggering repository; it cannot push to other branches; it gives a link to open a pull request, and a person opens it. | No shell or GitHub tools in automation mode until `--allowedTools` grants them; only users with write access trigger it. |
| Claude Agent SDK | — | Order: hooks, deny, ask, mode, allow, `canUseTool`. `disallowedTools` wins even in the mode that skips permission prompts. `allowedTools` with `dontAsk` locks a headless agent down. |
| OpenAI Agents SDK / Responses MCP tool | — | `create_static_tool_filter(allowed, blocked)`; `allowed_tools`; `require_approval` (asks by default) with `mcp_approval_request` and `mcp_approval_response`. |
| Codex | — | `sandbox_mode` `read-only`, `workspace-write`, `danger-full-access`; `approval_policy`; network off by default (**not verified**). |
| Factory `droid exec` | — | Read-only by default; `--auto` levels; `--only-tools`, `--remove-tools` including `MCP:<server>`. |
| Cursor, Jules, Copilot agent tasks API | A `cursor/…` branch by default; pull request off by default (`autoCreatePR`, `AUTO_CREATE_PR`, `create_pull_request`). | — |

What we take from it: **the pull request is off by default everywhere**, push goes to **one branch with a fixed
prefix**, and **tool lists are allowlists**. The levers are outside the model. This matches amendment 4 and layer
1 of ADR 0013.

## 5. Published numbers on reliability

| Source | Finding |
| --- | --- |
| OpenAI, 2024-08-06 | Complex JSON Schema following: gpt-4o-2024-08-06 with strict mode 100%; the same model without it 93%; gpt-4-0613 under 40%. |
| JSONSchemaBench (arXiv 2501.10868, 2025) | 10,000 real schemas, 6 engines. OpenAI strict mode: compliance 1.00 but coverage 0.09 on GitHub-Hard (it refuses most hard schemas) and 0.29 on GitHub-Easy. Guidance: coverage 0.41. Constrained decoding added about 3 to 4 points on reasoning tasks with Llama-3.1-8B. |
| "Let Me Speak Freely?" (arXiv 2408.02442, EMNLP 2024 Industry) | Format restrictions, JSON mode most, lower reasoning results. Free text first, then conversion to the format, recovers most of the loss. |
| BFCL V4 | Has a format-sensitivity suite for prompt-mode models. Epoch AI rated BFCL v4 "flawed" (2026-09-10). |
| Retries and hints | **No published study** measures how much a retry or a hint improves an agent's typed result. The caps are judgment. |

So: measure it ourselves. Record for each run the number of hints, the number of failed `set_<field>` calls and the
result. A small eval set for each persona (for example Footing's judge on known files) gives our own numbers.

## 6. Risks

- **An output set early and not updated.** The agent sets a field, then keeps working and learns more. The end-of-turn
  check passes with the old value. Mitigation: the instructions say to set outputs last; `get_outputs` lets the
  agent review them; the persona can ask for a last confirmation hint (as SWE-agent's `review_on_submit_m`).
- **Valid but wrong.** The schema says nothing about truth. Use `enum`, `pattern` and ranges in the schema, cite
  evidence fields (file and line) in the output, and keep evals.
- **Schemas that do not work as tool parameters on some model.** Check the subset with `agentplane check`, and test
  each persona's tools on the harness it uses.
- **Webhook misuse.** A callback URL can point inside our network (SSRF). Only registered hosts, a thin body, and
  a signature.
- **Replay of side effects after a resume.** Make the pull-request tool and any MCP write tool safe to call twice.
- **Our own numbers are missing.** Without them, the cap of 3 is a guess, as it is for everyone else.

## 7. Open items in ADR 0013

| ADR item | What this research suggests |
| --- | --- |
| R-3 (one follow-up) | Superseded by amendment 6 (3 hints). Mark R-3 as replaced. Count only hints with no progress (summary, item 4). |
| R-4 retention | Return `expiresAt` on each run (as MCP's `ttl`). At least 7 days after the end; short-lived artifact links. |
| R-5 usage and quotas | Return usage on the run, as Copilot's agent tasks API does for each session. Devin has a cost cap for each session (`max_acu_limit`); SWE-agent $3 a task by default. A cost or turn cap for each persona is the same lever. |
| R-6 diff checks | With pushed branches, the pull request is the review point. The host can still refuse a push by path and size in Sand's Git proxy. |
| R-7 person-owned runs | No change from this research. |
| R-9 webhook signature | Standard Webhooks, as OpenAI uses: confirmed. Retries: OpenAI tries for 72 h; our proposed 24 h is fine for callers that also poll. Add: thin body, dedupe on `webhook-id`, registered callback hosts only. |
| R-10 resume limits | 2 resumes is in line with retry defaults elsewhere. A resume in a new sandbox on the pushed branch is safe because outputs and the branch are kept. |
| R-11 stale time | Add a host-side inactivity check on Sand session events (minutes, as Restate and Temporal), before the caller's rule of the deadline plus 10 minutes. |
| R-12 output tool path | MCP tools with an `outputSchema` (spec 2025-06-18) are a standard way to describe the setters' answers. |
| New: R-13 schema subset | Which JSON Schema features a persona's output schema can use (summary, item 3). |
| New: R-14 a waiting state | Whether runs get an `input_required` state later (A2A, MCP, Copilot, Jules have one). Not now. |

## 8. Sources

Typed output:

- [OpenAI: Introducing Structured Outputs in the API](https://openai.com/index/introducing-structured-outputs-in-the-api/) (2024-08-06)
- [OpenAI Agents SDK: agents](https://openai.github.io/openai-agents-python/agents/) and [agent output](https://openai.github.io/openai-agents-python/ref/agent_output/)
- [Anthropic: structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs) and [the launch post](https://claude.com/blog/structured-outputs-on-the-claude-developer-platform)
- [Claude Agent SDK: structured outputs](https://code.claude.com/docs/en/agent-sdk/structured-outputs)
- [Pydantic AI: output](https://pydantic.dev/docs/ai/core-concepts/output/)
- [Instructor: retrying](https://python.useinstructor.com/concepts/retrying/)
- [LangChain: structured output](https://docs.langchain.com/oss/python/langchain/structured-output)
- [Google ADK: LLM agents](https://adk.dev/agents/llm-agents/) and [adk-python CHANGELOG](https://github.com/google/adk-python/blob/main/CHANGELOG.md)
- [Vercel AI SDK: generating structured data](https://ai-sdk.dev/docs/ai-sdk-core/generating-structured-data) and [migration guide 6.0](https://ai-sdk.dev/docs/migration-guides/migration-guide-6-0)
- [Mastra: structured output](https://mastra.ai/docs/agents/structured-output)
- [DSPy: BestOfN and Refine](https://dspy.ai/current/tutorials/output_refinement/best-of-n-and-refine/)
- [Microsoft Agent Framework: structured output](https://learn.microsoft.com/en-us/agent-framework/agents/structured-output)
- [Codex: non-interactive mode](https://developers.openai.com/codex/noninteractive)
- SWE-agent `sweagent/agent/agents.py` and `sweagent/agent/models.py` ([GitHub](https://github.com/SWE-agent/SWE-agent)); Aider `aider/coders/base_coder.py` ([GitHub](https://github.com/Aider-AI/aider))

Run and task APIs:

- [A2A specification](https://a2a-protocol.org/latest/specification/) (1.0.0)
- [MCP 2025-11-25: tasks](https://modelcontextprotocol.io/specification/2025-11-25/basic/utilities/tasks) and [MCP 2025-06-18: tools](https://modelcontextprotocol.io/specification/2025-06-18/server/tools)
- [OpenAI: background mode](https://developers.openai.com/api/docs/guides/background) and [webhooks](https://developers.openai.com/api/docs/guides/webhooks)
- [GitHub REST: agent tasks](https://docs.github.com/en/rest/agent-tasks/agent-tasks) and [about the coding agent](https://docs.github.com/en/copilot/concepts/agents/coding-agent/about-coding-agent)
- Cursor Cloud Agents API endpoints ([page as read](https://docs.grok.com/build/agents-window/cloud-agent/api/endpoints); Cursor's docs link redirected there on 2026-12-09)
- [Devin API v1: create a session](https://docs.devin.ai/api-reference/v1/sessions/create-a-new-devin-session) and [v3: get a session](https://docs.devin.ai/api-reference/v3/sessions/get-organizations-session)
- [Jules API](https://developers.google.com/jules/api) and [sessions reference](https://developers.google.com/jules/api/reference/rest/v1alpha/sessions)
- [Factory: droid exec](https://docs.factory.com/cli/droid-exec/overview)
- [AWS Bedrock AgentCore: long-running sessions](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/runtime-long-run.html) and [sessions](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/runtime-sessions.html)
- [Microsoft Foundry: migrate agents](https://learn.microsoft.com/azure/foundry/agents/how-to/migrate) (2026-11-24)

Durable execution:

- [Temporal: OpenAI Agents SDK integration](https://docs.temporal.io/develop/python/integrations/openai-agents), [detecting activity failures](https://docs.temporal.io/encyclopedia/detecting-activity-failures), [limits](https://docs.temporal.io/workflow-execution/limits)
- [Restate: durable agents](https://docs.restate.dev/ai/patterns/durable-agents), [error handling](https://docs.restate.dev/guides/error-handling), [human in the loop](https://docs.restate.dev/ai/patterns/human-in-the-loop)
- [Inngest: how functions are executed](https://www.inngest.com/docs/learn/how-functions-are-executed), [step.ai](https://www.inngest.com/docs/features/inngest-functions/steps-workflows/step-ai-orchestration), [limits](https://www.inngest.com/docs/usage-limits/inngest), [AgentKit networks](https://agentkit.inngest.com/concepts/networks)
- [DBOS: workflows](https://docs.dbos.dev/python/tutorials/workflow-tutorial), [OpenAI Agents](https://docs.dbos.dev/integrations/openai-agents), [human in the loop](https://docs.dbos.dev/ai/hitl)
- [LangGraph: checkpointers](https://docs.langchain.com/oss/python/langgraph/checkpointers) and [persistence](https://docs.langchain.com/oss/python/langgraph/persistence)
- [Cloudflare Workflows: Workers API](https://developers.cloudflare.com/workflows/build/workers-api/), [rules of Workflows](https://developers.cloudflare.com/workflows/build/rules-of-workflows/); [Cloudflare Agents: durable execution](https://developers.cloudflare.com/agents/api-reference/durable-execution/)
- [OpenAI Agents SDK: running agents](https://openai.github.io/openai-agents-python/running_agents/)
- [Claude Agent SDK: sessions](https://code.claude.com/docs/en/agent-sdk/sessions)
- [OpenHands SDK: stuck detector](https://github.com/OpenHands/software-agent-sdk/blob/main/openhands-sdk/openhands/sdk/conversation/stuck_detector.py)

Capabilities:

- [Copilot: extend the cloud agent with MCP](https://docs.github.com/en/copilot/how-tos/use-copilot-agents/cloud-agent/extend-cloud-agent-with-mcp) and [risks and mitigations](https://docs.github.com/en/copilot/concepts/agents/cloud-agent/risks-and-mitigations)
- [Claude Code GitHub Actions](https://code.claude.com/docs/en/github-actions) and [claude-code-action security](https://github.com/anthropics/claude-code-action/blob/main/docs/security.md)
- [Claude Agent SDK: permissions](https://code.claude.com/docs/en/agent-sdk/permissions)
- [OpenAI Agents SDK: MCP](https://openai.github.io/openai-agents-python/mcp/) and [Responses: MCP and connectors](https://developers.openai.com/api/docs/guides/tools-connectors-mcp)
- [Codex: sandboxing](https://developers.openai.com/codex/concepts/sandboxing)

Reliability:

- [JSONSchemaBench (arXiv 2501.10868)](https://arxiv.org/html/2501.10868v3)
- [Let Me Speak Freely? (arXiv 2408.02442)](https://arxiv.org/abs/2408.02442)
