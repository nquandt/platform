# 0011: Sand is for sandboxes; a name is a label, and grouping is opaque labels

**Status:** Accepted, 2026-12-07, by the owner. Follows the README table (Orchestra owns projects and work items) and
[ADR 0007](0007-agent-plane-owns-agents.md) (Agent Plane owns agents).

Status of the build (2026-12-13): built in sand 0.20.0: names are not unique, "Start fresh", and sandbox labels with
filters (sand@0.34.0 `CHANGELOG.md`, 0.20.0).

## Context

- A sandbox name in Sand must be unique among the sandboxes of a person that exist now. A second `platform` gets
  409, and an automatic name gets `-2`. To start fresh with the same name, a person must delete the old sandbox
  (the work is lost) or accept a name that says nothing.
- A sandbox has one chat session. "Start fresh" in a new sandbox is a common need.
- Sessions already have opaque labels (sand `src/contract/session.ts`, `LabelMap`): Sand stores and filters them and
  never interprets them. Sandboxes have none.
- One proposal was that a name groups sandboxes as a "project" in Sand. Projects belong to Orchestra (README). The
  scope of Sand has been unclear before: developers use it directly today, but over time most of them will work
  through Orchestra; Sand and Agent Plane also serve scripts that call agents.

## Decision

1. **Sand is a tool for sandboxes and their sessions.** It has no project, team or work-item concept. A thing that
   gives meaning to a group of sandboxes (a project, a work item, a team) belongs to the product that calls Sand:
   Orchestra, Agent Plane, or a script.
2. **A sandbox name is a label for people, not an identity.** Many sandboxes of a person can have the same name. The
   sandbox ID is the identity. A command that takes a name uses the newest live sandbox with that name, and says so
   when there are more than one; an ID selects any sandbox.
3. **Grouping is opaque labels.** Sandboxes get labels with the same rules as session labels (keys, limits, the
   reserved prefix `sand.`). Sand stores them, shows them, filters on them, and never interprets them. Other
   products put their own meaning in them (for example `orchestra/project=...`).
4. **The web app may show labels and filter on them**, as it filters on the repository and the status today, and it
   may filter on the name. It does not give a label a special meaning, a page or a setting.

## Consequences

- "Start fresh" makes a new sandbox with the same name; the old one stays until it retires or is deleted.
- The Sandboxes view shows a short ID and the start time next to a name that is used more than once.
- A new feature that needs a group (defaults, budgets, reports for a group) is a feature of the calling product,
  not of Sand. Sand gives labels and filters.
- Sand and Agent Plane stay usable without Orchestra: a person or a script can label sandboxes and filter on the
  labels.
