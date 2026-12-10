# 0005: Agents are co-workers: one bot for each team and environment

**Status:** Accepted, 2026-12-03.

## Context

- Sand defines an agent identity as an Entra Agent ID, "one for each team and environment"
  ([factory-identity.md](../factory-identity.md), section 2, "Terms in the products").
- [ADR 0004](0004-github-from-sandboxes-through-the-gateway.md) lets the owner of a session select the GitHub
  identity. An `agent:*` session acts as a GitHub App through Switchboard.
- Today one App, `sand-agents-dev` (id 5908635), serves all agent identities (**exists**, Switchboard config version
  9, 2026-12-03). Its installation has all repositories of the account. Switchboard's `agent:*` credential has no list
  of repositories, so each agent identity can reach each repository of the installation.
- Sand's Git proxy already supports more than one App for a host. The Git policy of an identity names its App
  (**partial**, preview, `sand@0.16.3 docs/git.md`). Switchboard selects a credential by an `owners` pattern, so one
  credential entry for each identity works with no code change (**exists**, `switchboard@0.7.0
  docs/mcp-credentials.md`).
- The Teams SDK integration (factory-identity.md, sections 1 and 9, "Evidence") needs a bot name that people can mention in
  Teams. People should see the same name in GitHub and in Teams.
- Where the agent registry lives is open ([AB#15](https://dev.azure.com/nquandt/Platform/_workitems/edit/15)).

## Decision

- **Treat an agent as a co-worker.** An agent gets the access that a person in the same role gets. It gets no more.
- **Make one bot for each team and environment.** A team bot is one name for one set of identities:
  - the Entra agent identity (Sand's agent identity);
  - the GitHub App;
  - the Teams SDK bot.

  For example, `payments-dev` and `payments`. People tag the bot of the team. They do not tag a shared bot.
- **Do not make a bot for each persona.** A reviewer and an implementer are personas of the team bot. A persona can
  show in the text of a comment, for example "payments (reviewer)". It does not get its own App.
- **Let a team bot write only in its team's repositories.** Install the team's App on the repositories that the team
  owns, with "Only select repositories". GitHub then refuses the other repositories.
- **Do not let agents work in another team's space.** Work for another team goes as a request: from agent to agent
  (A2A), or through a person. The other team's bot does the change in its own repositories.
- **Let a team bot read another team's published interfaces, not its source.** These are packages, contracts
  (OpenAPI, proto, MCP schemas) and docs. The build already brings in the packages that a team uses, so the agent can
  read a dependency there when it debugs. For anything else, ask the owner team. Publish what other teams need.
- **Make an organization-wide bot when one is needed.** It is one more bot with a wider installation, as a platform or
  staff engineer has wider access. It is not a special mechanism, and it follows the same rules.
- **Do not add a `service:` owner kind.** Orchestra does not call Switchboard. Its lead sessions are Sand sessions,
  and they reach Switchboard through Sand's relay like any other agent. A service that calls another service calls
  it directly, with its own managed identity and app roles, as Orchestra calls Sand today (`Sand.Service`). The
  direction to Switchboard is the other way: Orchestra can be an upstream of Switchboard (`orchestra__*` tools).
- **Keep development and production apart.** A team has one bot for each environment. `sand-agents-dev` is the
  development bot of the platform team.

## Consequences

- **Switchboard.** Make one `github-app` credential entry for each team identity (`owners: ["agent:<identity>"]`,
  with the team's `appId` and installation). Replace the `agent:*` entry when a second team arrives. A rule for each
  team is not needed for repository access, because GitHub enforces the installation.
- **Sand.** The Git policy of each agent identity names the team's App, so Git pushes and API calls show the same
  bot. Take the "more than one App" support out of preview.
- **Orchestra.** A mention of a team bot in GitHub (`issue_comment` webhook of that team's App) or in Teams routes to
  that team's agent identity. The App that got the event selects the team. A2A requests between team bots need a
  design (not started).
- **AB#10.** Drop its `service:` adapter part. Keep the other part: Switchboard passes the caller facts
  (`x-switchboard-*`) to an upstream, so that the upstream can attribute the person or the agent.
- **Registry.** Something must keep the mapping: team → Entra agent identity → GitHub App and installation → Teams
  bot. This is the "agent definition" of factory-identity.md and the question of AB#15.
- **Now.** Set the installation of `sand-agents-dev` to "Only select repositories": the repositories of the platform
  team.
- **Harder.**
  - Each team needs its own App, private key, installation and Teams bot. A GitHub App manifest flow can automate most
    of it, but a person approves each App.
  - People must know which bot to tag. Name it in the README or CODEOWNERS of each repository.
  - A task that crosses teams is slower, because it needs a request and a second agent. That is the same cost as for
    people, and it is on purpose.
  - Each team must publish what other teams need (packages, contracts, docs). If it does not, the other team's
    agent cannot see it and must ask.

## If a team needs more

Two options, both not built. Use the first one where possible.

1. **A code search tool in Switchboard (preferred).** An organization-wide index of the repositories that their owner teams opt
   in, from GitHub and Azure DevOps. Switchboard serves it as an MCP upstream, with rules, tiers and audit for each
   query. It returns search results and file snippets, not whole repositories. The indexer holds its own read
   credential for GitHub and Azure DevOps. Switchboard calls the index with one shared credential, and its rules
   decide which `user:` and `agent:` owners may search. So the team bots keep their narrow GitHub access. People and
   other harnesses can use it too.
2. **A reader App for a team (`<team>-reader`).** A second GitHub App with `contents: read` only, installed on the
   repositories that the owner teams approve. Use it only when an agent must build or run against another team's
   source. It adds an App, a key and an installation for each team, and GitHub does not record what the agent read.

## Why not read other teams' source

- A team agent needs the interface of another team, not its internals. Code that depends on internals breaks when the
  other team changes them.
- Each repository that an agent reads is untrusted input. Fewer repositories means less risk of prompt injection.
- This costs nothing: an installation token reaches only the repositories of the installation. Reads would need more
  installations.
- A session of a person uses the person's login. It still reads what the person can read. This rule limits only
  agent identities.
