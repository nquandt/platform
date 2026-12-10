# 0010: One deploy shape for each product: Bicep for the resources, a Bun script that drives it

**Status:** Accepted, 2026-12-06. Follows [ADR 0008](0008-each-product-deploys-alone.md) (each product deploys
alone). It does not change who owns which resource.

## Context

Each product deploys alone (ADR 0008), but the five deploys have three shapes:

| Product | Resources | Driver | Dry run | Driver tests |
| --- | --- | --- | --- | --- |
| Sand 0.19.7 | Bicep: `infra/control.bicep` (507 lines) | Bun: `scripts/deploy-control.ts` (898 lines), profile JSON outside the repository | no | `test/deployment-config.test.ts` |
| Switchboard 0.11.1 | Bicep: `infra/switchboard.bicep`, `infra/acr-pull.bicep` (420 lines) | Bun: `scripts/deploy.ts` (915 lines), profile JSON | `--dry-run` | `test/deploy.test.ts` |
| Orchestra 5.2.0 | Mostly imperative `az ... create` calls; two inline templates (environment, PostgreSQL) | Bun: `scripts/deploy-orchestra.ts` (841 lines), profile JSON | `--dry-run` | `test/deploy-orchestra.test.ts` |
| Agent Plane 0.7.2 | Imperative `az ... create` calls | Bash: `scripts/deploy-poc.sh` (205 lines), environment variables | no | none |
| Dashboard 0.1.1 | Imperative `az ... create` calls | Bash: `dashboard/scripts/deploy-poc.sh` (187 lines), near copy of Agent Plane's | no | none |

The most common shape is **Bicep for the Azure resources and a Bun script that drives it** (Sand and Switchboard in
full, Orchestra for the driver). Problems with the other shapes:

- An imperative script must check each resource before it makes it ("show, then create"). Bicep is declarative and
  safe to run again, and `az deployment group what-if` shows a change before it happens.
- A Bash script needs Git Bash on Windows and `MSYS_NO_PATHCONV=1`. The owner deploys from Windows. Each product
  already needs Bun, so a Bun driver adds nothing to install.
- A Bash script has no unit tests. The Bun drivers test the profile merge and the plan.
- A person who knows one deploy cannot read the next one.

Bicep cannot do all of a deploy. Entra app registrations, federated credentials, Graph permissions, Key Vault secret
values and image builds stay in the driver. (The Microsoft Graph Bicep extension exists, but the owner signs in as an
external Microsoft account, and a script step is easier to check.)

## Decision

Give each product's deploy the same shape:

1. **`infra/main.bicep`** (more modules if needed) declares every Azure resource in `rg-<product>`: the environment,
   the app, the identities, the role assignments in the group, the registry, the storage, the vault and the log
   workspace. Secret values do not go in a template parameter file in the repository.
2. **`scripts/deploy.ts`**, run with Bun, is the driver. It reads a profile JSON from outside the repository
   (defaults < profile < flags; an unknown field is refused; no credential in the profile), does the steps that
   Bicep cannot do (Entra, secrets, the image), then runs `az deployment group create` on `infra/main.bicep`.
3. The driver takes **`--dry-run`**: it prints the plan, calls nothing that changes Azure, and runs
   `az deployment group what-if` when it can sign in.
4. The release workflow runs the driver: `bun scripts/deploy.ts --config <profile> --image-tag v<version>`, with the
   profile from the `poc` environment (as Switchboard does now).
5. Each driver has tests of its profile merge and its plan.
6. Do not share driver code between products with a package. ADR 0008 keeps the products apart. Keep the shape and
   the flag names the same; copy small helpers.

## Consequences

| Product | Work | Risk |
| --- | --- | --- |
| Switchboard | Rename `infra/switchboard.bicep` to `infra/main.bicep` (optional); add `what-if` to `--dry-run`. | Low |
| Sand | Rename the driver to `scripts/deploy.ts` and the template (optional); add `--dry-run`. | Low |
| Orchestra | Move the imperative `create` calls (group content, identity, registry, storage, vault, app) into `infra/main.bicep`. | Medium: the live resources must match the template; run `what-if` first |
| Agent Plane | Replace `deploy-poc.sh` with `infra/main.bicep` and `scripts/deploy.ts`; tests. | Medium: the file share mount and the storage key |
| Dashboard | Same as Agent Plane (the scripts are near copies; do both together). | Medium |

- Do each move as its own pull request in its product, and release it in a normal batch. Before the first deploy
  with the new template, run `what-if` against the live group and expect no deletes.
- Harder: a Bicep template is one more language to read. Easier: one deploy to learn, a preview before each change,
  and no Bash on Windows.
