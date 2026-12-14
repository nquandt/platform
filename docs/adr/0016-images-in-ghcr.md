# 0016: Container images are in the GitHub Container Registry; no Azure Container Registry

**Status:** Accepted, 2026-12-12. Follows [ADR 0008](0008-each-product-deploys-alone.md) (each product deploys alone, with
its own registry) and [ADR 0010](0010-one-deploy-shape.md) (the Bicep template and the driver). It changes the registry
of ADR 0008; it does not change who owns which resource.

Status of the build (2026-12-13): done in every product that has an image: sand@0.34.0, switchboard@0.14.0,
orchestra@5.4.0, agentplane@0.10.1 and footing@0.7.1 (each `CHANGELOG.md`; the release of switchboard 0.14.0 failed, so 0.14.1 is
the first one deployed from GHCR), and the dashboard (dashboard-v0.1.3).
`nquandt/agents` has no image (agents@d15c3d3 `.github/workflows/publish.yml`). The deletion of the old registries
is the owner's step and is not checked here.

## Context

- Each product had one Azure Container Registry (ACR). A Basic registry costs a fixed amount each month, even when no
  image is pushed. The ACR Task time of a build was billed too, so the workflows build in GitHub Actions.
- The owner wants no ACR for the public products (sand, agentplane, switchboard, footing, agents, orchestra, platform).
  The owner decided that the public repositories run every job on GitHub-hosted runners (2026-12-09).
- Two options were checked: GitHub Container Registry (GHCR), and ociless (a registry in Blob Storage that a Container
  App serves). ociless needs a service to run and a pull token for each app. GHCR needs no service. Storage and pulls
  of a public package are free, and a public image needs no credential to pull.

## Decision

1. **Images go to GHCR**, `ghcr.io/nquandt/<image>:<tag>`. GitHub Actions builds them with docker buildx and the
   workflow's `GITHUB_TOKEN` (`packages: write`). No job signs in to Azure to push an image.
2. **Images are public packages.** A Container App pulls a public image with no `registries` entry and no credential.
   An image in a public package has no work information and no secret (the same rule as the repository).
3. **No cleanup job.** GHCR storage of a public package is free, so the registry needs no pruning. Do not add an ACR
   Task or a purge.
4. **The deploy checks the image** with an anonymous read of the GHCR tag (`scripts/deploy.ts`). It builds nothing. A
   local build (`--build local`) needs `docker login ghcr.io` first.
5. **No AcrPull role.** The Bicep template declares no registry. A product that still has an ACR keeps it until its own
   migration. The owner deletes the ACR resources after each product has deployed from GHCR.

## Consequences

| Product | Work | Risk |
| --- | --- | --- |
| Platform dashboard | Done in `dashboard/` and `.github/workflows/dashboard.yml`: GHCR image, no registry in Bicep, cleanup script removed. | Low: the first release must make the package public |
| Switchboard, Sand, Orchestra, Agent Plane, Footing, Agents | Each moves its images to GHCR and deploys from it, then the owner deletes its ACR. | Medium: Sand's Docker broker and feed routes (ADR 0014) use ACR tokens; they need their own change |

- Harder: a public package is visible to everyone. Keep each image free of work information.
- Easier: no fixed registry cost, no ACR Task time, and no AcrPull role to assign.
