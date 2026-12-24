# Set up project skills

Each worktree loads its own skills. Git tracks the agent guide, [Flight Deck settings](../../flight-deck.yaml), [reviewer guide](../agents/reviewers/SKILL.md), and both copies of `react-doctor`. The remaining skill sources stay outside this repo.

## Link a Flight Deck checkout

Use [the Flight Deck revision for this pilot](https://github.com/campdotdev/flight-deck/tree/49cdb5571428adc3dc211d40733248e36890cf0c) or a later revision you trust. From the root of a new Shaders worktree, run the following commands with your own path.

```sh
pnpm install --frozen-lockfile
bash scripts/link-agent-skills.sh /path/to/flight-deck
```

The script adds ignored links for Codex and Claude Code. It leaves existing skills alone and stops on a conflicting path. Keep the checkout available. Review updates there before loading new instructions. Run the script again after updating Flight Deck to pick up `clarify`, `plain-english`, and `technical-writing` when available.

If the script warns about a personal copy, check which version your agent loads. For example, a personal `watch-pr` can take precedence over the project link in Claude Code. Move the older copy out of the personal skills directory if you want the project version. The installer leaves both copies intact. Restart the agent after making changes.

To include the optional specialist skills, pass a second directory containing the following folders. Each folder needs its own `SKILL.md` and supporting files.

- `fallow`, `fallow-review`, and `diagnosing-bugs`
- `design-engineering`, `animate`, `css-animations`, `debug-animation`, `animation-accessibility`, and `animation-performance`

```sh
bash scripts/link-agent-skills.sh /path/to/flight-deck /path/to/specialists
diff -rq .agents/skills .claude/skills
git status --short
```

The two skill directories should match. Linking should add no files to Git status. Start a fresh agent session in this worktree. In T3, set new threads to start in a new worktree. Configure a project script to run the install and link commands each time T3 creates one.

To test the installer with temporary project and personal directories, run `bash scripts/test-link-agent-skills.sh /path/to/flight-deck`.

## Use the project rules

Connect Linear through MCP for issues. Install the GitHub CLI and run `gh auth login` before opening a pull request. Follow [the review order](../agents/pull-requests.md) and the [worktree rules](../agents/version-control.md). The local CLI checks still apply without specialist skills. The two tracked `react-doctor` copies use the repo’s pinned CLI. Keep them identical when editing either one.

For Autopilot, check that Playwright can launch Chromium. Run `pnpm --filter @shaders/docs-tests test:a11y` locally to reproduce accessibility failures. Follow the [visual testing guide](visual-regression.md#restart-the-dev-server-after-any-playwright-run) for ports and restarting a running dev server. Autopilot leaves the full `pnpm test:visual` suite to CI.

Run Claude Code with `claude --plugin-dir /path/to/flight-deck` and use the namespaced flows. Before enabling automation, verify the team, labels, permissions, and CI rules. Confirm a fresh reviewer can check the committed diff before every push, including drafts and bot fixes. If a required local check or reviewer cannot run in the flow, leave it paused. Linking skills does not enable schedules or grant permission to merge.
