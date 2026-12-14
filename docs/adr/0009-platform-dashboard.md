# 0009: A platform dashboard: products register their deploys and answer for their status over iroh

**Status:** Proposed, 2026-12-05. Extends [ADR 0001](0001-cross-product-docs-live-here.md) (this repository gets
code: `dashboard/`) and follows [ADR 0008](0008-each-product-deploys-alone.md) (the dashboard deploys alone, in
`rg-platform`).

Status of the build (2026-12-13): built and deployed (`dashboard/`, dashboard-v0.1.3), but the ADR is still proposed.
All five products register their deploys and run the status responder (the `PLATFORM_DASHBOARD_URL` step in the
release workflow of sand, switchboard, orchestra, agentplane and footing; `platform-status.ts` in each). The
dashboard has no registry of its own: its image is in GHCR ([ADR 0016](0016-images-in-ghcr.md)).

## Context

- Each product releases alone on a tag and answers `GET /v1/version` with its version, its API version and
  `requires`, the lowest version of each product it calls (for example agentplane@0.4.1 `src/api.ts:44,661`).
- What is deployed is in a hand-written table in [releases.md](../releases.md), which goes stale after each release.
- There is no one place for the links of each deployment (app, logs, repository, workflow run), its health, or a
  check of the compatibility matrix against what is deployed.
- The products scale to zero, or are meant to. A dashboard that polls `GET /v1/version` or `/healthz` wakes each
  product on each poll, so nothing would ever scale to zero.
- Sand and Switchboard already use iroh between their own parts (sand@0.19.4 `link/`, ALPN `sand/terminal/1`;
  switchboard@0.10.2 `tunnel/`, ALPN `switchboard/mcp-host/1`), with the n0 preset, endpoint IDs from a key in Key
  Vault, and dials by endpoint ID.

## Decision

1. **The dashboard is in this repository**, in `dashboard/`, and deploys alone: `rg-platform`, its own registry,
   identity, storage and deploy app (`platform-deploy`), released on a tag `dashboard-v<version>`. It scales to
   zero.
2. **A deploy registers itself.** After a deploy, the product's release workflow sends `POST /v1/deployments`: the
   version, the commit, the workflow run, the URL, the status endpoint ID, `api` and `requires` (from its
   `GET /v1/version`), and its links. The caller is the product's deploy app, app-only, with the app role
   `Platform.Register` on the dashboard's Entra app. The dashboard maps each deploy app to one product; a deploy
   app cannot register another product. A deploy is rare, so it may wake the dashboard.
3. **Live status goes over iroh, and only while both are awake.** Each product may run an iroh endpoint with the
   ALPN `platform/status/1`. When a person opens the dashboard, the dashboard dials each product by endpoint ID and
   waits at most 5 s. A product that has scaled to zero has no endpoint, so the dial fails and the dashboard shows
   it as "asleep": iroh traffic is not HTTP ingress, so it wakes nothing. The product answers only the endpoint
   IDs in its `PLATFORM_DASHBOARD_IDS`.
4. **The status is optional in every product.** The product side is one file,
   [`dashboard/status/platform-status.ts`](../../dashboard/status/platform-status.ts), which the product copies. It
   is off when its settings are missing, when `@number0/iroh` (an optional dependency) is not installed or cannot
   load, or when it cannot bind; it never throws and the product does not wait for it. The registration step uses
   `continue-on-error` and runs only when the repository has the variable `PLATFORM_DASHBOARD_URL`. A product works
   the same with no dashboard.
5. **A check reports what the product already knows.** The status reply has checks (`ok`, `warn`, `fail`), for
   example the state of the store, or the result of the last call to another product. A check must not call
   another product, because that call would wake it.
6. **People sign in with Entra**, through Container Apps authentication. Only people assigned to the dashboard's
   Entra app can sign in.

## Consequences

- This repository has code and a workflow. Docs keep their rules; code in `dashboard/` follows the products' rules
  (Bun, tests, a release on a tag).
- Each product that wants to appear: copies `platform-status.ts`, adds `@number0/iroh` as an optional dependency,
  starts the responder, adds a status key (the `poc` environment secret `PLATFORM_STATUS_KEY`) and the dashboard's
  endpoint ID (the variable `PLATFORM_DASHBOARD_IDS`), and adds the registration step to its release workflow. Its deploy app gets the role
  `Platform.Register`. These are small changes, one pull request in each product.
- The status protocol is a contract: a change to `platform/status/1` needs a new ALPN, and both sides keep the old
  one until each product has moved.
- The dashboard cannot tell "scaled to zero" from "down": both are "asleep". The deploy history and the last
  successful status tell the rest.
- The dashboard depends on n0's relays and DNS discovery, as Sand and Switchboard do. If they are down, the
  dashboard shows each product as asleep; nothing else breaks.
- [releases.md](../releases.md) "Deployed in the POC" can be replaced by the dashboard once each product
  registers.
