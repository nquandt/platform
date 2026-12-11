# Releases and compatibility

Each product releases alone ([ADR 0008](adr/0008-each-product-deploys-alone.md)). A tag `v<version>` in the
product's repository runs its release workflow, which deploys to the POC. Each deployed product answers
`GET /v1/version` with its version and its API version (Footing from 0.4.0; before that its `GET /healthz` gives
its version).

Every workflow runs on a GitHub-hosted runner and signs in to Azure with OIDC (a federated credential of the
repository's `poc` environment). The images are built in GitHub Actions with docker buildx and pushed to the
product's registry; no image is built in Azure (no `az acr build`). The `poc` environment accepts only tag refs, so a
manual redeploy names the tag twice: `gh workflow run <workflow> -R <repo> --ref v<version> -f tag=v<version>`.

## Matrix

| Consumer | Needs | Lowest version | API version |
|---|---|---|---|
| Agent Plane 0.9.x | Sand (agent host API, the relay of run tools, session limits, the session Git policy) | 0.23.0 | 1 |
| Footing 0.3.x | Agent Plane (typed runs, `POST /v1/runs`), only when `agent.client.kind` is `http` | 0.8.0 | 1 |
| Orchestra 5.2.x | Sand (session API, service relay; `GET /healthz` wake pings) | 0.18.0 | 1 |
| Sand 0.30.x | Switchboard (gateway), only when the profile has a gateway | 0.7.0 | 1 |
| Switchboard 0.13.x | nothing | | |

## Deployed in the POC (2026-12-11)

| Product | Version | Group | Container app |
|---|---|---|---|
| Sand | 0.30.0 | `rg-sand` | `sand-control` |
| Switchboard | 0.13.0 | `rg-switchboard` | `switchboard` |
| Agent Plane | 0.9.3 | `rg-agentplane` | `agentplane` |
| Footing | 0.3.0 | `rg-footing` | `footing` |
| Orchestra | 5.2.1 | `rg-orchestra` | `orchestra-control` |

The platform dashboard itself is `dashboard-v0.1.2` (`rg-platform`, `platform-dashboard`). Each of these versions
but Footing registers its deploy with it and answers its live status over iroh
([ADR 0009](adr/0009-platform-dashboard.md), `dashboard/README.md`); Footing does from 0.4.0 (footing
`docs/deploy.md`, "The platform dashboard"), once its `poc` secrets and the dashboard's registrar entry are set.

The README of each product has a "Compatibility" section. This table is the summary; the README is the source.

## A breaking change

Until the owner says otherwise, a product can break an API that another product calls:

1. The release notes of the product name the break and each consumer that it affects.
2. Each affected consumer has an open pull request that adapts to the change, and a planned release.
3. The product increments its API version (`GET /v1/version`) and releases.
4. The consumers release. Until they do, the consumer can fail in the POC. Downtime of the POC is acceptable.

## Order of a deploy that changes trust

A change of who may call a product (an Entra app role, a profile entry) goes first to the product that is called,
then to the caller. Example: Agent Plane's identity changed, so Sand's profile changed and Sand deployed first.
