# @camp-dev/shaders

## 0.24.1

### Patch Changes

- 23ed1ba: `LinearGradient` now mounts through an internal hook that every Source will share. Its props and its image are unchanged.
- 50d9de5: Changing a color no longer compiles a new shader, so colors can change on every frame without freezing the page. This covers every component that takes colors. Adding, removing, or moving a stop still compiles a new one.

  `ConicGradient` and `RadialGradient` now repaint a still scene when a stop moves, or when `colorSpace` or `hueInterpolation` changes.

- 2fd59ed: A parked scene now redraws when a `LinearGradient`, `Voronoi`, or `DotField` unmounts, or when `stops`, `colorSpace`, or `hueInterpolation` changes on `LinearGradient` or `Voronoi`. Before, the old image stayed on screen until something else asked for a frame. A scene frozen with `paused` still holds its frame.
- 2fd59ed: `DotField` now draws nothing when `dotSize` is 0 or less. Before, a mark could still show where a grid point landed on or near the center of a pixel.

## 0.24.0

### Minor Changes

- 5617728: Add `Bloom`, an Effect that spills light from the bright parts of the image beneath it. Mount it after the Sources it should act on inside a `ShaderScene`. Whatever is brighter than a threshold glows: the glow is hot against the light and falls to a quarter each time the distance doubles. Its props:

  - `strength` sets how much of the glow is added over the image. `strength={0}` leaves the image unchanged and skips the glow's GPU work, and values above 1 add more, so bright parts can clip to white.
  - `radius` sets how far the glow reaches, from 0 to 1. At 1 it reaches about a third of the canvas's height. The glow stays as bright against the light at every radius, so a wider glow holds more light. The glow scales with the canvas and holds the same light at any pixel density.
  - `threshold` sets how bright a part of the image has to be before it blooms, as a luminance. `threshold={0}` blooms everything. Light fades in from half the threshold up to it. A Source that adds light can pass 1, so values above 1 work.

  Every prop takes a static value or an animation signal, and no prop change rebuilds the shader. `Bloom` reads the image through the same sampler every other Effect does, so a UV warp mounted before it shapes the glow. Where the glow lands on a transparent part of the scene, it shows over the page behind the canvas. A scene of still Sources under `Bloom` stops drawing. It works in Mode 1 only.

- 2b8fb4a: Add `usePress()` to read mouse and pen presses, finger taps, and scripted presses in a `ShaderScene`. Subscribe with `on('press', listener)` or call `get()` for recent positions and ages.

  Pass a controller from `usePressController()` to the scene's `presses` prop. Call `controller.press()` for the center or `controller.press({ x: 0.25, y: 0.75 })` for a point a quarter of the way across and three quarters down. Set `pointerPresses={false}` to accept only scripted presses.

- 0b53ebf: Add color and a second drawing mode to `<Ribbon>`.

  - `colors` takes the ribbon's two colors. Stripes of the first color, the second color, and a deep shade of the first run down the strands. The Ribbon blends them in OKLab. A color change recompiles nothing.
  - `stripeCount` sets how many times the three stripes repeat across the ribbon's width. `stripeCount={0}` draws every strand in the first color.
  - `stripeDrift` sets how fast the stripes drift sideways across the strands. A negative value reverses the drift. The scene stops redrawing only when `speed`, `twistRoll`, and `stripeDrift` are all 0.
  - `mode` picks how the ribbon draws over what is beneath it. `'glow'`, the default, adds its colors as light, for a dark Source or page. `'ink'` lays its colors over what is beneath, so the ribbon shows on a light Source, where added light would vanish. The Ribbon can't see what is beneath it, so it never picks the mode itself.

- b2e89b3: Add `hoverPulse` to `<Ribbon>`. With it on, sweeping the pointer across the ribbon lights the strands under the pointer's path. The light runs both ways along those strands and fades, and a longer sweep lights a longer run. A touch that scrolls the page and a `strokeAt` point on the scene launch pulses the same way.

  - `hoverPulse` defaults to `false`. While it is off, the Ribbon attaches no pointer listener.
  - A still Ribbon redraws only while a pulse is alive.
  - Under the `paused` reduced-motion policy the Ribbon launches no pulse.

  Add `travelingPulse`, a Tier 2 primitive. `travelingPulse(behind, age, { tail, life })` returns the brightness of a pulse of light at a point `behind` its front: brightest at the front, fading over `tail` behind it, and fading out as `age` nears `life`.

- ac4ef00: Add `intro` to `<Ribbon>`. When the Ribbon first appears, each strand draws in along its length behind a bright head, over about 1.5 seconds. The strands start a little apart in time, so their tips form a ragged edge.

  - `intro` defaults to `true`. `intro={false}` starts on the finished ribbon.
  - The intro plays once per mount. A prop change doesn't replay it.
  - Under reduced motion the intro skips to the finished ribbon.
  - A still Ribbon draws its intro and then stops drawing.
  - A hover pulse launched during the intro lights only the part of a strand that has drawn in.

- 32aa917: Add `pressPulse` to `<Ribbon>`. Hold anywhere on the canvas to charge an orb, then release to send a pulse both ways along every strand. A scripted press from `usePressController()` launches the pulse immediately.

  `pressPulse` defaults to `false` and works alongside `hoverPulse`. The `paused` reduced-motion policy disables both.

- f992750: Add `<Ribbon>`, a Source that draws a band of fine strands of light. The band waves along its length and turns over on itself, and where it turns edge-on its strands crowd into a bright knot. The Ribbon draws only its strands, so stack it above a Source or put it on a page that suits its `mode`.

  - `strandCount` and `strandWidth` set how many strands the ribbon has and how thick each one is, in CSS pixels.
  - `width`, `swing`, `wavelength`, and `angle` set the ribbon's shape and where it runs. One unit is the canvas height.
  - `twist` is how many times the ribbon turns over per unit of its length, and `curl` bends it across its width.
  - `depthContrast` sets how much wider and brighter the near side draws than the far side.
  - `speed` drifts the ribbon's waves, and `twistRoll` rolls the knots along it. With both at 0 the scene stops redrawing.

  Add `ribbonPath`, the fifth strand primitive, for Mode 2. It is the path `<Ribbon>` draws: `ribbonPath(along, across, seed, time, options)` returns a 3D `position` to hand to `extrudeStrand`, and `nearSide`, which says how far the strand is turned toward the viewer.

- 05df650: Add `quality` to `<ShaderScene>`. Choose `"balanced"` to cap the pixel ratio at 1.5 or `"eco"` to cap it at 1. The default, `"high"`, keeps the previous cap of 2. An explicit `maxDPR` overrides `quality`.

  You can change either prop without restarting the animation. A paused scene redraws the same frame at the new resolution. When the drawing resolution changes, `useResize()` now notifies listeners even if the canvas's CSS size and the display's pixel ratio stay the same.

- 216fa6c: Add the strand primitives, which draw fine curves of light as a mesh in a Mode 2 scene. Your camera draws the strands, so they move with your scene and pass behind your meshes.

  - `createStrandGeometry({ strands, samples })` builds a mesh of strips, one per strand.
  - `strandAttributes()` returns each vertex's place on its strand as TSL nodes: `across`, `seed`, `along`, and `side`.
  - `extrudeStrand(path, { strandWidth })` widens a path into a strip `strandWidth` CSS pixels thick at any distance from the camera. The path maps `along`, `across`, and `seed` to a 3D point. It returns a clip-space `position` and the signed `distance` in CSS pixels from the strand's center line.
  - `strandProfile(distance, strandWidth)` is the Gaussian falloff across a strand. A strand thinner than 3 CSS pixels keeps that width and dims. `MIN_STRAND_HALF_WIDTH` exports that floor as a half-width.

  `useShaderMaterial` takes the two nodes a strand needs. Its build callback returns a color node, as before, or `{ color, vertex }`, and the `vertex` node becomes the material's `vertexNode`. A new second argument, `{ blending: 'additive' }`, makes overlapping meshes sum into light. An additive material is transparent and writes no depth. Existing calls work unchanged.

  `createRenderer` takes a `depth` option. `depth: true` gives the canvas a depth buffer on WebGPU, for a scene of your own where a nearer mesh hides a farther one. It defaults to `false`.

- 67b49e0: `Swells` can now draw long folds that lift and settle in place. Use `stretch`, `bend`, and `gather` to shape the folds. `sheenFocus` narrows the highlights, and `sheenStretch` extends them perpendicular to the wind, even where the crests curve.

  Set `glideSpeed` and `swellSpeed` to 0 to keep the camera and crests from traveling. Raise `billow` to lift the folds and adjust `billowSpeed` to change how often a gust passes. The new props preserve the original look and motion by default.

- 383b763: `Swells` draws about 30% faster. Its ray march now skips the air above the tallest crest, works out the ripples only near the camera where they show, and decides once per ray whether it stays inside its field texture. Far rays reach ground they used to stop short of, so the far swells sit a little lower and the band at the horizon is thinner.

  `marchHeightMap` takes a new `maxHeight` option: a height the ground never rises above. With it, a ray heading down starts where it drops to that height, and a ray heading level or up stops where it climbs past it. Ground that does rise above `maxHeight` is cut off there.

### Patch Changes

- 2f0f4a9: Fix rounded bands in the glow around moving Ribbon strands. Bloom now extracts bright light at full resolution before it blurs the image.
- e647877: A position prop set to `"cursor"` now follows the pointer only while it is over the canvas. When the pointer leaves, the point eases back to its rest point over about a quarter second, and moving the pointer off the canvas no longer moves it. The rest point is the `cursorInitial` option of `useAnimatablePoint`, which defaults to the canvas center. Before, `parallaxCenter="cursor"` on Swells and `center="cursor"` on Vignette kept tracking the pointer anywhere on the page.
- 2196198: A position prop set to `"cursor"` outside a `<ShaderScene>` now holds its start and listens to nothing. Before, `useAnimatablePoint` attached a window `pointermove` listener and ran a `requestAnimationFrame` loop there, though a component outside a scene has nowhere to draw.
- 7a68464: `parseColorString` and `parseOklchString` now read an `oklch()` hue written in `turn`, `grad`, or `rad`, as CSS does, and return it in degrees. Before, only a bare number or a `deg` suffix parsed, and any other unit threw.
- 2b9e77d: `parseColorString` and `parseOklchString` now read `none` as an `oklch()` hue, as CSS does, and treat it as 0. Before, `oklch(0.6 0 none)` threw.
- 8c0dd8a: The package no longer includes JSDoc, so editor hovers show types without descriptions. Each component's API reference still lists the prop descriptions, types, and defaults.
- 29828cc: The renderer now takes up a new display pixel ratio, capped at `maxDPR`, when the page zooms or the window moves to a display with another scale. Before, it kept the ratio it was created with, so a canvas moved from a 1x to a 2x display drew at 1x and looked soft. `<ShaderScene>` resizes the renderer and redraws on a density change even when the canvas's CSS size stays the same.
- 2f0f4a9: Remove the temporary `tuning` prop and the `RibbonTuning` type from `<Ribbon>`. The values the prop exposed are now constants, and the prop defaults stay as they were.

  To spread the light of a glow-mode Ribbon's knots, stack `<Bloom />` above it. Bloom's default `threshold` of 0.3 is set for that stack.

- c3f105f: `Swells` takes fewer samples for short cast shadows. This saves the most GPU time when the light is high. Shadow edges can look slightly different under a low light.
- 9e8f007: `useShaderMaterial` now survives a Strict Mode remount. Before, the effect that disposed the material ran its cleanup while React kept the memoized material, so the hook returned a material it had already disposed. An `<Activity>` re-show took the same path. The hook now rebuilds the material when a remount finds it disposed, and still returns a usable material on the first render.

## 0.23.0

### Minor Changes

- 28b02c2: `Aurora` draws its field into a texture once per frame, and each march step reads the texture instead of working out five noise octaves, 60 times for every pixel. The texture stores the field before the shaping that makes the thin filaments, so the texture filter blends a smooth value and the filaments stay sharp. Pixel values shift slightly, but the curtains look the same. At 3272 by 1392 device pixels on an M1 Max, Aurora's GPU time per frame drops from about 14.4 ms to about 5.0 ms. Where the renderer cannot draw into a half-float target, on WebGL2 without `EXT_color_buffer_float`, Aurora works out the field at every step as before.

  `ShaderContextValue` gains `registerPrePass`, which adds a draw that runs before the scene's meshes on every frame, including the redraw after a resize. A hand-built context, such as a fake one in a test, needs `registerPrePass` too, and `() => () => undefined` registers nothing. `ShaderMonitor`'s GPU time counts these draws along with the scene pass and the output quad.

  `TexturePassOptions` gains `format`: `RGBAFormat`, the default, for four channels, or `RedFormat` for one.

- fee293c: Add `createTexturePass` and its `TexturePass` and `TexturePassOptions` types. A texture pass draws a TSL node into a render target of its own, and exposes the texture, `render`, `resize`, and `dispose`. It exposes no texture when the renderer cannot render to or bind the requested texel type: on WebGL2 without `EXT_color_buffer_float`, or for a full float on a WebGPU device without `float32-filterable`. After a lost device, it goes inert.

  `Aurora` draws its 60 slice colors into a texture once per material build, instead of running its color ramp 60 times for every pixel. It also works out its per-pixel constants before its march loop. It looks the same as before. At 3272 by 1392 device pixels on an M1 Max, Aurora's GPU time per frame drops from about 18.4 ms to about 14.4 ms.

- b4c6cdf: Add `CursorTrail`, a cursor effect that lights a trail behind the pointer. Mount it after a Source inside a `ShaderScene`. The trail is widest at the pointer and tapers to a point along the path behind it. When the pointer stops, the trail draws in along its path. It adds light to the image beneath it rather than scaling its color, so an Effect mounted after it, such as `PaletteMap`, maps the trail with the image. Its props:

  - `radius` sets the brush radius in canvas heights. It defaults to 0.1.
  - `intensity` sets the light added at full heat, in linear color. It defaults to 0.5.
  - `decay` sets the seconds a stopped pointer's trail takes to draw in. A moving pointer trails about as far as it travels in that time. It defaults to 0.75.
  - `grow` widens the whole trail with the pointer's speed, as a share of `radius`, and eases it back as the pointer slows. It defaults to 0.3, and `grow={0}` keeps one size at every speed.
  - `smoothing` averages the path behind the pointer over that distance in canvas heights, so the trail follows a smoother curve than the pointer took. The head stays on the pointer. It defaults to 0.05.
  - `hold` keeps a steady spot under a still pointer until the pointer leaves the canvas. It defaults to `false`.

  Every prop except `hold` takes a static value or an animation signal. `intensity={0}` or `radius={0}` turns the effect off. Under the `paused` motion policy, the trail is off, and only a held spot shows. It works in Mode 1 only.

- 5862f45: Add `FlutedGlass`, an Effect that shows the image beneath it through repeating flutes of glass. Mount it after a Source inside a `ShaderScene`. Each flute bends the image under it into a squeezed copy, catches a highlight along the wall that faces the light, and darkens near its grooves where the glass turns steep. Its props:

  - `fluteWidth` sets each flute's width in CSS pixels.
  - `angle` sets the direction the flutes run, in the degrees `LinearGradient` uses, so the default of 90 gives vertical flutes.
  - `refraction` sets how far the glass bends the image, and `refraction={0}` leaves it unchanged.
  - `dispersion` splits the image's colors where the glass bends, as a share of the bend. Blue bends further than red, as in real glass, so colors fringe near the grooves and the flute centers stay clean. `dispersion={0}` turns the split off.
  - `crossSection` sets each flute's shape, from a pointed `'prism'` through a `'round'` lens to a `'flat'` top with steep walls, or any number from 0 to 1 between them.
  - `lightAngle` sets where the light comes from, in degrees that turn the same way as `angle`: 0 from the right and 90 from above. It defaults to 135, the upper left. The light stays put while `angle` turns the glass.
  - `highlight` and `shadow` set how strong the highlight and the shadow are, from 0 to 1. `highlightColor` tints the highlight.

  Every prop except `highlightColor` takes a static value or an animation signal. Near the canvas edge, the glass mirrors the image back onto the canvas. `FlutedGlass` bends only what Sources drew, never the output of an Effect such as `Grain`, so mount such Effects after it. It works in Mode 1 only.

  Add the `fluteSurface` primitive for Mode 2. For a position, it returns the bend to add before you sample your own texture, the slope and steepness of the glass, and how far the position sits from its flute's center.

- f485ca1: `FractalNoise` gains `angle` and `stretch`, which draw the field out into streaks. `angle` is the direction the features run, in degrees on screen, the degrees `FlutedGlass` uses: 0 runs them left to right and 90 runs them bottom to top. `stretch`, 1 or more, multiplies how much longer each feature runs along `angle`. At 1, a feature is as much longer than wide as the canvas is wider than tall, so on a 2:1 canvas a stretch of 3 draws features 6 times longer than wide. With `stretch` above 1, `scale` counts features across the streaks. Both take a static value or an animation signal, and change without rebuilding the material. At the defaults, `angle` 0 and `stretch` 1, the field draws as before.
- bcb9019: Add `HeatShimmer`, an Effect that wavers the image beneath it, the way hot air does. Mount it after the Sources it should act on inside a `ShaderScene`. Small lumps of shift rise up the canvas and change shape as they go, and the image beneath wavers with them. With no props the whole image wavers. Its props:

  - `strength` sets how hard the shimmer pushes, from 0 to 1. 1 is close to the most the image takes before it folds over itself, and a low `scale` can fold it sooner. `strength={0}` leaves the image unchanged.
  - `scale` sets how many lumps fit in the canvas's height. Higher is more and smaller, as on `FractalNoise` and `SimplexNoise`, and a change of scale keeps the look's strength.
  - `speed` multiplies the shimmer's pace. A negative speed makes the shimmer sink, and `speed={0}` holds it still as a fixed warp.
  - `band` confines the shimmer to a horizontal band with soft edges.
  - `bandPosition` sets the band's middle, from 0 at the top of the canvas to 1 at the bottom. Its JSDoc gives the formula that puts the band on `Swells`' horizon.
  - `bandHeight` sets the band's full height, as a share of the canvas's height.
  - `bandFeather` sets the share of the band, from each edge inward, that fades. `bandFeather={0}` gives hard edges.

  Every prop except `band` takes a static value or an animation signal, and no prop change rebuilds the shader. `HeatShimmer` bends only what Sources drew, so an Effect such as `Grain` stays still whether you mount it before or after the shimmer. Over a flat color it shows nothing. `bandPosition` takes a number, not `'cursor'`. The shimmer slows under reduced motion, and a scene of still Sources stops drawing when `strength` or `speed` is 0. It works in Mode 1 only.

- d0cf494: `LedWall` gains `variation` and `panelColor`. `variation` sets how unevenly the dots are lit: 0 lights every dot the same, and the default, 0.5, keeps each dot's fixed brightness between half and full, as before. `panelColor` is the color of a panel behind the dots. It fills the gaps, and a dim or flickering dot fades toward it. Left unset, the panel is transparent and the wall draws as before.
- ec69ebe: Add `LiquidGradient`, a Source that streaks bands of color along slow, curling currents, like paint stirred into liquid. Mount it inside a `ShaderScene`. `stops`, `colorSpace`, and `hueInterpolation` pick the colors, as they do on `LinearGradient`. `angle` and `repeat` lay the bands out before the current moves them, and `softness` sets how the colors meet, from hard bands at 0 to full blends at 1. `swirl` sets how far the current carries the colors, `scale` sets roughly how many eddies span the canvas's height, and `speed` sets how fast the current drifts. Each of those six props takes a static value or an animation signal. `seed` picks a different layout with the same look. A literal `speed={0}` holds the current still and lets the scene park. It works in Mode 1 only.

  `LiquidGradient` draws the current, a noise field, and its palette into textures before the scene pass, and redraws each texture only when a prop it depends on changes. Where the renderer cannot draw into a half-float target, on WebGL2 without `EXT_color_buffer_float`, every read works its value out from the noise or the palette instead. The result looks the same and costs more GPU time.

- 3b47dad: Add `PaletteMap`, an Effect that repaints the image beneath it in a few chosen colors, picked by lightness. Mount it after a Source inside a `ShaderScene`. The darkest areas take the first color and the lightest take the last, with the rest spaced evenly between. Where two colors meet, single cells of each scatter into the other through a blue-noise dither, so no band edge is a clean line. Its props:

  - `colors` is the palette, darkest input first, as 2 or more hex, `oklch()`, or `oklab()` strings.
  - `pixelSize` sets the edge of one cell in CSS pixels. Each cell takes one color.
  - `spread` sets how far the colors scatter into each other: 0 draws clean edges, 1 mixes them across the whole step between two colors, and above 1 scatters stray cells into flat areas too. It defaults to 0.5.

  `pixelSize` and `spread` take a static value or an animation signal. To give each dot of an `LedWall` one color, mount `PaletteMap` before the wall and set `pixelSize` to the wall's `spacing`. `PaletteMap` doesn't recolor Effects that change color in place, such as `Grain`. They always run after it, so mount them after it. It works in Mode 1 only.

- b899dd9: An Effect can now take more than one sample of the image beneath it. `useResample` registers a resample, a function that receives the sampler for everything mounted beneath the Effect and returns the sampler that replaces it. The new sampler can call the one beneath as often as it needs, such as three times for a color split. The `Resample` and `Sampler` types describe the two functions. `useBasePassUv` keeps its signature and registers the resample that samples beneath once, at the warped coordinate. `Dither`, `LedWall`, `CursorRipple`, and `CursorSmudge` draw the same as before unless two of them stack.

  When two UV warps stack, the last-mounted one is now the top layer, the way every other Effect stacks. Before, the first-mounted UV warp moved the screen coordinate first, so `<Dither /><CursorRipple />` pixelated the water along with the image beneath it. Now Dither pixelates the image, and the water bends the pixelated result.

  Effects now keep their place in the stack. An Effect that registers again, because a value in its `deps` changed, goes back where it was instead of moving to the top. `CursorRipple` now stacks where it is mounted. Its UV warp and its shine used to register one render late, after every Effect beside it, so `<CursorRipple /><Grain />` added the shine over the grain. Now Grain runs over the shine.

  `ShaderContextValue` and `OutputStage` replace `registerBaseUvTransform` with `registerResample`. If you call `registerBaseUvTransform` yourself, register `(sampleBeneath) => (coordinate) => sampleBeneath(warp(coordinate))` with `registerResample` instead. `registerResample` and `registerOverlay` take an optional `Slot` as their second argument. A registration under a slot that registered before goes back to that slot's place. `useResample` and `usePostProcessPass` pass one for you.

- 618e2ad: `<ShaderScene>` takes a `maxFPS` prop, which sets the scene's frame cap, the most frames per second it draws. With no frame cap, a scene draws at the display's refresh rate, as before. `maxFPS={60}` draws every other frame of a 120 Hz display. A new value applies from the next frame without rebuilding the renderer. Frames that a prop change asks for count against the cap, but a resize still redraws at once. A frame cap never wakes a parked scene or resumes a paused one.

  `FrameScheduler.setMaxFPS` sets the cap on a scheduler. The scheduler skips an animation frame that arrives sooner than one interval after its last tick, less a tenth of the interval for timestamp jitter. A tick's `delta` spans the skipped frames. Speed-driven animation keeps its pace while tick intervals stay at or below 0.1 seconds; longer intervals are clamped by `useAnimatableSpeed`, slowing the motion.

- 0af6c42: On WebGPU, a scene no longer keeps MSAA samples or a depth buffer. `createRenderer` defaults `antialias` to false and gives the canvas no depth buffer, and the scene pass inside `<ShaderScene>` renders without one. Every component draws one quad that covers the canvas and smooths its own edges, so neither changed a pixel. At 3272 by 1392 device pixels, a scene's render targets drop from about 400 MB to about 73 MB, and each resize reallocates the smaller set. The WebGL2 fallback renders as before.

  If you call `createRenderer` yourself, pass `antialias: true` to turn MSAA back on. Nothing in a WebGPU scene is depth-tested, so each mesh you draw covers whatever three drew before it.

- 9feeb7d: `<ShaderScene>` takes a `paused` prop, which freezes the scene on its current frame. Time stops while the scene is paused, so it resumes on the frame it stopped on. While paused, a resize draws the frozen frame again at the new size. A scene paused from its mount draws nothing until it resumes.

  Paused time no longer counts anywhere. When a scene resumes after a hidden tab or an off-screen canvas, it now carries on from its last frame rather than jumping ahead by the time away. `FrameScheduler`'s first tick after a resume carries no `delta`, and `elapsed` counts only the time the scheduler ran. `FrameScheduler.onPauseChange` tells a listener when the scheduler pauses or resumes. `holdRendererClock` holds the renderer's clock at its current time and returns the function that puts it back, because three's own animation loop advances that clock on every animation frame, rendered or not. The pause watcher's `setPaused` pauses the loop whatever the visibility.

- 846e997: Add `scrollPush` to `ShaderScene`. With it on, a touch that scrolls the page over the canvas pushes the scene's cursor effects at the finger, and a fling keeps pushing until the page stops. The scene listens passively and never cancels a touch, so the page scrolls and zooms as it would without the scene. A touch then reaches cursor effects only this way, because touch pointer moves no longer move the cursor. A mouse works as before. `CursorRipple` stirs its water with the push. `CursorSpotlight` doesn't read the push, so it ignores touch in a scene with `scrollPush` on.

  `CursorInput` gains `setScrollPush`, `getPush`, `isPushing`, and `onPushStart`. The signal `useCursor` returns gains `getPush`, which reads the frame's push stroke. The new `PushStroke` type has the shape of a wave field's stroke. While `scrollPush` is on, `ShaderScene` ticks its shared `CursorInput` once per frame, ahead of the cursor effects that read it, and keeps drawing while a touch pushes.

- 924fe6e: Add `strokeAt` to `ShaderScene`, so code can draw a scripted stroke across the scene's cursor effects. Pass an animation signal, such as a `MotionValue`, holding a point from 0 to 1 across the canvas. Each frame strokes from where the point was to where it is, and a move wakes a parked scene. Attaching the point, resuming from a pause, and resizing each start a fresh stroke. While a point is attached, `CursorSmudge` and `CursorRipple` ignore the mouse and scroll push. It works with or without `scrollPush`.

  `CursorInput` gains `setStrokePoint`, `getScriptedStroke`, and `isScripting`, and the signal `useCursor` returns gains `getScriptedStroke` and `isScripting`. The new `StrokePoint` type is the shape a point must have.

  `CursorInput` also gains `onPushEnd`, which fires once for every `onPushStart`, when the fling settles or the contact ends another way. A scripted stroke never starts or ends a push.

- 8e52969: `ShaderMonitor` shows the scene's GPU time per frame under its frame rate, averaged over the same half-second window. Mounting the monitor turns on GPU timing for its scene, and unmounting it turns the timing off. The readout shows a dash on the WebGL2 fallback, and on an adapter without timestamp queries. The time covers the scene pass and the output quad. Where the GPU runs the two passes at once, as Apple silicon does, the overlap counts once. A pass that a component draws on its own, such as `CursorRipple`'s wave field, is not counted.

  `ShaderContextValue` gains `timeGpu`, which turns the timing on and returns the off switch. A hand-built context, such as a fake one in a test, needs the field too, and `() => () => undefined` reports nothing.

- c921384: Add `CursorSmudge`, a cursor effect that pulls the Sources' image along pointer movement and recovers smoothly. Control the pull with `strength`, `radius`, and `decay`, using numbers or animation signals. Set `decay={0}` to hold the distortion. Enable `scrollPush` on `ShaderScene` for touch scrolling.
- 378a752: `@camp-dev/shaders/defaults` exports `STYLE_DIAL_DEFAULTS`, FractalNoise's contrast and balance for each style, without loading three. Import it from there where the root entry can't load, such as in a server render or a Node test.
- b0d6073: Add `Swells`, a Source that draws a rolling surface through a camera of its own, from round swells like silk or open water to sharp, wind-shaped dunes. Each pixel casts a ray from the camera, follows it to the surface, and shades the surface by how squarely it faces a light. With distance, the surface turns to a haze color and then fades out. Swells draws no sky: above the horizon it is transparent, so the page shows through, or a sky Source mounted beneath it inside the `ShaderScene` does. Its numeric props each take a static value or an animation signal:

  - `altitude`: how high the camera sits above the ground, in terrain units.
  - `tilt`: how far the camera looks down from the horizon, in degrees.
  - `fieldOfView`: how much the camera sees from the bottom of the canvas to the top, in degrees.
  - `scale`: how many swells, crest to crest, fit in 10 terrain units.
  - `relief`: how tall the swells are, in terrain units. 0 gives level ground. Short swells stop growing taller once their faces get too steep for the ray to follow.
  - `sharpness`: the swells' shape, from 0 for round swells to 1 for sharp dune crests.
  - `angle`: which way the swells face, in compass degrees clockwise from the way the camera faces. The crests run square to it.
  - `ripples`: how strong the fine ripples are, from 0 to 1. 0 gives a smooth surface.
  - `lightAngle`: where the light sits, in compass degrees clockwise from the way the camera faces.
  - `lightHeight`: how high the light sits, in degrees above the horizon.
  - `shadows`: how dark the shadows are that crests cast across the surface behind them, from 0 for none to 1.
  - `skylight`: how much light the sky adds to faces the light doesn't reach, from 0 to 1. Higher values keep the swells' shape in the shade.
  - `sheen`: how strong the soft highlight is where the surface mirrors the light, from 0 for a matte surface to 1.
  - `rimGlow`: how strongly surfaces seen edge-on, the rims of crests and the far ground, glow in `sheenColor`, from 0 to 1.
  - `glints`: how bright the grains of sand flash where they mirror the light at the camera, from 0 to 1.
  - `glintSize`: how big the glints are, as the width of one grain's cell in terrain units.
  - `haze`: how thick the haze is, per terrain unit. 0 is clear air.
  - `glideSpeed`: how fast the camera glides forward, in terrain units per second. Negative glides backward, and the glide slows under reduced motion.
  - `swellSpeed`: how fast the swells travel downwind, in terrain units per second. 0 holds every swell in place.
  - `parallax`: how far the camera sways sideways toward `parallaxCenter`, in terrain units. The sway holds at 0 under reduced motion.

  `color` and `shadowColor` set the surface's color in full light and on the faces turned from it. `sheenColor` is the highlight's color, and `hazeColor` is the color the far surface turns to. Every blend between them runs in `colorSpace`, which defaults to `oklab`, along the hue arc `hueInterpolation` picks.

  `parallaxCenter` is the point the camera sways toward. Pass `"cursor"` to follow the pointer. With `intro`, on by default, the surface rises from flat ground as the scene first draws, once per mount. The intro skips to the finished surface under reduced motion and for posters.

  Add two Tier 2 primitives for Mode 2, which Swells is built on:

  - `cameraRay` returns the origin and direction of the ray from a perspective camera through a point on the canvas, for a camera's aspect, altitude, tilt, field of view, and turn.
  - `marchHeightMap` follows a ray over a height function you write, in a fixed number of steps, and returns whether it hit the ground, how far along the ray, where, and the ground's normal there.

### Patch Changes

- b0d6073: `Vignette` now repaints a still scene when its `color` changes. Before, the new color reached the screen only on the next frame something else asked for.
- ba95e2d: A parked scene now redraws when an Effect mounts, unmounts, or re-registers on a prop change, such as Dither's `pattern` or Grain's `blend`. Before, the screen kept the old image until something else asked for a frame.
- a29b6da: A running `<ShaderScene>` now redraws straight after its canvas resizes. A resize clears the canvas after the frame loop has drawn, so while a canvas changed size on every frame, such as during a window drag, the browser painted a cleared canvas on almost every frame. The redraw ticks no animation, so a `speed` phase still advances once per frame. A scene out of view, or in a hidden tab, skips the redraw and draws at the new size when it resumes.

  The scene now updates `useResize`'s size before it redraws, so the redrawn frame has the new aspect ratio. `useResize` returns the scene's size signal from its first render, where it used to return a placeholder size of `[0, 0, 1]` for one render. Every `useResize` call in a scene shares that one signal, in place of a resize observer each.

- 170ecc1: On WebGPU, resizing a canvas that holds a smudge from `CursorSmudge` no longer logs three's `Bindings._update: binding should be available` error. `createTexturePass` now marks its texture for update when a resize changes the texture's size. A shader that samples the texture before the next draw into it then binds the new allocation.

## 0.22.0

### Minor Changes

- d718195: `@camp-dev/shaders/color` exports `parseOklchString`, which reads an `oklch()` string into its lightness, chroma, and hue numbers without converting them. It accepts the same syntax as `parseColorString`. A color picker can set its sliders from a typed value with it, where a round trip through linear-sRGB would drift the last decimal place. The root entry exports it too.

## 0.21.0

### Minor Changes

- b9c359b: A scene whose only live input is the cursor now idles while the pointer is still. `useCursor` asks the scene's scheduler for a frame on each pointer move and on each tick that moves the smoothed position, so the scene draws in a short burst around pointer motion and then parks. LedWall's static vote no longer counts a cursor signal on `focus` as animated. `CursorInput` gains an `onMove` option, its `tick` now returns whether it notified listeners, the smoothing snaps onto the target once the gap is under a device pixel, and a tick longer than one 30fps frame is treated as one frame so the glide survives a wake.
- 035fa56: Every position prop now accepts `"cursor"`, which follows the pointer through the scene's shared cursor with no hook call and no wrapper component, so `<LedWall swellCenter="cursor" />` swells under the pointer on its own. A fixed point or an animation signal still works, and a fixed point attaches no pointer listener. The props share a new exported `PositionProp` type, and `useAnimatablePoint` takes a `cursorInitial` option for where a `"cursor"` point sits before the first move. LedWall's point is renamed after its reaction, with defaults unchanged. To migrate, rename `focus` to `swellCenter` and `focusRadius` to `swellRadius`. Blobs' `center` now measures y from the top, like every other mesh component's position prop, so a `"cursor"` center moves the right way. The default `[0.5, 0.5]` renders the same. A custom center with y other than 0.5 mirrors vertically, so replace y with `1 - y` to keep the old placement.
- ffef616: Add `CursorRipple`, a water surface over any scene. Drag the pointer across the canvas and it leaves a wake that spreads, catches light, and settles. Mount it inside a `ShaderScene` after the components it should act on. It takes four props, each a static value or an animation signal: `refraction` bends the image beneath, `shine` lights the flanks facing a fixed upper-left light, `radius` sets the wake's width, and `decay` sets how fast the water calms. The ripple is invisible until the first pointer move, and the scene can idle once the water settles. It works in Mode 1 only, and its refraction bends the image the Sources drew, not an Effect mounted before it. Where the renderer cannot draw to a half-float target, it renders as identity and warns once in development.

  `CursorRippleShader`, the ripple's GPU half, is exported so a caller can render it over a wave field it drives itself. The wave field gains `tune()`, which changes its brush radius and its height and velocity damping while it runs, and `dampingForLifetime()`, which converts a ring's lifetime in seconds into a per-substep damping. A switch to the paused reduced-motion policy now flattens a moving field and reports it at rest, instead of freezing the water on screen.

- 5bb6de1: Add `CursorSpotlight`, which brightens the scene around the pointer. Mount it inside a `ShaderScene` after the components it should light. It takes two props, each a static value or an animation signal: `radius` sets the light's reach in canvas heights, and `intensity` sets how much brighter the image gets under the pointer, where 1 doubles it. The light scales existing color, so black stays black. It is invisible until the first pointer move, fades out when the pointer leaves the canvas, and lets the scene idle while the pointer is still. It works in Mode 1 only.
- e22c0ec: Remove two APIs that only the node editor used. The package root no longer exports `colorSpaces`, the registry of color-space converters. To blend in a given space, pass `colorSpace` to `mixColor` or `colorRamp`. `ColorRampStop.position` now takes a number and rejects a TSL node, so moving a stop rebuilds the material. Ramps with literal positions, which covers every component, compile the same shader as before.
- 75f8f01: Every `useCursor()` call inside a `ShaderScene` now reads one shared pointer input owned by the scene, created on the first call and disposed with the scene, and smooths toward it at its own `smoothing`. The signal gains `presence`, a 0..1 signal that eases to 1 after the pointer enters the canvas and to 0 after it leaves, for effects to multiply their strength by. `useCursor({ enabled: false })` attaches nothing and returns a fixed signal, and `useCursor({ element })` keeps a private input in the caller's frame. `CursorInput` listens for `pointermove` rather than `mousemove`, so touch and pen drive it, and exposes the raw target through `getTarget()`, the inside state through `isInside()`, and move subscriptions through `onMove()`. The `onMove` constructor option, added in the previous unreleased change, moves to the hook.
- e6d1ce6: Add the `createWaveField` runtime and its `WaveField` and `WaveFieldStroke` types. The runtime simulates pointer-driven waves in GPU ping-pong render targets and returns the latest field as a texture for shader composition.

### Patch Changes

- ffef616: `MeshGradient` now tells the scene it is animating. It cast no vote before, so any component in the same scene that voted static, such as `CursorRipple`, `Dissolve`, or a `LinearGradient` at speed 0, let the scene stop drawing and froze the gradient until the next pointer move or prop change.

## 0.20.0

### Minor Changes

- d53d261: Add a `shape` prop to DotField. `'circle'` is the disk it has always drawn and `'cross'` is an x with flat-ended arms, sized by `dotSize` from tip to tip. The x is a new engine primitive, `signedDistanceFieldCross`, the union of two rectangles turned 45 degrees.

  `shape` also takes a custom mark as inline SVG markup: `{ svg: '<svg viewBox="0 0 24 24">…</svg>' }`. The browser decodes the markup once into a 128px tile, and the shader reads the tile's alpha at each grid point, so any fill in the markup is ignored and the mark takes `color`. The `viewBox` scales to fit `dotSize` on its longer side. Custom cells draw nothing on the first frame and appear once the decode lands, while built-in marks draw at once. A non-square `viewBox` keeps its aspect and sits centered, and `width` and `height` stand in when there is no `viewBox`. Markup with no usable box, or that the browser cannot decode, warns once in the console and leaves its cells empty; nothing throws. The markup type is exported as `SvgMarkup`.

  `shape` also takes a readonly array of marks, mixing built-in names and `{ svg }` objects freely. Each cell draws one entry, picked by a stable hash of its cell index, so the pick holds still from frame to frame and matches on WebGPU and on the WebGL2 fallback. A mark listed more than once is drawn that many times as often: `['cross', { svg: star }, { svg: star }]` draws about two stars per cross. Every custom entry in the array shares one padded texture, decoded once.

- ef14a4a: Add three Effects. LedWall screens the scene beneath it into a grid of square LED dots, with a per-dot breath, a bleed dial for the gaps, and a focus point the dots swell toward. RadialWipe reveals the scene from a center with a feathered front driven by a progress value. Dissolve grains whatever alpha it sits over into blocks, so it pairs with any wipe or soft-edged source.

### Patch Changes

- ef14a4a: Fix aspect-corrected components drawing at a 16:9 ratio on a static scene until the first resize. Every component that keeps circles round or grids square on a wide canvas now reads the ratio through one hook that requests a frame when the canvas size arrives. DotField's resolution and the pixel-ratio uniforms on Dither, Dissolve, and LedWall request a frame the same way.
- d53d261: Fix DotField marks on tight grids drawing a different pixel pattern at every grid point. The anti-aliasing band across a mark's edge is now measured in device pixels rather than as a fraction of the cell, so a 2px mark on a 6px grid gets the same soft rim a 3px mark on a 30px grid always had.
- ef14a4a: Fix two ShaderScenes on one page drawing each other's output. three 0.170's PostProcessing shares a single full-screen quad and material across every instance, so whichever scene updated last was what every canvas drew. Each scene now owns its output quad and material.

## 0.19.0

### Minor Changes

- 0b58731: The packages move to the `@camp-dev` scope. `@lovo/matter` is now `@camp-dev/shaders`, `@lovo/matter-cli` is now `@camp-dev/shaders-cli`, and `@lovo/matter-react` is folded into `@camp-dev/shaders`, which now exports everything it did. The repository moved to github.com/campdotdev/shaders. Update your dependency names and every import specifier. Apart from the removals below, the exports themselves are unchanged.

  The CLI binary is renamed from `matter-cli` to `shaders-cli`. Update any script that calls the old binary.

  `MatterError` and `MatterErrorCode` in `@camp-dev/shaders` are now `ShadersError` and `ShadersErrorCode`. A `catch` block that tests `instanceof MatterError` has to switch to the new name.

  The READMEs drop their migration notes for the `Matter*` aliases that 0.4.0 deprecated, such as `MatterScene` and `MatterScheduler`. The aliases themselves left the source several releases ago.

- e740a5a: `@camp-dev/shaders` now ships the components and the React binding too. It absorbs `@camp-dev/shaders-react` and the components that `shaders-cli add` used to copy into your project, so `Aurora`, `ShaderScene`, `useShaderMaterial`, and `fractalNoise` all import from the root:

  ```tsx
  import { Aurora, ShaderScene } from '@camp-dev/shaders';
  ```

  `@camp-dev/shaders/color` is unchanged. `@camp-dev/shaders-react/gamut` is now `@camp-dev/shaders/gamut`, and `@camp-dev/shaders-react/poster` is now `@camp-dev/shaders/poster`. Peer dependencies are `react ^19` and `three ^0.170`.

  Components are no longer copied into your project. If you added one with `shaders-cli add`, delete the copied file and import the component from the package instead. The `shaders-cli` commands `init`, `add`, `list`, and `update` are retired in this release too; `poster` stays.

- fc0d728: Seeded randomness now renders the same pattern on the WebGPU and WebGL2 backends. three's TSL `hash()` writes its PCG constants as float literals, which GLSL rounds to a different hash than WGSL computes, so the same `seed` produced a different Voronoi layout in Safari than in Chrome. The new `stableHash` and `stableHashUint` exports run the same PCG with integer-typed constants and chain hash streams u32 to u32, and `voronoiCells`, `grain`, `metaballs`, and `ditherPattern` now draw from them.

  This costs one visual break. Deriving seeds from the raw hash word re-rolls every seeded layout once, on both backends, so any `seed` value renders a new pattern after this release. The new pattern is stable from here.

> Versions 0.18.0 and below shipped as `@lovo/matter` before the project moved to the camp-dev org. Releases 1.0.0 through 3.9.0 from that history are renumbered here as 0.7.0 through 0.18.0.

## 0.18.0

### Minor Changes

- 2cb44b1: `colorRamp` takes node-driven stops. `position` accepts `number | TSLNode`, and a node-valued `color` is now part of the contract, so uniforms drive ramp colors and positions live with no material rebuild. Stop count stays structural. Ramps with literal positions compile exactly as before. Node-driven stops that coincide or cross at runtime collapse to a hard step at the stop position. This release also exports the `colorSpaces` conversion registry, which holds a `fromLinear` and a `toLinear` for every supported space.

## 0.17.0

### Minor Changes

- c6b672a: Add the `metaballs` primitive, a summed metaball field over up to 20 blob centers that roam the origin on hash-phased sine paths. It returns the field strength, which you threshold for gooey merged silhouettes, and a field-weighted per-blob blend value for color ramps. Count, size, size variation, spread, time, and seed all accept TSL nodes, so every dial can ride a uniform. A fractional count grows the last blob in smoothly.

## 0.16.0

### Minor Changes

- 152c14b: `fractalNoise` gains turbulence folding and live gain. The new `fold` option takes 'none', 'smooth', or 'sharp'. 'smooth' and 'sharp' fold each octave with `abs()` before summing, squared for soft billows or square-rooted for crisp veins, and 'none' keeps the raw signed noise. `gain` now also accepts a TSL node and computes per-octave amplitude as `pow(gain, i)` on the GPU, so a uniform-driven detail dial glides without rebuilding the material. Folded output is normalized to roughly 0..1, and 'none' stays roughly -1..1.

## 0.15.0

### Minor Changes

- 0a26708: Add `voronoiCells`, the two-pass cell Voronoi from Inigo Quilez's ldl3W8, as a Tier 2 primitive. It returns three fields per pixel: `edgeDistance`, the exact distance to the nearest cell border measured through perpendicular bisectors, which is what makes constant-width borders possible; `seedOffset`, the vector to the cell's seed; and `hash`, a stable per-cell random for coloring. Three options animate the field. `time` is a pre-integrated phase, `jitter` scatters seed anchors off the grid, and `drift` orbits each seed within the room its cell offers, so the 3x3 neighbor search stays valid at any amplitude. The distance-only `voronoi` (Worley) primitive is unchanged.

## 0.14.0

### Minor Changes

- 4e3feab: Add `ditherThreshold`, one entry point for ordered-dither threshold maps: Bayer 2x2, 4x4, and 8x8, halftone dots, halftone lines, white noise, interleaved gradient noise, and a precomputed 64x64 blue-noise tile. The anti-banding `dither()` now builds on it. `quantize()` accepts a node for its step count, so a level count can ride a uniform, plus an optional threshold argument that replaces the 0.5 rounding point. Pass a threshold map there to turn a plain posterize into ordered dithering, which is how the Dither registry component uses the pair.

## 0.13.0

### Minor Changes

- 263403e: Add a phase-reset channel to `FrameScheduler`. Accumulators register a listener with `onPhaseReset()`, and `resetPhases()` rewinds them all to zero. Accumulated phase is wall-clock history, so a harness that needs a reproducible frame, such as the docs visual tests, has to rewind it together with the renderer clock. `useAnimatableSpeed` registers its phase uniform on the channel, which keeps a quantized shader like grain rendering the same seed on every machine.

## 0.12.0

## 0.11.1

## 0.11.0

### Minor Changes

- dd8f99b: Add `@camp-dev/shaders/color`, a second entry point for the CPU-side color math: `parseColorString`, the OKLab and OKLCH conversions, the gamut helpers, and the sRGB transfer functions. The root entry still exports all of them, so nothing has to move. The difference is that the subpath has no path to three, so a server render can import it. The root entry cannot, because it reaches the renderer and `three/webgpu` reads `self` at module load.

  `parseColorString` now throws on input it used to mangle. Components that aren't numbers ran through `parseFloat` to NaN and came back as `[NaN, NaN, NaN]`, which reached the GPU as a blank shader with a clean console. Hex is checked for format now too. It takes `#rrggbb` and `#rrggbbaa`, parsing and dropping alpha the same way `oklch()` and `oklab()` already do, and throws on anything else. `#abcdefgh` used to slice its first six digits and return a confidently wrong color.

## 0.10.0

## 0.9.0

## 0.8.0

### Major Changes

- 945657f: Rework the `<Vignette>` component. `radius` is now `falloff` and `softness` is now `feather`. The overlay blend gains `colorSpace`, defaulting to `oklab`, and `hueInterpolation`, defaulting to `shorter`, so the vignette darkens and tints in a chosen perceptual space instead of only in linear space. Defaults shift to `intensity` 0.3, `feather` 0.6, and a dark wide-gamut `oklch()` color.

  This breaks any code that passes `radius` or `softness`, or that relies on the previous linear default blend.

## 0.7.0

### Major Changes

- 8d9d4ad: Rename the `filmGrain` primitive to `grain`.

  The `filmGrain(intensity, timeOffset?)` primitive is now exported as `grain` with
  an identical signature and behavior. The Tier 1 `<FilmGrain>` component, delivered
  through the CLI, is renamed to `<Grain>`, and its `film-grain` registry slug
  is now `grain`.

  **Migration:** one-pass find-and-replace.

  Before

  ```ts
  import { filmGrain } from '@camp-dev/shaders';

  const g = filmGrain(0.08);
  ```

  After

  ```ts
  import { grain } from '@camp-dev/shaders';

  const g = grain(0.08);
  ```

## 0.6.0

### Minor Changes

- 24ec05d: Add color-space-aware interpolation. `colorRamp` and the new `mixColor` primitive
  accept `colorSpace` ('linear', 'oklab', 'oklch', 'lch', 'hsl', or 'hsv',
  default 'oklab') and `hueInterpolation` ('shorter', 'longer', 'increasing', or
  'decreasing', default 'shorter'). LinearGradient, SimplexNoise, and MeshGradient
  gain matching props. Two fixes underneath: hex colors now decode to linear-sRGB,
  which is the true color, and the LCH conversion uses the correct green coefficient.
  Both shift the default appearance of those components, a breaking color change
  before 1.0.

## 0.5.0

### Minor Changes

- c67eb98: Rename engine exports to spelled-out, domain-accurate names. This is a breaking change.

  - `fbm` → `fractalNoise` (and `FBMOptions` → `FractalNoiseOptions`)
  - `noise` → `simplexNoise`
  - `sdfCircle` → `signedDistanceFieldCircle`
  - `time` → `elapsedTime`
  - `Vec2` → `Vector2`

  `TSLNode`, `voronoi`, `colorRamp`, `quantize`, `displace`, `cursorRipple`, and `grain` are unchanged.

  **Migration:** one-pass find-and-replace in your imports and call sites. Behavior is unchanged.

## 0.4.1

### Patch Changes

- b4ecdda: Reorganize the engine source into kebab-case module folders under `inputs/`, `primitives/`, and `runtime/`, matching the `shaders-react` and `registry` layout. No public API changes.

## 0.4.0

### Minor Changes

- 1c69220: Rename public API symbols to domain-accurate names.

  New primary names: `FrameScheduler`, `GpuRenderer`, `GpuBackend` (`@camp-dev/shaders`); `ShaderScene`, `ShaderSceneProps`, `ShaderContext`, `ShaderContextValue`, `useShaderContext`, `ShaderMonitor`, `ShaderMonitorProps`, `AnimatableSignal` (`@camp-dev/shaders-react`).

  The old names `MatterScheduler`, `MatterRenderer`, `MatterBackend`, `MatterScene`, `MatterSceneProps`, `MatterContext`, `MatterContextValue`, `useMatterContext`, `MatterMonitor`, `MatterMonitorProps`, and `MatterSignal` carry `@deprecated` JSDoc and continue to work. They will be removed no earlier than 0.5.0.

  **Migration:** replace the old names with the new ones in your imports and JSX. A one-pass find-and-replace is enough. Behavior is unchanged.

## 0.3.0

### Minor Changes

- 3856367: Add the `grain` primitive, a hash-based, centered film grain for shader compositions.

  ```ts
  import { grain, time } from '@camp-dev/shaders';
  import { uv } from 'three/tsl';

  const staticGrain = grain(uv(), 0.08);

  const twinklingGrain = grain(uv(), 0.08, time.mul(speed).mul(60).floor());

  material.colorNode = vec4(color.add(twinklingGrain), 1);
  ```

  For static grain, pass `staticGrain` to `color.add`. For animated grain, `floor()` sets how often the pattern changes.

  Output is centered around zero, so the grain acts as a brightness-preserving texture
  overlay. The mean of `length(vec2(u, v))` for uniform `u, v ∈ [0, 1)` is about 0.765,
  and the recipe subtracts it. Subtract instead of add at the call site for
  film-stock-style darkening.

## 0.2.0

### Minor Changes

- Drop pure TSL re-exports from the `@camp-dev/shaders` public API.

  The following 15 nodes are no longer exported by `@camp-dev/shaders`. Import them directly from `three/tsl`:

  `uv`, `vec2`, `vec3`, `vec4`, `uniform`, `mix`, `smoothstep`, `mod`, `sin`, `cos`, `length`, `dot`, `normalize`, `max`, `min`

  In 0.1.x

  ```ts
  import { time, uv, vec3 } from '@camp-dev/shaders';
  ```

  In 0.2.0

  ```ts
  import { time } from '@camp-dev/shaders';
  import { uv, vec3 } from 'three/tsl';
  ```

  `time` stays exported from `@camp-dev/shaders` unchanged, because this package owns its reduced-motion gating. For raw uncapped time, import from `three/tsl` directly.

  The primitives this package owns (`fbm`, `noise`, `voronoi`, `colorRamp`, `sdfCircle`, `displace`, `cursorRipple`, `quantize`) also stay exported unchanged. Registry component sources at 0.2.0 use the new convention. If you copied a component at 0.1.x, update its imports from `@camp-dev/shaders` to `three/tsl` for the dropped symbols, or re-add the component through the CLI to pull the 0.2.0 source.

  **Why:** re-exporting pure TSL primitives bought nothing beyond shared import paths. Dropping them clarifies the layer boundary. This library ships value-add primitives, and TSL provides the math.

## 0.1.0

### Minor Changes

- Initial public release. React shader components on WebGPU and Three.js TSL.

  - `@camp-dev/shaders` is the framework-agnostic engine: TSL primitives such as `fbm`, `voronoi`, `colorRamp`, and `quantize`, a WebGPU renderer wrapper, and a scheduler that watches visibility and intersection.
  - `@camp-dev/shaders-react` is the React binding: `<MatterScene>` for the shared canvas, `useShaderMaterial` for r3f, and the `useCursor` and `useScroll` input hooks.
  - `@camp-dev/shaders-cli` is the shadcn-style copy-paste CLI, with `init`, `list`, `add`, and `update`. The default registry tracks the CLI's published version tag (`v0.1.0`), so component code is stable per release.

  Six components ship through `shaders-cli add <name>`: `linear-gradient`, `mesh-gradient`, `aurora`, `dot-field`, `noise-field`, and `waves`. Each component is yours to edit after copy-in.

  Requirements: Node 22 or newer for the CLI, a WebGPU-capable browser (Chromium-based, Safari Technology Preview, or Firefox Nightly with the flag), Three.js ^0.170, and React ^19.
