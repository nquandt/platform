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

Versions per the release tags and the product READMEs on 2026-12-14. No live `GET /v1/version` was read for this
table. The work on `main` that is not released is below, in "Unreleased on main".

| Consumer | Needs | Lowest version | API version |
|---|---|---|---|
| Agent Plane 0.10.x | Sand (agent host API, the relay of run tools, session limits, the session Git policy) | 0.23.0 | 1 |
| Agent Plane 0.10.x, a run for a person (`identity.mode: on-behalf-of`) | Sand (an agent host that acts for a person, R-7; Agent Plane's `SAND_SERVICES` entry with the modes `["agent-host", "app"]`) | 0.33.0 | 1 |
| Footing 0.7.x | Agent Plane (typed runs, `POST /v1/runs`), only when `agent.client.kind` is `http` | 0.8.0 | 1 |
| Footing 0.7.x, a Draft as the engineer (`on-behalf-of`) | Agent Plane (the feature `identity.on-behalf-of`) | 0.10.0 | 1 |
| Orchestra 5.4.x | Sand (session API, service relay; `GET /healthz` wake pings) | 0.18.0 | 1 |
| Sand 0.34.x | Switchboard (gateway), only when the profile has a gateway | 0.7.0 | 1 |
| Switchboard 0.14.x | nothing | | |

Sources: agentplane@0.10.1 `README.md` "Compatibility" and `CHANGELOG.md` 0.10.0; sand@0.34.0 `CHANGELOG.md` 0.33.0
(R-7); footing@0.7.1 `apps/server/src/version.ts` (`requires`) and `packages/agent-run-contract/src/schemas.ts` (a
host without `identity.on-behalf-of` refuses the mode); orchestra@5.4.0 `CHANGELOG.md` 5.4.0; sand@0.34.0 and
switchboard@0.14.1 `README.md` "Compatibility".

## Deployed in the POC (2026-12-14)

| Product | Version | Group | Container app |
|---|---|---|---|
| Sand | 0.34.0 | `rg-sand` | `sand-control` |
| Switchboard | 0.14.1 | `rg-switchboard` | `switchboard` |
| Agent Plane | 0.10.1 | `rg-agentplane` | `agentplane` |
| Footing | 0.7.1 | `rg-footing` | `footing` |
| Orchestra | 5.4.0 | `rg-orchestra` | `orchestra-control` |

Each version is the last tag whose release (Footing: deploy) workflow succeeded on 2026-12-14 (UTC). Switchboard
0.14.0 failed at the release and was not deployed; 0.14.1 replaced it.

The platform dashboard itself is `dashboard-v0.1.3` (`rg-platform`, `platform-dashboard`). Each of these versions
registers its deploy with it and answers its live status over iroh
([ADR 0009](adr/0009-platform-dashboard.md), `dashboard/README.md`); Footing from 0.4.0 (footing `docs/deploy.md`,
"The platform dashboard").

The README of each product has a "Compatibility" section, except Footing (footing@0.7.1 has none; its
`docs/specs/api.md`, `GET /v1/version`, is the source). Footing's `main` has one (footing #32, not released). This
table is the summary; the README is the source.

## Unreleased on main (2026-12-14)

On 2026-12-13 and 2026-12-14 each product merged work to `main` and released nothing. On 2026-12-14 each product's `main` got its release commit (the version below); no tag exists yet, so nothing is deployed. The matrix and the deployed versions above do
not change. This part lists what the next release of each product changes for the other products. Each product's
`CHANGELOG.md`, `## Unreleased`, is the full list. Checked against `origin/main` of each repository on 2026-12-14.

| Product | `main` | What changes for the other products |
|---|---|---|
| Sand 0.35.0 | `0b15571` | No contract change for the other products. Test fixes, docs, dependency updates, deploy script fixes, and `sand cp` through the file API of the backend. The image recipe stays 40 (`src/version.ts` `IMAGE_VERSION`). New, as a preview: the local agent (computers, phase 3b, `sand host enable`; sand #65 and #66, `docs/host-agent.md`). Engineers run `sand update` after the deploy (the CLI and the control plane must have the same minor version) |
| Switchboard 0.15.0 | `38edd57` | New, all opt-in or additive: rule `expires` (reason `grant_expired`, check `rule_expired`), caller facts to upstreams (`callerHeaders`), a connect link in `credential_missing`, the kill switch of an upstream, the audit records `admin.credential.connect` and `admin.credential.delete_all`. Upgrade notes: `docs/upgrades/0.15.0.md`. Needs nothing from the other products |
| Orchestra 5.5.0 | `5238cac` | Needs Sand 0.32.0 or later (was 0.18.0): `GET /v1/version` gives `requires.sand.version` `>=0.32.0`. Sends the S7 policy, `questions: { route: "human" }` and `limits: { timeoutSeconds: 43200 }`; reads the event feed with `include=requests` (Sand 0.33.0; Sand 0.32.0 ignores it) |
| Agent Plane 0.11.0 | `6b716f2` | Still needs Sand 0.23.0 for runs. `GET /v1/version` adds `requires.sand.questions` `>=0.33.0`: the questions of the agent in chats and threads. A run sets `questions: { route: "off" }` |
| Footing 0.8.0 | `16837bb` | `requires.agentplane` is `>=0.10.0` when a Draft runs as the engineer (`agent.propose.owner: on-behalf-of`, the default), else `>=0.8.0`. The README has a "Compatibility" section |
| agents | `f12b724` | `tools/VERSION` names agentplane v0.10.1. The bundle does not change |

The platform dashboard keeps only `version` and `api` of each `requires` entry (`dashboard/src/app.ts`), so Agent
Plane's `questions` field does not show there.

### The next release batch

Nothing is released until the owner says so. When the owner releases the batch, deploy in this order:

1. Sand.
2. Switchboard.
3. Agent Plane.
4. Orchestra.
5. Footing.

Release Orchestra before a Sand release sets `APP_RUN_POLICY_REQUIRED` to `true`. Orchestra 5.4.0 sends no S7
policy, and a Sand with that setting refuses its dispatch ([contracts.md](contracts.md), "Orchestra → Sand"). On `main` Sand still has
`APP_RUN_POLICY_REQUIRED = false` (`src/control/sessions/api.ts`).

A Sand deployment with `SAND_SESSION_MAX_TIMEOUT_SECONDS` below 43200 refuses each dispatch try and delegated child
of the next Orchestra release (`400`; Orchestra holds the dispatch as `sand_<code>`). Sand's default is 86400.

## A breaking change

Until the owner says otherwise, a product can break an API that another product calls:

1. The release notes of the product name the break and each consumer that it affects.
2. Each affected consumer has an open pull request that adapts to the change, and a planned release.
3. The product increments its API version (`GET /v1/version`) and releases.
4. The consumers release. Until they do, the consumer can fail in the POC. Downtime of the POC is acceptable.

## Order of a deploy that changes trust

A change of who may call a product (an Entra app role, a profile entry) goes first to the product that is called,
then to the caller. Example: Agent Plane's identity changed, so Sand's profile changed and Sand deployed first.
