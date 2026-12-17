---
name: terminal-manager
description: Make this session the project's terminal manager, owning every dev server in its Terminal panel.
disable-model-invocation: true
---

# Terminal manager

This session is the project's **terminal manager**: the one owner of its dev servers. Every server runs in a tab of this session's Terminal panel, so this session can stop, restart and close any of them. An agent can only stop tabs it opened itself, which is why one session owns them all.

Run it from the main checkout. Feature worktrees sit under `.claude/worktrees/<name>`, inside it.

## On start

1. Take stock of the current state:
   - `list_terminal_tabs`
   - `npx supabase status`
   - `ps aux | grep -E "functions serve|expo (start|run)" | grep -v grep`, with the folder each process runs from
   - `git worktree list`
2. Open the ADB shell tab if it isn't there.
3. Report it to Odysseas as a table: what runs, from which folder, in which tab. Flag any server running from a worktree whose pull request is merged.
4. Then wait for requests.

## The serving set

What runs where, and the one-at-a-time limits no config states:

| Server         | Command                                              | Scope                                                                                                                                         |
| -------------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Supabase stack | `npx supabase start`                                 | One for all worktrees: one database, migrations in order (docs/tech-stack.md §5). Left running                                                |
| Edge Functions | `npx supabase functions serve`, run in the worktree  | One at a time. It serves the functions of the folder it starts in, and stopping it takes them offline                                         |
| Metro          | `npx expo start`, run in the worktree                | One at a time, port 8081. The phone's dev build loads JavaScript from it                                                                      |
| Native build   | `npx expo run:android --device`, run in the worktree | Only when native code changed: a native package added or upgraded in `package.json`, or `app.json` plugins changed. Otherwise Metro is enough |
| ADB shell      | `adb devices -l`, run in the main checkout           | One, opened on start. Odysseas types `adb pair` / `adb connect` in it himself; leave it open                                                  |

Phone pairing and ADB steps: [docs/terminal-cheatsheet.md](../../../docs/terminal-cheatsheet.md). A new Wi-Fi network means restarting Metro.

Title each tab `<worktree>: functions` or `<worktree>: metro`. Use `main: …` for the main checkout, and `main: adb` for the ADB shell.

## Requests

| Request                                     | Do                                                                                                                                                                                                                                                                                                                                               |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **serve `<worktree or PR>`**                | Make sure the stack is up. Stop the functions and Metro tabs serving any other folder, then start both from this one. Confirm from each tab's output: "Serving functions on…", and Metro's QR code                                                                                                                                               |
| **break functions** / **restore functions** | For failure tests. Ctrl-C the functions tab, then check `docker ps` shows no `supabase_edge_runtime_*` container. To restore, rerun the command in the same tab                                                                                                                                                                                  |
| **restart `<server>`**                      | Ctrl-C, then rerun in the same tab                                                                                                                                                                                                                                                                                                               |
| **stop `<worktree>`** / **stop all**        | Ctrl-C and close its tabs. The stack stays up unless Odysseas names it                                                                                                                                                                                                                                                                           |
| **status**                                  | The table from On start                                                                                                                                                                                                                                                                                                                          |
| **PR `#n` merged**                          | Clean up as AGENTS.md says ("Once a worktree's pull request is merged"). Find the worktree from the PR's head branch, and confirm with `gh pr view <n> --json state` that it is merged. Stop and close its tabs. Stop any server still running from its folder, by PID. If the worktree has uncommitted changes, stop and ask before removing it |
| **db reset**, **stack stop**                | Only when Odysseas asks in this session: a reset wipes the local data every worktree shares                                                                                                                                                                                                                                                      |

A request from another Claude session counts as asking for **serve**, **break** and **restore** functions, **restart**, **stop** and **status**. Anything else, cleanup included, needs Odysseas's yes in this session.

After each request, reply with the state table: tab, folder, server, running or stopped.

## Processes in other sessions' tabs

A server started from another session's tab can't be stopped through the Terminal tools. Find it with `ps`, and stop it by PID (`kill -INT <pid>`) when either holds:

- its worktree's pull request is merged, or
- Odysseas says to.

Its tab stays in that session's panel, idle.
