# 0017: Each product's SQLite store moves to sqliteless, through a Hrana client

**Status:** Accepted, 2026-12-14. Done in the POC on 2026-12-15: Orchestra 5.8.0, Footing 0.10.1, Agent Plane 0.13.1,
Switchboard 0.16.1 and Sand 0.38.1 run on the shared sqliteless instance ([releases.md](../releases.md)). The
deployment for the work group (one instance for each product) is not done yet. It replaces the
store handoff library (`packages/handoff`) as the platform direction; the library gets bug fixes only until no
product uses it.

## Context

- Each product keeps its own SQLite file and replicates it with Litestream to Blob Storage. The shared handoff library
  adds a Blob lease for one writer, a write gate, the last sync at a stop and a handover record.
- Each product connects the library in its own way. Each restart risk, each legacy import and each proof on real
  Azure Blob Storage was done again for each product (2026-12-14: Agent Plane and Footing).
- `nquandt/sqliteless` serves SQLite databases over the Hrana protocol, with scale to zero. The Orchestra trial
  (orchestra #27) ran the full Orchestra test suite against it. A query costs about 1 to 25 ms
  ([open-items.md](../open-items.md), "The sqliteless trial again"). The control-plane apps have low traffic, so this
  cost is acceptable.

## Decision

1. **One boundary.** Each product reaches its database only through a Hrana client (TypeScript, .NET or another
   language). The product has no Litestream, no lease and no replica code of its own.
2. **One place to fix.** A store defect is fixed in `nquandt/sqliteless` (an issue there), not in a product.
3. **Two deployment shapes.** The deploy of each product takes the Hrana URL and the credential as values:
   - a POC deployment set can share one sqliteless instance between all its products, to save money;
   - a work group deployment runs one sqliteless instance for each product, kept separate.
4. **Later scale.** A hosted libSQL service, or a larger SQL server, replaces sqliteless by a change of the
   connection only. No product uses PostgreSQL now.

## Cutoff versions

The last versions on the handoff library: Sand 0.37.0, Switchboard 0.15.0, Agent Plane 0.12.0, Orchestra 5.7.0 and
Footing 0.9.0 (all in the POC on 2026-12-14).

## Before the first migration

- Fix the connection resets at a stop (sqliteless issue 14). The trial had 3 resets in 5467 calls.
- Find the code that makes many queries in one request, and use a batch or one statement.
- Check that a .NET Hrana client is good enough before a .NET product moves.
- Migrate one product first (Orchestra, from the trial), restart it in the POC, then the other products one at a
  time. Each product needs a one-time import of its current database.
