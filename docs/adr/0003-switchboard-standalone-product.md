# 0003: Switchboard is a standalone product

**Status:** Accepted, 2026-12-03. Proposed the same day. The owner accepted it: "move now, downtime OK". The move
is done (see "Decision record").

Status of the build (2026-12-13): the registry question (SD-2) is closed. Switchboard's images are in GHCR, with no
Azure Container Registry ([ADR 0016](0016-images-in-ghcr.md); switchboard@0.14.0 `CHANGELOG.md`). So "its own
registry" in "Release and deploy" below is no longer true. The "Deploy" line of [contracts.md](../contracts.md) is
written (Sand → Switchboard, "Deploy").

## Context

- Switchboard is a separate service in code. It imports no code of Sand or Orchestra, and it serves Sand's relay,
  engineers' own harnesses and agent identities on the same endpoint (switchboard@0.7.0 `docs/design.md:3-7,
  21-41`).
- In its deployment it is a part of Sand:
  - Sand's deploy makes it by default (`gateway: "bundled"`), in Sand's resource group and Container Apps
    environment.
  - Sand pins its version, makes its API app registration, writes its seal key and passes it the list of agent
    identities.
  - The ties are listed in [switchboard-standalone.md](../switchboard-standalone.md) §2.
- A Switchboard release reaches people only through a Sand release. Each Sand release from 0.11.0 to 0.16.3 moved the
  bundled version (sand@0.16.3 `docs/upgrades/`).
- A central MCP gateway for an organization (the reference design of [switchboard-gaps.md](../switchboard-gaps.md))
  needs one gateway for every harness:
  - Claude, Copilot, Cursor, Pi, Copilot Studio and Teams;
  - agents with no person;
  - skills as well as tools;
  - one stable address in every plugin and managed setting.

  Most of those clients never pass through Sand.
- The proposal's gateway and Switchboard differ in places: sign-in, profiles, skills, distribution, governance and
  operations. Those gaps are in [switchboard-gaps.md](../switchboard-gaps.md).
- Every agent depends on the gateway, so its availability and its release cadence are its own. Today it scales to zero
  with one replica (switchboard@0.7.0 `docs/design.md:215-234`), and it upgrades when Sand upgrades.

## Decision

- Treat Switchboard as a product of its own, next to Sand and Orchestra: **a central MCP and skills gateway for
  people and agents.** Sand, Orchestra and the harnesses of engineers are its clients.
- Deploy it on its own:
  - its own resource group and Container Apps environment for each environment;
  - its own releases and upgrade notes;
  - its own API app registration, made by its own deploy.
- Sand connects to it as an external gateway (a `gateway` object in Sand's deploy profile). Sand does not pin a
  Switchboard version.
- Keep the Sand → Switchboard boundary in [contracts.md](../contracts.md). A change that breaks it needs a new ADR
  here.
- Put skills in the scope of the product: Switchboard serves skills as it serves tools. How it does that is open
  (SG-15 to SG-20 in the gap register).
- Track the gaps of the product as research and decisions in [switchboard-gaps.md](../switchboard-gaps.md). After
  this ADR is accepted, track them in Azure Boards as one Epic, as [ADR 0002](0002-work-items-in-azure-boards.md)
  says.
- Do not deploy any of this before the decisions SD-1 to SD-9 of
  [switchboard-standalone.md](../switchboard-standalone.md) §5 are made.

## Consequences

- **Switchboard.**
  - Its README and design say what the product is.
  - Its deploy makes and checks its own app registration. That is the code that Sand's `switchboardRegistration()`
    has today.
  - It gets a stable address, its own upgrade notes and its own CI identity.
  - Skills become product work.
- **Sand.**
  - The deploy profile uses a gateway object in place of `gateway: "bundled"`.
  - Sand's deploy stops making Switchboard's registration and seal key, and stops pinning `SWITCHBOARD_VERSION`.
  - What happens to `bundled` is decision SD-3.
  - Sand's own skills may move to the gateway (SG-20). That needs its own ADR.
- **Orchestra.** No change now. Orchestra does not call Switchboard: its sessions reach it through Sand's relay
  ([ADR 0005](0005-one-bot-for-each-team.md)). Orchestra can become an upstream of Switchboard (roadmap item 10).
- **Platform.** [contracts.md](../contracts.md) changes its "Deploy" line when Sand moves over. The roadmap has a
  Switchboard product track.
- **What becomes harder.**
  - Two deployments to run and to upgrade.
  - The relay contract must stay compatible across versions, because a pin no longer covers it.
  - A new Sand install needs a Switchboard first, or the bundled option.
  - The move of the state (seal key, SQLite file, GitHub App keys, OAuth redirect URIs) has steps that cannot be
    undone (switchboard-standalone.md §6, §7).
- Acceptance needs a review from the owners of Sand, Switchboard and Orchestra (README, "Rules for these docs").

## Decision record

The owner accepted this ADR on 2026-12-03 with the words "move now, downtime OK". So the move did not wait for a
second deployment that runs in parallel: the bundled Switchboard stopped, and the same state moved. The move went
ahead with SD-5, SD-6 and SD-7 still open, and with SD-2 decided only "for now". This section records the outcome
as of 2026-12-04. The steps and the log are in nquandt/switchboard `docs/standalone-move.md`.

### Decisions SD-1 to SD-9

| ID | Outcome |
| --- | --- |
| SD-1 | Resource group `rg-switchboard-poc`, in the same subscription as Sand (`<subscription-id>`), region `centralus`, tag `product=switchboard`. |
| SD-2 | The images and the Bicep module stay in Sand's registry `<sand-registry>` for now. An own or a platform registry is open. |
| SD-3 | Changed by [ADR 0008](0008-each-product-deploys-alone.md): Sand 0.19.0 removes `gateway: "bundled"`. Before that, Sand kept it as an option. The POC uses a gateway object: `gateway: { url, auth: { kind: "entra", audience: "api://<switchboard-api-app-id>" }, tokenResources }`. |
| SD-4 | Keep the existing Switchboard API app registration (`<switchboard-api-app-id>`). The move added the new redirect URIs and an on-behalf-of federated credential for the new managed identity. |
| SD-5 | Open. Not changed by the move. |
| SD-6 | Open. The POC uses the Container Apps host name. |
| SD-7 | Open. One replica, as before. |
| SD-8 | As the starting position: a change that breaks the sand interface needs a new ADR here. |
| SD-9 | Switchboard has its own deploy identity (see below). |

### The deploy identity (SD-9)

- App registration `switchboard-deploy` (appId `<switchboard-deploy-app-id>`).
- GitHub OIDC on the environment `poc` of nquandt/switchboard. The OIDC subject of this repository uses the ID form
  `repo:<owner>@<owner-id>/switchboard@<repo-id>:environment:poc`. So the federated credential has both forms: the
  name form and the ID form.
- Roles:
  - Owner on `rg-switchboard-poc`.
  - On the registry `<sand-registry>`: AcrPush, Contributor (for `az acr build`) and Role Based Access Control
    Administrator.
  - On `rg-sand`: the custom role "Switchboard deployment writer" (`Microsoft.Resources/deployments/*` only). The
    deploy needs it for the nested deployment that gives AcrPull.
  - Microsoft Graph `Application.Read.All` (admin consent), to read the API app registration.

### The move

- An Azure resource move kept the Key Vault (`<key-vault>`) and the storage account
  (`<storage-account>`). The storage account holds the Litestream replica and the seal key. So the configuration
  (version 9) and the sealed secrets stay valid. No copy of the seal key was necessary.
- A user-assigned managed identity cannot move. The move made a new identity `switchboard-id`. The identity
  `sand-ado-mcp-id` stays in `rg-sand` (changed by [ADR 0008](0008-each-product-deploys-alone.md): Switchboard gets its own `switchboard-ado-id`), and Switchboard uses it by its resource ID.
- Sand's own vault (`<sand-key-vault>`) did not move.

### Release and deploy

- Switchboard v0.8.0 is the first release with the standalone deploy: `storageName`, an existing vault, and
  `deploy.yml`. It also has the MCP hosts.
- To deploy, run `gh workflow run deploy.yml -f tag=v0.8.0` in nquandt/switchboard. The deploy profile is in the
  GitHub variable `SWITCHBOARD_DEPLOY_PROFILE`.
- Later (not part of this decision): [ADR 0008](0008-each-product-deploys-alone.md) gave Switchboard its own
  registry and resource group `rg-switchboard`, so the roles on `<sand-registry>` and `rg-sand` above are gone, and
  `az acr build` is no longer used: the images are built in GitHub Actions. A tag `v<version>` deploys with
  `release.yml`; since 0.13.0 every job runs on a GitHub-hosted runner, OIDC uses a federated credential of the
  public repository's `poc` environment, and every setting (the deploy profile too) is an environment secret
  (switchboard `docs/deploy.md`, "The release workflow").

### Still open

- The long-term registry (SD-2), SD-5, SD-6 and SD-7, and phase 4 of [switchboard-standalone.md](../switchboard-standalone.md) §6.
- The Epic in Azure Boards for [switchboard-gaps.md](../switchboard-gaps.md) (see "How we track it" there).
- The "Deploy" line of [contracts.md](../contracts.md).
