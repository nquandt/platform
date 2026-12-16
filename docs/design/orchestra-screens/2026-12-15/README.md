# Orchestra screens: the agreed set of 2026-12-15

This folder is a snapshot of the screen drafts that the owner agreed to on 2026-12-15. Do not edit these files. When
the design changes, add a new dated folder next to this one and a "Changes from 2026-12-15" list in its README. Git
then shows the difference between what we agreed and what we decide later.

The files are design canvas artboards (`*.dc.html`, the layout in `canvas.json`). They need the canvas runtime to
render; read them as HTML for the structure, the words and the sample data.

| Screen | File | Build state |
|---|---|---|
| 1. Start page (New thread) | `Main.dc.html` | To build |
| 2. Thread | `Chat.dc.html` | To build (rename and detail levels) |
| 3. Work: board and item flyout | `Board.dc.html` | To build (list or board per person) |
| 4. Ctrl+K and New work item | `Command.dc.html` | To build |
| Sidebar (component) | `Sidebar.dc.html` | To build |
| 5. Inbox | `Inbox.dc.html` | To build |
| 6. Project overview | `Project.dc.html` | To build, as a configurable overview (below) |
| 7. Automations | `Automations.dc.html` | Agreed as direction; not built now |
| 8. Settings layers | `Settings.dc.html` | To build |

## Decisions

1. **Thread, not chat.** A thread is a unit of context. Kinds: quick (a short thread with the project lead), work
   (bound to one work item; the session for that item), run (made by an automation).
2. **One lead per project.** Threads belong to a project. Loose threads go to the personal Workspace project.
3. **Sidebar:** New thread, Inbox, My threads, then each project: Overview, Threads, Work, Automations, Settings. The
   sidebar does not open and close per page.
4. **Inbox:** two panes (a list, and a preview with the context and an inline answer). Tabs: Needs you, Updates,
   All. Snooze (H) and Done (E).
5. **Two settings layers.** Project settings apply to everyone in the project: the tracking mode (threads only,
   simple issues, workflow), the states, the lead model and instructions, the repos and the agent run limits. My
   preferences apply to one person: list or board, grouping, density, thread detail level, Inbox rules and start
   page. Each preference has a default and an optional value per project.
6. **Default tracking mode** of a new project: simple issues. A project changes to workflow when it wants states and
   automations.
7. **Start page:** New thread by default; Overview as a preference.
8. **Work items** open in a flyout, with "Open full page" for long work.
9. **Ctrl+K holds create actions from any page:** new work item, new thread, new automation, save a note to project
   memory. The current page gives the default project.
10. **Automations** (direction, built later): When + If + Then. Scope: a project or a repo. A repo automation can run
    on a schedule. A project shows the automations of its repos as inherited and read-only, and warns about a
    duplicate. A repo automation runs once per event, also when two projects share the repo.

## The configurable overview

The Overview page is not one fixed page. It is a layout of panels that comes from a JSON document, so that a person
can share it, and the project lead can write it with the person.

- **Layers.** Orchestra has a built-in default. A project can set its own default for all members. A person can set
  an overview for one project or for all projects. The most specific one applies: person and project, then person,
  then project, then built-in.
- **Shareable.** The overview is a JSON document. A person can copy it, paste it, export it to a file and import it.
  A project owner can make a personal overview the project default.
- **Made with the lead.** The person asks the lead, for example "show me the failed runs and the PRs that wait for
  me first". The lead writes a new overview document. The person sees a preview and accepts or rejects it. The lead
  can only use the panel types that exist; Orchestra checks the document against the schema.
- **Panels** (first set): ask-the-lead box, threads (mine or everyone, filter by kind and state), work in flight
  (agent runs and PRs), work items (a saved filter), Inbox items, repo health (CI, live version, open PRs),
  automations today (when automations exist), project memory notes, and a text note.

A sketch of the document:

```json
{
  "version": 1,
  "name": "Release focus",
  "columns": 2,
  "panels": [
    { "type": "ask-lead", "span": 2 },
    { "type": "threads", "who": "mine", "kinds": ["work", "quick"], "limit": 6 },
    { "type": "in-flight", "show": ["runs", "pull-requests"] },
    { "type": "work-items", "title": "Ready for an agent", "filter": { "status": "ready", "labels": ["agent"] } },
    { "type": "repo-health", "repos": "all" }
  ]
}
```
