# 0014: Package feeds and registries are credentialed routes; the credential stays in the control plane

**Status:** Proposed, 2026-12-09. Follows [ADR 0006](0006-private-work-is-the-person-shared-work-is-the-agent.md)
(the owner of the work selects the identity) and [ADR 0011](0011-sand-is-for-sandboxes.md) (no projects in Sand;
profiles and labels). The design is sand `docs/package-feeds.md` (Sand PR "docs: package feeds and registries").

Status of the build (2026-12-13): still proposed, but most of the non-OCI part is built in Sand. Slices 1, 2, 3 and 5
(the catalog, `/feeds/forward`, the `managedIdentity` and `secret` sources, client settings) are in 0.24.0. Since
0.25.0 a sandbox gets each feed that it may use with no selection (the profile key `feeds` and `--feed` are
deprecated), and Sand refuses write methods with `405`. Since 0.27.0 the Docker host of an Azure sandbox has the feed
rules of its sandbox. Not built: OCI (slices 4 and 6) and publish (slice 7). Source: sand@0.34.0
`docs/package-feeds.md`, "What is built".

## Context

- **Sandboxes must reach private feeds.** Engineers' sandboxes first, agent sandboxes next. A typical organization
  has an Azure Artifacts NuGet feed and an npm feed in Azure DevOps, private images in GHCR, one ACR for each team
  (Entra auth preferred), perhaps GitHub Packages, and public registries (npmjs, nuget.org).
- **The rule of Sand.** A sandbox holds no credential (sand `docs/git.md`, "The rule"). An agent must never read
  a feed token. Today a sandbox has no way to reach a private feed without a token in a file of the sandbox.
- **Sand already has the parts.** The egress layer of both backends applies rules that match a host, a path and a
  method, set headers, and send a request to a different address (`RequestRule` in sand `src/contract/backend.ts`;
  the local proxy `src/proxy/proxy.ts`; the Azure egress policy `Transform` and `Rewrite` actions in
  `src/backends/azure.ts`). The Azure API forward path (`/azure/forward`) already uses this: the sandbox calls the
  real host, the egress layer sends the request to the control plane, the control plane adds the credential.
  Both backends already trust a proxy CA in the sandbox for the hosts that have rules.
- **Feeds are the same shape.** NuGet v3, npm, PyPI and Maven are HTTPS reads of a host and a path prefix with one
  header (Bearer or Basic). OCI registries add one token endpoint (the realm). Many feeds send the content as a
  redirect to a signed storage URL that needs no header. Facts and sources are in the design.
- **Rewriting URLs breaks clients.** A Sand URL such as the Git proxy's (`<control>/git/...`) does not work for
  feeds: the NuGet service index and the npm package documents carry absolute URLs of the real host, and npm
  writes the URL into `package-lock.json`.
- **Image pulls are not in the sandbox.** `dockerd` pulls. On Azure it runs in the Docker host sandbox, behind that
  sandbox's egress policy. On the Docker backend it is the engine of the person's computer, behind no Sand egress
  (sand `docs/docker-design.md`, "Gap: image pulls").

## Decision

- **A feed is a credentialed route.** A deployment has a feed catalog (`SAND_FEEDS`, deploy profile key `feeds`).
  Each entry has a kind (`nuget`, `npm`, `pypi`, `maven`, `oci`, `http`), the real URL, and a credential for each
  owner kind. From the kind and the URL Sand derives the host and path match, the header form, the redirect hosts
  and the client settings. A new feed of a known kind is configuration only. A new kind is a small table in Sand.
- **Clients use the real URLs.** The egress layer of the sandbox (the local proxy, or the Azure egress policy)
  sends a matching request to the control plane (`/feeds/forward`), with the sandbox token, as for `/azure/forward`.
  The control plane checks the feed, adds the credential and sends the request on. Repositories that already name
  a feed in `NuGet.config` or `.npmrc` work with no change. Lockfiles keep the real URLs.
- **The control plane does not follow redirects.** It gives a redirect to a signed content URL back to the client.
  The content goes from the storage host to the sandbox directly. The egress allows the redirect hosts of the kind.
- **OCI: ACR uses a token route; other registries use a full route.** For ACR the control plane answers the realm
  request with a short pull token for one repository (validated 2026-12-09: the token reads only that repository).
  `docker`, `crane`, `helm` and `oras` in the sandbox, and `dockerd` in the Azure Docker host, use the normal flow.
  On the Docker backend the broker gives that token to the engine in `X-Registry-Auth`. GHCR's realm returns the
  credential itself as the token, so it must never reach a sandbox: every GET/HEAD to `/v2/<owner>/` and the realm
  go through the control plane, and the sandbox gets a placeholder token. On the Docker backend GHCR images come
  through an ACR cache rule. Details: Sand `docs/package-feeds.md` §4.2 and §9.
- **The owner of the work selects the credential (ADR 0006).** Person work uses the person's own login where the
  feed accepts it (Azure Artifacts: the existing `sand login azure-devops` token; ACR: the person's Entra token).
  Agent work uses a credential of the deployment (a managed identity; a GitHub App if GitHub permits it) and only on
  cloud compute. Where a feed accepts no personal grant that Sand can hold (GHCR, GitHub Packages today), the
  catalog can name a **shared read credential** (a Key Vault secret) for person work. The catalog must mark it
  `shared`, and its access must be read of packages that each allowed user can read anyway.
- **Read only.** The route permits `GET` and `HEAD`. Publish is a later, separate access with an audit record for
  each write, as a Git push.
- **Selection only narrows.** The catalog is the outer limit. An agent identity has a list of feeds. A profile or
  `sand new --feed` selects feeds; catalog entries with `default: true` apply to each sandbox. The policy of a
  session (`policy.feeds`, R-15) narrows further. Sand never widens.
- **Consolidate feeds where the feed service can.** We recommend that the operators use upstream sources (Azure
  Artifacts) and pull-through cache rules (ACR) to put public and GHCR content behind fewer routes. This is
  configuration of the feed services, not of Sand.

## Consequences

- **Sand.** New: the feed catalog and its checks, `/feeds/forward` and `/feeds/oci-token` in the control plane,
  feed rules in the rule table (both backends), a scoped token for the Docker host, `X-Registry-Auth` in the
  broker, and client settings writers. Six small slices; see the design.
- **Control plane load.** Metadata requests pass the control plane. Content goes direct when the feed redirects.
  A feed that does not redirect streams its content through the control plane. Measure it in the validation.
- **Agent Plane.** The run policy gets `feeds`, computed as for `git` (each level only narrows).
- **Operators.** Configuration only, after the slices: the catalog, one managed identity with read access in each
  feed and registry (it is a user in Azure DevOps), and a Key Vault secret only for a feed that needs one.
- **Harder.**
  - A shared read credential for GHCR is a deployment secret. It is not the person. We accept it for read of
    organization packages only, and the audit records the person.
  - TLS interception of feed hosts: each client in the sandbox must trust the proxy CA. The base image does this
    for Node, Python, Git and the system store. A client with its own trust store needs a setting.
  - A feed host that the egress cannot match by host and path prefix (one host, many tenants, no prefix) cannot
    have a route.

## Update (2026-12-14)

The selection behavior in the [Decision section](#decision) is superseded for credentialed feeds. Since sand@0.25.0, a
sandbox gets each feed with a credential it may use; selection is not required for those feeds. The profile key `feeds`
and `sand new --feed` are deprecated since sand@0.25.0, remain accepted, and affect public feeds only.
The session policy still narrows the set. Source: sand@0.25.0 `CHANGELOG.md`, "0.25.0"; sand@0.31.0
`CHANGELOG.md`, "0.31.0" (help).

As of sand@0.34.0, OCI (slices 4 and 6) and publish (slice 7) are not built. Source: sand@0.34.0
`docs/package-feeds.md`, "What is built".
