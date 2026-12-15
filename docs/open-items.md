# Open items

The open items of the platform that cross a product boundary or concern this repository, and the record of what is
verified. The work items of the delivery stages are in Azure Boards ([roadmap.md](../roadmap.md)).

**Since 2026-12-14 the open items are work items in Orchestra**, in the Orchestra project of the platform (the
"software factory"; its repositories are the five products, `nquandt/platform` and `nquandt/agents`). Each item has
its description, its acceptance and a priority (0 to 100, high first). A small item goes to one agent as an Orchestra
dispatch; the coordinator reviews the pull request and merges it on green CI. An item with the title prefix
`[owner]` needs the owner: an agent does not do it. The list below is a copy of the titles and priorities for a reader
without access to Orchestra ("The work items in Orchestra").

Status date: 2026-12-15. Versions in the POC: Sand 0.38.1, Switchboard 0.16.1, Agent Plane 0.13.1, Orchestra 5.8.0,
Footing 0.10.1, all on the shared sqliteless instance; `dashboard-v0.1.3` ([releases.md](releases.md)).

How to use this file:

- Record a new open item as an Orchestra work item, not here.
- Write what verified an item in "Done", with the evidence.
- Do not write subscription or tenant IDs, names of the owner's Azure resources, work item IDs or links to them here:
  the repository is public.

## Found in the POC on 2026-12-14

After the deploys of Sand 0.36.0, Agent Plane 0.11.1 and Orchestra 5.6.0 ([releases.md](releases.md), "The releases
after the batch"). The versions in the status line above are the versions before these deploys.

Verified in the POC:

- Sand 0.36.0: a new cloud sandbox ran a prompt to its answer.
- Orchestra 5.6.0: one restart of the revision on real Azure Blob Storage gave a full handover (write gate, last sync,
  handover record, release of the lease; the next copy was the writer 1.5 seconds later, with the mark of the record).
- Orchestra 5.6.0: a work item went from create to an open pull request in about 90 seconds.

Defects found with Sand 0.36.0 and Orchestra 5.6.0, fixed and deployed in Sand 0.36.1 and Orchestra 5.6.1:

- **The stop signal of Container Apps also ends Litestream.** The last sync of Sand 0.36.0 failed at the restart: the
  old copy kept the lease, recorded no handover, and the next copy waited about 35 seconds. No lost write was found; a
  write in the 0.7 seconds between the signal and the write gate is not excluded. Orchestra has the same defect and
  passed only because the new copy asked for the writer role first. Fix: the library starts Litestream again for the
  last sync (Sand 0.36.1, Orchestra 5.6.1). Verified in the POC on real Azure Blob Storage: at one restart of each
  revision the log had `it starts again for the last sync`, `the last sync is complete`, the handover record and
  `released the lease`, and the next copy became the writer with the mark of the record.
- **The session policy of Sand did not see a call through `call_tool`.** Through the meta-tool `call_tool` of
  Switchboard a session with a policy could merge a pull request, open one that is not a draft, and use a Git write
  tool outside its branch prefix. The same gap left `pullRequests` of the session empty, so Orchestra showed no pull
  request link. Fix: Sand 0.36.1. Verified in the POC for the record: an Orchestra work item showed the pull request
  that its agent opened through `call_tool`. The refusal of a merge through `call_tool` is verified in the POC too
  ("Beta readiness" below).

## Beta readiness, 2026-12-14 (second session)

### The session policy through `call_tool`, verified in the POC

With Sand 0.36.1 in the POC, one Sand session with a session policy (`git`, a branch prefix, `pullRequest: draft`,
one repository) ran these calls through the meta-tool `call_tool` of the Switchboard gateway, against a test pull
request in this repository:

| Call through `call_tool` | Result |
|---|---|
| Merge of the test pull request | Refused by the policy |
| A branch create outside the branch prefix | Refused by the policy |
| A pull request that is not a draft | Refused by the policy |
| A draft pull request | Allowed |

The test pull requests were closed, and the test sandbox was deleted.

**Decision: Orchestra's worker sessions open draft pull requests only.** Before the change, Orchestra's policy allowed
`pullRequest: open`, and agents opened pull requests that were not drafts. orchestra #32 (merged) sends
`pullRequest: "draft"` and says so in the worker prompt.

### The other products and `call_tool`

The check: does a product look only at the outer tool name of a call, as Sand 0.36.0 did?

- Switchboard: no. Its gateway resolves `call_tool` to the inner tool before its rules (switchboard `src/mcp.ts`).
- Footing: no. Its agents use their own output tools; no rule of Footing reads a gateway tool name.
- Agent Plane: **yes, a defect.** A run persona's `tools.mcp` became tool patterns of the Sand MCP entry, but Sand
  only used the patterns to choose the tools that it loads. An agent could call any upstream tool of the gateway
  through `call_tool`. Fix, in two parts:
  - sand #80 (merged, not released): an opt-in `enforce: true` on an MCP entry. Sand's relay then refuses a
    `tools/call` outside the patterns, also the inner tool of `call_tool`. `GET /v1/version` gives
    `features: ["mcp-tool-enforcement"]`.
  - agentplane #30 (merged, not released): a run with `tools.mcp` sets `enforce: true` and needs that Sand feature (else
    `unsupported_feature`). Agent Plane must release after Sand.

### The two restart risks, fixed with the handoff library

Agent Plane and Footing now use the store handoff library of Sand and Orchestra (Blob lease, write gate, the last
sync as `litestream sync -wait`, the start of Litestream again after the stop signal, the handover record). Azurite is
not proof, so each was tested on real Azure Blob Storage with the product's `scripts/handoff-litestream.ts`:

- Agent Plane (agentplane #29, merged, not released): the database moves from the Azure Files share to a local file
  with Litestream 0.5.18. The first writer imports the old file once, with an integrity check; the registry stays on
  the share. Real Blob: 11 pass, 0 fail, with the restore by a second writer after a handover.
- Footing (footing #46, merged, not released): the Litestream 0.3.13 sidecar goes. The old replica has the 0.3 format, which
  Litestream 0.5 cannot read; the first review found that the new code would have started with an empty database. The
  fix imports the 0.3 replica once with a pinned Litestream 0.3.13 binary and an integrity check. Real Blob: 16
  pass, 0 fail, with a handover test and a 0.3 import test (a 0.3.13 writer makes the old replica first).

### The sqliteless trial again

Orchestra's draft trial (orchestra #27) ran against an image of the current `nquandt/sqliteless` main.

| Operation | File p50 / p95 (ms) | sqliteless p50 / p95 (ms) |
|---|---|---|
| read | 0.01 / 0.02 | 1.11 / 2.49 |
| write transaction | 0.05 / 0.09 | 9.91 / 11.41 |
| list 50 | 0.47 / 0.69 | 13.88 / 15.98 |
| get item | 0.18 / 0.23 | 11.23 / 12.25 |
| `POST` work item | 0.28 / 0.34 | 22.81 / 28.67 |
| `GET /v1/me` | 0.04 / 0.06 | 5.27 / 7.16 |

- The full test suite passed (138 of 138) with a test limit of 60 seconds. With the default limit of 5 seconds, one
  test failed at 5001 ms.
- A stop under write load took 0.72 seconds (the trial before: 11.2 seconds). Of 5467 calls, 5463 were acknowledged,
  1 got `503`, 3 got a connection reset. Every acknowledged row was there after the restart.
- The connection resets are filed as sqliteless issue 14.

The first recommendation was to stay on the handoff library, because each query costs 10 to 100 times more. The owner
decided otherwise: one store boundary is worth that cost. Each product moves to sqliteless after the cutoff versions
([ADR 0017](adr/0017-sqliteless-cutover.md)).

### Found and recorded as Orchestra work items

- The `omp` harness ended with exit code 0 during a heavy command (the full test suite of Sand, a Docker build) in two
  dispatches. The work stayed in the sandbox; a new prompt continued it.
- A held dispatch that a person continued in Sand could not go to review. Fixed: orchestra #34 (merged,
  `POST .../dispatch/submit`).
- The GitHub App of the agent sandboxes has no `workflows` permission: an agent cannot push a change in
  `.github/workflows/`. The coordinator pushed those commits (platform #37, #38, agentplane #31). Decision of the owner
  (2026-12-15): the App does not get the `workflows` permission. A change in `.github/workflows/` goes as a pull
  request from an engineer's computer (sand `docs/git.md`, "When a push fails").
- The browser walk of Agent Plane and Footing in the POC did not run: no browser was connected to the coordinator, and
  both apps need an interactive sign-in. It stays an Orchestra work item.

## Done

Merged on 2026-12-14 (second session), each reviewed and merged on green CI; not released yet:

- sand #80 (`enforce` on an MCP entry), sand #81 (the request ID in the path is decoded; a bad encoding is `400`),
  sand #82 (Dependabot).
- orchestra #32 (draft pull requests only), orchestra #33 (Dependabot), orchestra #34 (submit a held dispatch for
  review).
- agentplane #29 (the handoff library; real Blob test above), agentplane #30 (a run with `tools.mcp` needs Sand's
  `mcp-tool-enforcement`), agentplane #31 (CI runs the Playwright test of the run form).
- footing #46 (the handoff library and the one-time import of the 0.3 replica).
- agents #8 (CODEOWNERS for `/agents/footing*`), agents #9 (Dependabot for the GitHub Actions).
- platform #36 (an update section in ADR 0014: the feed selection since sand 0.25.0), platform #37 (Biome for the
  dashboard, with a lint step in CI), platform #38 (a docs check on each pull request: the relative links and anchors
  of the Markdown files, `scripts/check-links.mjs`).

Verified on 2026-12-14:

- The release batch (old item 4): Sand 0.35.0, Switchboard 0.15.0, Agent Plane 0.11.0, Orchestra 5.5.0 and Footing
  0.8.0 released in this order; each release workflow succeeded, and a live `GET /v1/version` of each app gives the
  new version ([releases.md](releases.md), "The release batch of 2026-12-14").
- Switchboard: a PR check builds the images (first part of old item 19): the CI job `images` builds the release
  images with no push, on a pull request only the images whose files changed (switchboard@0.15.0 `CHANGELOG.md`,
  `.github/workflows/ci.yml`). It is not a required check.
- Switchboard: the high Dependabot alert (old item 20): the sidecar image has `@azure/msal-node` 7.2.4 (switchboard@0.15.0
  `CHANGELOG.md`); alert 1 has the state `fixed`.
- Switchboard: the held base image updates (old item 7): switchboard #15 and #16 are merged; the Azure DevOps images
  use `node:26-alpine` by digest (switchboard@0.15.0 `images/*/Dockerfile`).
- The `author` and `publish` personas of `agents/footing.yaml` have their `repositories` lists (agents `d15c3d3`, also
  on `main`), which a run for a person needs.

Verified on 2026-12-13 (2026-12-14 UTC) unless a line says otherwise. "Runs from GHCR" means: `az containerapp show`
gives `ghcr.io/nquandt/<image>:<release tag>` for each container and no registry entry.

- The move from Azure Container Registry (ACR) to the GitHub Container Registry (GHCR), [ADR 0016](adr/0016-images-in-ghcr.md):
  - Platform dashboard: GHCR image, release `dashboard-v0.1.3` deployed (workflow run: success). Runs from GHCR. Its
    ACR is deleted (`az acr list` does not show it).
  - agentplane: PR #10 (merged), release `v0.10.1` deployed (release run: success). Runs from GHCR. Its ACR is deleted.
  - orchestra: PR #7 (merged), release `v5.4.0` deployed (release run: success). Runs from GHCR. Its ACR is deleted.
  - footing: PRs #25 and #26 (merged), release `v0.7.1` deployed (deploy run: success). Runs from GHCR. Its ACR is
    deleted.
  - switchboard: PRs #5 and #6 (merged), release `v0.14.1` deployed (release run: success; the 0.14.0 release run
    failed). Runs from GHCR, with the sidecars `azure-devops-mcp` and `mcp-tunnel`. Its ACR is deleted.
  - sand: PRs #54 and #55 (merged), release `v0.34.0` deployed (release run: success). Runs from GHCR. Its ACR is
    deleted. Note: Sand's image tag has no `v` (`0.34.0`); the other products use `v<version>`.
  - Every GHCR package of the POC apps is public (`gh api user/packages/container/<name>`): `sand-control`,
    `switchboard`, `azure-devops-mcp`, `mcp-tunnel`, `agentplane`, `footing`, `orchestra-control`,
    `platform-dashboard`.
- sqliteless: PR #3 (GHCR image) and PR #4 (kanban sample moved to GHCR), both merged.
- sand cleanup: PR #56 (merged): the old cleanup script and four docs removed.
- sand bridge test race: PR #57 (merged): wait before the ack assertion; the last `azurecr` reference in
  `docs/mcp-design.md` removed.
- footing flake: PR #27 (cut to one case), PR #28 (both text-check cases restored, each its own test), PR #29
  (author-change refusal split into its own test). All merged.
- The `SWITCHBOARD_REGISTRY` secret is removed from the `poc` environment of `nquandt/switchboard` (`gh secret list
  --env poc` does not list it).
- `docs/releases.md` and the other docs checked against the versions above: platform PR #25.
- `scripts/repos.txt` names `nquandt/agents`; `clone.sh` and `clone.ps1` clone and update it (tested): platform PR #25.

Merged on 2026-12-13 and released in the batch of 2026-12-14 (agents #7: on agents `main`; agents has no releases):

- Sand test flakes (old item 10: git `fastForward`, the Docker workspace test, the CONNECT test): sand #61. The Git
  tests make fewer processes, the proxy tests have their own folders, the Docker workspace test removes its sandbox in
  the test. No time limit was made longer.
- Footing "grades the last commit" (old item 3): footing #31 cuts the git processes of a judge test from 21 to 11 and
  of the author's propose test from 37 to 22, with none that blocks. The propose tests under load are still open
  (now an Orchestra work item).
- Compatibility sections (old item 12): agentplane #12 (the first row is 0.10.x, and an "Unreleased" row above it),
  orchestra #8 (the 5.4.x row, and a row for the next release), footing #32 (a new "Compatibility" section).
- switchboard `CHANGELOG.md` order (old item 13): switchboard #8 (0.14.1 above 0.14.0).
- agents `tools/VERSION` (old item 14, first part): agents #7 (`agentplane v0.10.1`).
- The printed Switchboard release command of `agentplane agent new` (old item 15): agentplane #17 (`--ref v<version>`).
- One identity for one agent in `agentplane check` (old item 16): agentplane #17 (`src/registry/check.ts`).
- Dependabot in footing: footing #34 (`bun` weekly, `docker` and `github-actions` monthly).
- Switchboard roadmap items 10 (caller facts, switchboard #20) and 11 (grants with an expiry, switchboard #14 and #22);
  SG-05 and SG-33 in part (switchboard #18 and #19; [switchboard-gaps.md](switchboard-gaps.md)). All in switchboard
  0.15.0.

## The work items in Orchestra

A copy of the titles on 2026-12-14. Orchestra is the source: the state there can be newer. "Merged, not released":
the pull request is on `main`; Orchestra marks the item done when the release is in the POC.

| Priority | Title | State |
|---|---|---|
| 95 | sand: optional enforcement of the tool patterns of an MCP entry (also through call_tool) | merged, not released |
| 90 | orchestra: worker sessions open draft pull requests only | merged, not released |
| 85 | agentplane: move SQLite off the Azure Files share to the shared handoff library (Blob Storage, last sync at stop) | merged, not released |
| 85 | footing: replace the Litestream 0.3.13 sidecar with the shared handoff library (last sync at stop) | merged, not released |
| 80 | agentplane: enforce tools.mcp of a run persona with Sand's enforce flag | merged, not released |
| 75 | sand: the omp harness ends with exit code 0 during a heavy command, and the prompt fails | open |
| 70 | POC walk of the released versions together (browser) | open |
| 60 | [owner] footing: one real Draft as the engineer in the POC | open |
| 60 | sand: decode the request ID in POST /v1/sessions/<id>/requests/<request ID> | merged, not released |
| 55 | [owner] sand: end the S7 window (APP_RUN_POLICY_REQUIRED = true) | open |
| 55 | orchestra: a held dispatch that a person continued in Sand cannot go to review | merged, not released |
| 50 | orchestra: test the 5.5.0 features against a real Sand | open |
| 50 | platform: a docs check workflow that runs on every pull request | merged, not released |
| 45 | [owner] turn on the Orchestra agent tools in the POC | open |
| 45 | agentplane: questions and the park of a session against a real Sand; Playwright in CI | open |
| 45 | agentplane: run the Playwright test of the run form in CI | merged, not released |
| 45 | footing: re-check apps/cli/test/local.test.ts under six parallel runs on Windows | open |
| 45 | sand: ADR 0013 items S2, S3, S4 (tool profile) and S6 (export of files and the diff) | open |
| 45 | sand: deploy to a new tenant, the steps still open | open |
| 40 | [owner] a ruleset require-ci on main of nquandt/platform | open |
| 40 | [owner] sand: replace the polling of older tests (223 calls of until() in 20 files) | open |
| 40 | [owner] sand: the GitHub App of the agent sandboxes has no workflows permission | closed: the owner keeps it off (2026-12-15) |
| 40 | agents: CODEOWNERS line for /agents/footing* | merged, not released |
| 40 | sand: session provenance (Stage 1 items 6 and 8) | open |
| 40 | switchboard: record a POC test of the 0.15.0 features (expires, callerHeaders, connect link, kill switch) | open |
| 35 | [owner] sand: test the local agent (sand host enable) against the POC | open |
| 35 | agentplane: a test against the real Sand agent host (phase 1); phase 4 Orchestra calls Agent Plane | open |
| 35 | agentplane: the run view has no usage (Sand S8 does not reach the run result) | open |
| 35 | orchestra: add Dependabot (bun, docker, github-actions) | merged, not released |
| 35 | sand: add Dependabot (bun, docker, github-actions) | merged, not released |
| 30 | [owner] agentplane: set sandWebUrl in the POC deploy profile | open |
| 30 | [owner] switchboard: the presets are still Preview; SG-01 to SG-03 (sign-in) open | open |
| 30 | [owner] the order of Sand S6 and Agent Plane A4 (artifacts) | open |
| 30 | agentplane + sand: send the persona switchboardProfile (Stage 1 items 7 and 9) | open |
| 30 | orchestra: deploy without private networking and without Bicep | open |
| 30 | platform: ADR 0014 text matches sand 0.25.0 and later (feeds) | merged, not released |
| 25 | [owner] TypeScript 7 for all products at once | open |
| 25 | [owner] sand: image recipe 41 | open |
| 25 | agents: add Dependabot (github-actions, npm or bun) | merged, not released |
| 25 | switchboard: standalone gaps SD-4 to SD-7 and the ADO sidecar | open |
| 20 | [owner] ADRs 0006, 0007, 0009, 0014, 0015 are "proposed" although built | open |
| 20 | [owner] agentplane: the sweep of expired runs | open |
| 20 | [owner] footing: held major updates (Litestream 0.5.20) | open |
| 20 | [owner] omp-azure-sandboxes: migrate from ACR or leave | open |
| 20 | [owner] remove the stale registry line from four deploy profile secrets | open |
| 20 | sand: move the agent list of `sand identities` to Agent Plane (ADR 0007) | open |
| 15 | [owner] two other ACRs in the subscription | open |
| 15 | platform: Biome for the dashboard | merged, not released |
| 10 | [owner] delete the unused dashboard identity after the next dashboard release | open |
| 10 | [owner] make the GHCR package kanban public after its first push | open |

The old numbered items of this file are in these work items. Dependabot is now in each product and in `nquandt/agents`
(the old proposal).

## Notes for the next agent

- Use `MSYS_NO_PATHCONV=1` for `az` arguments that start with `/`.
- Use `gh api user/packages/container/<name>` (no leading slash) to check or set package visibility.
- The owner approved deleting an ACR only after its app runs from GHCR with an empty registry list. Do not delete any
  ACR without that check and explicit approval.
- An Orchestra agent cannot push a change in `.github/workflows/`. Tell it to commit, try the push once, and run
  `sand-handoff`. Then pull the commit with `sand pull`, rebase it on `main`, check it and push it yourself.
- Tell an agent not to run a full test suite or a Docker build in a sandbox: the harness can end during such a
  command. Name the test files to run.
- `scripts/handoff-litestream.ts` of a product with `--account` and `--container` is the real Blob test. Make the
  container before the run and delete it after.
