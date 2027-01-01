# Writing TSL in the shaders package

Read this before you write or change TSL, uniforms, materials, shader hooks, the renderer, or the output stage in `packages/shaders`. The first section is the process for building a shader with the author. The rest are gotchas, grouped by where they bite. Each gotcha heading starts with its name, such as "the vec-uniform gotcha". Keep the name when you edit a heading.

## Build a shader in gated phases

1. Write and verify the code yourself. Skip the question about who types it. Explain TSL, GPU concepts or individual lines only when the author asks.
2. Before a feel feature, such as variance, patchiness, or a vibrancy layer, hold a short design conversation. A prop bolted onto a shader at a gate without one has failed before.
3. Translate the design into TSL one step at a time. Change existing TSL only when the step calls for it, and say so when you do.
4. End each phase with a working preview on the docs site or a dev route. Show the diff, link to the preview and say what changed visually. Wait for the author's feedback on the result before starting the next phase.
5. If the shader collects feel constants, such as bend amounts, noise frequencies, or dapple strengths, build a temporary tuning rig. Route the constants through a temporary `tuning` prop that rides uniforms, so the sliders move without a material rebuild, and wire it to a demo-panel section titled "Tuning (dev)". At the defaults-tuning gate, delete the prop, its params, and the panel section, and bake the landed values into named constants.

Implement a spec that adds or rebuilds a shader one ticket at a time, in a session with the author, so every phase stops at its gate. When using `implement`, wait for the author at each gate.

Every component folder holds at least two files. `components/<name>/<name>.tsx` is the wrapper, which holds the public props and their defaults. `components/<name>/shader.tsx` holds the TSL, and usually the uniforms. Some folders add helper modules and their tests beside the pair, such as `decay.ts` and `stroke.ts` in `cursor-ripple` and `marks.ts` in `dot-field`.

## Mount a Source

A Source mounts through `useSourceMount`, an internal hook in `react/hooks/use-source-mount/`. The hook owns the material, the full-screen plane, adding and removing the plane in the scene, disposal, the Idle vote, and the repaint after each build and on unmount. LinearGradient is the model. The other Sources still mount by hand and move over ticket by ticket under SHA-189.

The hook takes one options object:

- `build` returns what the Source draws. It runs only inside a scene and receives the scene's shader context.
- `bakedKey` is a string that names every prop compiled into the shader as a literal, such as the `stopsKey` from `useColorStops`, the color space, and the hue interpolation.
- `speeds` lists the Source's speed dials. The Source votes idle only when every one is a literal 0. A signal counts as moving even while it reads 0. Pass `'always'` for a Source that moves with no speed dial.
- `alpha` is `'opaque'`, `'straight'`, or `'premultiplied'`, and defaults to `'opaque'`. Give each Source one fixed value, because a change to `alpha` alone doesn't rebuild.

`build` returns one of three results:

- A color node, for most Sources.
- `{ colorNode, dispose }`, for a Source that creates its own render passes. The hook calls `dispose` once for each build, on the rebuild or unmount that replaces it.
- `null`, for a Source that can't draw. The hook adds no mesh.

### The baked-key gotcha: name everything `build` reads

The hook rebuilds when `bakedKey` or the scene changes, and at no other time. Everything `build` reads must be named in `bakedKey` or reach the shader through a stable uniform. A prop that does neither leaves the old material on screen. `useAnimatableUniform`, `useAnimatablePoint`, and `useAnimatableSpeed` create their uniform once and never replace it, so `build` can read their uniforms safely.

### Test a Source on a real scene

`createTestScene` in `react/test-scene.tsx` gives a test a real three `Scene` and a real `FrameScheduler`, with a stub renderer and a frame queue you step by hand. Scenes in the same test share one queue, as scenes on a page do, so `stepFrame` steps them all. For Strict Mode, pass `reactStrictMode: true` to `render` or `renderHook`. React skips the double mount when `<StrictMode>` sits inside the wrapper component, so the test would pass without checking anything.

## Keep the material stable

### The uniform-stability gotcha: push prop changes through uniforms

Hold a live value in a stable `Vector2` or `Vector3` from `useMemo(..., [])`, wrap it once in `uniform(vec)`, and write the prop into it with `vec.set(...)` in a light effect. The material effect then depends only on stable references and runs once per mount.

Colors follow the same rule, because a color written into the shader as a literal compiles a new shader on every change. Dragging a color then freezes the page, for up to 0.4 seconds a step on `Voronoi`.

- `useColorStops` in `components/shared/` takes a `stops` prop. Its `rampStops()` returns stops for `colorRamp`, and its `stopsKey` changes only when a stop is added, removed, or moved.
- `useColorUniforms` takes a plain list of colors, as `GodRays` and `WaveLines` do. Rebuild on the list's length.
- `useColorUniform` takes one color.

The exceptions are props that shape the shader's code. Every `colorRamp` consumer rebuilds when a stop is added, removed, or moved, because `colorRamp` takes literal stop positions. `DotField` rebuilds on its mark shapes.

A pass that draws colors into a texture once, such as the ramp in `LiquidGradient` or the palette in `Aurora`, must draw again when a color changes. Both hooks that take a list return a `revision` for this. Compare `revision.current` in the pre-pass with the value it last drew.

### The array-props gotcha: give arrays a stable proxy in effect deps

A wrapper default such as `center = [0.5, 0.5]` allocates a new array on every render, and so does an inline array in JSX. Never list a raw array in a heavy effect's deps. Stringify it, as `useColorStops` does with stop positions, or route a fixed-size tuple through a `Vector2` or `Vector3` uniform. `useAnimatablePoint`, which vignette's `center` goes through, is the model for the second form. Don't put colors in the string, because each change would compile a shader. Use the color hooks above.

### The build-callback gotcha: `useShaderMaterial(build)` rebuilds when `build` changes

The rebuild on a new `build` reference is deliberate, and a test asserts it. Memoize the build callback or hoist it out of the component, and keep the dependency.

### The bare-uniform-write gotcha: a bare uniform write repaints nothing

The scene renders on demand. Once every component votes static, the frame loop parks after one flush, and a value written straight into `uniform.value` waits on the GPU until something else asks for a frame. After any raw write, including `Vector2.set` on a vec uniform, call `scheduler.requestRender()`. `useAnimatableUniform` already calls it after each write. An Effect's registration rebuilds the output material and has the same problem, so `useSceneRegistration` calls it each time an Effect registers or unregisters. `useSourceMount` does the same each time a Source builds or unmounts.

For the aspect ratio, use `useAspectUniform`. It exists because twelve components wired `useResize` to an aspect uniform by hand without the call. Back then, `useResize` returned a stub on a component's first effect pass and filled in one render later, after the flush frame, so on a static scene such as the Components banner the 12:1 canvas rendered at the 16:9 fallback until a resize. `useResize` now hands over the scene's own size signal on the first render, and a visible scene redraws straight after each resize; a hidden or off-screen one draws at the new size when it resumes. A pixel-density change from a zoom or a display move takes the same path: the renderer takes up the new ratio, the signal updates, and the scene redraws.

### The Strict Mode gotcha: hooks that own disposables must survive a remount

Create, attach, and dispose in one `useEffect`. `react/hooks/use-cursor/use-cursor.ts` is the canonical pattern.

When the value has to be usable on the first render, as `useShaderMaterial`'s material does, the effect cannot create it. Build it in render, and have the effect replace it when a remount finds its instance disposed. `react/hooks/use-shader-material/use-shader-material.ts` shows the shape: the cleanup records the material it disposed, and the next mount of that same material bumps a generation that the memo depends on.

## Write TSL math that compiles correctly

### The vec-uniform gotcha: pass vec uniforms as arguments, never as chained receivers

`uv().sub(cursorUniform)` works. Chaining a method off a raw vec2 or vec3 uniform node typechecks and then produces wrong values on the GPU with no error. Build expressions from `uv()` and `vec2(...)`, and pass vec uniforms as arguments. Scalar float uniforms are safe as chained receivers, and `wave-lines/shader.tsx` chains them throughout.

### The running-minimum gotcha: use a real loop, never a select() chain

A running minimum or argmin written as an unrolled JS `select()` chain hangs the tab before the shader compiles. Each step references the accumulator twice, once in the comparison and once in the else branch. Three's `getNodeType` recursion has no memoization across references, so type resolution goes exponential in the depth of the chain. `voronoiCells`' 34-step chain froze headless Chromium. Adding `.toVar()` per step does not help, because a VarNode delegates its type lookup inward.

Write the loop with TSL's imperative side instead: `Fn`, `Loop` or `If`, and `.assign()`. That emits a real GPU `for` loop, which works on WebGPU and on the WebGL2 fallback with fixed integer bounds. `primitives/voronoi/voronoi-cells.ts` is the model, and three's own MaterialX worley uses the same pattern. Additive chains such as fbm and wave-lines are safe, because each step references the accumulator once. The fbm note about having no clean loop primitive is about dynamic counts, such as uniform-driven octaves.

### The 128-second-compile gotcha: keep heavyweight noise out of loops

Never call `mx_noise`, `simplexNoise`, or another heavyweight noise primitive inside a loop that runs many times per pixel. `voronoiCells` once sampled `simplexNoise` twice per neighbor, 68 calls per pixel, and the WebGL2 backend's synchronous GLSL compile took 128 seconds under software GL. CI's headless Chromium and local Playwright both run software GL, so every visual test looked like a hung tab.

The trap hides during development. Noise multiplied by a constant 0 is dead code the GLSL compiler drops, and only a uniform-driven amplitude forces the full compile. When loop code needs randomness, build it from `stableHash` and `stableHashUint`, as `cellRandom` and `seedInCell` in `voronoi-cells.ts` do. Their random phases drive a sine orbit that gives the same feel and compiles in milliseconds.

### The seeded-randomness gotcha: use stableHash and stay integer until the end

Never use three's `hash()` for seeded randomness. It writes its PCG constants as bare numbers, so codegen emits float literals. WGSL evaluates them at 64-bit and recovers the exact integers. GLSL rounds them into the 24-bit mantissa of an f32, so 747796405 becomes 747796416 and the two backends run different hashes (MAT-92).

The second trap survives exact constants. `hash(x).mul(0xffffff).toUint()` crosses from u32 to f32 and back. The two compilers often disagree by one ULP on the float leg, and the truncation turns that ULP into a different integer, which reseeds everything downstream. On WebGL2 it showed up as whole rows re-rolled. Chain seeds with `stableHashUint`, which stays u32 to u32, and take `stableHash`'s float only as a final output, where one ULP is invisible. Both live in `primitives/stable-hash/`.

To verify a change here, diff `/components/voronoi?visualTest=1` captures across both backends. Expect differences only at single vertex specks, never in cell-shaped regions.

### The atan2 gotcha: a -0 numerator can read as half a turn on WebGL2

`atan2(y, x)` compiles to GLSL's `atan(y, x)` on the WebGL2 fallback, and there a `y` of -0 with a positive `x` came back far from 0. Negating a product that is 0, such as `sway.negate()` when the sway is off, gives exactly -0. Swells' orbit turn did this: with no sway, the camera on headless Chromium swung around and the probe's lit-face check flipped. When `x` is always positive, use the one-argument `atan(y.div(x))`, which has no quadrant logic and returns 0 for either zero. Keep `atan2` for angles that need all four quadrants, and keep its `y` away from a negated zero.

### Type notes

- `colorNode` rejects `ShaderNodeObject<unknown>`. Type it as `Node | ShaderNodeObject<Node>`.
- `uniform(vec2(...))` has no Vector2 mutators. Use `uniform(new Vector2(...))` when you need `.set()`.
- In three 0.170 and later, `setClearColor` takes only a `Color`. Convert with `new Color(...)`.

## Keep shared work out of per-pixel loops

A loop in a fragment shader runs once per step for every pixel, so work inside it that gives every pixel the same answer is paid millions of times a frame. The WGSL dump on `/dev/aurora-benchmark` shows what landed inside the `for`. Three cases come up:

- A value that depends on the pixel and the uniforms but not on the loop index. Pin it before the loop with `.toVar()`, as the first-use gotcha below describes.
- A value that depends on the loop index alone. It differs from step to step, so no compiler can move it out of the loop. Draw it once with `createTexturePass` from `runtime/texture-pass/`, and read one texel per step. Aurora's slice palette is the model.
- A value that depends on a point the loop reaches, not on the pixel, such as Aurora's field on its sky plane. Every pixel's steps read the same 2D function. Draw it once a frame with a texture pass into a texture that covers every point the loop reaches, and read it at each step, as the draw-order gotcha below describes. The texture filter blends neighboring texels, so store the smooth value and apply any sharp shaping after the read. Aurora's field pass is the model: it stores the raw ridge sum and shapes the filaments in the march.

### The first-use gotcha: TSL writes an expression where the shader first uses it

A JS `const` that holds a TSL node names a node in the graph, not a GPU variable. Codegen writes the expression at its first use, so a value first used inside `Loop` lands inside the `for` and runs on every step. `.toVar()` appends an assignment where you call it, which pins the value there. Aurora pins its ray direction and jitter seed before its loop this way, and its phase rotations too when it works out the field inline.

Inside an `If`, the same rule can blow up the shader's size. TSL writes a plain node out in full at each place the `If` body reads it, and each copy holds copies of the nodes it reads. A chain of values that each read the one before two or three times doubles or triples at every link. The Ribbon's pulse loop reached 37 MB of GLSL this way, which took over a minute to compile and failed to link (#321). End every value an `If` body reads more than once in `.toVar()`.

The GPU's own compiler may already move a loop-invariant expression out of the loop. Apple's Metal compiler did on the M1 Max: pinning Aurora's values changed the WGSL but not the GPU time (SHA-207). Pin them anyway, because nothing promises that every compiler does the same.

## Draw into render targets the renderer can bind, and read them cheaply

The texture pass, the mesh pass, the wave field, and the output stage each draw into a render target, a texture the GPU draws into instead of the canvas. A shader then reads it back through a texture node. `createTexturePass` draws one quad. To draw a mesh of your own, as the Ribbon draws its strands, use `createMeshPass` from `runtime/mesh-pass/`, which handles its target the same way. Five gotchas apply.

### The draw-order gotcha: draw a texture the scene reads in a pre-pass

`ShaderScene` adds its render client to the scheduler before any child mounts, so each frame draws the scene first and runs the children's clients after. A texture drawn from a child's scheduler client lands after the scene pass, and the scene reads the texture from the frame before. On a running scene the lag is one frame. On the last frame before a static scene parks, a change never reaches the screen, which is the bare-uniform-write gotcha in a new form.

A client that only advances a value the draw reads can register in the scheduler's `prepare` stage, with `scheduler.add(client, 'prepare')`. Every `prepare` client runs before the render client, so the frame draws the value that tick leaves. `useAnimatableSpeed` registers its phase there, which keeps a paused scene's redraw after a resize on the phase its last frame drew. A `prepare` client still cannot draw a texture for the scene, because a redraw runs no scheduler client.

Register the draw with `registerPrePass` from the scene context instead. The output stage runs every pre-pass before the scene pass, on every frame and on the redraw after a resize. Aurora's field pass is the model. `CursorRipple`'s wave field still steps from a scheduler client, and asks for one more frame after the step that settles it.

A pre-pass runs before the scene pass, so it cannot draw a texture made from the scene. Bloom's blur chain reads the scene, and draws from a node's `updateBefore` during the output quad's draw instead, as ADR 0010 records. three calls `updateBefore` once per browser frame, so the redraw after a resize may skip it. Resize such a target when it next draws, as `components/bloom/chain.ts` does, or that redraw shows it empty.

### The float32-filterable gotcha: WebGPU binds a full-float target only with a device feature

three 0.170 binds every render target's texture as a filterable float, whatever filter the texture sets. WebGPU accepts that for an `rgba32float` texture only on a device with the `float32-filterable` feature. Without it, the bind group fails validation and the draw fails. Half floats are filterable in core. `canRenderTo` in `runtime/renderer-capabilities/` checks the feature, and `createTexturePass` exposes no texture without it, so its consumer computes the value inline instead. Apple GPUs have the feature. At a three upgrade, check whether three binds a full-float render target as unfilterable.

### The texture-matrix gotcha: chaining `.uv()` onto a bare `texture()` adds a matrix multiply to every read

A texture node built without a coordinate, `texture(map)`, runs its coordinate through the texture's offset-and-repeat matrix, a 3x3 multiply. A node made by chaining `.uv(coordinate)` onto it keeps the multiply. Pass the coordinate when you build the node, as in `texture(map, coordinate)`, and three skips the matrix. Inside a loop, the multiply runs on every step.

A pass texture from `passTexture()` is the exception. It turns the matrix off, and every `.uv()` read cloned from it keeps it off. The output stage reads the scene through one, so a stack of resamples pays no multiply per read. `output-stage.test.ts` fails if a three upgrade turns the matrix back on for those reads.

### The sample-level gotcha: a texture read inside a loop that breaks needs its mip level

A plain texture read, `texture(map, coordinate)`, compiles to WGSL's `textureSample`. It picks a mip level from how fast the coordinate changes between neighboring pixels, and WGSL accepts that only in uniform control flow, where every pixel in a group runs the same code. A loop with a `Break()` that fires at a different step for each pixel, such as a ray march, isn't uniform, so the shader fails to compile on WebGPU. Pass the level as the third argument, `texture(map, coordinate, float(0))`, which compiles to `textureSampleLevel` and is valid anywhere. Swells' march reads its field pass this way.

### The resize-rebind gotcha: a resized target that a shader samples before the next draw into it needs a version bump

`RenderTarget.setSize` frees the target's GPU texture but keeps the texture object, and three allocates it again on the next draw into the target. A shader that samples the texture first finds nothing behind it. `CursorSmudge`'s field does exactly that: it reads one texture pass while it draws into the other. three 0.170 re-creates a sampled texture only when the binding, three's record of which texture a material reads, sees a different texture object or a new version. Each texture pass draws with its own material, so the binding that reads a pass always sees the same object, and `setSize` leaves the version alone. three then logs "Bindings._update: binding should be available" and re-creates the texture itself.

`createTexturePass`'s `resize` marks the texture for update after a real size change, so the binding re-creates it without the error. Don't mark it at the same size: the update re-creates the texture and throws away its contents. At a three upgrade, check whether three still logs that error, whose source carries a TODO to remove it, and drop the version bump if it doesn't.

## The output stage owns dither, gamut, and the final quad

### The scene-dither gotcha: dither and gamut are scene-wide

`createOutputStage` in `runtime/output-stage/` sets `outputMaterial.fragmentNode = dither(renderOutput(composed))` with the output color transform off, and `ShaderScene` owns the stage. Dithering happens once, in display space. Never add `dither()` to a component's `colorNode`. The scene would dither twice, and the second pass would run in linear space. The exported `dither()` is for Mode 2 only. Gamut is scene-level for the same reason, so keep both controls off per-component demo panels.

### The shared-quad gotcha: PostProcessing shares one quad across scenes

The output stage exists because of this bug. In three 0.170, `PostProcessing` keeps `_quadMesh` and `_material` as module-level constants, and each instance's `update()` writes its output node into that one material. With two `<ShaderScene>`s on a page, both renderers draw whichever scene updated last. A fresh load hides the bug. It shows when a second scene mounts while the first is still animating: the Components banner drew every demo page's shader after a client-side navigation. `createOutputStage` owns a quad and a `NodeMaterial` per instance, and it mirrors what `PostProcessing.render` does with the tone-mapping and output-color-space toggles.

Neither headless mode shows this bug. Headless falls back to WebGL2, and the software WebGPU adapter captures black. Reproduce it in headed Chromium launched with `--enable-unsafe-webgpu --ignore-gpu-blocklist`, on a localhost page, because `navigator.gpu` needs a secure context. At any three upgrade, check whether `PostProcessing` has a quad per instance, and switch back if it does.

### The premultiplied-alpha gotcha: light-emitting layers dim quadratically

A component whose `colorNode` emits light-contribution rgb with coverage alpha, the way Aurora does, gets multiplied by alpha twice under the default `NormalBlending`, and soft wisps dim quadratically. Set `material.premultipliedAlpha = true`.

### The no-depth gotcha: a WebGPU scene has no depth buffer and no MSAA

Every component draws one quad that covers the canvas at the same depth and smooths its own edges in its shader. So `createRenderer` defaults `antialias` to false and gives the canvas no depth buffer, and the output stage's scene pass renders with `depthBuffer: false`. On WebGPU, nothing in a scene is depth-tested, and draw order alone decides what covers what. Passing `antialias: true` to `createRenderer` turns MSAA back on there, for the canvas and the scene pass. Passing `depth: true` gives the canvas a depth buffer, for a caller that draws its own scene of meshes with the renderer, as `/dev/strand-probe` does. The scene pass of a `ShaderScene` still has none.

On the WebGL2 fallback, neither setting changes anything. three creates the WebGL2 context with the browser's defaults, which include a depth buffer and MSAA. It never multisamples the scene pass, and it attaches the pass's depth texture whatever `depthBuffer` says. So WebGL2 still depth-tests, and a mesh that relies on depth would draw differently on the two backends.

three 0.170's pass node always gives its render target a depth texture. three allocates that texture at the pass's size, though WebGPU never attaches it. three's WebGPU backend also allocates a canvas-sized color buffer on every resize, and uses it only with MSAA on. At a three upgrade, check whether either allocation can be skipped.

### The timestamp-writes gotcha: three attaches a pass's timestamp writes once

`ShaderMonitor` reads GPU time from `runtime/gpu-timer/`, which times every pass the output stage draws: its pre-passes, the scene pass, and the output quad. three 0.170 reads timestamps only on its async render path, and a scene draws synchronously. So the timer turns on the backend's `trackTimestamp` flag after init, and it maps the result buffers that WebGPUBackend resolves at the end of each pass.

three puts `timestampWrites` on a pass descriptor only when it creates that pass's query set. A resize rebuilds the descriptor without them, so the pass draws untimed while three keeps resolving the last timestamps it wrote. Stopping the timer removes the writes too, unless app code has turned the flag on to time passes itself. So for each timed draw, the timer wraps the backend's `initTimestampQuery`, which three calls on each pass's descriptor right before the pass begins, and puts the writes back on a descriptor that lost them. The first frame after a resize or a restart is then timed, which matters for a paused or idle scene that draws only that frame. At a three upgrade, check whether three re-attaches the writes itself, and delete the wrapper if it does.

The flag times every pass three begins while it is on. So the timer turns it on only for the output stage's draw, and turns it off after. The same `initTimestampQuery` wrapper records each pass three begins inside the draw, and the timer reads exactly those passes, so a new pre-pass is timed with no change to the timer. A pass drawn anywhere else, such as `CursorRipple`'s wave field, never gets timestamp writes. Don't leave the flag on between frames: three would give every such pass writes that the timer never removes.

On Apple silicon the passes overlap. The output quad starts about 0.1ms after the scene pass and ends just after it, so the timer reports the union of all the passes' spans, not their sum. Metal writes no end timestamp for a pass that drew nothing, and the unwritten timestamp reads as 0.

Read GPU time with WebGPU, such as on `/dev/aurora-benchmark`, which renders Aurora at the homepage hero's size. On WebGL2 the readout shows a dash. Playwright's default headless shell falls back to WebGL2. On a Mac, the full Chromium binary in headless mode (`channel: 'chromium'`) launched with `--enable-unsafe-webgpu --ignore-gpu-blocklist --enable-gpu` runs WebGPU on the Metal adapter, and so does headed Chromium. A headless page reports a pixel ratio of 1, so `?dpr=2` draws at 1x unless the browser context sets `deviceScaleFactor: 2`. The route's header prints the drawing buffer, which reads 3272 × 1392 at 2x.

### The skewed-readout gotcha: a frame cap and a second scene inflate GPU time per frame

For changes to a composition or its stack, follow [the GPU benchmark procedure](../development/gpu.md). Use `pnpm bench:gpu time <composition> <preset>` for 192 consecutive frames. Keep 4 ms as a reference at the 2× hero size. Overlapping frames make the interval between completions a poor measure of one frame's GPU time.

Under a frame cap, the GPU clocks down in the idle time between frames, so each frame takes longer. Aurora at the hero's size at 2x read 5.0ms a frame uncapped and 7.3ms at `maxFPS={60}`. Over the same runs, the GPU's busy share fell from about 60% to about 44%. Measure GPU activity, frequency and power directly under the frame cap. Multiplying elapsed GPU time by frame rate can double-count overlapping work.

Every scene has its own GPU device. A pass can wait on another scene's work, and the wait counts toward the pass's own span. A Simplex Noise favorite read 0.2ms alone and 3.5ms beside the homepage hero (SHA-209). To time scenes that share a page, time each scene with the others out of view or paused. To measure the whole page, run it with all visible scenes active and sample the GPU directly.

## Color

- `colorSpace` sets the interpolation space. A component takes it only if it computes a midpoint between two colors. Being additive is not the test: Aurora is additive, but it blends along a depth-indexed ramp, so it takes `colorSpace`.
- Components default `colorSpace` to `oklab`. The primitives in `primitives/color-space/` differ from each other: `colorRamp` defaults to `linear`, and `mixColor` defaults to `oklab`. Pass the space explicitly.
- `hueInterpolation` matters only in the cylindrical spaces `oklch`, `lch`, `hsl`, and `hsv`. Every component with `colorSpace` takes it except `WaveLines`, which uses `colorRamp`'s default arc.
- To list the components that take either prop, run `grep -rl colorSpace packages/shaders/src/components/*/`, and the same for `hueInterpolation`. Don't keep a hand-written list. One went stale three times.
- `gamut` is a `<ShaderScene>` prop, typed `'auto' | 'srgb' | 'p3'`. The default, `'auto'`, reads `(color-gamut: p3)` and re-resolves when the display changes.
- Wide-gamut input is only a decode. `parseColor` turns `oklch()` and `oklab()` strings into unclamped linear sRGB, with no mixing prop involved. `colorSpace` is the mixing math, and `gamut` is the output framebuffer.
- Wide-gamut P3 output reaches into renderer internals, because three 0.170 has no native WebGPU P3 path. `runtime/create-renderer/gamut.ts` registers the ColorSpaces addon through `ColorManagement.define` and calls `configure()` on the `GPUCanvasContext` again by hand. Delete that manual reconfigure when a three upgrade adds the path. Headless Playwright cannot pixel-assert P3, so the `parseColorString` unit tests prove the decode, and you check the widening by eye on a P3 display.
- The `hsl` and `hsv` spaces clamp to sRGB first, because a `pow()` on a negative channel breaks WGSL constant evaluation.
- When any of this changes, update the user guide at `apps/docs/content/docs/guides/color.mdx`.

## Debugging

### The renderer-size gotcha: a cropped or zoomed shader means a wrong renderer size

When the output looks cropped, compressed, or zoomed, compare `renderer.getSize()` with the canvas client size before you look at uv or camera math. The renderer once stuck at the canvas default of 300×150, and a logical-size guard plus a `ResizeObserver` fixed it. Headless Playwright falls back to WebGL2 here, because `navigator.gpu` exists but device init fails.

### The transparent-compile gotcha: `getShaderAsync` throws on a transparent mesh

`renderer.debug.getShaderAsync` compiles the scene first. In three 0.170 that compile passes four arguments to the five-parameter `_renderTransparents`, so it throws on any scene with a transparent mesh. The throw skips the compile's cleanup and leaves the renderer building pipelines without drawing, so the canvas goes blank. Set `renderer.transparent` to `false` around the call, as `apps/docs/src/app/dev/aurora-benchmark/benchmark-scene.tsx` does. The compile reaches that call before its first `await`, so the flag is back on before the next frame draws.
