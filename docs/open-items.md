# Open items

The open items of the platform that cross a product boundary or concern this repository. Each product keeps its own
backlog; this list names an item of a product only when a platform doc or decision depends on it. The work items of
the delivery stages are in Azure Boards ([roadmap.md](../roadmap.md)).

Status date: 2026-12-14. Versions: Sand 0.35.0, Switchboard 0.15.0, Orchestra 5.5.0, Agent Plane 0.11.0, Footing
0.8.0, `dashboard-v0.1.3` ([releases.md](releases.md); each read with a live `GET /v1/version` on 2026-12-14). On
2026-12-14 the `origin/main` of each product is its release tag: sand `0b15571`, switchboard `38edd57`, orchestra
`5238cac9`, agentplane `6b716f2`, footing `16837bb`. agents `main` is `f12b724` (no releases).

How to use this list:

- Remove an item only when it is done and verified, and write what verified it in "Done".
- An item that needs the owner says so in its section. An agent does not do it.
- Do not write subscription or tenant IDs, names of the owner's Azure resources or work item links here: the
  repository is public.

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
  that its agent opened through `call_tool`. The refusal of a merge through `call_tool` is verified by tests only.

Open:

- Footing runs Litestream 0.3.13 as a separate container with no last sync; Agent Plane keeps SQLite on an Azure Files
  share. Both are different risks from the one above, and neither is changed.
- A trial of Orchestra on a `sqliteless` instance exists as a draft pull request. It works, with a latency cost for
  each query. No decision.

## Done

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
  (item 15).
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

## Open: needs an owner decision

1. **omp-azure-sandboxes (not started).** Still uses ACR on its build and deploy path: `src/auth-infra.ts` creates
   `acrsand<suffix>`, runs `az acr build`, and deploys from `<registry>.azurecr.io` with ACR admin credentials. The
   agent saw no approval to migrate. Decide: migrate (needs a live redeploy to verify) or leave.
2. **Two other ACRs.** Two ACRs of two private repositories (not in the public list) still exist in the subscription
   (`az acr list`). Confirm the owner and whether they are used before any change.
3. **ADRs that are "proposed" although built.** The status is the owner's call; the build notes are in each ADR
   (platform PR #25):
   - [ADR 0006](adr/0006-private-work-is-the-person-shared-work-is-the-agent.md): the Sand part is built
     (`--identity` removed in sand 0.20.0, `Sand.AgentHost`, no exec into agent sandboxes).
   - [ADR 0007](adr/0007-agent-plane-owns-agents.md): Agent Plane is built and deployed (0.11.0), with its registry in
     `nquandt/agents`.
   - [ADR 0009](adr/0009-platform-dashboard.md): the dashboard is deployed (`dashboard-v0.1.3`), and the five products
     register.
   - [ADR 0014](adr/0014-package-feeds-are-credentialed-routes.md): sand 0.24.0 to 0.27.0 ship every slice except
     OCI (slices 4 and 6) and publish (slice 7).
   - [ADR 0015](adr/0015-one-identity-model.md): S7 (sand 0.32.0) and R-7 (sand 0.33.0, agentplane 0.10.0) are built;
     ID-1 to ID-8 are not.
4. **TypeScript 7, held everywhere.** No product moves to TypeScript 7 yet; it is a major version. The dashboard
   passes `tsc --noEmit` with 7.0.2 (platform PR #24 keeps 5.9.3). Orchestra stays on 5.9 (orchestra `CHANGELOG.md`).
   Footing holds the Dependabot PR footing #39 (TypeScript 7). Decides: the owner, for all products at once.
5. **Footing: held major updates.** The Dependabot PRs footing #38 (hono 5) and footing #36 (Litestream 0.3.13 to
   0.5.20; the replica's auth changes, footing `docs/deploy.md`, "Not yet") are open and held. Decides: the owner.
6. **Sand: image recipe 41.** Sand's image recipe is 40 (sand `src/version.ts` `IMAGE_VERSION`). Candidates for the
   next recipe (not built): a proxy leaf certificate folder for each call, Bun 1.4.5 in the image (the base image has
   Bun 1.3.14, `images/base/Dockerfile`), and pins of the base tools. Held: omp 19.6.0 (the image and the packages
   have omp 18.22.2) and Litestream 0.5.18 to 0.5.20 (`images/control/Dockerfile` has 0.5.18). A new recipe makes
   every sandbox update its image. Decides: the Sand owner.
7. **Agent Plane: run retention.** A run is kept at least 7 days after its end (`AGENTPLANE_RUN_RETENTION_DAYS`,
   agentplane `docs/runs.md`), and the run view gives `expiresAt`. Decide when and how a sweep deletes the expired
   runs. Decides: the owner.
8. **Agent Plane: artifacts (A4).** `GET /v1/runs/{id}/artifacts/{name}` is always 404 until Sand S6 exists
    ([roadmap.md](../roadmap.md)). Decide the order of S6 and A4. Decides: the owner.

## Open: needs a manual step by the owner

9. **Stale `registry` field in deploy profile secrets.** GitHub hides secret values, so the agents could not edit
    these. Remove the `registry` line from:
    - `SWITCHBOARD_DEPLOY_PROFILE` (nquandt/switchboard)
    - `SAND_POC_PROFILE` (nquandt/sand)
    - `ORCHESTRA_DEPLOY_PROFILE` (nquandt/orchestra)
    - `AGENTPLANE_POC_PROFILE` (nquandt/agentplane): not checked. Check it too.

    The deploys ignore the field. Orchestra's deploy script does not remove a stale registry entry on the container
    app (the app has none today: `az containerapp show` gives no registry).
10. **Kanban sample package.** `ghcr.io/nquandt/kanban` must be made public by hand before a Container App can pull
    it. On 2026-12-13 the package does not exist yet (`gh api user/packages/container/kanban`: 404): the sample deploy
    was not run, so nothing was pushed.
11. **Orchestra: the agent tools in the POC.** Orchestra 5.5.0 turns on its agent tools (Sand's relay to
    `/sand-relay/mcp`) only when the deploy profile has both `sand.relayAudience` and `sand.relayCaller`
    (orchestra@5.5.0 `docs/architecture.md`, `scripts/deploy-orchestra.ts`). On 2026-12-13 the relay was not on in the
    POC; GitHub hides the secret, so an agent cannot check it. Add the two fields to `ORCHESTRA_DEPLOY_PROFILE`, do
    the operator set-up (the app role `Orchestra.SandRelay` for Sand's managed identity), deploy again, and add the
    relay of Orchestra to Sand's profile (orchestra@5.5.0 `docs/guide.md`).
12. **Platform dashboard identity.** Platform PR #24 removes the identity `platform-id` from `dashboard/infra/main.bicep`
    (it had no role; the app calls no Azure API). After the next dashboard release deploys, the app has no identity.
    The deploy is incremental, so the identity resource stays in the dashboard's resource group: delete it by hand.
13. **A ruleset on `main` of this repository.** Each product and `nquandt/agents` has the ruleset `require-ci`
    (no deletion, no force push, a required status check). This repository has none. The only workflow,
    `dashboard.yml`, runs only for changes in `dashboard/`, so a required check from it would block a PR that changes
    only docs. Proposal: a small workflow that runs on every PR (for example the relative-link check of the docs) as the
    required check, then the same ruleset as the products.
14. **Footing: one real Draft in the POC.** A Draft as the engineer needs all of these: Sand 0.33.0 or later (the POC
    has 0.35.0), Agent Plane 0.10.0 or later (the POC has 0.11.0), Footing deployed as a service with the mode `app`
    in Sand, and each engineer's grant of Footing in Sand (footing `README.md`, "Compatibility"). The last two are
    steps for the owner and each engineer. No real Draft has run in the POC.

## Open: test flakes under parallel load

A flake is a bug: find the cause. Do not raise timeouts or add retries.

15. **Footing: propose tests under load on Windows.** The redesign is in footing 0.8.0: no test starts a git process;
    the refusals and paths of `footing judge` and `footing propose` run over a fake git (`apps/cli/test/fake-git.ts`),
    and three commands run real git once when the file loads (footing@0.8.0 `CHANGELOG.md`). Still to do: re-check
    `apps/cli/test/local.test.ts` under six parallel runs on Windows.
16. **Sand: polling in older tests.** sand@0.35.0 `test/` has 223 calls of `until(` in 20 files: the test
    polls for a state up to a time limit. Each one can fail on a busy computer. Replace them with a wait on an event or a
    fake clock, as sand 0.35.0 did for some tests ("Fix (tests)" in `CHANGELOG.md`). Decides: the Sand owner.

The dashboard tests passed 3 parallel and 5 serial runs on 2026-12-13 (38 tests, no failure).

## Open: tests and checks that are missing

17. **Orchestra: nothing new is tested against a real Sand.** In Orchestra 5.5.0, each of these is tested only
    against a fake Sand: the S7 create, the hold on a permanent refusal, the relay tools of a deployed Orchestra,
    `questions: { route: "human" }` and the open requests (`include=requests`), and the session limits. The
    click-through in a browser (`docs/guide.md`) is open. The POC walk (item 20) covers part of it.
18. **Agent Plane: questions against a real Sand.** The questions of the agent and the park of a session (Sand E6,
    E8a) are tested only against `FakeSand`. Playwright is in the web app (`web/`), but CI does not run it
    (agentplane `.github/workflows/ci.yml`).
19. **Switchboard: no end-to-end test outside the POC.** Entra sign-in, OAuth connections and the relay are not tested
    end to end outside the POC. The new features of 0.15.0 (`expires`, `callerHeaders`, the connect link, the kill
    switch) have no recorded test in the POC.
20. **A POC walk of the new versions together.** No test ran the released versions of 2026-12-14 together in the
    POC. Walk these, and write the result here:
    - The questions of the agent in an Agent Plane chat (Sand 0.35.0, Agent Plane 0.11.0; item 18).
    - An Orchestra dispatch with the S7 policy, `questions: { route: "human" }` and the session limits (Orchestra
      5.5.0; item 17).
    - A Footing Draft as the engineer (item 14).
    - `sand host enable` against the POC control plane (item 35).

## Open: gaps in the products that the platform docs name

Each item names the product and the evidence. The product owner decides and does the work in the product repository.

21. **Sand: deploy to a new tenant.** sand #62 fixes some first steps (sand `docs/deploy-new-tenant.md`). Still open:
    - A check that the new revision can pull its image anonymously. The GHCR packages must be public for a new
      tenant: GitHub makes a new package private, and the guide says to make it public by hand
      (`docs/deploy-new-tenant.md:143-144`).
    - The exact `aca sandboxgroup create` command in the guide (the guide names the sandbox group, but has no command
      that makes it).
    - A preflight and a top-level error handler in `scripts/deploy-control.ts`, and a `--dry-run` (ADR 0010).
    - A `--config` profile from the first deploy. The first deploy of the guide uses flags
      (`docs/deploy-new-tenant.md:152`); the profile comes later.
    - A clearer fallback message of `sand login github`.
22. **S7 window (Sand and Orchestra).** Orchestra 5.5.0 (deployed) sends `policy.git` and `policy.repositories`.
    Sand 0.35.0 still has `APP_RUN_POLICY_REQUIRED = false` (sand@0.35.0 `src/control/sessions/api.ts:234`), so the
    window is still open. A Sand release can now end it: that breaks only an Orchestra older than 5.5.0. Sand's
    `docs/service-callers.md` ("The window") still says that Orchestra does not send the policy yet. Decides: the Sand
    owner.
23. **Orchestra: Sand's session limit.** Orchestra 5.5.0 sends `limits: { timeoutSeconds: 43200 }` for a dispatch
    try and a delegated child. A Sand deployment with `SAND_SESSION_MAX_TIMEOUT_SECONDS` below 43200 refuses each of
    them (`400`; sand `src/control/sessions/api.ts`), and Orchestra holds the dispatch. Sand's default is 86400.
24. **Orchestra: deploy.** No private networking. No Bicep: `scripts/deploy-orchestra.ts` calls `az` directly
    (ADR 0010).
25. **Agent Plane: smaller gaps.**
    - Sand's session router does not decode a request ID in the path (`POST /v1/sessions/<id>/requests/<request ID>`;
      sand `src/control/sessions/api.ts` uses the path part as it is). A request ID with "/" fails, so Agent Plane
      cannot answer such a question.
    - The run view has no usage (the web app shows `usage` when it is there; agentplane `src/runs/api.ts` gives none).
      Sand S8 does not reach the run result.
    - The deploy does not set `AGENTPLANE_SAND_WEB_URL`: it has no field in the deploy profile (agentplane@0.11.0
      `scripts/deploy.ts`). So the run view and the run test form of the deployed Agent Plane give the session ID
      and no session link.
26. **Switchboard: smaller gaps.** The presets (GitHub, Azure DevOps, Atlassian) are still "Preview" (switchboard
    `README.md`; `"preview": true` in `presets/`). SG-01 to SG-03 (sign-in) are open
    ([switchboard-gaps.md](switchboard-gaps.md)).
27. **agents `.github/CODEOWNERS`** has no line for `/agents/footing*` (still so at agents `f12b724`).
28. **Persona `switchboardProfile`.** The registry field exists, but Agent Plane does not send it: Sand sessions have
    no field for it (roadmap Stage 1 items 7 and 9).
29. **`sand identities`** is still in Sand's CLI (Preview). [ADR 0007](adr/0007-agent-plane-owns-agents.md) moves the
    agent list to Agent Plane.
30. **ADR 0013 items not built:** Sand S2, S3, S4 (tool profile) and S6 (export of files and the diff). Agent Plane
    artifacts give 404 until S6 exists; S8 usage does not reach the run result ([roadmap.md](../roadmap.md)).
31. **Stage 1 items not built:** session provenance (items 6 and 8) and the profile binding (7 and 9). Caller facts to
    upstreams (10) and grants with an expiry (11) are released in switchboard 0.15.0. The Stage 1 exit
    condition needs 6 and 8 ([contracts.md](contracts.md), "The gap (partial)").
32. **Switchboard standalone, still open** ([switchboard-standalone.md](switchboard-standalone.md)): SD-4 (the deploy
    does not make the API app registration), SD-5 (the agent identity list is kept by hand, in Sand's format), SD-6
    (no custom domain chosen), SD-7 (one replica). The Azure DevOps sidecar still runs next to the `ado` MCP host
    (SG-43 follow-up).
33. **ADR 0014 text:** since sand 0.25.0 a sandbox gets every feed it may use, and `--feed` is deprecated; the ADR
    still says that a profile or `sand new --feed` selects feeds. OCI and publish are not built.
34. **Agent Plane phase 1:** agentplane@0.11.0 `docs/design.md` still lists a test against the real Sand agent host as
    to do. Phase 4: Orchestra does not call Agent Plane ([agent-plane.md](agent-plane.md), section 11).

## Released as a preview, not tested in the POC

35. **Sand: the local agent (computers, phase 3b, `sand host enable`).** Released in Sand 0.35.0 as a preview (sand
    #65 and #66, after two security reviews). Known limits
    (sand `docs/host-agent.md`, sections 8.1 and 10): a sandbox on a computer has open network access (the person
    accepts this at `sand host enable`); its disk has no limit; with `--docker` the number of containers has no
    limit; a control plane that runs on Windows fails later `sand-link` dials; no MCP servers, policy or feeds on a
    computer sandbox. A narrower network needs `sand-link` through the egress proxy and a new image recipe. Open: a
    test of `sand host enable` against the deployed control plane of the POC (item 20).

## Open: follow-ups (low priority)

36. **Left on purpose (product features, not the deploy path):**
    - switchboard: `src/handoff/azure.ts`, `presets/azure-devops-local.json`
    - sand: `src/control/feeds.ts`, `src/docker-broker/*`, `src/docker-host/*`, `src/client/feed-settings.ts`,
      `docs/package-feeds.md`
    - sand docs: `CHANGELOG.md` and `docs/upgrades/*` (historical text)
37. **Archive repositories (`*-archive`).** Private. Still mention ACR. Out of scope.
38. **ociless.** No change needed. Its only workflow already uses GHCR.
39. **Agents repo.** No ACR references.
40. **A linter for the dashboard.** The dashboard has no linter; `tsc` in strict mode is its only static check.
    Footing uses Biome (`footing/biome.json`); the other products have none.

## Proposal: automated dependency updates

On 2026-12-13 `nquandt/switchboard` and `nquandt/footing` have Dependabot. Switchboard watches npm (the root and the
Azure DevOps sidecar), the tunnel crates (cargo), the Docker base images and the GitHub Actions (switchboard #12).
Footing watches Bun weekly, and the Dockerfile's images and the GitHub Actions monthly (footing #34). This repository
has one (platform PR #24). Sand, orchestra, agentplane and `nquandt/agents` have no Dependabot or Renovate (no
`.github/dependabot.yml` on `main`).

Proposal for each of the other product owners: add `.github/dependabot.yml` with the ecosystems of the repository
(`bun` or `npm` for each package folder, `docker` for each Dockerfile folder, `github-actions` for `/`), weekly for
packages and monthly for the rest, as footing does. The required CI check (`require-ci`) tests each update PR; a
person reviews and merges it. Group the updates of one family (as switchboard groups `@modelcontextprotocol/*`) to
keep the number of PRs low.

## Notes for the next agent

- Use `MSYS_NO_PATHCONV=1` for `az` arguments that start with `/`.
- Use `gh api user/packages/container/<name>` (no leading slash) to check or set package visibility.
- The owner approved deleting an ACR only after its app runs from GHCR with an empty registry list. Do not delete any
  ACR without that check and explicit approval.
