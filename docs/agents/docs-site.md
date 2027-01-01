# Working in the docs site

Read this before you work in `apps/docs`: a component page, a demo panel, a dev route, the site chrome, or adding a component. For motion and interaction polish, use the project’s `design-engineering` skill when available. Follow [the animation guide](../development/animation.md) for the site’s motion rules.

## Add a component

The package ships no manifest. The docs site keeps its own record of each component in `apps/docs/src/content/components.ts`: one description and one category per component, keyed by slug. The slug is also the URL segment and the folder name under `packages/shaders/src/components/`, and `props.ts` reads that folder to build the API table.

Add the component folder in the package and export the component from `packages/shaders/src/components/index.ts`. Register the slug in `components.ts` and document its props in `apps/docs/src/content/prop-descriptions.ts`. Add a demo island at `apps/docs/src/app/components/<slug>/demo.tsx`, an entry in `COMPONENT_PAGES` in `apps/docs/src/app/components/demo-registry.tsx`, an entry in `apps/docs/src/compositions/component-map.ts`, an entry in `scripts/build-posters.sh`, and a visual regression spec at `apps/docs-tests/visual/<slug>.spec.ts`, whose baselines `pnpm snap <slug>` generates, as `docs/development/visual-regression.md` describes. The posters script writes the poster the demo shows before its first frame, then cuts the thumbnail for the component's card on `/components` from it. A component with no thumbnail shows a broken image on its card and fails `components-index.spec.ts`. The registry is what generates the page: `[slug]/page.tsx` builds its static params from `COMPONENT_PAGES`, so a component without an entry gets no route. A new sidebar group is one more entry in `taxonomy.ts`. The demo's controls go in a `<Component>Fields` function, and its `*Controls` renders `<ControlPanel><ComponentFields /></ControlPanel>`. A composition's control on a prop with no library default hides unless the composition sets the prop or the component has a seed in the `SEEDS` map in `compositions/seed-fields.ts`, as FractalNoise's contrast and balance have. A seed that turns a name into a number, as FlutedGlass's cross-section does, also needs an entry in `PRINTERS` in the same file, so the copied file prints the name again. A control on a stop's position, such as `stops.0.position`, hides unless the composition sets that position or the component is in `POSITIONED_STOP_COMPONENTS` in `compositions/store.ts`, whose store writes out every stop's position.

## Add a composition

A composition is a typed document, as ADR 0005 decides. Write it at `apps/docs/src/compositions/<slug>/composition.ts` with `defineComposition` from `compositions/define.ts`, then add it to the `COMPOSITIONS` array in `compositions/index.ts`. The array's order is the Gallery's order, and `/gallery/<slug>` builds its static params from it.

- `stack` names each Source or Effect by its export name, under an `id` that is unique in the composition. Presets and controls address an entry by its `id`. Never call an entry a layer.
- Use literal props in the current Gallery. ADR 0005 also permits finished pattern descriptions once the published component, document types, controls and Copy React support the input. Keep preview-only builders in the dev routes. The types reject a component the component map lacks, a prop the component doesn't have, a callback or signal prop, a preset or control that names a missing entry, and a control path whose value doesn't fit its kind.
- A document imports only types. `compositions/component-map.ts` is the one file that imports the components, and `define.ts` reaches it through `import type`, so server code and the docs' Node vitest can read every document. A test fails when a component in `content/components.ts` is missing from the map.
- `presets` and `controls` fill the page's Customize panel. A preset is a partial override per entry id. The picker lists the default preset, the stack's own props, before them, under the document's `defaultPresetName`. Name it for the look, such as "Dusk", never "Default". Loading a preset starts again from the library defaults with the stack's props on top, then applies the override, and Reset returns to the loaded preset. A control writes one literal at `<entry>.<path>` in the panel's store. For a shared pattern, preserve the link to that argument through edits, preset changes, reset and copy. A control on the coordinates of a position prop set to `'cursor'`, such as `center.0`, hides while the prop follows the pointer, so keep the position a point wherever a control edits it.
- Copy React, in the page header, hands out the file `compositions/generate.ts` prints from the panel's state. It sets a prop when the document or the loaded preset sets it, or when the prop has moved off its library default. `golden.test.ts` commits that file for every preset as `compositions/<slug>/generated/<preset>.tsx`, except that the default preset's file is always `default.tsx`, so CI's typecheck, lint, and format check run on the exact code a visitor copies. After you add or change a composition, or change the generator, rewrite the files with `pnpm --filter @shaders/docs test -u` and read their diff.
- Add a `slug:ExportName` entry to the composition loop in `scripts/build-posters.sh`, where `ExportName` is the `export function` name in `generated/default.tsx`, and run `pnpm posters`. The name is the title in PascalCase, with `Composition` after it when that name would repeat one the file imports, as in `MeshGradientComposition`. `pnpm posters` captures `compositions/<slug>/generated/default.tsx` to `public/posters/gallery/<slug>.jpg`. The composition page shows the poster before the scene's first frame, and the Gallery card shows it at rest. A test in `compositions/index.test.ts` fails when the poster is missing.
- Give the composition a visual spec at `apps/docs-tests/visual/gallery-<slug>.spec.ts`, modeled on `gallery-reeded-glass.spec.ts`. It asserts that `window.__shadersBackend` is `'webgl2'` before any screenshot, because every composition must draw on the WebGL2 fallback. It then takes one baseline per preset, the default included, choosing each preset through the picker. `pnpm snap gallery-<slug>` writes the baselines.
- Follow [the GPU benchmark procedure](../development/gpu.md) for every preset. Report uncapped GPU time, power at the docs frame cap and headroom at Balanced in the PR. [ADR 0011](../adr/0011-measure-gpu-time-power-and-headroom-separately.md) keeps 4 ms as the hero reference.
- Use `PREVIEW_FPS` from `lib/preview-fps.ts` for a live demo's frame cap. Keep it out of the composition document, usage snippet and copied code. `CompositionScene` applies it to both the Gallery card and the composition page.

## The SSR gotcha: keep three out of server code

`three/webgpu` reads `self` at module load, so any server render that imports it crashes.

- Load anything that reaches the renderer through `next/dynamic` with `{ ssr: false }`. Every demo loads its `scene.tsx` that way.
- For a scene that mounts on a hover or a click, call `import()` from an effect or a preload instead, and render the loaded component. `next/dynamic` is `React.lazy` underneath. A lazy component suspends on its first render even when its module has already loaded, and React 19 then holds back the reveal by 300ms. `useLoadedScene` in `lib/use-live-on-hover.ts` does this, and `components/favorites/favorite-scenes.tsx` and `app/gallery/gallery-grid.tsx` use it.
- Scalar code has a three-free import path, so reach for it before `ssr: false`. CPU color math comes from `@camp-dev/shaders/color`, FractalNoise's `STYLE_DIAL_DEFAULTS` from `@camp-dev/shaders/defaults`, and `useDisplayGamut` from `@camp-dev/shaders/gamut`. A lint rule on `apps/docs/**` rejects those names from the package root, and each subpath has a `// @vitest-environment node` test that fails if three enters its import graph.
- The package's root entry, `gamut.ts`, and `poster.ts` open with `'use client'`. The directive lives in source because the docs site compiles the package from source. `generateMetadata` and other server-only logic import from `@camp-dev/shaders/color` and `@camp-dev/shaders/defaults` only, which have no directive and no path to three. An RSC page can also render what `/gamut` and `/poster` export, because both are client boundaries that never import three.
- three ships two standalone bundles, `three.module.js` and `three.webgpu.js`. Importing both duplicates three's core, which shows up as `Cannot read properties of undefined (reading 'usedTimes')` on dispose. `next.config.ts` aliases `three`, `three/webgpu`, and `three/tsl` to the webgpu bundle. Keep all three aliases.

## Demo panels

`apps/docs/src/components/controls/README.md` describes the four parts of a demo island. Two rules keep the panels responsive.

### The demo-store gotcha: subscribe to a leaf, never a container

`writeAtPath` in the control store rebuilds every object and array along the path it writes. A component that subscribes to the root params object, or to a list's array, re-renders on every write anywhere inside it, and the controls are deliberately unmemoized, so the re-render cascades. The cascade has bitten three times. Subscribe to a leaf, or to a stable primitive such as a list's `length`. Read containers at event time, without subscribing, through `useControlStore()`. `ListInput`'s add and remove handlers are the model.

### Colors commit on release, numbers commit live

`ColorPopoverContents` holds a draft and writes to the store on pointer release. `SliderInput` writes on every change. Colors and most numbers ride stable uniforms, so those writes don't compile a shader. A stop's position does, because `colorRamp` takes literal positions. Don't put a prop in a scene's React `key`: that remounts the component and compiles its shader again.

### Color values are `oklch()` strings

Use `<ColorInput>` from `apps/docs/src/components/controls/` for every color control. It edits in OKLCH and always writes `oklch()` strings, which keeps wide-gamut input working. `parseColorString` accepts only hex, `oklch()`, and `oklab()`, and throws on `rgb()` or `hsl()`. Write initial values in `params.ts` as `oklch()` strings. Pure black is `oklch(0 0 0)`.

Keep dither and gamut controls off component panels. Both are scene-wide.

## Choose gradient colors

These rules cover component defaults, demo palettes, and any gradient on the site.

- Use analogous hues. Keep a linear gradient's 2 or 3 stops within about 60° of each other on the hue wheel, and a mesh gradient's 4 or 5 stops within about 120°.
- Give a 2-stop gradient hues that stay saturated at the midpoint. Complementary pairs pass through gray.
- Build depth from lightness, not hue. Keep at least 0.10 of OKLCH lightness between stops.
- Keep backgrounds subtle and accents bold. Check text contrast at the lightest point and at the darkest point.

## Dev-only routes

Name a debugging or probe page `page.dev.tsx`. The site is a static export, so every page the router sees lands in `out/`, and pagefind then indexes it for site search. `next.config.ts` adds `dev.tsx` and `dev.ts` to `pageExtensions` only when `INCLUDE_DEV_ROUTES=1`, so a plain `next build` never sees these pages.

Three places set the flag, and they must stay in step:

- The `dev` script in `apps/docs/package.json`, so the probes work locally.
- The Playwright `webServer` command. The visual specs that load `/dev/*-probe` need it. Playwright builds the production bundle, so gating on `NODE_ENV` cannot work.
- The `build` task in `turbo.json`, which declares `INCLUDE_DEV_ROUTES` under `env`. Turborepo 2 runs in strict env mode and drops any variable a task does not declare.

To verify a change here, build both ways and check whether `apps/docs/out/dev/` exists. A throwaway prototype route follows the same convention. The `prototype` skill's advice to hide a variant switcher behind `process.env.NODE_ENV !== 'production'` fails here for the same reason.

## Restart a broken dev server properly

A local Playwright run or `pnpm snap` corrupts a running dev server, as `docs/development/visual-regression.md` explains. `next dev` can also wedge at full CPU after a batch of edits to `apps/docs/src/content`, stop answering every route, and ignore SIGTERM. To restart it:

1. Find the listener with `lsof -ti tcp:<port> -sTCP:LISTEN` and kill it. The port is 3000 unless you started the server with `PORT`. `next dev` spawns a child worker that holds the port and survives a kill of its parent. Keep the `-sTCP:LISTEN` filter, because without it `lsof` also returns the browser helper for any open tab on the port, and killing that crashes the tab.
2. Confirm the port has no listener. If one survives, `kill -9` it.
3. Delete `apps/docs/.next`.
4. Start the server. If you delete `.next` while a server boots, it answers 500 on a missing `routes-manifest.json`.
