# platform

Cross-product docs, decisions and the roadmap for Sand, Switchboard, Orchestra, Agent Plane and Footing, and the
platform dashboard.

Each product keeps its own design in its own repository. This repository holds only what crosses a product
boundary: the contracts between the products, the decisions that bind more than one product, and the plan of the
work that needs more than one product.

| Product | Repository | What it owns |
| --- | --- | --- |
| Sand | [nquandt/sand](https://github.com/nquandt/sand) | Sandboxes, sessions, harnesses, inference, Git and identity proxies, the relays to gateways |
| Switchboard | [nquandt/switchboard](https://github.com/nquandt/switchboard) | The MCP gateway: tool discovery, rules, upstream credentials, audit. A standalone product with its own deploy since 0.8.0 ([ADR 0003](docs/adr/0003-switchboard-standalone-product.md)) |
| Orchestra | [nquandt/orchestra](https://github.com/nquandt/orchestra) | Projects, work items, dispatch, leads and delegation, project memory |
| Agent Plane | [nquandt/agentplane](https://github.com/nquandt/agentplane) | Agent definitions, identity bindings, who may invoke an agent, invocation channels, conversations, typed runs ([ADR 0007](docs/adr/0007-agent-plane-owns-agents.md), [ADR 0013](docs/adr/0013-agent-runs-typed-invoke-api.md)). Its agent registry is [nquandt/agents](https://github.com/nquandt/agents) |
| Footing | [nquandt/footing](https://github.com/nquandt/footing) | A repo health platform. It lists the repos and their owners, assesses health and agent readiness against versioned rule packs (its judge runs through Agent Plane), and suggests improvements as reviewed pull requests |

## Contents

| Path | What it is |
| --- | --- |
| [docs/releases.md](docs/releases.md) | The versions deployed in the POC, the compatibility matrix, and how a breaking change is released |
| [docs/open-items.md](docs/open-items.md) | The open items of the platform: what needs the owner, drift between the products and these docs, test flakes, and what was verified done |
| [docs/new-environment.md](docs/new-environment.md) | Deploy the platform in a new environment: the order, one sqliteless instance for each product, the checks |
| [docs/testing.md](docs/testing.md) | Playbook: the end-to-end test of the POC after a deploy, step by step with the expected results |
| [docs/contracts.md](docs/contracts.md) | Each boundary between the products, with its status (exists, partial, proposed) and the version that has it |
| [docs/factory-identity.md](docs/factory-identity.md) | Proposal: agent identity, personas, factories and the Teams SDK |
| [docs/agent-plane.md](docs/agent-plane.md) | Proposal: Agent Plane, the identity rule, pools, agent-to-agent calls, and the phases to move agents out of Sand (phases 0 and 1 built, 4 partial; Agent Plane 0.11.0) |
| [docs/agent-onboarding.md](docs/agent-onboarding.md) | Design: the steps to add an agent, which product owns each, and which are manual (`agentplane agent new` does the registry part) |
| [docs/adr/](docs/adr/) | Decisions that bind more than one product |
| [docs/switchboard-gaps.md](docs/switchboard-gaps.md) | Switchboard against a reference design of a central MCP gateway: gaps that need research and decisions |
| [docs/switchboard-standalone.md](docs/switchboard-standalone.md) | Plan: Switchboard in its own deployment and resource group (done: Switchboard deploys alone since 0.10.0) |
| [docs/ideas/](docs/ideas/) | Ideas that are not planned, kept so that they are not lost: [an agent that reviews pull requests](docs/ideas/pr-review-agent.md), [agents as code](docs/ideas/agents-as-code.md) |
| [docs/research/](docs/research/) | Research notes, not decisions: [Freehand and a bash-only agent in Sand](docs/research/freehand.md), [Azure AI Gateway as an optional backend](docs/research/azure-ai-gateway.md), [Typed, reliable results from agents](docs/research/typed-agent-runs.md), [a platform report for Footing](docs/research/footing-platform-report.md) and [guidance for Footing's POC](docs/research/footing-poc-guidance.md) (both 2026-12-08) |
| [dashboard/](dashboard/) | The platform dashboard ([ADR 0009](docs/adr/0009-platform-dashboard.md); deployed, `dashboard-v0.1.3`): deploys, versions, links, live status over iroh, compatibility; and the file each product copies to appear on it |
| [roadmap.md](roadmap.md) | The delivery stages, with their work items in Azure Boards |
| [scripts/](scripts/) | `clone.ps1` and `clone.sh` clone or update the repositories in `scripts/repos.txt` into `repos/` (Git ignores it) |

## Local setup

To read or change the products next to these docs, clone them into `repos/`. Git ignores that folder.

```powershell
./scripts/clone.ps1   # Windows PowerShell
```

```bash
./scripts/clone.sh    # bash, also Git Bash on Windows
```

- If a repository is not in `repos/`, the script clones it from GitHub over HTTPS.
- If the clone exists, the script runs `git fetch --prune` and `git pull --ff-only`. If the pull fails (for example,
  because of local changes), the script writes a message and goes to the next repository.
- To add a repository, add its `owner/name` on a new line in [scripts/repos.txt](scripts/repos.txt).
- Each clone is a full repository. Commit and open pull requests from it as usual.

## Where things are

| What | Where |
| --- | --- |
| Code, pull requests, CI | GitHub: `nquandt/sand`, `nquandt/switchboard`, `nquandt/orchestra`, `nquandt/agentplane`, `nquandt/footing`, `nquandt/agents`, this repository. All are public; every CI and deploy job runs on a GitHub-hosted runner |
| Releases | A tag `v<version>` in a product's repository (`dashboard-v<version>` here) deploys to the POC; see [docs/releases.md](docs/releases.md) |
| Work items and boards | Azure DevOps (Azure Boards), in a private project of the owner ([ADR 0002](docs/adr/0002-work-items-in-azure-boards.md)) |
| Cross-product docs and decisions | This repository |

The Azure DevOps project:

- Process: Basic. Use Epic → Issue → Task. An Epic is one delivery stage.
- Area paths: `<project>\Sand`, `<project>\Switchboard`, `<project>\Orchestra`. Put an item in the area of the
  product whose code changes. A cross-product decision stays at the project root.
- Tags: the stage (`stage-1`) and the repository (`sand`, `switchboard`, `orchestra`).
- Links: Parent for the Epic, Predecessor for "depends on", Related for pair items in two products.
- From GitHub, refer to an item as `AB#<id>` in commit messages and pull request descriptions.
- Repositories: a test repository of Sand's Azure DevOps Git proxy. Do not move product code there.

Switchboard's `ado` upstream is the Azure DevOps MCP server as a sidecar of Switchboard (preset `azure-devops-local`;
it replaced the remote server `https://mcp.dev.azure.com/<organization>`). It serves the whole organization, with no
filter by project. People get `ado` tools up to the write tier, with their own Azure DevOps rights: Switchboard's app
has only the delegated permission Azure DevOps `user_impersonation`, which has no tool scopes. Agent identities get
them through Switchboard's Azure DevOps managed identity (ADR 0008), with `ado__wit_work_item_write`,
`ado__work_capacity_write`, `ado__work_iteration_write`, `ado__repo_create_branch`, `ado__wiki_upsert_page` and
`ado__repo_file_write` denied.

Command line: when `az devops` and `az boards` fail for a sign-in (for example TF400813 for a guest account), call
the REST API with an Entra token instead of a PAT:

```sh
T=$(az account get-access-token --resource 499b84ac-1321-427f-aa17-267ca6975798 --query accessToken -o tsv)
curl -H "Authorization: Bearer $T" "https://dev.azure.com/<organization>/<project>/_apis/wit/workitems/1?api-version=7.1"
```

The Azure Boards app for GitHub connects the repositories to the project, so `AB#<id>` in a commit message or a pull
request description links to the work item.

## Rules for these docs

- Cite a product with its repository, path and a version or commit, for example `sand@0.13.0 docs/mcp.md`. A
  product moves on; a pinned citation tells the reader what was true and when.
- Do not copy a product's design here. Link to it.
- Mark each claim about a product as **exists**, **partial** or **proposed**. Do not write a proposal as if it is
  shipped.
- Use the terms of [docs/factory-identity.md](docs/factory-identity.md#2-vocabulary), section 2. Where a product
  uses a term with another meaning, that section says so.
- Change a doc with a pull request. A change to a contract or an ADR needs a review from the owner of each product
  that it names.
