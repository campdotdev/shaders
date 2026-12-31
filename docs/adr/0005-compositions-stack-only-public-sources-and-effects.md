# A composition stacks only public Sources and Effects and lives in a typed document

Status: Accepted. [SHA-381](https://linear.app/campdotdev/issue/SHA-381/review-the-prototypes-and-decide-which-primitives-to-expose) extends the rule for props and controls. The extension applies as each public component adds support.

Shaders picked its next component from shaders.com's catalog (SHA-124), and the docs showed each Source alone and each Effect over a default `<MeshGradient />`. Shaders.com ships 200 components and sells finished shaders built from them. React Bits ships finished backgrounds as sealed single files. Next to both, Shaders offered parts and no finished pieces. These figures come from shaders.com's `llms.txt` and docs and from the React Bits repo, read on 2026-10-28.

We chose to lead with a Gallery of finished compositions, and to build a new Source or Effect only when a composition needs it. A composition stacks only public Sources and Effects with set props. Each one is a TypeScript document: a `stack` of Sources and Effects whose props are typed against each component, plus presets. The docs render the document, copying a composition generates a component file from it, and a later editor will edit the same document.

## Considered options

- **Export each composition from the package,** as in `<Ember />`. Rejected: a user who wants more than its props has to rewrite it, and every composition becomes a semver commitment.
- **Hand-written JSX as the source of truth.** Rejected: a composition's control panel changes props. A hand-written file supports that only with a second copy as data, which drifts from the first, or with props of its own that map onto the stack. That mapping is code the user then copies.
- **Let a composition carry its own TSL, hooks, or animation code.** Rejected: the copied file grows to hundreds of lines, an editor can't change it safely, and the next composition can't reuse that code.

## Amendment for shared patterns

The first Gallery controls edited literal props. A frequency control for a wave shared by Fill and Dot Field exposed a limit in that rule. Copying the frequency into two props lets the band of large dots drift away from the color boundary. Updating both props in a callback would hide the relationship from Copy React.

Keep the public Source and Effect list. A prop can also accept a finished, typed description of a pattern, path or style when the public component explicitly supports that input. For example, a wave can produce a color with `tide.below().palette(colors)` and a diameter with `tide.band(180).remap(1, 8)`. Only the two Sources appear in the stack.

The document stores cloneable data for known operations. Builder methods, signals, TSL nodes, callbacks and executable strings stay outside it. The document must load in Node without React or a renderer. Hand-written materials can sample supported values with TSL. The Gallery never has to reconstruct a chain from a shader graph.

One control edits one literal argument. Both uses of the wave refer to the same frequency. Presets, edits, reset and Copy React preserve that relationship. Two separately created waves with equal settings remain independent. The preview and the printer read the same active stack. The printer emits one editable declaration for a shared input, including when two paths apply different stagger amounts.

The scene owns one phase per shared animated pattern. Each consumer samples at its own position, such as a pixel or an undisplaced mark center. Joining late, removing a consumer or editing a value while paused must preserve alignment. A scene reset also applies while all consumers are absent. An explicit `phase` supplied to `samplePattern(value, { position, phase })` already accounts for speed. The sampler never advances it again.

Revisit this rule if a composition needs a control that computes several independent values or a format that cannot preserve shared references.

## Consequences

- When a composition needs something the public components can't do, that gap becomes a new Source, a new Effect, a new prop, or engine work, and it lands before the composition does. SHA-124 is a list of parts to pull from, not a queue.
- A control can target a literal prop or one literal inside a supported description. It cannot replace an operation or run a mapping function.
- The copied file holds the current literals and any public calls that use them. It doesn't pick up later improvements to the composition. A composition can enter the Gallery only when its copy runs with the published package on its own.
- Every composition renders on the WebGL2 fallback. Shaders.com is WebGPU-only and draws nothing there. CI's headless Chromium already runs WebGL2. Each composition's visual spec asserts the backend, so a runner that gains WebGPU can't drop that coverage without a failure.
- Composition code lives in `apps/docs`. When an editor app needs it too, it moves to a private workspace package, never into `@camp-dev/shaders`. Compositions add no exports to the published package. When composition code needs a component's default values in a server render or a Node test, the package can publish those values on a three-free subpath, as `@camp-dev/shaders/defaults` does for `STYLE_DIAL_DEFAULTS`. Such a subpath carries a component's values, never a composition, and the root entry exports the same values.
