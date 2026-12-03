# Creator Mods for Claude Code

Three mods for Claude Code:

| Mod | What it does | Commands |
| --- | --- | --- |
| `agent-dashboard` | A dashboard panel beside the chat: your running agents, this session's model, prompts, tool calls, files changed and estimated cost, plus a "second brain" of notes that carries over between sessions. | `/dash` opens it, `/note <idea>` saves a note, `/note` alone lists them, `/note clear` empties them. Claude can read them too |
| `model-router` | Before each message, a quick check labels it simple or complex. Simple chores (fix a typo, rename files, tidy notes) run on the cheaper Haiku model; scripts, planning and research stay on your main model. | `/router` shows counts, `/router on`, `/router off` |
| `session-relay` | Claude sessions on the same computer get a name (Session A, B, ...) and can message each other, so one session can plan while another builds. Claude gets two tools for it: `relay_list` and `relay_send`. | `/relay`, `/relay-send <session> <message>`, `/relay-name <name>` |

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install agent-dashboard --marketplace tylermarshall500-cloud/creator-mods
/plugin install model-router --marketplace tylermarshall500-cloud/creator-mods
/plugin install session-relay --marketplace tylermarshall500-cloud/creator-mods
```

The first time, answer `y` to add the marketplace, then press Enter to pick the user scope.

From a shell:

```
claude plugin install agent-dashboard --marketplace tylermarshall500-cloud/creator-mods
claude plugin install model-router --marketplace tylermarshall500-cloud/creator-mods
claude plugin install session-relay --marketplace tylermarshall500-cloud/creator-mods
```

In the Claude desktop app, where `/plugin` does not run: click **+** next to the prompt box, then **Plugins**, **Add marketplace** with `tylermarshall500-cloud/creator-mods`, then **Add plugin**.

## Good to know

- The dashboard panel draws in a terminal session and in the desktop app's local sessions. Where no panel can be drawn (a cloud session, the phone app), `/dash` prints the dashboard as text instead.
- The model router's check is itself a small model call, and switching models can make the next main-model request cost a little more. Cost figures are estimates.
- The relay only connects sessions running on the same computer.
- Notes are shared by every local session on your computer, and Claude can read them with the `notes_read` tool.
