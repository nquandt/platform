# Open items

The open items of the platform that cross a product boundary or concern this repository. Each product keeps its own
backlog; this list names an item of a product only when a platform doc or decision depends on it. The work items of
the delivery stages are in Azure Boards ([roadmap.md](../roadmap.md)).

Status date: 2026-12-13. Versions: Sand 0.34.0, Switchboard 0.14.1, Orchestra 5.4.0, Agent Plane 0.10.1, Footing
0.7.1, `dashboard-v0.1.3` ([releases.md](releases.md)).

How to use this list:

- Remove an item only when it is done and verified, and write what verified it in "Done".
- An item that needs the owner says so in its section. An agent does not do it.
- Do not write subscription or tenant IDs, names of the owner's Azure resources or work item links here: the
  repository is public.

## Done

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

## Open: needs an owner decision

1. **omp-azure-sandboxes (not started).** Still uses ACR on its build and deploy path: `src/auth-infra.ts` creates
   `acrsand<suffix>`, runs `az acr build`, and deploys from `<registry>.azurecr.io` with ACR admin credentials. The
   agent saw no approval to migrate. Decide: migrate (needs a live redeploy to verify) or leave.
2. **Two other ACRs.** Two ACRs of two private repositories (not in the public list) still exist in the subscription
   (`az acr list`). Confirm the owner and whether they are used before any change.
3. **Footing: "grades the last commit" test.** Times out at 5 s in 2 of 6 parallel runs (not reproduced locally, six
   runs passed). The test already uses a scripted harness, so a judge stub would not help. Options: profile the git
   and worktree steps, or leave it and watch CI.
4. **ADRs that are "proposed" although built.** The status is the owner's call; the build notes are in each ADR
   (platform PR #25):
   - [ADR 0006](adr/0006-private-work-is-the-person-shared-work-is-the-agent.md): the Sand part is built
     (`--identity` removed in sand 0.20.0, `Sand.AgentHost`, no exec into agent sandboxes).
   - [ADR 0007](adr/0007-agent-plane-owns-agents.md): Agent Plane is built and deployed (0.10.1), with its registry in
     `nquandt/agents`.
   - [ADR 0009](adr/0009-platform-dashboard.md): the dashboard is deployed (`dashboard-v0.1.3`), and the five products
     register.
   - [ADR 0014](adr/0014-package-feeds-are-credentialed-routes.md): sand 0.24.0 to 0.27.0 ship every slice except
     OCI (slices 4 and 6) and publish (slice 7).
   - [ADR 0015](adr/0015-one-identity-model.md): S7 (sand 0.32.0) and R-7 (sand 0.33.0, agentplane 0.10.0) are built;
     ID-1 to ID-8 are not.
5. **TypeScript 7 for the dashboard.** TypeScript 7.0.2 (the native compiler) passes `tsc --noEmit` on the
   dashboard, but it is a major version. Decide when to move (platform PR #24 keeps 5.9.3).

## Open: needs a manual step by the owner

6. **Stale `registry` field in deploy profile secrets.** GitHub hides secret values, so the agents could not edit
   these. Remove the `registry` line from:
   - `SWITCHBOARD_DEPLOY_PROFILE` (nquandt/switchboard)
   - `SAND_POC_PROFILE` (nquandt/sand)
   - `ORCHESTRA_DEPLOY_PROFILE` (nquandt/orchestra)
   - `AGENTPLANE_POC_PROFILE` (nquandt/agentplane): not checked. Check it too.

   The deploys ignore the field. Orchestra's deploy script does not remove a stale registry entry on the container
   app (the app has none today: `az containerapp show` gives no registry).
7. **Kanban sample package.** `ghcr.io/nquandt/kanban` must be made public by hand before a Container App can pull
   it. On 2026-12-13 the package does not exist yet (`gh api user/packages/container/kanban`: 404): the sample deploy
   was not run, so nothing was pushed.
8. **Platform dashboard identity.** Platform PR #24 removes the identity `platform-id` from `dashboard/infra/main.bicep`
   (it had no role; the app calls no Azure API). After the next dashboard release deploys, the app has no identity.
   The deploy is incremental, so the identity resource stays in the dashboard's resource group: delete it by hand.
9. **A ruleset on `main` of this repository.** Each product and `nquandt/agents` has the ruleset `require-ci`
   (no deletion, no force push, a required status check). This repository has none. The only workflow,
   `dashboard.yml`, runs only for changes in `dashboard/`, so a required check from it would block a PR that changes
   only docs. Proposal: a small workflow that runs on every PR (for example the relative-link check of the docs) as the
   required check, then the same ruleset as the products.

## Open: test flakes under parallel load (not investigated)

A flake is a bug: find the cause. Do not raise timeouts or add retries.

10. **Sand.** Three tests time out at 5 s under three parallel runs: git `fastForward`, "workspace copy and pull on
    docker", and a CONNECT test. Find the cause for each.
11. **Footing.** Re-check `apps/cli/test/local.test.ts` after PR #29 under six parallel runs. Only item 3 is known to
    fail.

The dashboard tests passed 3 parallel and 5 serial runs on 2026-12-13 (38 tests, no failure).

## Open: drift between the products and the platform docs (found 2026-12-13)

Each item names the product and the evidence. The product owner fixes it in the product repository.

12. **Compatibility sections.** The platform rule is a README "Compatibility" section in each product
    ([releases.md](releases.md)).
    - agentplane@0.10.1 `README.md`: the first row is "Unreleased"; it is 0.10.x.
    - orchestra@5.4.0 `README.md`: the table ends at 5.3.x; 5.4.x is missing.
    - footing@0.7.1 `README.md`: no "Compatibility" section (the facts are in `docs/specs/api.md`, `GET /v1/version`).
13. **switchboard@0.14.1 `CHANGELOG.md`:** 0.14.0 is above 0.14.1. The other products put the newest release first.
14. **agents@d15c3d3:**
    - `tools/VERSION` says `agentplane v0.8.0`, but the bundle was rebuilt from 0.10.0 (commit d15c3d3).
    - `.github/CODEOWNERS` has no line for `/agents/footing*`.
15. **agentplane@0.10.1 `src/onboard.ts`:** `agentplane agent new` prints `gh workflow run release.yml ... -f tag=...`
    for Switchboard without `--ref v<tag>`. The `poc` environment accepts only tag refs, so the printed command fails.
16. **agentplane@0.10.1 `agentplane check`** does not enforce one Sand identity for one agent
    ([agent-plane.md](agent-plane.md), section 3).
17. **Persona `switchboardProfile`.** The registry field exists, but Agent Plane does not send it: Sand sessions have
    no field for it (roadmap Stage 1 items 7 and 9).
18. **`sand identities`** is still in Sand's CLI (Preview). [ADR 0007](adr/0007-agent-plane-owns-agents.md) moves the
    agent list to Agent Plane.
19. **S7 window (Sand and Orchestra).** orchestra@5.4.0 does not send `policy.repositories`. Sand keeps
    `APP_RUN_POLICY_REQUIRED = false` (sand@0.34.0 `src/control/sessions/api.ts`). The Sand release that sets it to
    `true` breaks Orchestra's dispatch unless Orchestra sends the list first.
20. **ADR 0013 items not built:** Sand S2, S3, S4 (tool profile) and S6 (export of files and the diff). Agent Plane
    artifacts give 404 until S6 exists; S8 usage does not reach the run result ([roadmap.md](../roadmap.md)).
21. **Stage 1 items not built:** session provenance (items 6 and 8), the profile binding (7 and 9), caller facts to
    upstreams (10), grants with an expiry (11). The Stage 1 exit condition needs 6 and 8
    ([contracts.md](contracts.md), "The gap (partial)").
22. **Switchboard standalone, still open** ([switchboard-standalone.md](switchboard-standalone.md)): SD-4 (the deploy
    does not make the API app registration), SD-5 (the agent identity list is kept by hand, in Sand's format), SD-6
    (no custom domain chosen), SD-7 (one replica). The Azure DevOps sidecar still runs next to the `ado` MCP host
    (SG-43 follow-up).
23. **ADR 0010 (one deploy shape):** orchestra@5.4.0 has no Bicep (`scripts/deploy-orchestra.ts` calls `az`
    directly); sand@0.34.0 `scripts/deploy-control.ts` has no `--dry-run`.
24. **ADR 0014 text:** since sand 0.25.0 a sandbox gets every feed it may use, and `--feed` is deprecated; the ADR
    still says that a profile or `sand new --feed` selects feeds. OCI and publish are not built.
25. **Agent Plane phase 1:** agentplane `docs/design.md` still lists a test against the real Sand agent host as to do.
    Phase 4: Orchestra does not call Agent Plane ([agent-plane.md](agent-plane.md), section 11).

## Open: follow-ups (low priority)

26. **Left on purpose (product features, not the deploy path):**
    - switchboard: `src/handoff/azure.ts`, `presets/azure-devops-local.json`
    - sand: `src/control/feeds.ts`, `src/docker-broker/*`, `src/docker-host/*`, `src/client/feed-settings.ts`,
      `docs/package-feeds.md`
    - sand docs: `CHANGELOG.md` and `docs/upgrades/*` (historical text)
27. **Archive repositories (`*-archive`).** Private. Still mention ACR. Out of scope.
28. **ociless.** No change needed. Its only workflow already uses GHCR.
29. **Agents repo.** No ACR references.
30. **A linter for the dashboard.** The dashboard has no linter; `tsc` in strict mode is its only static check.
    Footing uses Biome (`footing/biome.json`); the other products have none.

## Proposal: automated dependency updates

Today only `nquandt/switchboard` has Dependabot (`.github/dependabot.yml`: npm weekly, GitHub Actions monthly). This
repository gets one in platform PR #24 (bun weekly; Docker and GitHub Actions monthly). The other products
(sand, orchestra, agentplane, footing) and `nquandt/agents` have no Dependabot or Renovate.

Proposal for each product owner: add `.github/dependabot.yml` with the ecosystems of the repository (`bun` or `npm`
for each package folder, `docker` for each Dockerfile folder, `github-actions` for `/`), weekly for packages and
monthly for the rest. The required CI check (`require-ci`) tests each update PR; a person reviews and merges it.
Group the updates of one family (as switchboard groups `@modelcontextprotocol/*`) to keep the number of PRs low.

## Notes for the next agent

- Use `MSYS_NO_PATHCONV=1` for `az` arguments that start with `/`.
- Use `gh api user/packages/container/<name>` (no leading slash) to check or set package visibility.
- The owner approved deleting an ACR only after its app runs from GHCR with an empty registry list. Do not delete any
  ACR without that check and explicit approval.
