# Releases and compatibility

Each product releases alone ([ADR 0008](adr/0008-each-product-deploys-alone.md)). A tag `v<version>` in the
product's repository runs its release workflow, which deploys to the POC. Each deployed product answers
`GET /v1/version` with its version and its API version.

Every workflow runs on a GitHub-hosted runner and signs in to Azure with OIDC (a federated credential of the
repository's `poc` environment). The images are built in GitHub Actions with docker buildx and pushed to the
GitHub Container Registry, `ghcr.io/nquandt/<image>` ([ADR 0016](adr/0016-images-in-ghcr.md)); no image is built in
Azure, and no Azure Container Registry is used. The packages are public, so the container apps pull with no
credential. The `poc` environment accepts only tag refs, so a
manual redeploy names the tag twice: `gh workflow run <workflow> -R <repo> --ref v<version> -f tag=v<version>`.

## Matrix

Versions per the release tags and the product READMEs on 2026-12-14. The deployed versions below were read with a
live `GET /v1/version` of each app on 2026-12-14.

| Consumer | Needs | Lowest version | API version |
|---|---|---|---|
| Agent Plane 0.11.x | Sand (agent host API, the relay of run tools, session limits, the session Git policy) | 0.23.0 | 1 |
| Agent Plane 0.11.x, a run for a person (`identity.mode: on-behalf-of`) | Sand (an agent host that acts for a person, R-7; Agent Plane's `SAND_SERVICES` entry with the modes `["agent-host", "app"]`) | 0.33.0 | 1 |
| Agent Plane 0.11.x, the questions of the agent in a chat or a thread (route `parent`) | Sand (E2, E6 and E8a; `requires.sand.questions`). An older Sand shows no questions; a chat works as before | 0.33.0 (0.33.1 for a parked session) | 1 |
| Footing 0.8.x | Agent Plane (typed runs, `POST /v1/runs`), only when `agent.client.kind` is `http` | 0.8.0 | 1 |
| Footing 0.8.x, a Draft as the engineer (`agent.propose.owner: on-behalf-of`, the default) | Agent Plane (the feature `identity.on-behalf-of`) | 0.10.0 | 1 |
| Orchestra 5.5.x | Sand (session API with the S7 policy, service relay; `GET /healthz` wake pings). `questions: { route: "human" }` and `include=requests` need Sand 0.33.0; an older Sand ignores them | 0.32.0 | 1 |
| Orchestra 5.21.x, the team agent of a project (only when `ORCHESTRA_AGENTPLANE_URL` is set) | Agent Plane (feature `orchestra.projects`, `GET /v1/services/orchestra/projects/{key}/agents`; app role `AgentPlane.Invoke` for Orchestra's identity) | 0.17.0 | 1 |
| Sand 0.35.x | Switchboard (gateway), only when the profile has a gateway | 0.7.0 | 1 |
| Switchboard 0.15.x | nothing | | |

Sources: agentplane@0.11.0 `README.md` "Compatibility" and `src/api.ts` (`REQUIRES`); footing@0.8.0 `README.md`
"Compatibility" and `apps/server/src/version.ts`; orchestra@5.5.0 `README.md` "Compatibility" and
`services/orchestra-control/src/app.ts` (`REQUIRES`); sand@0.35.0 `README.md` "Compatibility" and `src/version.ts`;
switchboard@0.15.0 `README.md` "Compatibility".

## Deployed in the POC (2026-12-17)

| Product | Version | Group | Container app | Store |
|---|---|---|---|---|
| Sand | 0.44.0 | `rg-sand` | `sand-control` | the shared sqliteless instance |
| Switchboard | 0.17.0 | `rg-switchboard` | `switchboard` | the shared sqliteless instance |
| Agent Plane | 0.17.1 | `rg-agentplane` | `agentplane` | the shared sqliteless instance |
| Footing | 0.15.0 | `rg-footing` | `footing` | the shared sqliteless instance |
| Orchestra | 5.21.1 | `rg-orchestra` | `orchestra-control` | the shared sqliteless instance |

Each version is the answer of a live `GET /v1/version` of the app after the release (Footing: deploy) workflow of its
tag succeeded. Sand's image recipe is 47 (`image` in `GET /v1/version`). The shared sqliteless instance of the POC
([ADR 0017](adr/0017-sqliteless-cutover.md)) has one database for each product; all five products use it since 2026-12-15. Earlier: Switchboard
0.14.0 failed at the release and was not deployed; 0.14.1 replaced it.

The platform dashboard itself is `dashboard-v0.1.3` (`rg-platform`, `platform-dashboard`). Each of these versions
registers its deploy with it and answers its live status over iroh
([ADR 0009](adr/0009-platform-dashboard.md), `dashboard/README.md`); Footing from 0.4.0 (footing `docs/deploy.md`,
"The platform dashboard"). The dashboard keeps only `version` and `api` of each `requires` entry
(`dashboard/src/app.ts`), so Agent Plane's `requires.sand.questions` does not show there.

The README of each product has a "Compatibility" section (Footing since 0.8.0). This table is the summary; the README
is the source.

## Agent Plane 0.17.0 and Orchestra 5.20.1, 5.21.0 (2026-12-17): deployed

| Release | Tag | Change |
|---|---|---|
| Agent Plane 0.17.0 | `v0.17.0` | Registry field `orchestra.projects` (project key, lead and worker persona) and the service route `GET /v1/services/orchestra/projects/{key}/agents` for Orchestra's identity (`AGENTPLANE_ORCHESTRA_APP_ID`); feature `orchestra.projects` in `GET /v1/version` |
| Orchestra 5.20.0 | `v5.20.0` | Not deployed: the tag was pushed on the commit before the release files, and the release workflow refused it (the tag is not the version in `package.json`) |
| Orchestra 5.20.1 | `v5.20.1` | The release files of 5.20.0: project keys (`Project.key`, unique in the deployment) and unique shared project names (409 `key_taken`, `name_taken`) |
| Orchestra 5.21.0 | `v5.21.0` | The team agent of a project: `GET/PUT/DELETE /v1/projects/{id}/agent`, the Agent section in project settings, and the agent's persona instructions and MCP servers on new lead, child and dispatch sessions. Config `ORCHESTRA_AGENTPLANE_URL` and `_SCOPE` (profile field `agentPlane`); table `project_agents` |

Setup in the POC: the app role `AgentPlane.Invoke` of the Agent Plane app is assigned to Orchestra's managed identity;
Agent Plane's profile has `orchestraAppId`; Orchestra's profile has `agentPlane`. The registry (`nquandt/agents`)
links `agent-sandbox` to the Orchestra project `platform` (persona `engineer` for lead and worker), and the owner of
that project chose it. Verified on the POC: `GET /v1/projects/{id}/agent` lists `agent-sandbox` with
`connected: true`, and a quick lead thread started with the agent layer (Sand accepted `instructions` and `mcp`).

## Agent Plane 0.17.1 (2026-12-18): deployed

| Release | Tag | Change |
|---|---|---|
| Agent Plane 0.17.1 | `v0.17.1` | Web: when the API refuses a token (401), the page gets a new token and tries again, then signs in again with a redirect. Each MSAL failure causes the redirect, except a network failure. Before, a page left open for a long time could keep a stale sign-in until the person signed out. No API change |

Verified on the POC: `/v1/version` gives 0.17.1 and the deploy run passed. Tests only: the redirect rule and the 401
retry in `web/src/lib/silent-token.test.ts`. Not verified: a real stale sign-in (it needs a page open for many hours).

## Orchestra 5.21.1 (2026-12-18): deployed

| Release | Tag | Change |
|---|---|---|
| Orchestra 5.21.1 | `v5.21.1` | Web: the canvas watchdog counts 10 seconds from the first unanswered ping, and a pause of the page itself (sleep, a hidden tab's slow timers) starts it again. Before, a canvas often showed "This canvas stopped" after the computer slept or the tab was hidden. No API change |

Verified on the POC: `/v1/version` gives 5.21.1 and the deploy run passed. Tests only: the watchdog cases (sleep, slow
hidden timers, a frame that loops) in `canvas-bridge.test.ts`.

## Footing 0.15.0 (2026-12-17): deployed

| Release | Tag | Change |
|---|---|---|
| Footing 0.15.0 | `v0.15.0` | Web, the rest of the agreed Understand and Improve draft: the nav is Understand, Improve, Guide and CLI, with one search box for a repository, a team or a practice. The repository page has the breadcrumb Organization › Team › repository and the team's repositories on the left. Improve lists the practices on the left, most repos first. No API change, no change for the other products |

Verified on the POC: `/v1/version` gives 0.15.0 and the deploy run passed. In the signed-in web app, the nav, the
search (a repository found and opened with Enter), the breadcrumb and the Improve practice list work. The POC has
no teams (`GET /api/v1/teams` is empty), so the team list on the repository page is verified on the local demo data and by tests
(`understand.test.ts`, `site-search.test.ts`) only.

## Footing 0.14.0 (2026-12-17): deployed

| Release | Tag | Change |
|---|---|---|
| Footing 0.14.0 | `v0.14.0` | Web, first steps of the Understand and Improve screens (footing `docs/design/screens/2026-12-17-understand-improve/`): the repository page shows the health per rule pack (main pack and team packs, checks with the filter Open, Pass or All, evidence, why it matters, Draft, Snooze, Won't adopt). Improve acts on many repositories at once (Draft, Snooze 30 days, Won't adopt). The Migration page is gone (`GET /api/v1/migration` stays). The dev server has no hot reload (a blank page from Bun's HMR bundle). No API change, no change for the other products |

Verified on the POC: `/v1/version` gives 0.14.0 and the deploy run passed. In the signed-in web app, the repository page
shows "Health per rule pack" with the checks and their actions, and Improve shows the select-all box and the bulk bar.
No bulk action was started on the POC. Tests only: the bulk plan (`bulk.test.ts`) and the pack views
(`pack-health.test.ts`). On the local demo data the bulk bar and its Draft confirm step opened; no bulk action ran.

## Footing 0.13.1 and Orchestra 5.19.1 (2026-12-17): deployed

| Release | Tag | Change |
|---|---|---|
| Footing 0.13.1 | `v0.13.1` | Draft notes are optional in the web app and the API (the local CLI still needs `--notes`). The agent asks the engineer when it needs input; the answers are kept with the proposal (`answers`, additive) and count like the notes in the checks (a CODEOWNERS owner). `footing-core` 0.3.0-draft.4 (tag `rulepacks/footing-core/v0.3.0-draft.4`): `codeowners-author` asks for the default owner. No change for the other products |
| Orchestra 5.19.1 | `v5.19.1` | Web: the add-repository form gives the repository search its own row; long names show in full on hover. No API change |

Verified on the POC: `/v1/version` gives 0.13.1 and 5.19.1; both deploy runs passed. Tests only: the Draft answers path (server tests) and the form layout (not clicked; the web app needs a sign-in).

## Footing 0.13.0 and Orchestra 5.19.0 (2026-12-17): deployed

| Release | Tag | What changed for the other products |
|---|---|---|
| Footing 0.13.0 | `v0.13.0` | Team rule packs: `teams[].packs`, a team pack evaluated only for the team's repositories as a `policy` assessment (the canonical score does not change), `teamViews` in `GET /api/v1/repos/{id}` (additive), `footing pack preview`. Engine 0.4 (`file-exists` with `expect: absent` and `minBytes`); `footing-core` 0.3.0-draft.3 (tag `rulepacks/footing-core/v0.3.0-draft.3`) has no check change. No change for the other products |
| Orchestra 5.19.0 | `v5.19.0` | Web: a "+" button next to the sidebar "Projects" heading opens "New project". No API change |

Each version is the answer of a live `GET /v1/version`. Footing's team packs are verified by tests only: the POC
config names no team pack. Before the release, the example team pack ran with the local CLI on checkouts of two
platform repositories (level 0 on both: no root `AGENTS.md` or `ARCHITECTURE.md`, which is correct). The Orchestra
button is in the deployed bundle; it was not clicked on the POC (the web app needs a person's sign-in).

## Sand 0.44.0 (2026-12-16): deployed

| Release | Tag | What changed for the other products |
|---|---|---|
| Sand 0.44.0 | `v0.44.0` | The release programs load the model catalog again (`models.yml` gets the context window limits); the Windows program runs; a Git push larger than 1 MiB goes through the Git proxy, and failed Git requests are recorded with a request ID (`x-sand-request-id`). No API change |

The `sand` programs of 0.43.0 for macOS and Linux wrote `~/.omp/agent/models.yml` with no `modelOverrides`: the
release build embedded the OMP native addon in the form of `pi-natives` 18.x, and the 19.x loader extracted nothing,
so the model catalog did not load. The 0.43.0 program for Windows did not run at all. A source checkout and the
control plane were not affected. Engineers on macOS and Linux run `sand update`; on Windows, they install again.

Release gates, both passed (2026-12-16):

- The workflow `cli models gate` on the release assets of `v0.44.0`: each of the five programs, on its own platform
  (macOS arm64 and x64, Linux x64 and arm64, Windows x64), matches the SHA-256 of the manifest and writes
  `# Written by sand 0.44.0 (cli)` with `github-copilot/gpt-6-luna` at `contextWindow` 272000.
- On the POC: the distributed `sand-windows-x64.exe` of 0.44.0 made a fresh Azure sandbox. Its `models.yml` starts
  with `# Written by sand 0.44.0 (cli)` (85 `contextWindow` entries), and the real OMP `get_state` after
  `set_model github-copilot gpt-6-luna` gives `contextWindow` 272000. The test sandbox was deleted.

## Sand 0.42.0 to 0.43.0, Agent Plane 0.15.0 to 0.16.1, Footing 0.11.0 to 0.12.2 (2026-12-16): deployed

| Release | Tag | What changed for the other products |
|---|---|---|
| Sand 0.42.0 | `v0.42.0` | Docker: the bridge starts without a download in the exec, one start for each session, the current base image, `libatomic1`. No API change |
| Sand 0.43.0 | `v0.43.0` | The bridge is a JavaScript bundle for the Bun of the image (image recipe 47); the context window cap applies to each catalog model; web: sessions grouped by repository without case. No API change |
| Agent Plane 0.15.0 | `v0.15.0` | Runs can ask their person (feature `questions.owner`): `questions: { route: "owner" }` in the run request, `questions.waiting` in the run, `GET`/`POST /v1/runs/{id}/questions[/{question}]`, the codes `invalid_answer`, `not_open` and `unanswered`. The deadline stops while the run waits, up to 7 days. Additive |
| Agent Plane 0.16.0 | `v0.16.0` | Web: the run view shows the agent's questions and takes the answer. No API change |
| Agent Plane 0.16.1 | `v0.16.1` | The deploy profile field `sandWebUrl` may have a path (Sand serves its web app at `/app`). No API change |
| Footing 0.11.0 | `v0.11.0` | A Draft from any finding, `noChange`, the check evidence in the author input, and the Draft verify before approval. Needs the author persona files of the agents registry as of this date |
| Footing 0.12.0 | `v0.12.0` | The Draft agent can ask the engineer when Agent Plane advertises `questions.owner` (a capability check, no new lowest version); `POST /api/v1/proposals/{id}:answer` |
| Footing 0.12.1 | `v0.12.1` | The Draft page links to the Sand session of its run, from Agent Plane's `session.url` (additive) |
| Footing 0.12.2 | `v0.12.2` | A Draft question with sub-questions or form fields shows each part; `:answer` takes `answers`, one for each part (additive) |

The agents registry got the Footing author files of Footing 0.11.0 and 0.12.0 (input `checks[].evidence`, output
`noChange`, the "Questions" section of the instructions); its publish workflow put them on the POC. Before this, the
registry had the author files of Footing 0.10.x.

The Sand 0.43.0 deploy failed once at `aca sandboxgroup disk create` (a network error of the Azure CLI after about 2
minutes); a rerun of the failed job passed. Each version above is the answer of a live `GET /v1/version`. Verified on the POC
(2026-12-16): a real on-behalf-of Draft on the test repository asked the engineer through Sand's ask tool, the Draft
page showed the question card, the answer went to the same Agent Plane run, and the Draft became ready with the answer
in `AGENTS.md`; the test Draft was discarded with no pull request. The agent asked with one sub-question, which Footing
0.12.1 showed with no options; Footing 0.12.2 fixes this. The POC deploy profile of Agent Plane now has `sandWebUrl`
(`https://<Sand host>/app`), so a run view links its Sand session. The profile was rebuilt from the live app settings
(the old secret could not be read), and a backup is kept in Key Vault.

## Orchestra 5.18.0 to 5.18.2 (2026-12-16): deployed

| Release | Tag | What changed for the other products |
|---|---|---|
| Orchestra 5.18.0 | `v5.18.0` | The v4.4 gaps. API (additive): project labels, a sponsor and an agent assignee on work items, person comments on work items (`POST .../work/{item}/comments`), thread kind and thinking on a new lead thread, and project lead defaults. Sand thinking is set only when Sand reports `config.thinking`. New SQLite tables, appended to the schema list |
| Orchestra 5.18.1 | `v5.18.1` | Web: project settings use the list width (the controls were squeezed to about 250 px); the Start greeting takes no name from a one-word email handle. No API change |
| Orchestra 5.18.2 | `v5.18.2` | Web: Reload on the new-version bar keeps the open route. No API change |

The four gap slices ran on Sand Docker sandboxes (`omp`, a Copilot model); the coordinator reviewed, rebased (schema
statements of three slices kept in merge order) and merged them. Checked in Chrome on the POC at 1440 px: the Work
list with the Assignee and Label filters and "1 dependency", a full work item page with the project chrome and a person
comment in Activity (posted through the new route), the Start greeting, Quick/Work selector and inset panel, and the
project settings with the Save/Discard bar after 5.18.1. Not checked on the POC: the route fix of 5.18.2 (the Reload
code that runs is the code of the old version, so it shows at the next update; tests cover it), light mode, 2560 px,
and the thinking selector (the POC models report no thinking levels).

## Orchestra 5.17.0 and Sand 0.41.1 (2026-12-16): deployed

| Release | Tag | What changed for the other products |
|---|---|---|
| Sand 0.41.1 | `v0.41.1` | The network check exec error no longer stops the prepare; the relays of Orchestra and Agent Plane are in the profile secret now. No API change |
| Orchestra 5.17.0 | `v5.17.0` | Web: the locked screen design v4.4 (orchestra `docs/design/screens/2026-12-16-v4.4/`) on all pages. No API change |

The v4.4 adoption ran as seven slices on Sand Docker sandboxes with the `omp` harness and a Copilot model; each slice
opened its pull request, and the coordinator reviewed, rebased and merged them. Checked in Chrome on the POC at 1440
px after the deploy: Inbox, the Work board and Overview with real data. The gaps that need API work (labels, person
assignee, comments, thread kind on start, project defaults) and two Sand defects are on the platform board.

## Sand 0.41.0, Orchestra 5.13.0 and Agent Plane 0.14.0 (2026-12-16): deployed

| Release | Tag | What changed for the other products |
|---|---|---|
| Sand 0.41.0 | `v0.41.0` | The deploy takes the sandbox base image from GHCR (`ghcr.io/nquandt/sand-base`, public) and does not build it; a sandbox waits for its network before the start. Web: TanStack Query. No API change |
| Orchestra 5.13.0 | `v5.13.0` | Web: TanStack Query with a cache per person in IndexedDB; the rail marks have one size. No API change |
| Agent Plane 0.14.0 | `v0.14.0` | Web: TanStack Query. No API change |

The deploy job of Sand 0.41.0 took 9.5 minutes, the image job 6 minutes.

The Orchestra agent tools are on in the POC since 2026-12-16 (owner approval). The app role `Orchestra.SandRelay` is
on the Orchestra API registration and assigned to Sand's managed identity. The Orchestra profile (the `poc`
environment secret) has `sand.relayAudience` and `sand.relayCaller`; `/sand-relay/mcp` answers 401 without a token.
The Orchestra entry of Sand's `SAND_SERVICES` has the relay, set on the live app only: add it to the Sand profile
secret `SAND_POC_PROFILE` (open item), else the next Sand deploy removes it.

## The batch of 2026-12-15 (evening): prepared, not tagged

Each release commit is on `main` with green CI. A tag starts the release workflow and the POC deploy.

| Release | Tag | What changed for the other products |
|---|---|---|
| Sand 0.39.0 | `v0.39.0` | The bridge stop ends in-flight work; OMP exit diagnostics; the control image uses Bun 1.4.5 |
| Sand 0.40.0 | `v0.40.0` | `POST /v1/sessions` takes `switchboardProfile`, and the relay sends it as `x-sand-profile`. Image recipe 45 (Ubuntu 26.04, Bun 1.4.5): the deploy builds a new base disk. Additive column. Upgrade note `docs/upgrades/0.40.0.md` |
| Switchboard 0.17.0 | `v0.17.0` | The sand adapter refuses a call whose `x-sand-profile` is not the profile of the path (403 `profile_mismatch`). Upgrade note `docs/upgrades/0.17.0.md` |
| Agent Plane 0.13.3 | `v0.13.3` | Bun 1.4.5 image, TypeScript 7. No API change |
| Orchestra 5.11.0 | `v5.11.0` | Private and shared chats, the chat view, and `POST .../work/{itemId}/record`. Additive column and table. `requires` unchanged |
| Footing 0.10.3 | `v0.10.3` | Two local CLI runs at the same time no longer fail with `database is locked` |

Order: Switchboard 0.17.0 before Sand 0.40.0, so that Switchboard checks the header when Sand starts to send it. The
others have no order. After the deploy, engineers run `sand update` (the CLI accepts any version, `cli: any`).

## The fixes of the Chrome walk (2026-12-15): deployed

The owner approved each tag. Each release workflow passed, and each live `GET /v1/version` gives the new version.

| Release | Tag | What changed for the other products |
|---|---|---|
| Orchestra 5.9.0 | `v5.9.0` | The web app has two areas only, chats and projects; the chat list stays open on each page. A new compatibility row 5.9.x; `requires` unchanged |
| Footing 0.10.2 | `v0.10.2` | The GitHub App installation token asks for Pull requests: read (before, every pull request read got 403). A refused read waits `prPollMinutes`. The App needs Pull requests: Read-only (footing `docs/deploy.md`) |
| Agent Plane 0.13.2 | `v0.13.2` | Web: when the silent token request times out in the hidden MSAL iframe, the app signs in again with a redirect (before, the chat list showed `timed_out`) |
| Switchboard 0.16.2 | `v0.16.2` | The status database check says `sqliteless` for the sqliteless store (before, `local file`). Upgrade note `docs/upgrades/0.16.2.md` |

Checked in Chrome after the deploy: the Agent Plane chat list loads; the Orchestra chat list stays open on the
Projects page; the dashboard shows the four versions and Switchboard `database — sqliteless`. The Footing log has no
403 after the start (before the fix, the first 403 came 26 seconds after the start).

## The store releases and the sqliteless cutover (2026-12-15): deployed

The owner approved each tag. Each release workflow passed, and each live `GET /v1/version` gives the new version.

| Release | Tag | What changed for the other products |
|---|---|---|
| Footing 0.10.0 | `v0.10.0` | A second store: sqliteless over Hrana (`FOOTING_DB_URL`, `FOOTING_DB_TOKEN`). The file store stays the default. `requires` unchanged |
| Switchboard 0.16.0 | `v0.16.0` | A second store: sqliteless over Hrana (`SWITCHBOARD_DB_URL`, `SWITCHBOARD_DB_TOKEN`). A database that is not there for a moment answers 503 with `Retry-After`. Upgrade notes: `docs/upgrades/0.16.0.md` |
| Agent Plane 0.13.0 | `v0.13.0` | A second store: sqliteless over Hrana (`AGENTPLANE_DB_URL`, `AGENTPLANE_DB_TOKEN`). The store is asynchronous. `requires` unchanged |
| Sand 0.38.0 | `v0.38.0` | A second store for the control plane: sqliteless over Hrana (`SAND_DB_URL`, `SAND_DB_TOKEN`); one database holds the control store and the session store. Image recipe 41, `requires` unchanged |
| Footing 0.10.1, Agent Plane 0.13.1, Switchboard 0.16.1, Sand 0.38.1 | `v0.10.1`, `v0.13.1`, `v0.16.1`, `v0.38.1` | Deploy only: the deploy takes `store.url` also from the environment secret `<PRODUCT>_STORE_URL` when the profile has no `store`, and does not print it. So the host of the database is in no profile and in no log. No contract change |

The cutover of each product to the shared sqliteless instance, one at a time (Footing, Agent Plane, Switchboard,
Sand), with the procedure of Orchestra 5.8.0 (below):

1. The active revision was deactivated, so that the last sync to Blob Storage ran.
2. `litestream restore` gave the current file. `integrity_check` was ok, and the `_litestream_*` tables were removed.
3. `warden import --db <db>` wrote the file to the product's database. The row counts of all tables through Hrana are
   equal to the file.
4. The environment secrets `<PRODUCT>_DB_TOKEN` and `<PRODUCT>_STORE_URL` were set, then the patch tag deployed. The
   new revision has `<PRODUCT>_DB_URL` and `<PRODUCT>_DB_TOKEN`, and no Litestream or replica variables.
5. Checks after the deploy, then a restart of the revision, then the checks again.

| Product | Imported | Checked after the deploy and after a restart |
|---|---|---|
| Footing | 22 tables, 7107 rows | Health and version. The sweeps of the new revision wrote 172 rows through sqliteless; all were still there after the restart |
| Agent Plane | 12 tables, 328 rows | Health and version; the log names the remote store. The rows were the same after the restart. No write was made: the API needs a sign-in that the Azure CLI cannot get (no consent) |
| Switchboard | 7 tables, 227 rows | The admin API read config version 15 (from before the cutover). A write of the same config made version 16, which the API read again after the restart |
| Sand | 51 tables, 212212 rows | The CLI 0.38.1 lists the cloud sandboxes and the sessions. A label write on a stopped sandbox reached the database (two audit rows), the label was still there after the restart, and was then removed |

A finding of the procedure: the sqliteless server holds the lease of every database while it runs, so `warden import`
stops with "the database's lease is held". The Footing import worked only because the server was at 0 replicas then.
For the other imports the server revision was deactivated for about 40 seconds to 1.5 minutes and then activated
again. Orchestra and the products that were already cut over got no answers from their database in that time; each
was healthy after it. This is sqliteless issue 21.

To go back, for one product: delete the secret `<PRODUCT>_STORE_URL` of the `poc` environment and run the deploy of
the earlier tag again. The file store then restores the Blob copy from before step 1 (the writes made on sqliteless
are not in it). The old Litestream replicas are kept.

## Sand 0.37.1 and Orchestra 5.8.0 (2026-12-15): deployed

The owner approved each tag. Each release workflow passed, and each live `GET /v1/version` gives the new version.

| Release | Tag | What changed for the other products |
|---|---|---|
| Sand 0.37.1 | `v0.37.1` | Fix: a change of the egress rules (for example the first Docker use of a session, which starts the Docker relay) no longer stops the agent with "omp stopped with the exit code 0". The new egress ticket is valid from the time the rules take effect. A turn that the bridge stops fails with the real reason. Image recipe 41, `requires` unchanged |
| Orchestra 5.8.0 | `v5.8.0` | A second store: sqliteless over Hrana (`ORCHESTRA_DB_URL`, `ORCHESTRA_DB_TOKEN`). The deploy takes `store.url` in the profile and the secret `ORCHESTRA_DB_TOKEN`. `requires.sand` stays `>=0.32.0` |

Checked live for Sand 0.37.1: a session that used Docker for the first time kept its turn when the relay started and the
rules changed (no 401 of the egress).

The Orchestra cutover to the shared sqliteless instance (the first product, ADR 0017):

1. The active revision was deactivated, so that the last sync to Blob Storage ran.
2. `litestream restore` gave the current file: `integrity_check` ok, 34 tables, 68 work items. The `_litestream_*`
   tables were removed from the copy.
3. `warden import --db orchestra` wrote it to the `orchestra` database. The row counts of all 34 tables through Hrana
   are equal to the file.
4. The secret `ORCHESTRA_DB_TOKEN` and `store.url` in `ORCHESTRA_DEPLOY_PROFILE` were set, then the tag `v5.8.0`
   deployed. The new revision has no disk and no Litestream variables.
5. The API gives the 68 work items. A write (a work item update) was acknowledged, the revision was restarted, and the
   write was still there.

Down time: about 10 minutes. To go back: deploy the profile without `store` and the image `v5.7.0`; the file store
then restores the Blob copy from before step 1 (the writes made on sqliteless are not in it).

## The batch of 2026-12-14 (evening): deployed

The owner approved the four tags. Each release workflow passed, and each live `GET /v1/version` gives the new
version. The Orchestra login to Azure failed one time with an empty answer from the service; the second run of the
job passed. The owner step of Agent Plane (`--base-only`) ran before its tag. These are the cutoff versions of
[ADR 0017](adr/0017-sqliteless-cutover.md).

| Release | Tag | What changed for the other products |
|---|---|---|
| Sand 0.37.0 | `v0.37.0` | New, opt-in: `enforce: true` on an MCP entry of a session; the relay refuses a tool call outside the `tools` patterns, also through `call_tool`. `GET /v1/version` gives `features: ["mcp-tool-enforcement"]`. A request ID in the path is decoded (a bad encoding is `400`). Engineers run `sand update`. Image recipe 40, `requires` unchanged |
| Orchestra 5.7.0 | `v5.7.0` | Worker sessions open draft pull requests only. New: `POST .../dispatch/submit` sends a held dispatch to review. `requires.sand` stays `>=0.32.0` |
| Agent Plane 0.12.0 | `v0.12.0` | The store moves from the Azure Files share to the handoff library (Blob lease, last sync); the first writer imports the old file once. A run persona with `tools.mcp` needs Sand 0.37.0 (else `unsupported_feature`) |
| Footing 0.9.0 | `v0.9.0` | The store moves from the Litestream 0.3.13 sidecar to the handoff library; the first start imports the old 0.3 replica once. `requires` unchanged |

Order: Sand 0.37.0 first (Agent Plane needs it). Before the Agent Plane tag, the owner ran
`bun scripts/deploy.ts --config <profile> --base-only` of Agent Plane once (the private Blob container). Orchestra and
Footing needed no step and no order. Engineers run `sand update`.

## The releases after the batch (2026-12-14)

Deployed to the POC later on 2026-12-14, each with a successful release workflow and a live `GET /v1/version`:
Sand 0.36.0 (`bd0083c`), Agent Plane 0.11.1 (`835fa0a`) and Orchestra 5.6.0 (`ee2b72e8`). Switchboard stays 0.15.0 and
Footing stays 0.8.0.

| Release | What changed for the other products |
|---|---|
| Sand 0.36.0 | New: `pullRequests` of a session and the event `pull_request.opened` (`GET /v1/events?include=pull_requests`). Security fix of the session policy for Azure DevOps `repo_pull_request_write`. Store handoff: write gate, last sync as `litestream sync -wait`, the handover record. Engineers run `sand update`. Image recipe 40, `requires` unchanged |
| Agent Plane 0.11.1 | Docs only (SQLite is the only store). No contract change |
| Orchestra 5.6.0 | The PostgreSQL store is removed: SQLite with Litestream is the only store. Shows the pull requests of a session (needs Sand 0.36.0; else a branch search link). The same store handoff changes as Sand. `requires.sand` stays `>=0.32.0` |

Deployed after that, on the same day, each with a successful release workflow and a live `GET /v1/version`:
Sand 0.36.1 (`2a28f9b2`), Orchestra 5.6.1 (`590bbb14`) and Footing 0.8.1 (`7acc0f3`; docs, and a fix of the dependency
rules check). Sand 0.36.1 and Orchestra 5.6.1 fix the two defects that the POC showed with 0.36.0 and 5.6.0
([open-items.md](open-items.md), "Found in the POC on 2026-12-14"). Engineers run `sand update`. The POC now has
Sand 0.36.1, Switchboard 0.15.0, Agent Plane 0.11.1, Orchestra 5.6.1 and Footing 0.8.1.

Decision of 2026-12-14: no product uses PostgreSQL. Each store is SQLite.

## The release batch of 2026-12-14

The five products released in this order, and each release workflow succeeded: Sand 0.35.0, Switchboard 0.15.0,
Agent Plane 0.11.0, Orchestra 5.5.0, Footing 0.8.0. Before the batch the POC had Sand 0.34.0, Switchboard 0.14.1,
Agent Plane 0.10.1, Orchestra 5.4.0 and Footing 0.7.1. The dashboard did not change. Each product's `CHANGELOG.md` is
the full list. On 2026-12-14 the `main` of each of the five products is its release tag, and no `CHANGELOG.md` has an
entry under `## Unreleased`: nothing is unreleased on `main`.

| Release | What changed for the other products |
|---|---|
| Sand 0.35.0 | No contract change for the other products. New, as a preview: the local agent (computers, `sand host enable`; `docs/host-agent.md`). It is not tested against the deployed control plane (an Orchestra work item; [open-items.md](open-items.md)). Also test fixes, docs, dependency updates, deploy script fixes, and `sand cp` through the file API of the backend. The image recipe stays 40 (`src/version.ts` `IMAGE_VERSION`) |
| Switchboard 0.15.0 | All opt-in or additive: rule `expires` (reason `grant_expired`, check `rule_expired`), caller facts to upstreams (`callerHeaders`), a connect link in `credential_missing`, the kill switch of an upstream, the audit records `admin.credential.connect` and `admin.credential.delete_all`. A credential `header` that starts with `x-switchboard-` is now refused. Upgrade notes: `docs/upgrades/0.15.0.md`. Needs nothing from the other products |
| Agent Plane 0.11.0 | Still needs Sand 0.23.0 for runs. `GET /v1/version` adds `requires.sand.questions` `>=0.33.0`: the questions of the agent in chats and threads (route `parent`). A run sets `questions: { route: "off" }`. `GET /v1/openapi.json` with a token has the schemas of each run persona that the caller may invoke (A5). `agentplane check` refuses one identity for two agents. A run test form in the web app |
| Orchestra 5.5.0 | Needs Sand 0.32.0 or later (was 0.18.0): `requires.sand.version` `>=0.32.0`. Sends the S7 policy, `questions: { route: "human" }`, and `limits: { timeoutSeconds: 43200 }` for a dispatch try and a delegated child; reads the event feed with `include=requests`. The agent tools need the deploy profile fields `sand.relayAudience` and `sand.relayCaller` |
| Footing 0.8.0 | `requires.agentplane` is `>=0.10.0` when a Draft runs as the engineer (the default), else `>=0.8.0`. The README has a "Compatibility" section |

`nquandt/agents` has no releases. Its `main` (`f12b724`) has `tools/VERSION` v0.10.1; the bundle does not change.

These warnings stay true after the batch:

- Sand 0.35.0 still has `APP_RUN_POLICY_REQUIRED = false` (sand@0.35.0 `src/control/sessions/api.ts:234`). Orchestra
  5.5.0 sends the S7 policy, so a Sand release that sets it to `true` no longer breaks the deployed Orchestra. It
  breaks an Orchestra older than 5.5.0 ([contracts.md](contracts.md), "Orchestra → Sand").
- A Sand deployment with `SAND_SESSION_MAX_TIMEOUT_SECONDS` below 43200 refuses each dispatch try and delegated child
  of Orchestra 5.5.0 (`400`; Orchestra holds the dispatch as `sand_<code>`). Sand's default is 86400
  (sand@0.35.0 `src/control/serve.ts`).
- Engineers run `sand update` after a Sand deploy: the CLI and the control plane must have the same minor version.

## A breaking change

Until the owner says otherwise, a product can break an API that another product calls:

1. The release notes of the product name the break and each consumer that it affects.
2. Each affected consumer has an open pull request that adapts to the change, and a planned release.
3. The product increments its API version (`GET /v1/version`) and releases.
4. The consumers release. Until they do, the consumer can fail in the POC. Downtime of the POC is acceptable.

## Order of a deploy that changes trust

A change of who may call a product (an Entra app role, a profile entry) goes first to the product that is called,
then to the caller. Example: Agent Plane's identity changed, so Sand's profile changed and Sand deployed first.
