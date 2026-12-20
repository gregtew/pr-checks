# PR checks

[![CI](https://github.com/gregtew/pr-checks/actions/workflows/ci.yml/badge.svg)](https://github.com/gregtew/pr-checks/actions/workflows/ci.yml)

A [Claude Code](https://claude.com/claude-code) mod that shows whether your pull request's checks are running, failed or passed, right above the prompt.

![The five check states, shown on light and dark backgrounds](docs/preview.svg)

The row follows the open pull request for your current branch. It links to the pull request and stays hidden when there isn't one.

| State | Meaning |
| --- | --- |
| Running (amber) | At least one check is queued or in progress, and none has failed. |
| Failed (red) | At least one check failed or was canceled, even if others are still running. |
| Passed (green) | Every check that ran has passed. Skipped checks are ignored. |
| Skipped (blue) | The pull request has checks, and all of them were skipped. |
| No checks (gray) | The pull request has no checks, or GitHub hasn't started them yet. |

In a terminal, the icon is a colored symbol instead: `●`, `✗`, `✓`, `»` or `–`.

## Requirements

- Claude Code with support for mods (built and tested with 2.1.353)
- The [GitHub CLI](https://cli.github.com/), version 2.50 or later, signed in with `gh auth login`
- A repository hosted on GitHub

## Install

At the prompt of a Claude Code terminal session:

```text
/plugin install pr-checks --marketplace gregtew/pr-checks
```

Answer `y` to add the marketplace, then choose a scope.

From a shell:

```sh
claude plugin install pr-checks --marketplace gregtew/pr-checks
```

In the desktop app, click **+** next to the prompt box, then **Plugins**, then **Add marketplace**. Enter `gregtew/pr-checks`, then choose **Add plugin**.

The mod loads in sessions you start after installing it.

## How it works

The mod runs two read-only GitHub CLI commands, `gh pr view` and `gh pr checks`, using your existing sign-in. It sends nothing anywhere else and has no settings.

It refreshes every 15 seconds while checks are running and for two minutes after each reply, and once a minute otherwise. If GitHub can't be reached, the row keeps the last result and adds "(not updating)".

Mods can't change the app's own pull request icon, so this one draws its own row.

## Development

| Path | What it holds |
| --- | --- |
| `hooks/checks.ts` | Reads the pull request and its checks, and words the summary |
| `hooks/register.tsx` | Refreshes the status and draws the icon and the row |
| `types/index.d.ts` | The shape of the saved status |
| `tests/` | Tests, with GitHub CLI output faked |

Check a change from the repository's folder:

```sh
claude plugin validate .
claude plugin test .
```

Try it in a session with `claude --plugin-dir .`.

Issues and pull requests are welcome. Bump `version` in `.claude-plugin/plugin.json` when a change should reach people who already installed the mod.

## License

[MIT](LICENSE)
