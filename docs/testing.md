# Testing the POC after a deploy

An end-to-end check of Sand, Switchboard, Agent Plane, Orchestra and the platform dashboard after a deploy (Footing
has its own checks in footing@0.8.0 `docs/deploy.md`, "After the first deploy, check"). Each step has the result to
expect. The deployed versions are in [releases.md](releases.md), "Deployed in the POC"; below, `<sand>`,
`<switchboard>`, `<agentplane>`, `<orchestra>` and `<dashboard>` stand for the URLs of the apps.

Do the products in this order: Sand and Switchboard first, because Agent Plane and Orchestra call them.

## Before you start: the images

Every product pulls its images from the GitHub Container Registry, not from an Azure Container Registry
([ADR 0016](adr/0016-images-in-ghcr.md); since sand 0.34.0, switchboard 0.14.1, agentplane 0.10.1, orchestra 5.4.0,
footing 0.7.1 and the platform dashboard 0.1.3).

1. For each container app: `az containerapp show -g <resource group> -n <app> --query "properties.template.containers[].image" -o tsv`
   Expect: each image is `ghcr.io/nquandt/<image>:<tag>`, with the tag of the deployed version: `sand-control`
   (Sand), `switchboard` (and the sidecars `azure-devops-mcp` and `mcp-tunnel` when they are on), `agentplane`,
   `orchestra-control`, `footing`, `platform-dashboard`. No image is from `*.azurecr.io`.

## Sand

1. `curl https://<sand>/healthz`
   Expect: HTTP 200, `sessionStoreReady: true`.
2. `curl https://<sand>/v1/version`
   Expect: `version` is the version in releases.md, and `api` is `1`.
3. A Docker sandbox with two gateway tools, from the CLI (profile of the POC, Docker running on the PC):

   ```sh
   sand new e2e --backend docker --harness omp \
     --mcp 'default={"gateway":"default","tools":["github__get_me","ado__core_list_projects"]}' \
     --prompt 'Use the MCP tools of the server default: github get_me and ado core_list_projects (in omp: mcp__default_github_get_me and mcp__default_ado_core_list_projects). Reply with the GitHub login and the project names.'
   sand wait e2e
   sand result e2e
   ```

   Expect: `sand wait` prints a line that ends with `done` (`session <id> prompt <id>: done`) and exits 0; the
   reply of `sand result` has your GitHub login and the project `Platform`.
   If the reply says the tools are not there, check the relay from the sandbox with `sand exec <name> -- ...` and an MCP `tools/list` call to the URL in `~/.omp/agent/mcp.json` before reporting a defect.
4. `sand delete e2e`
   Expect: the sandbox is gone from `sand list`.

## Switchboard

1. `curl https://<switchboard>/v1/version`
   Expect: `version` is the version in releases.md, and `api` is `1`.
2. Open `https://<switchboard>/app/` and sign in with Entra.
   Expect: the **Tools** page: your upstreams and their tools, each upstream with "Why:" and the rule that allows it.
3. Connect an OAuth upstream (for example GitHub) on the **Connections** page. Finish the sign-in in the same browser:
   since switchboard 0.13.0 the callback refuses a connect that another browser started (the connect cookie).
   Expect: the browser comes back to the explorer and the connection shows as connected.
4. **History**: open it after step 3 of Sand.
   Expect: the calls `github__get_me` and `ado__core_list_projects`, with the time and the outcome.
5. **Admin** (app role `Switchboard.Admin`): the tabs **Changes** and **Audit**.
   Expect: **Changes** lists the configuration versions with author and time; **Audit** has the calls of step 3 of
   Sand, and each admin change of the configuration as `admin.config.save` (switchboard 0.12.0).

## Agent Plane

1. Open `https://<agentplane>/` and sign in.
   Expect: the app opens `/chats`, with the chats, and the rooms in the navigation.
2. A new chat with **Sandbox Agent**, persona `engineer` (grants `github__*` and `ado__*`). Ask: "Use the MCP tools of the server default:
   ado core_list_projects (in omp: mcp__default_ado_core_list_projects) and list the projects."
   Expect: the agent calls the tool as itself (its identity, not yours) and answers `Platform`.
3. Cold start: wait until Switchboard has no replica (no calls for some minutes; the Azure portal shows the
   replica count of the container app). Then a new chat with the same question.
   Expect: the same answer. The first turn is slower: omp waits up to 30 s for the MCP servers (Sand 0.19.2), and
   Switchboard answers `tools/list` of a host upstream from its stored list (switchboard 0.10.2). Before these
   versions the session could start with no gateway tools.
4. A room: start a thread in a room and mention the agent.
   Expect: the agent answers in the thread, not in the room.
5. A group chat: a chat with a second person and the agent; both send a message.
   Expect: both people see all messages and the agent's answer.
6. Restart the Agent Plane app (a new revision, or a restart of the replica), then reload the page.
   Expect: the chats, rooms and threads of steps 2 to 5 are still there, with their messages.
7. The agent page: Agents, then **Sandbox Agent**.
   Expect: "Sponsors" with names, the persona `engineer` marked "Default", the grants `github__*` and `ado__*`,
   the pool `cloud-shared` under "Environments and pools". Next to "Start a chat" the persona picker says
   "Default (engineer)"; "Start a chat" opens the new-chat dialog.
8. The agent's work: in a chat, ask for a tool call that fails (for example `github__get_me`, which the agent does not
   have) and one that works.
   Expect: "Used N tools" and "N failed" under your message; the row opens to the list, and the failed call has its
   error text.
9. Stop: ask for "Run the shell command: sleep 120; echo done", and press Stop while it runs.
   Expect: "<you> stopped the turn. Its work can be incomplete.", and the chat takes a new message.
10. A GitHub write as the agent: ask it to comment on a test pull request in a platform repository.
    Expect: the comment comes from the `sand-agents-dev` GitHub App, not from your account.
11. A new MCP host: the first `ado` call of an identity that has no host yet.
    Expect: no "host stream failed" error; the call answers. The new host sandbox uses the disk image that the
    `host.diskImage` of the upstream `ado` names (switchboard@0.14.1 `docs/mcp-hosts.md`, `docs/deploy.md`).
12. A thread where people talk (Agent Plane 0.6.0), with a second person who can invoke **Sandbox Agent**: start a thread in
    Platform with `@Sandbox Agent` and a question. When it answers, each person sends a message with no mention, for
    example "Great thank you" and "the deadline is Friday".
    Expect: both messages show in the thread for both people, in order; the agent does not answer and does not show
    as working. The compose box says "Reply in the thread. Mention @Sandbox Agent to ask it".
13. In the same thread, type `@`, pick the agent, and ask "What is the deadline, and who said it?".
    Expect: one answer that uses the earlier messages (Friday, the second person's name).
14. Reload the page (or restart the Agent Plane app first).
    Expect: the messages with no mention are still there, in the same order.

## Access, with a second person

Do these with a second account that is in the tenant but is **not** in the agent's invoker group.

1. That person opens Agent Plane and the agent page of **Sandbox Agent**.
   Expect: the page shows, without the session instructions; no "Start a chat", and the text "No access".
2. That person opens the URL of one of your private chats.
   Expect: no messages (403 or not found).
3. Add that person to a chat as a member.
   Expect: the person reads the chat and its tool calls, and can press Stop. Remove the person: the access ends.
4. That person opens Switchboard `/app/`.
   Expect: only that person's own connections and history; no **Admin** tab. (`/app/#/admin` says "The admin area
   needs the app role Switchboard.Admin.")
5. Add the person to the invoker group (or test with an account that is in it), then a new chat.
   Expect: the agent answers; the tools act as the agent, not as the person.

## Orchestra

1. `curl https://<orchestra>/v1/version`
   Expect: `version` is the version in releases.md, `api` is `1`, and `requires` names Sand `>=0.32.0` (Orchestra
   5.5.0; Orchestra 5.4.x and older name `>=0.18.0`).
2. Open `https://<orchestra>/app/` and sign in.
   Expect: the **Home** page, with **Sessions**, **Sandboxes** and **Projects** in the navigation.
3. **New session**: choose a project, write one small prompt (for example a question about a repository of the
   project), and press **Start**.
   Expect: the session runs in Sand and answers in the session page.

## Platform dashboard

1. `curl https://<dashboard>/v1/version`
   Expect: `version` is the version in releases.md, `api` is `1`, and `endpointId` is 64 hexadecimal characters (the
   value of each product's `PLATFORM_DASHBOARD_IDS`). `endpointId` is `null` when the dashboard has no iroh key.
2. Open `https://<dashboard>/` and sign in with Entra.
   Expect: the line "<n> products · <n> awake · compatible" (or "<n> incompatible" in red), each product with its
   deployed version from releases.md, and the compatibility table. A product that has scaled to zero shows as
   "asleep"; the dashboard does not wake it (dashboard `src/page.ts`, `src/probe.ts`).

## Known issues

The open items are in the owner's Azure Boards project (Issues).
The open decisions of Switchboard are in [switchboard-gaps.md](switchboard-gaps.md). A step that fails gets an
Issue there, with the product version and the time.
