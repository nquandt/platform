# Architecture decision records

An ADR here records a decision that binds more than one product. A decision inside one product goes in that
product's repository.

| ADR | Title | Status |
| --- | --- | --- |
| [0001](0001-cross-product-docs-live-here.md) | Cross-product docs live in this repository | Accepted; tracking part replaced by 0002 |
| [0002](0002-work-items-in-azure-boards.md) | Work items in Azure Boards, code in GitHub | Accepted |
| [0003](0003-switchboard-standalone-product.md) | Switchboard is a standalone product | Accepted |
| [0004](0004-github-from-sandboxes-through-the-gateway.md) | GitHub from sandboxes goes through the gateway; the owner selects the identity | Accepted |
| [0005](0005-one-bot-for-each-team.md) | Agents are co-workers: one bot for each team and environment | Accepted |
| [0006](0006-private-work-is-the-person-shared-work-is-the-agent.md) | Private work uses the person's identity; shared work uses the agent's identity | Proposed; its Sand part is built (Sand 0.20.0 removes `--identity`) |
| [0007](0007-agent-plane-owns-agents.md) | Agent Plane owns agents; Sand is compute; Orchestra calls Agent Plane | Proposed; built in Agent Plane (0.11.0), Orchestra does not call Agent Plane yet |
| [0008](0008-each-product-deploys-alone.md) | Each product deploys alone: its own resource group, registry, identities and release workflow | Accepted; registry part replaced by 0016 |
| [0009](0009-platform-dashboard.md) | A platform dashboard: products register their deploys and answer for their status over iroh | Proposed; built and deployed (`dashboard-v0.1.3`) |
| [0010](0010-one-deploy-shape.md) | One deploy shape for each product: Bicep for the resources, a Bun script that drives it | Accepted |
| [0011](0011-sand-is-for-sandboxes.md) | Sand is for sandboxes; a name is a label, and grouping is opaque labels | Accepted |
| [0012](0012-connections-are-grants.md) | A connection to a sandbox is a grant; programs connect through a relay in a VNet, people through Entra ports | Accepted |
| [0013](0013-agent-runs-typed-invoke-api.md) | Typed runs: one contract; Agent Plane runs an agent's work, Sand runs a person's work | Accepted, with amendments |
| [0014](0014-package-feeds-are-credentialed-routes.md) | Package feeds and registries are credentialed routes; the credential stays in the control plane | Proposed; Sand 0.24.0 to 0.27.0 ship all slices but OCI and publish |
| [0015](0015-one-identity-model.md) | One identity model for people, agents and services | Proposed; S7 and R-7 built (Sand 0.33.0, Agent Plane 0.10.0) |
| [0016](0016-images-in-ghcr.md) | Container images are in the GitHub Container Registry; no Azure Container Registry | Accepted |
| [0017](0017-sqliteless-cutover.md) | Each product's SQLite store moves to sqliteless, through a Hrana client | Accepted; not started |
| [0018](0018-session-provenance.md) | Sand signs the facts of each relayed call; Switchboard checks the signature | Proposed |

## Format

File name: `NNNN-short-title.md`. Sections:

- **Status**: Proposed, Accepted, Replaced by NNNN, or Withdrawn. Give the date.
- **Context**: the facts that make a decision necessary, with pinned citations.
- **Decision**: what we do. Use the imperative.
- **Consequences**: what changes in each product, and what becomes harder.

Do not change an accepted ADR to reverse it. Write a new ADR that replaces it.
