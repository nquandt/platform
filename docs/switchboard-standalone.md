# Plan: Switchboard as a standalone product

**Status (2026-12-13): done.** Switchboard deploys alone, in its own resource group, from its own repository since
0.10.0 (switchboard@0.10.0 `CHANGELOG.md`: "Switchboard deploys alone (platform ADR 0008)"). Sand removed the bundled
mode in 0.19.0 (sand@0.19.0 `CHANGELOG.md`). The POC runs switchboard 0.15.0 (2026-12-14), with its images in the GitHub Container
Registry (switchboard@0.14.0 `CHANGELOG.md`, [ADR 0016](adr/0016-images-in-ghcr.md)). Still open, and not part of the
move: SD-6 (a custom domain), SD-7 (HA and an SLO) and the source of the list of agent identities (SD-5). §5 and §6
give the status of each decision and phase, with the evidence.

History: **the move was done on the POC** (2026-12-04). [ADR 0003](adr/0003-switchboard-standalone-product.md) is
accepted (2026-12-03, "move now, downtime OK"). Switchboard v0.8.0 runs in its own resource group
`rg-switchboard-poc`, and Sand's POC connects to it with a gateway object. The outcomes of SD-1 to SD-9 are in
ADR 0003, "Decision record". The steps and the log of the move are in nquandt/switchboard `docs/standalone-move.md`.
§5 and §6 give the status of each decision and step: **Done**, **Partly done**, **Not needed** or **Open**.
Switchboard 0.13.0 removed `docs/standalone-move.md` from its repository (switchboard@0.13.0 `CHANGELOG.md`: "the
record of the POC's move is removed"); the log is in the Git history of nquandt/switchboard before v0.13.0.

Since then ([ADR 0008](adr/0008-each-product-deploys-alone.md), 2026-12-04): Switchboard has its own deploy app, the
POC group is `rg-switchboard`, and a tag `v<version>` deploys it with `release.yml` (switchboard@0.10.0). Since 0.13.0
(2026-12-09, the first release from the public repository) every job runs on a GitHub-hosted runner, the images are
built in GitHub Actions, and every `poc` setting is an environment secret. Since 0.14.0 the images are in the GitHub
Container Registry, `ghcr.io/nquandt/<image>`, and switchboard has no Azure Container Registry (switchboard@0.14.1
`docs/deploy.md`, "Releases"). The text below that names a self-hosted runner, Sand's registry, switchboard's own
registry, `deploy.yml` or `rg-switchboard-poc` is the state of its date.

Written 2026-12-03, against Switchboard 0.7.0 (`ca1a128`) and Sand 0.16.3 (`6ff4de8`). §2 to §4 describe the state
before the move.

## 1. The product

Switchboard is a central MCP and skills gateway for people and agents. Every harness and every agent connects to it
with one address and one organization sign-in. Switchboard keeps the upstream credentials, applies one policy and audits
every call. Sand, Orchestra and the harnesses of engineers are its clients, and none of them is its host.

On 2026-12-03 Switchboard was a separate service in code (switchboard@0.7.0 `docs/design.md:7`: it imports no code of
Sand or Orchestra), but in most deploys it was a part of Sand. This plan makes the deployment match the code. It is
done: switchboard@0.14.1 `docs/deploy.md` deploys it alone, and Sand calls it by URL.

The gap backlog of the product is [switchboard-gaps.md](switchboard-gaps.md).

## 2. What ties Switchboard to Sand today

| Tie | Where | Evidence |
| --- | --- | --- |
| Sand deploys it by default, in Sand's resource group and Container Apps environment | Sand deploy, `gateway: "bundled"` | sand@0.16.3 `docs/mcp-design.md:150`, `docs/mcp.md` "The bundled gateway" |
| Sand chooses its version, and a Switchboard release reaches people through a Sand release | `SWITCHBOARD_VERSION = "v0.7.0"` | sand@0.16.3 `scripts/deployment-config.ts:160`; each of sand `docs/upgrades/0.11.0.md` to `0.16.3.md` |
| Sand makes the Switchboard API app registration, with its scope and roles. Switchboard's own deploy only reuses one | Sand `switchboardRegistration()` | sand@0.16.3 `scripts/deploy-control.ts:390-399`; switchboard@0.7.0 `docs/deploy.md:9, 25-29` |
| Sand gives its own identity the app role `Switchboard.Relay` | Sand deploy | sand@0.16.3 `scripts/deploy-control.ts:474` |
| Sand writes the seal key into Switchboard's vault, once | Sand deploy | switchboard@0.7.0 `docs/deploy.md:190-192` |
| Switchboard's settings are a field of Sand's deploy profile (`seedConfig`, `staticSecrets`, `minReplicas`, `tokenResources`, `upstreamIdentities`, `azureDevOpsSidecar`) | Sand profile, `switchboard` | sand@0.16.3 `docs/configuration.md:196` |
| The list of agent identities is Sand's (`SAND_IDENTITIES` format), and Sand's deploy passes it | `SWITCHBOARD_IDENTITIES` | switchboard@0.7.0 `README.md:113`; sand CHANGELOG 0.12.1 |
| Images and Bicep modules go to the registry of the Sand deployment | release workflow, `SWITCHBOARD_REGISTRY` | switchboard@0.7.0 `docs/deploy.md:30, 55`, `.github/workflows/release.yml`; sand@0.16.3 `docs/mcp.md` "The bundled gateway" |
| The release uses Sand's deploy app registration and a self-hosted runner | environment `poc` | switchboard@0.7.0 `docs/deploy.md:164-169` |

## 3. What is already standalone

- Switchboard has its own Key Vault, storage account, managed identity and Bicep module in every deploy mode
  (switchboard@0.7.0 `docs/deploy.md:76-80, 130-148`).
- `scripts/deploy.ts` deploys it alone: it makes its own resource group, Log Analytics workspace and Container Apps
  environment (switchboard@0.7.0 `docs/deploy.md:95-117`; the example group is `rg-switchboard-poc`).
- Sand can use a gateway that it does not deploy: a `gateway` object in the deploy profile "deploys nothing" and
  registers the gateway (sand@0.16.3 `docs/mcp-design.md:150`, `docs/mcp.md` "Gateways"). The relay, the identity
  headers and `tokenResources` work the same for it.
- The direct interface does not need Sand at all (switchboard@0.7.0 `docs/design.md`, "Direct").

So the work is mostly about ownership of the deploy, not about new code paths.

## 4. Target

| Part | Today (bundled) | Target |
| --- | --- | --- |
| Resource group | Sand's | Switchboard's own, one for each environment (SD-1) |
| Container Apps environment, Log Analytics | Sand's | Switchboard's own |
| Key Vault, storage, identity | Switchboard's, in Sand's group | The same resources, in Switchboard's group |
| Container registry | The registry of the Sand deployment | SD-2 |
| API app registration | Made by Sand's deploy | Made and checked by Switchboard's deploy, with every scope, role and federated credential (SD-4) |
| Address | The Container Apps host name | A stable host name of the organization, before any plugin or managed setting carries it (SD-6) |
| Version and upgrade notes | Pinned by Sand, in Sand's upgrade notes | Switchboard's own releases and upgrade notes. Sand pins nothing |
| Agent identity list | Passed by Sand's deploy | SD-5 |
| Sand's use of it | The bundled gateway `default` | A `gateway` object in Sand's profile: the URL, `auth.kind: "entra"` with the same audience, and `tokenResources` |
| The contract between them | A version pin | The Sand → Switchboard entries of [contracts.md](contracts.md), changed only with review from both owners (SD-8) |

## 5. Decisions to make

The outcomes are in ADR 0003, "Decision record". The last column is the state on 2026-12-13, against switchboard
0.14.1 and sand 0.34.0.

| ID | Decision | Starting position | Status (2026-12-13) |
| --- | --- | --- | --- |
| SD-1 | The subscription and the names of the resource groups, for each environment | `rg-switchboard-<env>`, in the same subscription as Sand until a reason to split appears | **Done.** First `rg-switchboard-poc` (2026-12-04), since switchboard 0.10.0 `rg-switchboard`, same subscription as Sand. The deploy refuses an `upstreamIdentities` entry outside the group of the profile (switchboard@0.10.0 `CHANGELOG.md`; switchboard@0.14.1 `test/deploy.test.ts`) |
| SD-2 | The container registry: Switchboard's own, or one platform registry for Sand, Switchboard and Orchestra in its own resource group | One platform registry in its own resource group. Each product's deploy then pulls from a registry that no other product's deploy owns. Switchboard already releases into the registry of the Sand deployment (switchboard@0.7.0 `docs/deploy.md:30`) | **Done, with a change.** 0.10.0 moved the images to a registry of switchboard's own. [ADR 0016](adr/0016-images-in-ghcr.md) then replaced every Azure Container Registry with the GitHub Container Registry: since 0.14.0 the images are public packages `ghcr.io/nquandt/<image>`, the app has no AcrPull role, and the Bicep module is not published (0.14.1: the deploy reads `infra/switchboard.bicep` from the tag) (switchboard@0.14.1 `CHANGELOG.md`, `docs/deploy.md` "Releases") |
| SD-3 | Sand's `gateway: "bundled"`: keep it as the default, keep it as an option, or remove it | Keep it as an option for a trial in one resource group. The default becomes "a gateway object", or none | **Done, changed (2026-12-04, [ADR 0008](adr/0008-each-product-deploys-alone.md)):** Sand 0.19.0 removes `bundled`, and a Sand profile with `"bundled"` or `switchboard` stops Sand's deploy. Switchboard deploys only from its own repository; Sand calls it by URL (sand@0.19.0 `CHANGELOG.md`; sand@0.34.0 `docs/mcp.md` "Switchboard as the gateway"; switchboard@0.14.1 `docs/deploy.md` "Before Sand 0.19.0: bundled with Sand") |
| SD-4 | Who owns the API app registration | Switchboard's deploy. It makes or checks the registration, the scope `Switchboard.Use`, the roles `Switchboard.Relay`, `Switchboard.Agent` and `Switchboard.Admin`, the federated credential for on-behalf-of, and the SPA redirect URI. Sand only needs the audience and one role assignment | **Partly done.** Switchboard owns the registration: its docs list every scope, role, redirect URI and federated credential, and Sand makes none since 0.19.0. But the deploy only reuses and checks it (the identifier, `Switchboard.Use`, `Switchboard.Relay`); it never makes one, and a person makes it once by hand (switchboard@0.14.1 `docs/deploy.md` "Before the first deploy", `scripts/deploy.ts:18`). The POC keeps the existing registration (`<switchboard-api-app-id>`), with the redirect URIs and the on-behalf-of federated credential of the move |
| SD-5 | Where Switchboard gets the list of agent identities | Open. Its own setting, or the registry of roadmap item 15. Not Sand's deploy | **Partly done.** It is switchboard's own setting, not Sand's deploy: the profile field `identities` (a file) and the release secret `SWITCHBOARD_IDENTITIES`. The format is still Sand's `SAND_IDENTITIES`, kept by hand; switchboard does not read Agent Plane's registry ([ADR 0007](adr/0007-agent-plane-owns-agents.md)) (switchboard@0.14.1 `docs/deploy.md` "Before the first deploy", "The release workflow") |
| SD-6 | The address: a custom domain, and its name | A custom domain before stage 2 of the gateway proposal (distribution) | **Open.** The deploy can take one since 0.13.0 (profile field `publicUrl`, flag `--public-url`, `SWITCHBOARD_PUBLIC_URL`; switchboard@0.14.1 `docs/deploy.md`). No domain is chosen; the POC uses the Container Apps host name |
| SD-7 | The SLO, and HA ([SG-36](switchboard-gaps.md#6-operations)) | Not a precondition of the move, but a precondition of "every harness depends on it" | **Open.** Still at most one replica (switchboard@0.14.1 `infra/switchboard.bicep`, `maxReplicas: 1`; `docs/deploy.md` "Cost and limits") |
| SD-8 | Compatibility with Sand: what Switchboard promises about the sand interface (`x-sand-*` headers, `Switchboard.Relay`, `x-switchboard-upstream-token`) | A change that breaks the sand interface needs a new ADR here and a release note in both products | **Done.** As the starting position. Switchboard publishes its API version and needs nothing from the other products (`GET /v1/version`, since 0.10.0; switchboard@0.14.1 `README.md` "Compatibility") |
| SD-9 | The identity of CI and releases | A deploy app registration and GitHub environment of Switchboard's own, not Sand's | **Done.** App registration `switchboard-deploy`, GitHub OIDC on the environment `poc` of nquandt/switchboard. Since 0.13.0 every job runs on a GitHub-hosted runner, the environment accepts only tag refs, and every `poc` setting is a secret (switchboard@0.14.1 `docs/deploy.md` "The release workflow") |

## 6. Migration

Each phase is safe to stop after. The owner accepted ADR 0003 with downtime. So the move used an Azure resource
move of the Key Vault and the storage account, not a copy of the state into new resources. Some steps of phase 2
were then not necessary.

**Phase 0: decide.** **Done.** ADR 0003 is accepted. SD-1, SD-2, SD-3, SD-8 and SD-9 are settled. SD-4 and SD-5 are
partly done, and SD-6 and SD-7 are open (§5).

**Phase 1: Switchboard can deploy itself in full** (Switchboard repository). **Mostly done.** v0.8.0 added
`storageName`, an existing vault and `deploy.yml`; v0.10.0 replaced `deploy.yml` with `release.yml`, which deploys
each tag (switchboard@0.10.0 `CHANGELOG.md`).

- **Partly done.** `scripts/deploy.ts` checks the API app registration: the identifier `api://<client ID>`, the scope
  `Switchboard.Use` and the role `Switchboard.Relay` (switchboard@0.14.1 `scripts/deploy.ts:18`). It reuses the
  registration and never makes one; a person makes it once from the list in switchboard@0.14.1 `docs/deploy.md`,
  "Before the first deploy". Sand makes none since 0.19.0, so only one list is left. The deploy identity can read
  the registration (Graph `Application.Read.All`). It cannot make one.
- **Done.** The release goes to the registry of SD-2 (since 0.14.0 `ghcr.io/nquandt/<image>`), with the CI identity of
  SD-9. A tag `v<version>` runs `release.yml`, which tests, releases and deploys; a manual run deploys an existing
  tag again: `gh workflow run release.yml --ref v<version> -f tag=v<version>`. The profile is the environment secret
  `SWITCHBOARD_DEPLOY_PROFILE` (switchboard@0.14.1 `docs/deploy.md`, "The release workflow").
- **Done.** The deploy takes a custom domain: the profile field `publicUrl` (flag `--public-url`) sets
  `SWITCHBOARD_PUBLIC_URL` (switchboard@0.13.0). The choice of the domain (SD-6) is open.
- **Partly done.** Upgrade notes of Switchboard's own: each breaking change is marked **Breaking** in its
  `CHANGELOG.md`, and `docs/deploy.md` has upgrade sections ("Upgrade: the public address and the connect cookie
  (after 0.12.0)", "Migrate from 0.2.x"). There is no `docs/upgrades/` folder in the form of Sand's
  (switchboard@0.14.1).

**Phase 2: stand it up in its own resource group, and move the state.** **Done.** The state is the SQLite file
(configuration versions, connections, audit), the Key Vault contents and some Entra settings. The steps that the
resource move made unnecessary are marked. For the rest, the log in nquandt/switchboard `docs/standalone-move.md` is
the record (removed from the repository in 0.13.0; it is in the Git history). Switchboard 0.10.0 then moved it
again, from `rg-switchboard-poc` to `rg-switchboard`, by a copy: a new registry, vault, storage account and
identities; the vault secrets and keys were copied by backup and restore, and the SQLite replica was copied
(switchboard@0.10.0 `CHANGELOG.md`). Order of the first move:

1. Deploy the first step of the module in the new group (`deployApp` false).
2. Stop writes on the bundled Switchboard (scale to zero, with no requests from Sand), so that the Litestream copy
   is final.
3. **Not needed.** Copy the seal key EXACTLY, and each static secret, as in "Migrate from 0.2.x" (switchboard@0.7.0
   `docs/deploy.md:194-247`). A new seal key makes every stored connection unreadable. The resource move kept the
   Key Vault (`<key-vault>`) and the storage account (`<storage-account>`), with the seal key.
4. **Not needed.** Import each GitHub App key again from its `.pem`. Key Vault does not export a private key
   (switchboard@0.7.0 `docs/deploy.md:231-240`). The vault moved with its keys.
5. **Not needed.** Restore the SQLite file into the new storage account. The storage account moved with the
   Litestream replica. The configuration (version 9) stays.
6. **Done.** Keep the same API app registration, so the audience, the `Switchboard.Relay` role of Sand's identity
   and the `Switchboard.Agent` role assignments stay valid. Add a federated credential for the new managed identity
   (for on-behalf-of), and the new SPA redirect URI.
7. **Done, with a change.** Give the new container app the same user-assigned managed identities
   (`upstreamIdentities`), so that their membership in Azure DevOps stays valid. A user-assigned identity cannot
   move. `sand-ado-mcp-id` stays in `rg-sand` (changed by [ADR 0008](adr/0008-each-product-deploys-alone.md): Switchboard gets its own `switchboard-ado-id`), and Switchboard uses it by its resource ID. Switchboard's own
   identity is the new `switchboard-id`.
8. Add the new `/connect/callback` redirect URI to each upstream OAuth app.
9. Deploy the second step (`deployApp` true) and check `/healthz`, a person's call and an agent sandbox's call.

**Phase 3: move Sand over** (Sand deploy profile, no Sand code change expected). **Done.**

- **Done.** Replace `gateway: "bundled"` with a gateway object. Keep the name `default`, so that the harness
  settings in sandboxes do not change.
- **Done (2026-12-04).** The bundled Switchboard resources in Sand's resource group are removed.
  The Key Vault and the storage account moved, so they are not in this step. Sand's own vault
  (`<sand-key-vault>`) stays in `rg-sand`.
- **Done.** Sand's docs and [contracts.md](contracts.md) changed: sand@0.34.0 `docs/mcp.md` has "Switchboard as the
  gateway" and names `bundled` only as removed in 0.19.0; contracts.md has "Sand → Switchboard".

**Phase 4: Sand's bundled mode.** **Done.** Sand 0.19.0 removes `bundled` (SD-3, changed by ADR 0008). A Sand
profile with `"bundled"` or the field `switchboard` stops Sand's deploy (sand@0.19.0 `CHANGELOG.md`).

**Later** (not in the move):

- **Done.** An own registry, then the GitHub Container Registry (SD-2, switchboard 0.10.0 and 0.14.0).
- **Open.** A custom domain (SD-6) and HA with an SLO (SD-7, SG-36).
- **Partly done.** The list of agent identities (SD-5).
- **Done.** The deploy of the MCP hosts in the POC (switchboard 0.9.0; SG-43 in
  [switchboard-gaps.md](switchboard-gaps.md#7-mcp-hosts)).

## 7. Risks to check before phase 2

- **The seal key.** If it is lost or changed, every person must connect every upstream again. Check the copy with
  `cmp`, as in the 0.2.x migration.
- **Registrations made by discovery.** Switchboard keeps a dynamic client registration for each upstream URL and
  redirect URI, and registers again when either changes (switchboard@0.7.0 `src/discovery.ts:17`). A new host name
  changes the redirect URI. [INFERENCE] A refresh does not register (`src/discovery.ts:61`), so stored connections
  continue to refresh, but each new connection then registers a new client. Test this with Atlassian before the cut.
- **The writer handoff.** A blob lease selects one writer for each storage account. Two deployments with two
  storage accounts would both write. Stop the old one before the new one starts (phase 2, step 2).
- **Engineers' harnesses.** Each person who added the old address by hand must change it. A custom domain before
  the move (SD-6) makes this the last change of address.
- **Cost.** A second Container Apps environment and Log Analytics workspace. At rest, the cost is storage, Key Vault
  operations and the log ingestion.
