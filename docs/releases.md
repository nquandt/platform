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
table.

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
`docs/specs/api.md`, `GET /v1/version`, is the source). This table is the summary; the README is the source.

## A breaking change

Until the owner says otherwise, a product can break an API that another product calls:

1. The release notes of the product name the break and each consumer that it affects.
2. Each affected consumer has an open pull request that adapts to the change, and a planned release.
3. The product increments its API version (`GET /v1/version`) and releases.
4. The consumers release. Until they do, the consumer can fail in the POC. Downtime of the POC is acceptable.

## Order of a deploy that changes trust

A change of who may call a product (an Entra app role, a profile entry) goes first to the product that is called,
then to the caller. Example: Agent Plane's identity changed, so Sand's profile changed and Sand deployed first.
