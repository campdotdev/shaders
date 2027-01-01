# Shaders

A React shader component library on WebGPU and Three.js TSL. This glossary holds the terms the project uses for its own concepts, so code, docs, and issues say the same thing.

## Language

### Scene model

**Source**:
A component that draws its own image into a scene, such as MeshGradient or DotField. It is the thing an Effect acts on.
_Avoid_: Base component, generator, layer

**Effect**:
A component that acts on the image beneath it in a scene rather than drawing its own, such as Grain, Dither, or LedWall. An Effect composes over any Source or Effect mounted before it.
_Avoid_: Overlay, post-process pass, post-process layer, filter

**Stack**:
The ordered Sources and Effects a scene draws, first at the bottom. Each Effect acts on what the stack drew beneath it.
_Avoid_: Layers, pipeline, chain

**UV warp**:
An Effect's change to where the image beneath it is sampled, such as Dither's pixel snap or CursorRipple's refraction. A UV warp bends only what Sources drew.
_Avoid_: Warp on its own, base UV transform

**Resample**:
An Effect's rule for building each pixel from samples of what the Sources beneath it drew, such as FlutedGlass's color split. A UV warp is a resample that takes one sample. A resample can change only color, as PaletteMap does, so that a UV warp mounted after it moves its output with the image (ADR 0006).
_Avoid_: Gather, sampler transform, tap stage

**Color transform**:
An Effect's rule for changing each pixel's color at the pixel's own position, such as Grain's noise or Vignette's darkening. The output stage runs every color transform after every resample, so no UV warp moves what a color transform drew.
_Avoid_: Overlay, post-process pass

**Input**:
A value that changes over time and is not drawn, such as the cursor, scroll, or canvas size. An Input is fed to a component as an animation signal.
_Avoid_: Cursor hook, entry point, scene-level field

**Press**:
An Input that holds the moments a pointer pushed down on a scene in the last few seconds, each with its point and its age. A mouse or pen counts when its button goes down. A finger counts when it lifts quickly without scrolling the page.
_Avoid_: Click, tap, pointerdown

**Position prop**:
A component prop that names a point on the canvas. A component's own center is `center`; a point that belongs to one reaction among the component's other dials is named after the reaction, such as `swellCenter`. It is a position, not a cursor: the cursor is one Input you can feed it. The `'cursor'` shorthand expresses that mapping without a hook, as in `swellCenter="cursor"`.
_Avoid_: Cursor prop, interactive prop, entry point, focus

**Reaction**:
A component's response that grows toward a point and needs the component's own internals, such as LedWall's swell. A reaction exposes three props: the amount named for the reaction, where 0 turns it off, a `<reaction>Radius` in canvas units, and a `<reaction>Center` position prop.
_Avoid_: Interaction, cursor ability, hover effect

**Pulse**:
Light a component sends out once from a point, or from the path a cursor swept. The light travels on its own and fades with age. A pulse is not a reaction: nothing holds it toward its point, so it has no radius or center prop.
_Avoid_: Ripple (that is CursorRipple), wave, burst

**Cursor effect**:
An Effect driven by the cursor Input that works over any scene with no help from the components beneath it. CursorSpotlight and CursorRipple are two.
_Avoid_: Interactive shader, cursor component, drop-in

**Scroll push**:
The push a scene's cursor effects feel from a touch that scrolls the page over the canvas, at the finger and on through the fling. A scene opts in, and the page scrolls exactly as it would without it.
_Avoid_: Hold to interact, touch drag, scroll drag

**Scripted stroke**:
A stroke code draws across a scene's cursor effects by moving a point. While code strokes, the effects ignore the mouse and scroll push.
_Avoid_: Virtual pointer, fake cursor, brush

**Scripted press**:
A press code makes at a point, such as on a form submit. Real presses still count while code presses.
_Avoid_: Programmatic pulse, fake click, trigger

**Intro**:
The opening a Source plays when it first appears, in which its shape builds itself in, such as terrain rising from flat ground. An intro belongs to one Source. A wipe or a dissolve stacked over a scene is not an intro.
_Avoid_: Entrance, reveal, intro animation, transition

**Camera**:
The viewpoint a 3D Source draws its scene from: where it sits, where it looks, and how wide it sees. Each 3D Source owns its camera. A scene has none.
_Avoid_: View, eye, viewport

### Rendering

**Render on demand**:
A scene draws every frame until its components' idle votes let it park. A parked scene does no GPU work. An Input or a prop change asks for frames only until its value settles, and the scene stays parked. An animated vote restarts the frame loop.
_Avoid_: Idle mode, frameloop demand, static scene

**Idle vote**:
A component's say in whether its scene may park. A component votes idle while nothing it draws can change, votes animated while anything can, or casts no vote; a scene parks only when at least one component votes idle and none votes animated.
_Avoid_: Static hint, render-on-demand vote, static vote

**Scene quality**:
The pixel ratio cap an app picks for a whole scene with `quality`. High caps it at 2, Balanced at 1.5, and Eco at 1. An explicit `maxDPR` takes precedence. The frame cap is independent.

**Frame cap**:
The most frames per second a scene draws, set by its app. With no frame cap, a scene draws at the display's refresh rate, so a 120 Hz display gets 120 frames a second. Frames a prop change asks for count against the frame cap. A frame cap never wakes a parked scene or resumes a paused one.
_Avoid_: Frame budget, target frame rate, fps limit

**Paused scene**:
A scene frozen on its current frame, by its app through `paused`, or because the tab is hidden or the canvas is off screen. Time stops while a scene is paused, so it resumes on the frame it stopped on. A parked scene stops drawing because nothing it draws can change. A paused scene stops whatever its components vote.
_Avoid_: Frozen scene, stopped scene

### Pattern components

**Mark**:
The single figure drawn at each grid point of a pattern component such as DotField. Every mark is a coverage at a cell-local point, computed from a signed distance for a built-in mark or read from a decoded tile for a custom mark, so sizing and ripple displacement work the same for every mark.
_Avoid_: Glyph, symbol, icon, dot (except inside shipped identifiers such as `DotField` and `dotSize`)

**Built-in mark**:
A mark the library ships by name, such as the circle and the cross. Its edge is an exact distance, so it stays crisp at any size.
_Avoid_: Preset shape, default shape

**Custom mark**:
A mark the caller supplies as inline SVG markup. Only its coverage is read, so it takes the field's color like any other mark.
_Avoid_: Custom shape, user shape, icon

### Fluted glass

**Flute**:
One ridge of FlutedGlass: a strip of glass with a fixed width in CSS pixels that shows a squeezed copy of the image beneath it. Flutes repeat side by side across the glass.
_Avoid_: Reed, rib, bar, stripe, cell

**Cross-section**:
The shape of one flute seen from its end, on a scale from a pointed prism through a round lens to a flat top with steep walls.
_Avoid_: Profile, distortion shape, preset

**Groove**:
The line where two neighboring flutes meet, where the glass is steepest.
_Avoid_: Seam, edge, crease

### Heat shimmer

**Shimmer**:
The small, moving shift HeatShimmer gives the image beneath it. The image wavers, and the shimmer is what makes it waver.
_Avoid_: Waver (as a noun), ripple, wobble, distortion, mirage

**Band**:
The horizontal strip of the canvas the shimmer covers, with soft edges.
_Avoid_: Mask, region, zone, strip

### Swells

**Swell**:
One wave of Swells' surface, from a trough over a crest to the next trough. `scale` sets how many fit in a stretch of ground, and `sharpness` shapes each one, from a round wave to a dune with a steep downwind face. LedWall's swell is a different thing: a reaction that grows toward a point.
_Avoid_: Dune, wave, ridge

### Ribbons

**Ribbon**:
A long, narrow band of strands that waves along its length and turns over on itself as it goes.
_Avoid_: Sheet, line (WaveLines' line is a different thing)

**Strand**:
One of the fine curves of light a ribbon is made of. Every strand keeps its place across the ribbon.
_Avoid_: Wire, fiber, filament, line, thread

**Twist**:
How tightly a ribbon turns over along its length. A longer ribbon with the same twist turns over more times. Where the ribbon turns edge-on, its strands crowd into one bright knot.
_Avoid_: Rotation, roll, spin

**Curl**:
The bend across a ribbon's width, from flat to a shallow trough. A ribbon has a curl. A flute has a cross-section.
_Avoid_: Cross-section, profile, cup

**Near side**:
The part of a ribbon turned toward the viewer at a given point along it. As the ribbon turns over, one edge swings near and the other swings away. Strands on the near side draw wider and brighter than strands on the far side. A flat ribbon with no curl has no near side.
_Avoid_: Front, back, facing, face

**Stripe**:
A run of neighboring strands in one color. A stripe runs the ribbon's whole length. The stripes repeat across the ribbon's width in three colors: the Ribbon's first color, its second, and a deep shade of the first. Over time they drift sideways, from strand to strand.
_Avoid_: Band, flute

**Glow**:
The Ribbon's mode that draws its strands as light, added to whatever is beneath. Its knots burn out to white. Glow suits a dark Source or page, and added light vanishes over a light one.
_Avoid_: Additive mode, light mode, emissive

**Ink**:
The Ribbon's mode that draws its strands as color laid over whatever is beneath, so they show on a light Source. Its knots fill in solid and never turn white.
_Avoid_: Paint, dark mode, subtractive mode

**Hover pulse**:
A pulse the Ribbon sends along the strands a moving cursor crossed. It lights only those strands. A stroke that code or a scrolling finger draws counts as the cursor.
_Avoid_: Sweep pulse, cursor pulse, trail

### Compositions

**Composition**:
A named stack of Sources and Effects with set props, saved so it can be shown, copied, and edited. A stack written by hand inside a scene is a scene, not a composition.
_Avoid_: Recipe, piece, template, example, pro shader, background

**Preset**:
One complete set of a composition's props, which a visitor can pick as a starting point.
_Avoid_: Variant, theme

**Control**:
One input in a control panel, such as a demo's or a composition's. A composition's control edits one literal value, either a prop or an argument inside a supported prop. When two Sources share a wave, one frequency edit affects both.
_Avoid_: Knob, setting

**Shared pattern**:
One pattern that several inputs sample. For example, Fill can color the pixels below a wave while Dot Field uses the same wave to size its marks. Two waves created separately with equal settings are independent.

### Docs site

**Gallery**:
The section of the docs site that shows the art-directed compositions.
_Avoid_: Showcase, examples, collection

**Search trigger**:
The button in the site header that opens the search panel and focuses its input. It is not an input itself.
_Avoid_: Search bar, search box, search input (for the header control)

**Search panel**:
The dialog the search trigger opens, holding the query input and the result list over the blurred page.
_Avoid_: Search modal, search dialog, command palette

**Demo**:
The live scene and its control panel at the top of a component page. The homepage hero turns into Aurora's demo as the page scrolls.
_Avoid_: Editor, playground

**Favorite**:
A component hand-picked for the homepage's favorites grid. It links to its component page.
_Avoid_: Featured component, highlight

**Card tab**:
The strip that cuts into a favorite's edge to show the favorite's short name, such as "Simplex" for Simplex Noise, when the card is hovered or focused.
_Avoid_: Tab, name tab, label tab

**Feature card**:
A card in the homepage's features section that illustrates one quality of the library, such as "Composable" or "Reactive". Unlike a favorite, a feature card shows no component.
_Avoid_: Benefit card, value prop, pillar, featured card

**Story**:
The animation a feature card plays when the pointer moves over it. Once started, a story always finishes, and the card returns to its still frame.
_Avoid_: Intro, entrance, demo, hover effect

**Still frame**:
The one frame a feature card shows whenever its story is not playing. It need not be the story's first or last frame.
_Avoid_: End frame, rest state, poster
