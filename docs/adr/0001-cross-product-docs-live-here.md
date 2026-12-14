# 0001: Cross-product docs live in this repository

**Status:** Accepted, 2026-12-03.

Status of the build (2026-12-13): `nquandt/platform` is a public repository now, as are all product repositories
(`README.md`, "Where things are"). [ADR 0002](0002-work-items-in-azure-boards.md) replaces the "Tracking" part.

## Context

The factory identity proposal was written on 2026-12-02 against Sand 0.10.0, an archived Orchestra v4 checkout,
and no inspection of Switchboard. One day later:

- Sand was at 0.13.0, with a gateway relay to Switchboard.
- Switchboard was at 0.5.0, with rules, profiles and agent callers.
- Orchestra `main` was v5, a rewrite with none of the v4 factory concepts.

A doc that crosses products goes stale fast when it has no home and no pinned citations. No product repository is
the natural owner of a cross-product contract. Outside tools (wikis, doc editors) have no pull request review, and
agents in Sand sandboxes cannot read them without a new connector.

## Decision

- Keep cross-product docs, contracts, ADRs and the roadmap in `nquandt/platform`, a private repository.
- Keep each product's own design in its own repository. Link to it; do not copy it.
- Cite products with a pinned version or commit, and mark each claim as exists, partial or proposed.
- Track the work in one GitHub Project over the four repositories. An issue goes in the repository of the code that
  changes.
- When a product release changes a boundary, update `docs/contracts.md` in the same week.

## Consequences

- A change to a contract needs a pull request here as well as in the product.
- Readers outside Git (for example Microsoft contacts) get a published copy; this repository stays the main copy.
- Orchestra can later track this work itself. That is a separate decision, after Orchestra has gates and documents.
