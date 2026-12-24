# Code style

Read this before you write or edit code in `packages/` or `apps/`. ESLint, Prettier, and `tsc` enforce the mechanical rules. This file covers the conventions they cannot check.

## Components and props

- Destructure props in the component signature, and set defaults inline, as in `function MeshGradient({ speed = 2 }: MeshGradientProps)`. Order the destructured fields to match the interface.
- Name props with everyday words, not GPU jargon: `waviness` over `turbulence`, `coverage` or `radius` over `falloff`, and `balance` over `bias`. When two components share a concept, they share the name. `GLOSSARY.md` defines the names for position props and reactions, such as `center` and `swellCenter`.
- Add only what the task needs. A prop that does nothing on a component, added so its API matches another's, is still a prop to document and maintain. Grain and Dither take no `colorSpace`, because neither computes a midpoint between colors.
- Use clear names over abbreviations such as `u`, `cfg`, `ctx`, or `cb`. Loop counters and math or shader locals that mirror the math, such as `x` and `y`, are the exceptions.
- Use no emojis in code or strings.

## Keep code free of comments

Do not add comments or JSDoc to source code, tests, configuration, scripts, generated files, or code examples. Put explanations in the docs. Keep required tool directives on their own or beside the code they control, without extra prose.

## Document component props

Add each public prop to `apps/docs/src/content/prop-descriptions.ts` under the component slug. Describe what the prop controls and give its units. For a normalized prop, explain what 0 and 1 mean.

The API table reads types and defaults from the wrapper. It marks props that accept animation signals. Leave those details out of the description. A missing description fails the docs build.

## Tests

- Write tests first for Tier 2 primitives and CLI logic. Flight Deck’s `implement` runs the test-first loop.
- For how a shader looks, the test is a docs demo plus a Playwright visual regression spec, described in `docs/development/visual-regression.md`. Leave the GPU unmocked, and leave "does this gradient look right" to the screenshot.
