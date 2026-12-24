# Pull requests and review

Read this when you finish a branch: before you run the reviews, write the PR body, or work through review-bot findings.

## Write a short, why-led PR body

Structure the body with real markdown headings, so a reviewer can find the part they care about without reading end to end:

- `## Why`: one or two sentences of motivation.
- `## What changes`: the changes, grouped by concept rather than by commit. With more than one concept, give each its own `###` and one paragraph. A concept that needs two paragraphs is two concepts, or one of the paragraphs is history.
- `## Known limitations`, only when there are some.

For Autopilot PRs on `flight-deck/<issue>`, the branch name links the ticket. Leave Linear IDs, Linear URLs and closing lines out of the body. Include the proof that `build` requires.

For other PRs with a Linear ticket, end the body with a line that links it, such as `Closes SHA-266`. Linear reads that line, links the PR to the issue, and closes the issue when the PR merges. If the PR finishes only part of the ticket, write `Refs SHA-266` instead.

Frame each change by why it matters. Use bullets only where the items really are a list. Leave out test plans, follow-up lists, and links to planning artifacts such as `.planning/` or memory files. The prose should sound like a person wrote it.

The body you write has a ceiling of 400 words, and a typical feature PR wants about 250. A review bot's summary comment doesn't count. The ceiling is not a target and 250 is not a floor: a one-line doc fix can take forty words. Past 400, something in the body is not for the reviewer. Two cuts keep it under:

- Mention a rejected alternative only when a reviewer would otherwise propose it. Dead ends from the session are debrief, not review material.
- When the reasoning is already in the diff, a doc, or a changeset, write "documented in X" and stop. A second copy drifts from the first.

## Run the prose pass

Use Flight Deck’s `technical-writing` and its `plain-english` pass for PR bodies, commits, changesets, and docs. If unavailable, check the text against the diff, state the reason for each change, and cut filler.

## Review in order

Get an independent review of the committed diff before every push. After the push, inspect automated feedback as it arrives. Host approval rules and required CI jobs always apply.

| When                              | Reviewer       | What it checks                                                   |
| --------------------------------- | -------------- | ---------------------------------------------------------------- |
| After the commit, before the push | `review` | The repo's documented standards, and the diff against its ticket |
| After the push                    | Greptile       | The pull request                                                 |
| After the push                    | Codex          | The pull request                                                 |
| After the push                    | Copilot        | The pull request                                                 |
| After the push                    | React Doctor   | The pull request                                                 |

Give a fresh reviewer the full diff from `origin/main` to the outgoing commit, the repo rules, and the original request or Linear issue. Check standards and requirements separately. A bare PR number is not a Linear issue ID. Verify findings yourself. After a fix, repeat affected checks and review the corrected commit before pushing.

In Autopilot, `build` and `watch` each get one fresh read-only review of the committed diff before every push, including drafts, retries and bot fixes. Pause before changing the draft status or pushing if the reviewer is unavailable or a finding remains unresolved. The later `check` reviews the draft separately.

## Run Fallow before the push

The repo pins the `fallow` CLI. Its config and threshold reasons live in `.fallowrc.json`. Use the project’s `fallow` and `fallow-review` skills when available.

- Before the push, run `pnpm exec fallow audit --base origin/main` in your worktree. It reports the dead code, complexity, and duplication that your branch adds, and exits 1 on a fail verdict.
- CI runs the same audit on every pull request, in the `Fallow audit` job. The job posts findings as annotations and a job summary without failing, and it fails only when fallow itself breaks.
- Read the report even when CI passes. Investigate each new warning. Fix confirmed regressions and explain any dismissal or deferral. A tool failure leaves the audit incomplete.
- Before you delete code that Fallow reports as unused, run `pnpm exec fallow dead-code --trace <file>:<export>` to confirm nothing reaches it.

## Check React changes

Before committing React changes, run `pnpm exec react-doctor --yes --verbose --scope changed --base origin/main` and fix any score regression. Autopilot also runs this command on the committed diff before pushing. A required React Doctor job must pass on the PR. The bot's summary comment is optional.

## Follow an everyday PR

Use `prepare-pr` to open the PR. For a non-draft PR, continue into `watch-pr` unless the developer opts out. Leave drafts alone until the developer asks to mark them ready. Autopilot handles its own drafts and reviews.

Read the [reviewer guide](reviewers/SKILL.md) and [Flight Deck settings](../../flight-deck.yaml) from the PR’s base revision. A PR cannot set its own review rules. Expect Copilot and Codex on each push. Check Greptile and React Doctor feedback when it arrives. Always wait for required checks.

Check findings against the current commit and the relevant project rules. For a new non-draft PR you published, test and fix confirmed defects in scope without another approval. When marking a draft ready or watching an existing PR, monitor only unless the developer authorized fixes and pushes separately. Get separate permission for bot replies and thread resolutions. Group fixes into one push per revision. Repeat the local checks and independent review before each push. Follow the retry limits in `watch-pr`. After three fix pushes, require independent evidence of progress before continuing. Stop after five, when progress stalls, or when a product choice needs the author. If the PR conflicts, hand it back without rebasing or force-pushing. Never merge.
