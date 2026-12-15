# Deploy the platform in a new environment

This guide joins the deploy guides of the products for a new environment (a new tenant or subscription). Each
product keeps its data in its own sqliteless database ([ADR 0017](adr/0017-sqliteless-cutover.md)). The details of
each step are in the product's own docs; this page gives the order, the store setup, and the checks.

The versions to deploy are the versions in [releases.md](releases.md), "Deployed in the POC". That set runs together,
and its checks passed (releases.md, "The store releases and the sqliteless cutover").

## 1. The order

Deploy in this order. A product calls only products that are above it in the list.

| Order | Product | Calls | Deploy guide |
|---|---|---|---|
| 1 | Sand | Switchboard (only with a gateway in the profile) | sand `docs/deploy-new-tenant.md` |
| 2 | Switchboard | Sand (MCP hosts), the upstreams | switchboard `docs/deploy.md` |
| 3 | Agent Plane | Sand | agentplane `README.md`, "Release and deploy" |
| 4 | Footing | Agent Plane | footing `docs/deploy.md` |
| 5 | Orchestra | Sand | orchestra `README.md`, "Release and deploy" |

Sand and Switchboard call each other (the gateway and the MCP hosts). Deploy Sand first with no gateway, then
Switchboard, then deploy Sand again with the gateway in its profile.

## 2. One sqliteless instance for each product

Make one sqliteless instance for each product, with one database. Use the deploy script of `nquandt/sqliteless`
(`deploy/azure/README.md`). Pin the image: the POC runs `ghcr.io/nquandt/sqliteless:sha-f455684`.

```sh
# In a checkout of nquandt/sqliteless. Do this once for each product.
RESOURCE_GROUP=<resource group> LOCATION=<region> NAME=<product> DATABASE_NAME=<product> \
  IMAGE=ghcr.io/nquandt/sqliteless:sha-f455684 ./deploy/azure/deploy.sh
```

The script prints the database URL (`https://<host>/<product>/`) and the token. Keep the token in a secret store; the
instance keeps it only as a Container App secret.

- The instance scales to zero by default (`MIN_REPLICAS=0`). The first request after a sleep restores the database
  from Blob Storage. In the POC, a start with all five databases took about 4 seconds; Sand's database (about 200 MB)
  took most of it.
- The size cap is 512Mi for each database at `SIZE=xsmall` (`MAX_DB_SIZE` changes it). In the POC, Sand's database is
  the largest, at about 200 MB.
- One instance can also hold several databases (`DATABASES=a,b,c`; the POC does this). Then `warden import` into one
  database needs a stop of the whole instance (sqliteless issue 21). With one instance for each product, an import
  stops only that product.

## 3. Deploy each product on its database

Each deploy script reads a profile (JSON, outside the repository; identifiers only, no credentials) and takes the
store from it. The token comes only from an environment variable; the deploy stops with an error when the profile
has a store and the variable is not set.

| Product | Command | Store URL | Token variable |
|---|---|---|---|
| Sand | `bun scripts/deploy-control.ts --config <profile>` | profile `store.url`, or `SAND_STORE_URL` | `SAND_DB_TOKEN` |
| Switchboard | `bun scripts/deploy.ts --config <profile>` | profile `store.url`, or `SWITCHBOARD_STORE_URL` | `SWITCHBOARD_DB_TOKEN` |
| Agent Plane | `bun scripts/deploy.ts --config <profile>` | profile `store.url`, or `AGENTPLANE_STORE_URL` | `AGENTPLANE_DB_TOKEN` |
| Footing | `bun scripts/deploy.ts --profile <profile>` | profile `store.url`, or `FOOTING_STORE_URL` | `FOOTING_DB_TOKEN` |
| Orchestra | `bun scripts/deploy-orchestra.ts --config <profile>` | profile `store.url` | `ORCHESTRA_DB_TOKEN` |

The profile field is `"store": { "url": "https://<host>/<product>/" }`. The environment variable `<PRODUCT>_STORE_URL`
is used only when the profile has no `store`; it keeps the host out of a profile that is in a repository. The
deployed app gets `<PRODUCT>_DB_URL` and `<PRODUCT>_DB_TOKEN`, and no disk for its data. Agent Plane keeps its
`/data` share for the agent registry.

Keep the maximum replicas of each product at 1. The products run their sweeps and serialize their writes in one
process.

A new database is empty: each product makes its schema at the start (each product's CI job `test-sqliteless` runs
its tests on a new database). To move the data of an existing file
store, follow the upgrade note of the product's store release (for example switchboard `docs/upgrades/0.16.0.md` and
sand `docs/upgrades/0.38.0.md`) and the steps in [releases.md](releases.md), "The store releases and the sqliteless
cutover".

## 4. Check the deployment

Do the checks in [testing.md](testing.md) in its order. Then, for each product:

1. `curl https://<app>/v1/version` gives the version of the set.
2. Make one change in the product (for example a Switchboard config version, or a Sand label), restart the revision,
   and read the change again.

## 5. Known limits

- sqliteless issue 18: `affected_row_count` is 0 for a statement with `RETURNING`. The products do not depend on it.
- sqliteless issue 19: a client that stops inside a transaction holds the writer lock for about 40 seconds.
- sqliteless issue 21: an import into one database of a server with several databases needs a stop of the server.
- To go back to the file store, deploy the product with no `store` in the profile and no `<PRODUCT>_STORE_URL`. The
  file store then starts from its own Blob copy; the data written on sqliteless is not in it.
