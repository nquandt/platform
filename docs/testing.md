# Testing the POC after a deploy

An end-to-end check of Sand, Switchboard, Agent Plane and Orchestra after a deploy (Footing has its own checks in
footing `docs/deploy.md`). Each step has the result to expect. The URLs and the
deployed versions are in [releases.md](releases.md#deployed-in-the-poc-2026-12-11); below, `<sand>`,
`<switchboard>` and `<agentplane>` stand for them.

Do the products in this order: Sand and Switchboard first, because Agent Plane and Orchestra call them.

## Sand

1. `curl https://<sand>/healthz`
   Expect: HTTP 200, `sessionStoreReady: true`.
2. `curl https://<sand>/v1/version`
   Expect: the version in releases.md and API version `1`.
3. A Docker sandbox with two gateway tools, from the CLI (profile of the POC, Docker running on the PC):

   ```sh
   sand new e2e --backend docker --harness omp \
     --mcp 'default={"gateway":"default","tools":["github__get_me","ado__core_list_projects"]}' \
     --prompt 'Call github__get_me and ado__core_list_projects. Reply with the GitHub login and the project names.'
   sand wait e2e
   ```

   Expect: `sand wait` exits 0; the reply has your GitHub login and the project `Platform`.
4. `sand delete e2e`
   Expect: the sandbox is gone from `sand list`.

## Switchboard

1. Open `https://<switchboard>/app/` and sign in with Entra.
   Expect: your tools, each with the reason it is allowed.
2. Connect an OAuth upstream (for example GitHub) from the connections page.
   Expect: the browser comes back to the explorer and the connection shows as connected.
3. Your history: open it after step 3 of Sand.
   Expect: the calls `github__get_me` and `ado__core_list_projects`, with the time and the result.
4. Admin area (admin role): the change log of the configuration, and the audit.
   Expect: the change log lists the configuration versions with author and time; the audit has the calls of step 3.

## Agent Plane

1. Open `https://<agentplane>/` and sign in.
   Expect: the list of chats and rooms.
2. A new chat with **Sandbox Agent**, persona `engineer` (grants `github__*` and `ado__*`). Ask: "Call
   ado__core_list_projects and list the projects."
   Expect: the agent calls the tool as itself (its identity, not yours) and answers `Platform`.
3. Cold start: wait until Switchboard has no replica (no calls for some minutes; the Azure portal shows the
   replica count of the container app). Then a new chat with the same question.
   Expect: the same answer. The first turn is slower: omp waits up to 30 s for the MCP servers (Sand 0.19.2).
   Before 0.19.2 the session started with no gateway tools.
4. A room: start a thread in a room and mention the agent.
   Expect: the agent answers in the thread, not in the room.
5. A group chat: a chat with a second person and the agent; both send a message.
   Expect: both people see all messages and the agent's answer.
6. Restart the Agent Plane app (a new revision, or a restart of the replica), then reload the page.
   Expect: the chats, rooms and threads of steps 2 to 5 are still there, with their messages.
7. The agent page: Agents, then **Sandbox Agent**.
   Expect: sponsors with names, the persona `engineer` (default), the grants `github__*` and `ado__*`, the pool
   `cloud-shared`. "Start a chat" opens the new-chat dialog; the persona picker says "Default (engineer)".
8. The agent's work: in a chat, ask for a tool call that fails (for example `github__get_me`, which the agent does not
   have) and one that works.
   Expect: "Used N tools · N failed" under your message; the failed call opens with its error text.
9. Stop: ask for "Run the shell command: sleep 120; echo done", and press Stop while it runs.
   Expect: "<you> stopped the turn. Its work can be incomplete.", and the chat takes a new message.
10. A GitHub write as the agent: ask it to comment on a test pull request in a platform repository.
    Expect: the comment comes from the `sand-agents-dev` GitHub App, not from your account.
11. A new MCP host: the first `ado` call of an identity that has no host yet.
    Expect: no "host stream failed"; Switchboard's log shows a new sandbox from disk image
    `<host disk image ID>` (config version 15).
12. A thread where people talk (0.6.0), with a second person who can invoke **Sandbox Agent**: start a thread in
    Platform with `@Sandbox Agent` and a question. When it answers, each person sends a message with no mention, for
    example "Great thank you" and "the deadline is Friday".
    Expect: both messages show in the thread for both people, in order; the agent does not answer and does not show
    as working. The compose box says "Mention @Sandbox Agent to ask it".
13. In the same thread, type `@`, pick the agent, and ask "What is the deadline, and who said it?".
    Expect: one answer that uses the earlier messages (Friday, the second person's name).
14. Reload the page (or restart the Agent Plane app first).
    Expect: the messages with no mention are still there, in the same order.

## Access, with a second person

Do these with a second account that is in the tenant but is **not** in the agent's invoker group.

1. That person opens Agent Plane and the agent page of **Sandbox Agent**.
   Expect: the page shows, without the session instructions; no "Start a chat".
2. That person opens the URL of one of your private chats.
   Expect: no messages (403 or not found).
3. Add that person to a chat as a member.
   Expect: the person reads the chat and its tool calls, and can press Stop. Remove the person: the access ends.
4. That person opens Switchboard `/app/`.
   Expect: only that person's own connections and history; no admin area.
5. Add the person to the invoker group (or test with an account that is in it), then a new chat.
   Expect: the agent answers; the tools act as the agent, not as the person.

## Orchestra

1. `curl https://<orchestra>/v1/version`
   Expect: the version in releases.md.
2. Open `https://<orchestra>/app/` and sign in.
   Expect: the job list.
3. Start one small job (for example a question about a repository).
   Expect: the job runs in a Sand session and ends with a result.

## Known issues

The open items are in Azure Boards:
[nquandt / Platform, Issues](https://dev.azure.com/nquandt/Platform/_boards/board/t/Platform%20Team/Issues).
The open decisions of Switchboard are in [switchboard-gaps.md](switchboard-gaps.md). A step that fails gets an
Issue there, with the product version and the time.
