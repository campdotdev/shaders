# Shaders

Shaders is a React shader component library built on WebGPU and Three.js TSL. The repo is a pnpm workspace that Turborepo orchestrates, and the root `devEngines` pin runs every `pnpm` script on Node 22.

## Project shape

- **Two packages.** `@camp-dev/shaders` holds everything users import. `@camp-dev/shaders-cli` has one command, `poster`. Two apps sit beside them: `@shaders/docs` is the docs site, and `@shaders/docs-tests` holds the Playwright visual-regression and a11y suites.
- **Two tiers.** Tier 1 is the components under `packages/shaders/src/components/`, such as `<LinearGradient>`, imported from the package root. Tier 2 is the TSL primitives, such as `fractalNoise` and `voronoi`. The package exports them for Mode 2, and they have no doc pages of their own.
- **Compositions decide what to build.** The docs site's Gallery shows compositions, which are stacks of public Sources and Effects with set props that users copy. Add a Source, an Effect, a prop, or engine work when a composition needs it, not to match another library's catalog. `docs/adr/0005-compositions-stack-only-public-sources-and-effects.md` has the rules.
- **Two rendering modes.** In Mode 1, every Tier 1 component needs an explicit `<ShaderScene>` wrap, and you compose by stacking children in one scene. In Mode 2, users call `useShaderMaterial` inside their own r3f `<Canvas>`. Nothing auto-detects `@react-three/fiber`.
- **The engine is framework-free.** `src/engine.ts` is the barrel for the primitives, renderer, scheduler, and inputs. `src/react/` and `src/components/` import it rather than the root index, so dependencies run from root to components to react to engine, and never back. A `no-restricted-imports` block in `eslint.config.js` rejects React, `src/react`, and `src/components` everywhere in `packages/shaders/src` except those two folders and the root entries `index.ts`, `defaults.ts`, `gamut.ts`, and `poster.ts`. The rule keeps the engine extractable for a second framework binding.

## Where things live

- Specs, tickets, backlog, and status are in Linear, on the Shaders team. New work produces no spec file in the repo.
- Decisions that outlive their ticket are in `docs/adr/`.
- The domain vocabulary is in `GLOSSARY.md`. Use its terms in code, issues, and docs.
- Older implementation decisions are in git history.

## Read the doc for your task first

Before you start one of these tasks, read the doc beside it:

| Task                                                                                         | Doc                                     |
| -------------------------------------------------------------------------------------------- | --------------------------------------- |
| Write or change TSL, uniforms, materials, shader hooks, the renderer, or the output stage    | `docs/agents/tsl.md`                    |
| Write or edit code in `packages/` or `apps/`                                                 | `docs/agents/code-style.md`             |
| Work in `apps/docs`, add a component, or pick gradient colors                                | `docs/agents/docs-site.md`              |
| Change a dependency, a tsconfig, `turbo.json`, or a workflow, fix a CI failure, or publish   | `docs/agents/build-and-ci.md`           |
| Run `pnpm snap` or Playwright, or fix a failing visual spec                                  | `docs/development/visual-regression.md` |
| Finish a branch: run the reviews, write the PR body, or resolve bot findings                 | `docs/agents/pull-requests.md`          |
| Commit, branch, push, open a PR, or work beside another agent                                | `docs/agents/version-control.md`        |

Do not add code comments or JSDoc. Keep explanations in the docs and prop descriptions in `apps/docs/src/content/prop-descriptions.ts`. Preserve required tool directives.

## Check a change

Install with `pnpm install`. Before you push, run `pnpm test`, `pnpm typecheck`, `pnpm lint`, and `pnpm format:check` from the repo root. The Playwright suites are separate, and `docs/development/visual-regression.md` covers them.

## Build shaders in gated phases

Shaders doubles as the author's shader-learning project. When you build or rebuild a shader, work in small phases. End each phase at something the author can open in the docs site, then stop: show the diff, explain the new TSL and GPU concepts, and wait for the author to react in the dev server. This rule overrides any instruction from your harness or `implement` to keep working without a pause. A clean compile is not approval. `docs/agents/tsl.md` has the full process.

## Git

- Every session works in its own worktree, on a branch from `origin/main`. The main checkout stays on `main`, and nobody edits there. `docs/agents/version-control.md` has the rules.
- Put every change on its own branch and open a PR, including a one-line doc fix. `main` changes only through merged PRs.
- When you finish a branch, push it and open a PR. Don't merge or land it locally, and don't ask which integration option to use.
- Write commit messages as Conventional Commits, such as `feat(shaders): …` or `docs: …`. The scope is the package name without `@camp-dev/`. Use no emojis.
- Leave AI attribution off commits and PR bodies: no "Generated with" line and no `Co-Authored-By` trailer for an agent.
- Before a PR opens, review the PR body, commit messages, changesets, and docs as described in `docs/agents/pull-requests.md`. Use `technical-writing` when available.

## Scope

These are planned for v2 or later, even where they would be easy: image and video filters, particle systems, 3D objects and materials, text effects, Vue and Svelte bindings, a hosted registry endpoint, audio-reactive primitives, a built-in animation library, CSS custom-property theming, and per-component material hooks. Shaders accepts MotionValue-shaped signals in place of an animation library.

The author picks the docs site's hosting platform at deploy time. Ask rather than recommend one.

## Agent skills

Use [Flight Deck](docs/development/agent-setup.md) in this worktree. Use `shape` for an idea and `implement` for test-first work. For a hard failure, use `diagnosing-bugs` when available. Follow the repo’s review order even when a skill would skip a check.

### Issue tracker

Linear, on the Shaders team, with the `SHA-` prefix, reached through the Linear MCP server. See `docs/agents/issue-tracker.md`.

### Triage labels

The five canonical roles keep their default names as Linear labels. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and one `docs/adr/` at the repo root. See `docs/agents/domain.md`.

### Repo-local skills

`react-doctor` ships in both `.agents/skills/` and `.claude/skills/`. Keep its two copies identical. Other personal skills are local links. Never commit them.

## Keep this file small

`CLAUDE.md` imports this file, and every agent loads it on every turn. Session memory does not sync across machines, so record a durable preference or gotcha in the doc under `docs/agents/` that owns its topic. Add a line here only when every task needs it.
