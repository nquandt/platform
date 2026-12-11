# Idea: an agent that reviews pull requests

**Status:** Idea, not planned. Written on 2026-12-03 so that it is not lost. Nothing here is built. It follows from
[ADR 0004](../adr/0004-github-from-sandboxes-through-the-gateway.md).

## The flow

1. **Trigger (Orchestra).** GitHub sends a `pull_request` webhook (`opened`, `synchronize`, `ready_for_review`) to
   Orchestra. Orchestra owns dispatch, so the webhook goes there, not to Sand.
2. **Session (Sand).** Orchestra starts a Sand session with an agent identity, for example `code-reviewer`. The owner
   of the session is `agent:code-reviewer`.
3. **Tools (Switchboard).** The agent reads the diff and posts the review with the `github__*` review tools. Switchboard
   sees an `agent:*` owner and uses the `github-app` credential (the App **sand-agents-dev**), so the review comes from
   the bot.
4. **Result.** One review of type COMMENT, with inline comments.

## Rules that are already decided (ADR 0004)

- The agent posts comments only. A Switchboard rule denies APPROVE and REQUEST_CHANGES for `agent:*`.
- Merge rules belong to each repository. A repository that wants each agent comment resolved turns on "require
  conversation resolution" in its branch protection.
- All agent identities use the one App, sand-agents-dev.

## Rules for the reviewer (not built)

- **Stale head.** Read the head commit first. Post the review with that `commit_id`. If the head moved, read again;
  do not post a review of an old commit.
- **Inline placement.** GitHub refuses an inline comment on a line that is not in the diff of the head commit. Put
  such a finding in the review body, with its file and line. Sand's removed `src/control/github/diff.ts`
  (`sand@0.16.3`) did this and is a reference.
- **No forks.** Do not review a pull request from a fork. Code from a fork can contain prompt injection against the
  agent. Orchestra refuses the trigger before a session starts.
- **One review for each head.** A new push gives a new review. Do not repeat the comments of the review before when the
  lines did not change.

## Open questions

- **A gate.** If a repository wants the agent to block a merge, use a check run (Checks: Write) with pass or fail.
  Branch protection can require a check without giving the bot approval power. Does sand-agents-dev get Checks: Write?
- **Which repositories.** Is the reviewer on for every repository where the App is installed, or only for a list in
  Orchestra?
- **Who pays.** The session runs with no person. Inference funding for a bot owner is roadmap item 3.
- **Attribution.** GitHub shows one bot for every agent identity. If reviews need their own name
  (`code-reviewer[bot]`), that needs one App for each persona
  ([factory-identity.md](../factory-identity.md)). Not now.
- **Who asked.** A review from a trigger has no person. A review that a person asks for in Orchestra could name the
  person in the body. Switchboard's audit has the owner; GitHub does not (roadmap item 5).
