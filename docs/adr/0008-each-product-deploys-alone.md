# 0008: Each product deploys alone: its own resource group, registry, identities and release workflow

**Status:** Accepted, 2026-12-04. Supersedes the hosting part of AP-8 in [agent-plane.md](../agent-plane.md) and the
"`sand-ado-mcp-id` stays in `rg-sand`" line of [ADR 0003](0003-switchboard-standalone-product.md).

Status of the build (2026-12-13): [ADR 0016](0016-images-in-ghcr.md) replaces the registry part. The products have no
Azure Container Registry of their own; their images are in GHCR (sand@0.34.0, switchboard@0.14.0, orchestra@5.4.0,
agentplane@0.10.1, footing@0.7.1, each `CHANGELOG.md`; dashboard-v0.1.3).

## Context

Sand, Switchboard, Agent Plane and Orchestra are separate products. Each one can run without the others; they
depend on each other only through their APIs. Their Azure resources did not show that:

- Agent Plane ran in Sand's Container Apps environment (`sand-env`, `rg-sand`), with its identity and storage in
  `rg-sand`.
- All four products pulled images from Sand's registry `<sand-registry>`.
- Switchboard used a managed identity in `rg-sand` (`sand-ado-mcp-id`), and its deploy app had roles in `rg-sand`
  (AcrPush, "Switchboard deployment writer", Managed Identity Operator).
- Sand's deploy app trusted the Switchboard repository.
- Switchboard's vault and storage account had names that start with `sand`.

So one product's deploy could change another product's resources, and nobody could tell which workflow owned what.

## Decision

1. **One resource group for each product**, named `rg-<product>`: `rg-sand`, `rg-switchboard`, `rg-agentplane`,
   `rg-orchestra`. Everything that the product runs on is in it: the Container Apps environment, the container
   registry, the managed identities, the vault, the storage and the log workspace.
2. **Nothing is shared without a decision.** A product does not use a resource in another product's group. A
   dependency between products is an API call that Entra authorizes (an app role or a scope on the other product's
   app registration). App registrations are tenant objects and belong to their product by name.
3. **Names:** `<product>-<role>` where Azure allows hyphens (`switchboard-env`, `agentplane-id`), and
   `<product><suffix>` where it does not (registries, storage accounts). A name never starts with another product's
   name. Names we cannot change in place (vaults, storage accounts, identities) are replaced by new resources.
4. **One deploy app for each product.** It signs in from GitHub Actions with a federated credential that trusts
   only its own repository and its `poc` environment. It has roles only in its own resource group, and, if needed,
   Entra permissions on its own app registrations.
5. **Each product releases on a tag.** A tag `v<version>` runs the product's release workflow: tests, an image in the
   product's own registry with the version as its tag, and a deploy to the POC. The version is in `package.json` and
   the CHANGELOG. A manual run (`workflow_dispatch`) redeploys a version that exists.
6. **Each product states what it needs from the others** in a "Compatibility" section of its README: the lowest
   version (and API version) of each product it calls. [releases.md](../releases.md) has the matrix and the rules
   for a breaking change.

### Breaking changes (until the owner says otherwise)

A product can make a breaking API change and deploy it, even when a consumer breaks for a time, if:

- the release notes of the product name the break and the consumers that it affects, and
- each affected consumer has an open pull request that adapts to the change, with a planned release.

Downtime of the POC is acceptable during a move or a breaking release.

## Plan (2026-12-04)

| Product | Group | Registry | Identities | Deploy app | Data to move |
|---|---|---|---|---|---|
| Sand | `rg-sand` (stays) | `<sand-registry>` (stays) | `sand-control-id`, `sand-ado-git-id` | `sand-deploy` (was `sand-poc-deploy`) | none |
| Switchboard | `rg-switchboard` (new; was `rg-switchboard-poc`) | new | `switchboard-id`, `switchboard-ado-id` (new; replaces `sand-ado-mcp-id`) | `switchboard-deploy` | SQLite blobs, vault secrets and keys (backup and restore) |
| Agent Plane | `rg-agentplane` (new) | new | `agentplane-id` (new) | `agentplane-deploy` (new) | none (test chats only) |
| Orchestra | `rg-orchestra` (stays) | new | `orchestra-id` | `orchestra-deploy` (new) | none |

- **Agent Plane's registry** (the agent definitions) is no longer in the image. The `nquandt/agents` repository
  publishes it to Agent Plane's file share and restarts Agent Plane, with its own deploy app. So a change of an agent
  does not need an Agent Plane release, and Agent Plane's workflow needs no access to a private repository.
- **Switchboard's Azure DevOps identity** is new. Azure DevOps keeps its access, so an Azure DevOps administrator adds
  the new identity as a user and to the same project groups. Until then the `ado` upstream does not work.
- **Sand's profile** changes the `appId` of the Agent Plane host and the gateway URL of Switchboard. Sand redeploys.
- Sand 0.19.0 removes the bundled Switchboard (`gateway: "bundled"`): Switchboard deploys only from its own
  repository.
- After each move, the old resources are deleted, and Sand's registry keeps only Sand's images.

## Consequences

- Each workflow owns one group, and a role assignment outside it is a defect.
- A product needs a few more resources (a registry and an environment each). The Basic registry tier costs a few
  dollars a month.
- A deploy of one product cannot break another product's resources. It can still break a consumer through its API;
  the compatibility sections and the rule above handle that.
