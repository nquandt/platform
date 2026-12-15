# 0018: Sand signs the facts of each relayed call; Switchboard checks the signature

**Status:** Proposed, 2026-12-15. Closes the gap "the headers are trusted, not proved" of
[contracts.md](../contracts.md) ("The gap (partial)") and [factory-identity.md](../factory-identity.md) §8
(Sand → Switchboard). Stage 1 work (roadmap items 6 and 8). Keeps [ADR 0015](0015-one-identity-model.md): this is
not a signed chain and not a token service. One hop signs the facts that it already sends.

## Context

Citations are `path:line` in sand 0.39.0 (`785992c`) and switchboard 0.16.2 (`be55f75`).

- **Sand sends its facts as plain headers.** The relay sets `x-sand-principal`, `x-sand-user`, `x-sand-sandbox`,
  `x-sand-session`, `x-sand-labels`, `x-sand-request-id` and `x-sand-policy` (sand `src/control/relay.ts:103-111`),
  on the gateway path (`src/control/service.ts:2276-2285`) and on the service relay (`:2113-2121`). A parallel change
  adds `x-sand-profile`, the fixed Switchboard profile of the session. The sandbox cannot set these headers: only the
  allow list `RELAY_REQUEST_HEADERS` passes (`src/control/relay.ts:20`).
- **Switchboard proves only the caller.** The sand adapter checks an Entra app token with the app role
  `Switchboard.Relay` and an `azp` equal to `SWITCHBOARD_SAND_APP_ID` (switchboard `src/auth.ts:186-198`,
  `src/main.ts:134`). Then `sandCaller` takes every header as it is (`src/auth.ts`, `sandCaller`). The owner from
  `x-sand-principal` selects whose connections a tool call uses.
- **The token is not bound to the request.** A managed identity token lasts hours and is valid with any headers. Entra
  cannot put our claims in it.
- **Sand's identity is a user-assigned managed identity** (sand `infra/control.bicep:235`, `:406`). Any Azure
  resource to which it is attached can get a token of it.
- **Egress tickets do not reach Switchboard.** The ticket of Sand 0.32.0 is sealed with Sand's own seal key and is
  accepted only on Sand's own paths (sand `src/control/egress-ticket.ts:20-22`, `:111-119`). It proves a sandbox to
  Sand, not a call to Switchboard.
- **Switchboard runs one replica** (switchboard `infra/switchboard.bicep:390`) and scales to zero.

### Threat model

- **Who can hold the role.** An Entra administrator, or an owner of Switchboard's API app, assigns
  `Switchboard.Relay`. Today only Sand's managed identity has it (switchboard `docs/deploy.md`, "After the deploy:
  Sand"). The docs say "any caller with the role"; the code is stricter: a second app with the role gets 401, because
  its `azp` is not Sand's.
- **What a token of Sand's identity can do today.** Its holder can name any owner (`user:` or `agent:`), sandbox,
  session, labels, policy and profile. Switchboard then calls tools with that owner's stored connections. Rules that
  match `sand.sandbox`, `sand.session` or `label.*` match what the holder writes. Holders are: the Sand control
  plane; any resource to which a person with rights on the identity attaches it; anyone who copies a token from a log
  or a trace. An `agent:` owner's `entra` upstreams still need a real token of that agent (`x-switchboard-upstream-token`
  is checked); stored OAuth and secret connections do not.
- **A faulty relay.** A second relay with Sand's identity (a test deployment, a tool that reuses the identity) sends
  facts that no session has. A bug in Sand that computes the wrong facts is not caught by any option below: Sand signs
  what it computes. Tests cover that.
- **Out of scope.** A compromised Sand control plane (it holds the key and can sign anything), a compromised Entra
  tenant or Switchboard, and the development mode `SWITCHBOARD_DEV_AUTH=1`, which trusts headers with no token.

## Options

| | (a) Signed assertion for each call | (b) Introspection: Switchboard asks Sand | (c) Mutual TLS |
| --- | --- | --- | --- |
| What it proves | The process that holds Sand's signing key made these exact facts for this audience in the last 60 s, once | The named sandbox and session exist now, with that owner | The TLS client holds Sand's certificate |
| What it does not prove | That Sand's facts are right (a Sand bug) | That this call came from that sandbox: a token holder can name any real sandbox | Anything about the headers: the facts are still plain text |
| Cost | Code in both products; one Key Vault secret (Sand has a vault) | A Sand route and an app role for Switchboard; a Switchboard identity token | Certificates in both products; client certificates on the Container Apps ingress |
| Latency | Sign and check under 1 ms each. A key fetch only at a cold start or a new key | One call to Sand for each relayed call (5 to 50 ms), or a cache that weakens it | A handshake on a new connection only |
| Key rotation | A key ID (`kid`); the key set lists the old and the new key for an overlap | None new | Certificate renewal on both sides, and a trust list in Switchboard |
| Failure mode | A bad or missing assertion: 401 with a reason code. Keys cannot be fetched: refuse in `require` mode | Sand slow or down: every sand call to Switchboard fails or waits | An expired certificate stops every call |

Rejected variants: a shared HMAC key (Switchboard could then forge, and a second secret must be shipped), and a Key
Vault key that signs each call (a network call and a charge on every request).

## Decision

1. **Use option (a).** It needs no call back to Sand on the hot path. It moves the trust from "anyone with a token
   of Sand's identity" to "the Sand process that holds the key", and it binds the facts to one request. Keep the Entra
   token check as it is: the assertion is a second, separate proof.
2. **The assertion.** A compact JWS in the header `x-sand-provenance`. Header: `alg: ES256`, `typ: sand-relay+jwt`,
   `kid`. Claims:

   | Claim | Value |
   | --- | --- |
   | `iss` | The public URL of the Sand control plane |
   | `aud` | The `auth.audience` of the gateway or relay entry (for Switchboard, its API app ID URI) |
   | `iat`, `exp` | `exp` = `iat` + 60 s |
   | `jti` | A random ID, new for each call |
   | `rid` | The value of `x-sand-request-id` |
   | `sub` | `x-sand-principal` |
   | `usr`, `sbx`, `ses`, `prf` | `x-sand-user`, `x-sand-sandbox`, `x-sand-session`, `x-sand-profile`; absent when the header is absent |
   | `lbl`, `pol` | SHA-256 (base64url) of the exact value of `x-sand-labels` and `x-sand-policy` |

   Hash the exact header bytes, so that no side must canonicalize JSON. When ADR 0015's ID-2 adds `x-owner`,
   `x-actor` and `x-via`, add them as claims in the same release.
3. **Sand signs every relayed call with identity headers.** `setRelayFacts` adds the assertion on both paths (gateway
   and service relay). Receivers other than Switchboard may ignore it until they adopt it. The sandbox can never send
   `x-sand-provenance`: it is not on the allow list, and it goes on the reserved list of a gateway key header.
4. **Key storage.** An EC P-256 private key in Sand's Key Vault, as a secret that the deploy creates when it is
   missing, mapped into the control plane as the seal key is (`SAND_RELAY_SIGNING_KEYS`, a JWK set). Sand signs in
   memory; no per-request Key Vault call. A local Sand with no secret makes a key at start and keeps it in memory.
   No key is in a repository or an image.
5. **Key set.** Sand serves the public keys, with no sign-in, at `GET /.well-known/sand-relay-keys`. Switchboard
   fetches the set from the issuer it is configured with (`SWITCHBOARD_SAND_ISSUER`), keeps it in memory, and fetches
   again only for an unknown `kid` (at most once in 30 s).
6. **Rotation.** The deploy can add a new key. A new key is published at once and signs only after 1 hour, so every
   Switchboard has it before the first assertion with it. The old key stays in the set until the next rotation.
   Rotate every 90 days, and at once on any suspicion.
7. **Switchboard's check**, in the sand adapter after the token check: the signature with a key of the set, `alg`
   ES256 only, `typ`, `iss`, `aud` (one of its audiences), `exp - iat` ≤ 60 s, the time with 30 s of skew, and each
   claim equal to its header (absent where the header is absent). A seen `jti` is refused until its `exp` plus the
   skew. The `jti` cache is in memory, since Switchboard runs one replica; a restart opens at most 90 s of replay.
   Move it to the store before Switchboard runs more replicas.
8. **Reason codes.** `provenance_missing`, `provenance_invalid` (signature, `typ`, `iss`, `aud`, time),
   `provenance_mismatch` (a claim and a header differ), `provenance_replayed`, `provenance_keys_unavailable`. Each
   refusal is a `request.denied` audit record with the code. The answer is 401 and names only the code.
9. **Staged rollout**, by the Switchboard setting `SWITCHBOARD_SAND_PROVENANCE`:
   - `off`: no check (the value when `SWITCHBOARD_SAND_ISSUER` is not set);
   - `log` (the default when the issuer is set): check, record each failure with its reason code, and accept;
   - `require`: refuse each failure.

   Sand ships first; Switchboard ignores the header until it checks it. Run `log` in the POC until a week has no
   failure, then set `require`. A later Switchboard release makes `require` the default.

## Work items

In this order. Each is one pull request in one repository.

1. **sand: sign the relay facts (`x-sand-provenance`) and publish the key set.**
   - Build: a new `src/control/relay-assertion.ts` (sign, key set, active key by activation time); `RelayFacts`
     gets `audience` and `setRelayFacts` adds the header (`src/control/relay.ts`); both relay paths in
     `src/control/service.ts`; the route `GET /.well-known/sand-relay-keys`; `x-sand-provenance`, `x-sand-policy`
     and `x-sand-profile` on `RESERVED_HEADERS` (`src/contract/gateway.ts`); the Key Vault secret and its mapping
     (`scripts/deploy-control.ts`, `infra/control.bicep`); a rotate option of the deploy.
   - Tests: `test/relay-assertion.test.ts` (claims, 60 s expiry, a new `jti` each call, hashes of the exact header
     values, the key chosen by activation time); `test/relay.test.ts` and `test/gateway.test.ts` (the header on both
     paths; a sandbox-sent `x-sand-provenance` is dropped; no header for a gateway with no identity headers); the key
     route shows only public keys.
   - Docs: `docs/mcp-design.md` and `docs/mcp.md` (the header and the claims), `docs/service-callers.md` (the relay),
     `docs/stable-surface.md`, `docs/upgrades/unreleased.md`.
   - CHANGELOG: "The relay signs its facts for each call (`x-sand-provenance`, ES256, 60 s) and serves its public
     keys at `/.well-known/sand-relay-keys`."
2. **switchboard: check `x-sand-provenance` in the sand adapter.**
   - Build: the check of decision 7 in `src/auth.ts` (`SandRelayAuth`, `sandCaller`); the key set fetch and the
     `jti` cache; the settings `SWITCHBOARD_SAND_ISSUER` and `SWITCHBOARD_SAND_PROVENANCE` (`src/main.ts`,
     `src/startup.ts`); the reason codes in `src/audit.ts`; the settings in `scripts/deploy.ts` and
     `infra/switchboard.bicep`.
   - Tests: `test/caller-headers.test.ts` and `test/mcp.test.ts`, with a test key set: a valid assertion; each reason
     code; each claim changed alone; a replay; a clock 31 s off; `log` accepts and records, `require` refuses, `off`
     reads nothing; the direct, agent and dev adapters ignore the header.
   - Docs: `docs/design.md` (the sand interface), `docs/deploy.md` ("After the deploy: Sand": the issuer and the
     mode), `README.md` configuration, an upgrade note in `docs/upgrades/`.
   - CHANGELOG: "The sand adapter checks Sand's signed facts (`x-sand-provenance`): `SWITCHBOARD_SAND_PROVENANCE`
     `log` by default, `require` to refuse."
3. **platform: the contract and the identity docs.** After items 1 and 2 are released and `require` is set in the
   POC.
   - Build: [contracts.md](../contracts.md), "The gap (partial)": replace it with the proof and the pinned versions;
     correct "any caller with `Switchboard.Relay`" to "a token of Sand's identity". [factory-identity.md](../factory-identity.md)
     §8, Sand → Switchboard: status "Done", with the versions. This ADR's status and the row in
     [README.md](README.md).
   - Tests: before the merge, `rg x-sand-provenance` finds the header in both products' `src/` at the cited
     versions.
   - CHANGELOG: none (this repository has no CHANGELOG); the commit says "docs: Sand to Switchboard provenance is
     proved (ADR 0018)".

## Consequences

- **Sand** holds one more key and serves a public key set. Each relayed call costs one ES256 signature.
- **Switchboard** trusts a sand caller only when the token and the assertion both hold. A copied token is no longer
  enough, and a copied assertion is good for one call within 60 s.
- **Other receivers** of the service relay (Agent Plane output tools, Orchestra) can adopt the same check later with
  no change in Sand.
- **Harder.**
  - Two keys to run in Sand: the seal key and the signing key. A lost signing key stops all sand calls in `require`
    mode until a new deploy.
  - Clock skew between the two products matters; 30 s is the margin.
  - A new `x-sand-*` fact must be added to the claims in the same release, or it is trusted without proof.
    Switchboard's tests must fail for a header that has no claim.
