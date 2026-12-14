# Platform dashboard

The deploys, versions, links, health and compatibility of the products, in one page ([ADR 0009](../docs/adr/0009-platform-dashboard.md)).

- **Deploys** come from the products' release workflows: `POST /v1/deployments` after each deploy.
- **Live status** comes over iroh (`platform/status/1`), only while you look and only from products that are
  awake. The dashboard never wakes a product that has scaled to zero; it shows it as "asleep".
- **Compatibility**: each product's `requires` (from its `GET /v1/version`) against the deployed versions.

| Status | What |
| --- | --- |
| Exists | The app, the status file for the products, tests, the deploy script, the workflow |
| Deployed | The POC in `rg-platform` (`platform-dashboard`, `dashboard-v0.1.3`), with the setup of "First setup" done |
| Exists | The product side in Sand, Switchboard, Orchestra, Agent Plane and Footing (from 0.4.0): each release registers its deploy, and each answers the live status ([releases](../docs/releases.md) has the versions) |

## Compatibility

`GET /v1/version` (no sign-in) gives the version, the API version (`1`), the dashboard's iroh `endpointId` and the
protocol of the live status (`alpn`: `platform/status/1`).

| Product | What the dashboard needs | Version |
| --- | --- | --- |
| Each product | Nothing to run. To show: a registration (`POST /v1/deployments`) from its release workflow. For live status: the status file `platform-status 1` ([`status/platform-status.ts`](status/platform-status.ts)), protocol `platform/status/1` | Sand, Switchboard, Orchestra and Agent Plane since their first public releases; Footing 0.4.0 or later |

No product needs the dashboard: each step of "Register a product" is optional, and a product works when the
dashboard is not there. A change of the status protocol needs a new ALPN, and both sides keep the old one until
each product has moved ([ADR 0009](../docs/adr/0009-platform-dashboard.md)).

## Run it locally

```bash
cd dashboard && bun install && bun run dev    # http://localhost:8080, no sign-in, no live status
```

Register a deploy by hand (dev auth names the product in a header):

```bash
curl -X POST localhost:8080/v1/deployments -H 'x-platform-dev-product: sand' -H 'content-type: application/json' \
  -d '{"product":"sand","version":"0.19.3","url":"https://example.com","links":{"Repo":"https://github.com/nquandt/sand"}}'
```

For live status locally, also set `PLATFORM_DASHBOARD_KEY_FILE=.dev.key`. `bun test` runs the iroh tests on
127.0.0.1 with no relays.

## API

| Path | Who | What |
| --- | --- | --- |
| `GET /healthz` | anyone | `ok` |
| `GET /v1/version` | anyone | the version, and `endpointId`: the dashboard's iroh endpoint ID (for `PLATFORM_DASHBOARD_IDS`) |
| `POST /v1/deployments` | a deploy app with `Platform.Register` | register a deploy (below) |
| `GET /v1/overview` | people | products, their live status, compatibility, recent deploys (JSON) |
| `GET /v1/products/{product}/deployments` | people | the deploys of a product (JSON) |
| `GET /`, `GET /products/{product}` | people | the pages |

The body of `POST /v1/deployments`: `product` and `version` are needed; `url`, `commit`, `runUrl`, `endpointId`
(64 hex), `api`, `requires` (as in `GET /v1/version`) and `links` (name → http(s) URL, at most 20) are optional.

The log (Log Analytics workspace `platform-logs`, `ContainerAppConsoleLogs_CL`) has one line for each registration
(`dashboard: registered <product> <version> (deploy app <app ID>)`), each refused one (`dashboard: registration
refused: <status>: <why>`), and each new live status result (`dashboard: status <product>: awake, ...` or `asleep`).

## Register a product

Each step is optional for the product: without it, the product works as before and does not show on the dashboard,
or shows without live status.

1. **Copy the status file.** Copy [`status/platform-status.ts`](status/platform-status.ts) into the product, for
   example to `src/vendor/platform-status.ts`. Its header has the version of the file.

2. **Add iroh as an optional dependency**: `"optionalDependencies": { "@number0/iroh": "1.2.0" }`. The image must
   be glibc (the `oven/bun` images are Debian). When it is not there, the responder is off.

3. **Start the responder** at startup, without waiting for it:

   ```ts
   import { startStatusResponder } from "./vendor/platform-status.ts";

   const status = startStatusResponder({
     product: "agentplane",
     version: VERSION,
     api: API_VERSION,
     requires: REQUIRES,
     // What the product already knows. Never call another product here: that wakes it.
     checks: () => [
       { name: "store", state: store.ok ? "ok" : "fail" },
       { name: "dependency:sand", state: sand.lastError ? "warn" : "ok", detail: sand.lastError ?? undefined },
     ],
   });
   // On SIGTERM: await status.close();
   ```

4. **Give it a key and the dashboard's ID.** In the product repository's `poc` environment, add the secrets
   `PLATFORM_STATUS_KEY` (`openssl rand -hex 32`; keep it, so the endpoint ID does not change) and
   `PLATFORM_DASHBOARD_IDS` (the `endpointId` of the dashboard's `GET /v1/version`). The deploy gives them to the
   app (the key as a Container Apps secret) only when both are set.

5. **Register from the release workflow**, after the deploy. Keep every setting a secret: in a public repository
   a variable shows in the log, a secret is masked (a step `if` cannot read a secret, so test it in the script):

   ```yaml
   - name: Register with the platform dashboard (optional)
     continue-on-error: true
     timeout-minutes: 3
     env:
       PLATFORM_DASHBOARD_URL: ${{ secrets.PLATFORM_DASHBOARD_URL }}
       PLATFORM_DASHBOARD_AUDIENCE: ${{ secrets.PLATFORM_DASHBOARD_AUDIENCE }}
       PLATFORM_STATUS_KEY: ${{ secrets.PLATFORM_STATUS_KEY }}   # gives the endpoint ID; empty: none
     run: |
       if [ -z "$PLATFORM_DASHBOARD_URL" ]; then echo "not registered"; exit 0; fi
       bun src/vendor/platform-status.ts register --product agentplane --url "$APP_URL" \
         --link "Repo=https://github.com/${{ github.repository }}" \
         --link "Logs=https://portal.azure.com/#@/resource/..."
   ```

   The command takes a token with `az account get-access-token` for `PLATFORM_DASHBOARD_AUDIENCE` (the workflow is
   already signed in as the deploy app). It reads `api` and `requires` from `<url>/v1/version`. It warns and
   exits 0 when the dashboard cannot be reached. `bun platform-status.ts endpoint-id <key>` prints the endpoint ID
   of a key, if you want it in a secret.

6. **Let the deploy app register**: give the product's deploy app the app role `Platform.Register` on the
   dashboard's Entra app, and add its app ID to the registrars: product -> app ID, in the shape of
   [`registrars.example.json`](registrars.example.json). The release reads the `poc` secret `DASHBOARD_REGISTRARS`
   (that JSON); a local deploy reads it from the environment or from `dashboard/registrars.json` (Git ignores it).
   Then redeploy the dashboard.

## First setup (once, by the owner)

1. **Entra app** "Platform dashboard (POC)": app ID URI `api://<client ID>`; an app role `Platform.Register`
   (allowed member type: Applications); "Assignment required" on its enterprise app, and assign the people who may
   look; ID tokens on, with the redirect URI `https://<FQDN>/.auth/login/aad/callback` (the FQDN is known after the
   first deploy).
2. **Deploy app** `platform-deploy`, as for the products (ADR 0008): a federated credential for this repository and
   its `poc` environment (subject `repo:nquandt/platform:environment:poc`; the POC's is named `platform-poc-public`). Contributor of `rg-platform` is enough for it: a release deploys only the app.
   The image is in GHCR (ADR 0016), pushed with the workflow's own token. The owner
   makes the base resources once (and after a change to them) with `bun scripts/deploy.ts --base-only` from
   `dashboard/`, so it needs Owner or Contributor of `rg-platform` (or of the subscription, when the group does not exist yet).
   The image package `ghcr.io/nquandt/platform-dashboard` must be public: the app pulls it with no credential.
3. **Environment secrets** in the `poc` environment: `AZURE_CLIENT_ID` (of `platform-deploy`), `AZURE_TENANT_ID`,
   `AZURE_SUBSCRIPTION_ID`, `PLATFORM_CLIENT_ID` (of the dashboard's app) and `DASHBOARD_REGISTRARS` (step 6 of
   "Register a product"). Make them secrets, not variables: a variable prints in the step header before the
   workflow can mask it. The workflow still reads a variable of the same name when there is no secret.
4. **Deploy**: tag `dashboard-v<version>` (the version in `package.json`; the POC runs `dashboard-v0.1.3`). The workflow `dashboard.yml` tests the tag,
   builds the image `ghcr.io/nquandt/platform-dashboard:v<version>` with GitHub Actions (job `image`, docker buildx with the
   GitHub Actions cache) and pushes it to GHCR, then deploys. A manual run of the workflow redeploys a tag that exists; the `poc` environment accepts only tag refs, so run it
   on the tag: `gh workflow run dashboard.yml -R nquandt/platform --ref dashboard-v<version> -f tag=dashboard-v<version>`.
   Every job runs on a GitHub-hosted runner. No image is built in Azure, and no Azure Container Registry is used.
   By hand: `AZURE_TENANT_ID=<tenant> PLATFORM_CLIENT_ID=<id> bun scripts/deploy.ts --tag dashboard-v<version>` in
   `dashboard/`, signed in with `az` (or put `tenantId` and `clientId` in a profile outside the repository,
   `--config <file>`). The deploy stops if the image is not in GHCR; add `--build local` to build it with the
   local docker buildx and push it (run `docker login ghcr.io` first). The Azure resources are in `infra/main.bicep` (ADR 0010);
   `bun scripts/deploy.ts --dry-run --tag dashboard-v<version>` shows the changes (`az deployment group what-if`) and
   changes nothing.
5. In each product's repository (`poc` environment), set the secrets `PLATFORM_DASHBOARD_URL`,
   `PLATFORM_DASHBOARD_AUDIENCE` (`api://<client ID>`), `PLATFORM_DASHBOARD_IDS` and `PLATFORM_STATUS_KEY` (step 4
   of "Register a product"). Some product workflows still read a variable of the same name when there is no secret.

The dashboard's iroh key is made on its first start, on its file share (`/data/dashboard.key`), so its endpoint ID
stays the same across deploys. If you delete the file, set the new ID in each product's `PLATFORM_DASHBOARD_IDS`.

## How it fits together

```text
release workflow ── POST /v1/deployments (Entra, Platform.Register) ──▶ dashboard (scales to zero)
                                                                           │  SQLite on its file share
person ── Entra sign-in (Container Apps) ──▶ GET / ─────────────────────────┤
                                                                           │ iroh, ALPN platform/status/1,
product (awake) ◀─────────── dial by endpoint ID, 5 s timeout ─────────────┘ only while the page loads
product (asleep): no endpoint → "asleep"; nothing is woken
```
