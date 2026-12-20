# Contributing

Bug reports, ideas and pull requests are welcome. For anything larger than a small fix, please open an issue first so we can agree on the approach.

## Report a bug

Open an [issue](https://github.com/gregtew/pr-checks/issues) with:

- what you expected and what you saw, with a screenshot if you can
- where you use Claude Code: terminal, desktop app, VS Code or mobile
- the output of `claude --version` and `gh --version`
- the output of `gh pr checks --json name,bucket`, run on the same branch

Remove anything private, such as check or repository names, before you post.

## Make a change

1. Fork the repository and create a branch.
2. Try the mod in a session with `claude --plugin-dir .`, on a branch that has an open pull request.
3. Add or update a test in `tests/` for any change in behavior. The tests fake the GitHub CLI, so they need no network or sign-in.
4. Run the same checks as CI:

   ```sh
   claude plugin validate .
   claude plugin test .
   ```

5. Open a pull request that says what changed and why.

## Things to know

- Claude Code only follows `$` into functions declared at the top level of a file, so keep helpers that use it there.
- Every state needs its own icon, symbol and color. A test checks this.
- Colors in the icon are fixed, so check that they read well on both light and dark backgrounds. If an icon changes, update `docs/preview.svg` too.
- The terminal can't draw the icon, so anything the icon says must also be in the text.

## Releases

Installed copies update only when the version changes. Raise `version` in `.claude-plugin/plugin.json` when a change should reach people who already have the mod.

By contributing, you agree that your work is licensed under the [MIT License](LICENSE).
