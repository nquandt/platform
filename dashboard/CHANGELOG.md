# Changelog

The platform dashboard's releases. A release is a tag `dashboard-v<version>` (the version in `package.json`); the
workflow `dashboard.yml` deploys it to the POC (README, "First setup", step 4).

## Unreleased

- Bun 1.4.5 in the image and in CI (was 1.3.14). jose 6.3.1, @types/bun 1.4.5, typescript 5.9.3.
- Deploy: the container app has no managed identity. The identity `platform-id` had no role, and the app calls no
  Azure API. The next deploy removes it from the app; the deploy is incremental, so the owner deletes the identity
  resource in `rg-platform` by hand.
- Dependabot: weekly updates of the packages, monthly updates of the base image and the GitHub Actions.

## 0.1.3

- The image is `ghcr.io/nquandt/platform-dashboard:v<version>` in the GitHub Container Registry (ADR 0016), pushed by
  the workflow with its own token. The Bicep template declares no registry and no AcrPull role; the app pulls the
  public image with no credential. `scripts/registry-cleanup.ts` is removed.

## 0.1.2

- The first release from the public repository: the status reply has the product's checks, and the deploy is
  `infra/main.bicep` driven by `scripts/deploy.ts` (ADR 0010). Every deploy setting is an environment secret.
