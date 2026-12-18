import type { ComponentSlug } from './components';

const HUE_INTERPOLATION =
  'Hue arc for cylindrical color spaces (oklch/lch/hsl/hsv); inert otherwise.';

export const PROP_DESCRIPTIONS: Record<string, Record<string, string>> = {
  aurora: {
    stops:
      'Curtain colors; nearer ribbons lean on earlier stops, farther ribbons on later ones. Accepts hex, `oklch()`, or `oklab()`.',
    intensity:
      'Overall brightness. Feeds a soft-clip curve, so values past 1 saturate gracefully instead of clipping. 0 hides the curtains.',
    speed: 'Animation rate of the curtain shimmer and drift. 0 freezes the motion.',
    waviness:
      'How much the curtain filaments bend and billow. 0 gives straight, unwarped ribbons; higher values make them wavier and more chaotic.',
    coverage:
      'How much of the canvas the aurora covers, revealed from the bottom up along a soft fade line. 0 hides the aurora, 1 covers the canvas.',
    colorSpace: 'Color space the curtain colors are interpolated in.',
    hueInterpolation: HUE_INTERPOLATION,
  },
  blobs: {
    stops:
      'Palette blobs draw from. Each blob picks its color by a stable per-blob random value mapped along this ramp. Accepts hex, `oklch()`, or `oklab()`; positions auto-space when omitted.',
    count:
      'Number of blobs, 1-20. Fractional values grow the last blob in smoothly, so an animated count never pops.',
    size: 'Base blob size. 0 is tight beads; 1 is fat blobs that merge from far apart.',
    sizeVariation:
      'How much blob sizes differ from each other. 0 renders every blob at `size`; 1 scatters them from near-zero to full size.',
    spread:
      'How far blobs roam from `center`. 0 huddles them into one gooey mass; 1 ranges them across the canvas so merges become occasional encounters.',
    softness:
      'Width of the goo edge. 0 is a crisp anti-aliased silhouette; 1 fades blobs out as soft mist.',
    shading:
      "Depth inside the goo: slides colors along the ramp by field strength around each blob's own pick — toward the ramp's start at the edges and its end in the cores. 0 is flat.",
    center:
      'Center of the roam region, 0..1 across the canvas; `[0.5, 0.5]` is the canvas middle and `[0, 0]` is the top-left corner. Pass `"cursor"` to follow the pointer.',
    speed: 'How fast blobs drift. 0 freezes them.',
    seed: "Re-rolls every blob's path, size, and color pick. Change it for a different arrangement of the same character.",
    colorSpace: 'Color space the ramp interpolates in.',
    hueInterpolation: HUE_INTERPOLATION,
  },
  bloom: {
    threshold:
      'How bright a part of the image has to be before it blooms, as a luminance, where 0 is black and 1 is the brightest white a screen shows. 0 blooms everything. Light fades in over the range from half the threshold up to it, so nothing switches on at a hard edge. A Source that adds light can pass 1, so values above 1 work. Negative values act as 0.',
    radius:
      "How far the glow reaches, from 0 to 1. 0 keeps it tight against the bright parts, and 1 lets it reach about a third of the canvas's height. The glow stays as bright against the light at every radius, and a higher one adds the wide, faint part. The glow scales with the canvas, so a small scene and a large one glow in the same proportion, and it holds the same light on a 1x display and a 2x one. Values outside 0 to 1 clamp.",
    strength:
      "How much of the glow is added over the image. 0 adds none, leaves the image as it was, and skips the glow's GPU work. 1 adds the glow as it was blurred, and higher values add more, so bright parts can clip to white. Negative values act as 0.",
  },
  'conic-gradient': {
    stops:
      'Colors around the sweep, running clockwise from the top. Accepts hex, `oklch()`, or `oklab()`; positions auto-space when omitted. The sweep wraps back to its start, so unless the first and last colors match there is a hard seam where it closes — repeat the first color as the last stop for a seamless wheel, as the default does.',
    center:
      'Pivot the sweep rotates around, 0..1 across the canvas; `[0.5, 0.5]` is centered and `[0, 0]` is the top-left corner. Pass `"cursor"` to follow the pointer.',
    angle:
      "Degrees; rotates the whole sweep clockwise. 0 starts the first stop at 12 o'clock. Note the direction: LinearGradient and RadialGradient's `angle` turns counterclockwise, but this one follows CSS conic-gradient and turns clockwise.",
    repeat:
      "How many times the ramp runs around the full circle. 1 is a single sweep; above 1 gives a pinwheel of sectors, below 1 spreads that fraction of the ramp around the whole circle. Each pass runs the stops clockwise and then snaps back to the first, so unless your first and last stop match there is a visible seam at every sector boundary — and at values that aren't whole numbers, a mismatched wedge where the sweep closes.",
    speed:
      'Rotation speed of the sweep; positive spins clockwise, matching the sweep direction, and negative spins the other way. At repeat 1 a speed of 1 is one full rotation per second; higher repeat cycles the pattern proportionally faster. 0 holds it still.',
    colorSpace: 'Color space the gradient is interpolated in.',
    hueInterpolation: HUE_INTERPOLATION,
  },
  'cursor-ripple': {
    refraction:
      'How far the water bends the image beneath it, in canvas heights per unit of slope. 0 leaves the image where it is.',
    radius:
      'Width of the wake the pointer leaves, in canvas units where 1 is the canvas height. Small is a thin line that rings out fast, large is a broad swell.',
    decay:
      'How fast the water calms, 0..1. At 0 a ring lives about five seconds and keeps spreading the whole time; at 1 a dent is gone in a twentieth of a second, so the wake stays tight to the pointer. Each step of the dial shortens the life by the same factor.',
    shine:
      'How much light the wake catches, where 1 adds full white on the steepest crests and 0 adds none. It is what shows the wake over a flat single color, where refraction has nothing to bend.',
  },
  'cursor-smudge': {
    strength: 'Maximum image pull in canvas heights. 0 disables distortion.',
    radius: 'Brush radius in canvas heights, with a soft edge. 0 accepts no new strokes.',
    decay:
      'Recovery speed, 0..1. 0 holds the distortion until decay is raised or strength is set to 0. Positive values remove 90% of a pull in about four seconds near 0 and 0.2 seconds at 1. Resizing or remounting clears the distortion.',
  },
  'cursor-spotlight': {
    radius:
      'Reach of the light from the pointer, in canvas units where 1 is the canvas height. The light is strongest under the pointer and fades to nothing at this distance.',
    intensity:
      'How much brighter the image gets under the pointer. 0 is off and 1 doubles it. It only scales color that is already there, so black stays black.',
  },
  'cursor-trail': {
    radius:
      'Brush radius in canvas heights, with a soft edge. 0 turns the effect off and clears the trail.',
    intensity: 'Light added at full heat, in linear color. 0 disables the effect.',
    decay:
      "Seconds a stopped pointer's trail takes to draw in. A moving pointer trails about as far as it travels in this time, so a faster pointer leaves a longer trail. 0 keeps no trail.",
    hold: 'Keep a steady spot under a still pointer. Off, a pointer that stops leaves nothing: the trail shortens into the pointer as the head fades. On, the trail shortens into a spot that stays while the pointer rests on the canvas, and fades once it leaves.',
    grow: 'How much a fast pointer widens the trail, as a share of `radius`: 0.5 makes it up to half again as wide. The whole trail eases back to `radius` as the pointer slows, so a held spot settles to its base size once the pointer stops. 0 keeps one size at every speed.',
    smoothing:
      "How far along the path, in canvas heights, the trail averages the pointer's positions, so it follows a smoother curve than the pointer took. The head stays on the pointer; the averaging reaches full strength this far behind it. 0 follows the pointer's path exactly, with only the corners between frames rounded.",
  },
  dissolve: {
    progress:
      "The dissolve. 0 hides the scene, 1 shows every block the scene's own alpha allows, and values between show a matching share of blocks.",
    pixelSize:
      "Block size of the grain in CSS pixels. Each block waits its own random moment, so the scene arrives in blocks of this size. Match it to a dot grid's spacing and the dots arrive one at a time.",
  },
  dither: {
    pixelSize: 'Edge length of one dither cell in CSS pixels — bigger cells, chunkier image.',
    levels:
      'Quantization levels per color channel. 2 is the harshest two-tone look; around 6 reads as subtle banding. Fractional values animate the spacing continuously.',
    spread:
      'How strongly the pattern pushes colors across quantization steps. 0 = clean posterize bands with no dither texture, 1 = classic ordered dithering, above 1 the texture bleeds into flat areas for a grittier look.',
    threshold:
      'Luminance gate: cells darker than this value get dithered, brighter cells show the pixelated scene untouched. 1 = the whole image, 0 = the effect is off.',
    pattern: 'Which threshold map drives the dither.',
  },
  'dot-field': {
    shape:
      "The mark at each grid point, or a list of marks the field scatters across the grid. `'circle'` is a disk and `'cross'` is an x with flat-ended arms, and `{ svg }` is a custom mark from inline SVG markup, scaled so its `viewBox` fits `dotSize` on its longer side. Only the markup's alpha is read, so its fills are ignored and every mark takes `color`. `dotSize` is the mark's overall size in every case, so marks swap without retuning the grid. With a list, each cell draws one entry, chosen by a hash of its cell index, so the pick holds still from frame to frame, and names and `{ svg }` objects mix freely. A mark listed more than once is drawn that many times as often: `['cross', { svg: star }, { svg: star }]` is a confetti of crosses and about twice as many stars. A change rebuilds the shader.",
    spacing: 'Grid cell size in pixels.',
    dotSize:
      "Mark size in pixels: the diameter of a circle, the width of a cross from tip to tip, or the longer side of a custom mark's `viewBox`.",
    color: 'Dot color — hex, `oklch()`, or `oklab()`.',
    speed: 'Ripple travel speed (rings expand faster as this grows).',
    amplitude: 'Peak radial displacement, as a fraction of `spacing` (≈0–0.9). 0 = a static grid.',
    wavelength: 'Distance between wave crests, in pixels.',
    decay: 'How quickly ripples decay with distance from `center`. 0 = no decay (uniform field).',
    center:
      'Ripple origin, 0..1 across the canvas; `[0.5, 0.5]` is centered and `[0, 0]` is the top-left corner. Pass `"cursor"` to follow the pointer.',
  },
  'fluted-glass': {
    fluteWidth: 'The width of one flute, in CSS pixels.',
    angle:
      "The direction the flutes run, in degrees on screen: 0 runs them left to right and 90 runs them bottom to top. These are the degrees LinearGradient's `angle` uses, though a gradient's bands run across its angle and the flutes run along theirs.",
    refraction:
      'How far each flute bends the image beneath it, in half flute widths at the steepest part of the glass. 0 leaves the image unchanged. At 1, each flute shows a squeezed copy of twice its width of image.',
    dispersion:
      "How far the glass splits the image's colors apart, as a share of the bend: blue bends further than the rest and red less far, as in real glass, so colors fringe where the glass is steep and the flute centers, which bend nothing, stay clean. 0 turns the split off. At 1, red shows the image unbent and blue bends twice as far.",
    crossSection:
      "The shape of each flute seen from its end, from 0 to 1. `'prism'` (0) is two flat faces meeting at a ridge, `'round'` (0.5) is a lens, and `'flat'` (1) is a flat top with steep walls. Numbers between give the shapes between, so a signal can morph one shape into another.",
    lightAngle:
      'Where the light comes from, in degrees counterclockwise on screen, the way `angle` turns: 0 from the right, 90 from above, 180 from the left, and 270 from below. The light stays put on screen while `angle` turns the glass beneath it, and the flute wall that faces it catches the highlight. A light that runs along the flutes catches neither wall.',
    highlight:
      'How bright the highlight along each lit wall is, from 0 to 1, where 1 adds the full `highlightColor` at the brightest point. 0 turns it off.',
    highlightColor: "The highlight's color: hex, `oklch()`, or `oklab()`.",
    shadow:
      "How dark the glass gets at each groove, from 0 to 1, where 1 is black right on the groove. The shadow falls where the glass turns steep, so a `'flat'` cross-section darkens only along its walls. 0 turns it off.",
  },
  'fractal-noise': {
    style:
      "Texture character. 'clouds' is plain layered fBm; 'smoke' folds each layer into soft rounded billows; 'veins' folds sharper, leaving a network of crisp bright creases.",
    stops:
      'Colors of the ramp the noise field maps onto. Accepts hex, `oklch()`, or `oklab()`; positions auto-space when omitted.',
    scale:
      'Zoom of the noise field — roughly how many broad noise features span the canvas; finer octaves layer detail on top. Counts features across the streaks when `stretch` is above 1.',
    angle:
      "The direction the features run, in degrees on screen: 0 runs them left to right and 90 runs them bottom to top, the degrees FlutedGlass's `angle` uses.",
    stretch:
      'How much longer each feature runs along `angle`, 1 or more. At 1, a feature is as much longer than wide as the canvas is wider than tall. `stretch` multiplies that, so on a 2:1 canvas a stretch of 3 draws features 6 times longer than wide.',
    speed: 'How fast the pattern morphs over time. 0 freezes the pattern.',
    octaves: 'Number of noise layers summed, 1-8. More octaves add finer detail at higher cost.',
    detail:
      'How strongly the finer layers show through, 0-1. 0 leaves only the broadest layer; 1 gives every layer near-equal weight.',
    contrast:
      'Pushes noise values toward the ramp extremes. 1 is neutral; above 1 leans into the first and last colors, below 1 pulls everything toward the middle stops.',
    balance:
      'Shifts the whole pattern through the color ramp. 0.5 is neutral; below leans toward the first colors, above leans toward the last. In 2-color mode this reads as a dark/light balance.',
    softness:
      'Blends between posterized contour bands and a smooth gradient. 0 = hard bands (one per color stop); 1 = fully smooth.',
    seed: 'Static offset of the noise pattern. Change it for a different layout of the same character.',
    colorSpace: 'Color space the ramp is interpolated in.',
    hueInterpolation: HUE_INTERPOLATION,
  },
  'god-rays': {
    colors:
      'Ray colors, near to far — each color spawns its own decorrelated layer of rays, later colors progressively finer-textured so they read as deeper planes. Overlapping layers add their light. 2–5 colors as hex, `oklch()`, or `oklab()` strings.',
    center:
      'Ray origin, 0..1 across the canvas; `[0.5, 0.5]` is centered and `[0, 0]` is the top-left corner. Values outside 0..1 park the source off-canvas. Pass `"cursor"` to follow the pointer.',
    angle: 'Cone aim in degrees; 0 points right, 90 points up. Inert while `spread` is 360.',
    spread:
      'Cone width in degrees; rays outside it fade across a soft feathered edge. 360 opens the full circle and disables the cone.',
    radius:
      "Normalized reach at which rays have fully faded: 1 means a centered origin's rays just touch the canvas corners.",
    density:
      'Roughly how many rays fit around a full revolution before the two-field product thins them. Higher packs more, thinner rays; lower gives a few broad ones.',
    diffusion:
      'How diffuse the light is. 0 keeps the rays distinct, separated beams; 1 melts them into a soft, bright wash of overlapping lobes.',
    patchiness:
      'How broken the rays are along their length. 0 gives long continuous streaks; 1 chops them into short drifting dashes.',
    glowRadius: 'Radius of the glow disc at the ray source. 0 disables it.',
    glowIntensity: 'Brightness of the source glow. 0 disables it; negative values clamp to 0.',
    intensity: 'Overall brightness. 0 hides the rays.',
    speed:
      'Flow tempo — how fast light streams outward and the ray pattern flickers. 0 freezes the motion.',
  },
  grain: {
    intensity:
      "Grain strength: each pixel's brightness shifts by a random amount up to half this value in either direction. 0 = no grain.",
    speed:
      'How fast the grain pattern re-rolls, relative to 60 fps. 0 freezes the pattern on a static frame.',
    blend:
      "How the grain combines with the image: `'additive'` brightens and darkens symmetrically; `'subtractive'` only darkens (specks on the image).",
  },
  'heat-shimmer': {
    strength:
      'How hard the shimmer pushes, from 0 to 1. 0 leaves the image unchanged, and 1 is close to the most the image takes before it folds. A low `scale` can fold it sooner. Values outside 0 to 1 clamp.',
    scale:
      "How many lumps of shift fit in the canvas's height. Higher is more and smaller, as on FractalNoise and SimplexNoise. A change of scale keeps the look's strength.",
    speed:
      "A multiplier on the shimmer's pace, where 1 is the tuned pace. A negative value makes the shimmer sink, and 0 holds it still as a fixed warp. A change of speed changes the pace without making the pattern jump.",
    band: 'Confines the shimmer to a horizontal band, which `bandPosition`, `bandHeight`, and `bandFeather` place. Off, the whole image wavers. Toggling it rebuilds nothing.',
    bandPosition:
      "The band's middle, from 0 at the top of the canvas to 1 at the bottom. It takes a number, not `'cursor'`. To put the band on Swells' horizon, set it to `0.5 - tan(tilt) / (2 * tan(fieldOfView / 2))`, with both angles in radians. At Swells' defaults, a `tilt` of 12 degrees and a `fieldOfView` of 32, that is 0.129. Only `tilt` and `fieldOfView` move Swells' horizon, so a signal here can follow an animated `tilt`.",
    bandHeight:
      "The band's full height, as a share of the canvas's height. 1 spans the canvas, and 0 leaves no band at all.",
    bandFeather:
      'The share of the band, from each edge inward, that fades, from 0 to 1. 0 gives hard edges, and 1 fades all the way to the middle, so only the middle row gets the full shimmer. Values outside 0 to 1 clamp.',
  },
  'led-wall': {
    spacing: 'Cell pitch in CSS pixels.',
    dotSize: 'Edge of the square dot in CSS pixels.',
    bleed:
      'How much of the scene shows between the dots. 0 shows only the panel there, 1 leaves the scene untouched.',
    panelColor:
      'Color of the panel behind the dots (hex, `oklch()`, or `oklab()`). It fills the gaps, and a dim or flickering dot fades toward it. Leave it unset for a transparent panel, so the page shows through.',
    variation:
      'How unevenly the dots are lit, 0 to 1. Each dot keeps its own fixed brightness, up to this fraction below full. 0 lights every dot the same, 0.5 lets a dot sit anywhere from half to full brightness, and 1 lets a dot go fully dark.',
    flicker:
      "How deep each dot's brightness breathes over time, on its own phase and tempo. 0 holds every dot still, 1 takes each dot all the way to dark at the bottom of every breath.",
    speed:
      'Tempo of the flicker. Each dot breathes between 0.8 and 1.2 times this rate, and 1 is roughly one breath every six seconds.',
    swellCenter:
      'Center of the swell: the point the dots grow toward, 0..1 across the canvas with `[0, 0]` at the top-left corner. Pass `"cursor"` to follow the pointer, which parks the swell below the canvas while the pointer is off it.',
    swellRadius:
      'Reach of the swell from its center, in canvas units where 1 is the canvas height.',
    swell:
      'How much a dot grows at the swell center, as a fraction of its edge. 0 turns the swell off, 1 doubles the edge at the center, and the cell caps it so a dot never touches its neighbour.',
  },
  'linear-gradient': {
    stops:
      'Colors along the gradient. Accepts hex, `oklch()`, or `oklab()`; positions auto-space when omitted.',
    angle: 'Gradient direction in degrees. 0 runs left to right, 90 runs bottom to top.',
    center:
      'Anchor point of the gradient, 0..1 across the canvas; `[0.5, 0.5]` is centered and `[0, 0]` is the top-left corner. The middle of the color ramp sits at the anchor, so moving it slides the whole gradient along its direction. Pass `"cursor"` to follow the pointer.',
    repeat:
      "How many times the stops run across the gradient's span. 1 is a single pass; above 1 the pattern tiles past both ends, so stripes run edge to edge at any angle. Each pass runs the stops in the same direction and snaps back to the first, so unless the first and last stop match there is a visible edge at every stripe boundary. Values at or below 1 render as a single pass.",
    speed:
      "Speed of the gradient's motion. At a single pass the colors drift back and forth along the axis; combined with `repeat` above 1 the stripes march steadily in the angle's direction instead. 0 gives a static gradient.",
    colorSpace: 'Color space the gradient is interpolated in.',
    hueInterpolation: HUE_INTERPOLATION,
  },
  'liquid-gradient': {
    stops:
      'Colors of the bands. Accepts hex, `oklch()`, or `oklab()`; positions auto-space when omitted.',
    angle:
      'Direction the bands run across before the flow carries them, in degrees. 0 runs left to right, 90 runs bottom to top.',
    repeat:
      'How many times the stops run across the canvas. Every other pass runs the stops backward, so each pass ends on the color the next one starts with and no seam forms. Values at or below 1 render as a single pass.',
    softness:
      'How the colors meet. 0 gives hard bands, one flat band per stop; 1 eases each stop into the next across the whole space between them.',
    swirl:
      "How far the current carries the colors. 0 leaves the bands straight, and the paint's blotches fade in by 0.2; higher values streak and curl the colors further. Above about 2, the streaks start to break into separate copies around tight curls.",
    scale:
      "Roughly how many eddies span the canvas's height. Above 4, the flow's pattern starts to repeat across a wide canvas.",
    speed:
      'How fast the current drifts: its eddies form, merge, and dissolve as they slide across the canvas. 0 holds the flow still.',
    seed: 'Picks a different flow and paint with the same character. Each whole number gives an unrelated layout.',
    colorSpace: 'Color space the bands are interpolated in.',
    hueInterpolation: HUE_INTERPOLATION,
  },
  'mesh-gradient': {
    speed: 'Speed of the flowing warp motion. 0 freezes the flow (palette cycling continues).',
    frequency:
      'How many warp bends appear across the gradient. Higher values give tighter, more numerous bends.',
    amplitude:
      'Warp subtlety — larger values give a weaker, gentler warp; smaller values distort harder.',
    cycleSpeed: 'Speed of the cross-fade between the two `palettes`. 0 freezes the cycle.',
    cycleEase:
      'Easing of the palette cycle. 1 = a smooth sinusoidal ping-pong; below 1 holds each palette longer with snappier transitions; above 1 lingers in the blended middle.',
    palettes: 'Two palettes to cross-fade between as the gradient cycles.',
    colorSpace: 'Color space the palettes are interpolated in.',
    hueInterpolation: HUE_INTERPOLATION,
  },
  'palette-map': {
    colors:
      "The palette, darkest input first: the image's darkest areas take the first color and its lightest take the last, with the rest spaced evenly between. 2 or more colors as hex, `oklch()`, or `oklab()` strings.",
    pixelSize:
      "Edge of one cell in CSS pixels. Each cell takes one color. Match it to an LED wall's spacing and each dot takes one color.",
    spread:
      'How far the two colors at a band edge scatter into each other. 0 draws clean edges, 1 mixes them across the whole step between two colors, and above 1 scatters stray cells into flat areas too.',
  },
  'radial-gradient': {
    stops:
      'Colors along the gradient, running from the center outward. Accepts hex, `oklch()`, or `oklab()`; positions auto-space when omitted.',
    center:
      "Where the gradient starts, 0..1 across the canvas; `[0.5, 0.5]` is centered and `[0, 0]` is the top-left corner. Note this is the ramp's origin — the first stop sits here and the colors run outward — unlike the linear gradient's `center`, which slides the ramp's midpoint along its axis. Pass `\"cursor\"` to follow the pointer.",
    radius:
      'How far out the ramp reaches its last color, where 1 lands at the canvas corners. Below 1 the gradient tightens toward the center and the final color floods the rest; above 1 only the inner part of the ramp is visible.',
    stretch:
      'Squashes the circle into an ellipse. 1 is a circle; above 1 stretches it wider, below 1 stretches it taller.',
    angle:
      'Rotation of the ellipse in degrees, counterclockwise. At 0 `stretch` acts horizontally, at 90 it acts vertically. Has no visible effect while `stretch` is 1, because a circle looks the same at every angle.',
    repeat:
      'How many times the ramp runs between the center and `radius`. 1 is a single pass; above 1 gives concentric rings. Each ring runs the stops in the same direction and then snaps back to the first, so unless your first and last stop match you get a visible edge at every ring boundary.',
    speed:
      'How fast the ramp drifts outward from the center. 0 holds it still. Combined with `repeat` above 1 this reads as rings travelling outward.',
    colorSpace: 'Color space the gradient is interpolated in.',
    hueInterpolation: HUE_INTERPOLATION,
  },
  'radial-wipe': {
    progress:
      'The wipe. 0 hides the scene, 1 shows it, and values between sweep the front outward from `center`.',
    center:
      'Where the wipe starts, 0..1 across the canvas; `[0.5, 0.5]` is the middle and `[0, 0]` the top-left corner. Pass `"cursor"` to follow the pointer.',
    feather:
      'Softness of the front, as a fraction of the distance from `center` to the far corner. 0 is a hard edge, 1 feathers across the whole canvas.',
  },
  ribbon: {
    strandCount:
      "How many strands the ribbon has, a whole number above 0. A change rebuilds the strands' mesh.",
    strandWidth:
      'How thick one strand is, in CSS pixels, from edge to edge. Its bright core is about 40% of that. Below 3 a strand keeps its width and dims instead.',
    colors:
      "The ribbon's two colors. Stripes of the first color, the second, and a deep shade of the first repeat across the strands. Accepts hex, `oklch()`, or `oklab()` strings.",
    stripeCount:
      "How many times the three stripes repeat across the ribbon's width. 0 draws every strand in the first color, and a part of a repeat is allowed.",
    stripeDrift:
      'How fast the stripes drift sideways across the strands. At 1 the three stripes move by one repeat in about 12 seconds. 0 holds the stripes still, and a negative drift sends them the other way.',
    mode: "How the ribbon draws over what is beneath it. `'glow'` adds its colors as light, for a dark Source or page, and its knots burn out to white. `'ink'` lays its colors over what is beneath, for a light one, and its knots fill in solid. A change rebuilds the material.",
    width:
      'How wide the ribbon is where it lies flat, from its first strand to its last, in units of the canvas height. 0.25 is a quarter of the canvas tall.',
    swing:
      "How far the ribbon's center line strays to either side at most, in units of the canvas height. 0 runs it straight.",
    wavelength:
      "The length of the ribbon's longest wave, in units of the canvas height, above 0. Shorter packs more bends into the canvas.",
    angle:
      'How far the ribbon is turned on the canvas, in degrees, counter-clockwise. 0 runs it level and 90 runs it upright.',
    twist:
      'How many times the ribbon turns over per unit of its length, where a unit is the canvas height. Each turn-over is half a turn and makes one knot. 0 leaves the ribbon flat, and a negative twist turns it the other way.',
    curl: "The bend across the ribbon's width, from 0 to 1. 0 is flat, and 1 is a shallow trough whose edges rise a quarter of the ribbon's width.",
    speed:
      "How fast the ribbon's waves drift and change shape. 0 holds them still, and a negative speed runs them backward.",
    twistRoll:
      'How fast the twist rolls along the ribbon, in turn-overs per second, which carries the knots with it. 0 holds the knots in place, and a negative roll sends them the other way.',
    depthContrast:
      'How different the near and far sides look, from 0 to 1. 0 draws every strand alike, with no depth cue. Higher widens and brightens strands on the near side and thins and dims strands on the far side, and at 1 the farthest strand vanishes.',
    hoverPulse:
      'Whether a cursor that sweeps across the ribbon sends a pulse of light along the strands it crossed. A stroke that code or a scrolling finger draws counts as the cursor.',
    pressPulse:
      'Whether a press anywhere on the canvas charges an orb. On release, a pulse travels both ways along every strand. A scripted press launches the pulse immediately.',
    intro:
      "Whether the ribbon draws itself in when the scene first draws: each strand grows along its length, from the ribbon's start to its end, over about 1.5 seconds. It plays once per mount, from the scene's first frame, or from the mount when the Ribbon joins a scene already drawing, and a prop change doesn't replay it. Under reduced motion, and for posters, it skips to the finished ribbon. `false` starts on the finished ribbon.",
  },
  'simplex-noise': {
    stops:
      'Colors of the ramp the noise field maps onto. Accepts hex, `oklch()`, or `oklab()`; positions auto-space when omitted.',
    scale:
      'Zoom of the noise field — roughly how many noise features span the canvas. Higher values give a finer, denser pattern.',
    speed: 'How fast the pattern morphs over time. 0 freezes the pattern.',
    contrast:
      'Pushes noise values toward the ramp extremes. 1 is neutral; above 1 leans into the first and last colors, below 1 pulls everything toward the middle stops.',
    balance:
      'Shifts the whole pattern through the color ramp. 0.5 is neutral; below leans toward the first colors, above leans toward the last. In 2-color mode this reads as a dark/light balance.',
    softness:
      'Blends between posterized contour bands and a smooth gradient. 0 = hard bands (one per color stop); 1 = fully smooth.',
    seed: 'Static offset of the noise pattern. Change it for a different layout of the same character.',
    colorSpace: 'Color space the ramp is interpolated in.',
    hueInterpolation: HUE_INTERPOLATION,
  },
  swells: {
    altitude:
      'How high the camera sits above the ground, in terrain units. The tallest crests reach `relief` units, so a camera below that can end up inside a swell.',
    tilt: "How far the camera looks down from the horizon, in degrees. 0 puts the horizon across the middle of the canvas, and higher values lower the camera's gaze, so the ground fills more of the frame and the sky less.",
    fieldOfView:
      "How much the camera sees from the bottom of the canvas to the top, in degrees. Lower values zoom in and flatten the terrain's depth; higher values widen the view and stretch near ground toward the viewer.",
    scale:
      'How many swells, crest to crest, fit in 10 terrain units. Higher packs in more, smaller swells; lower spreads out fewer, bigger ones. The ripples keep their size.',
    relief:
      "How tall the swells are, in terrain units: the height of the tallest crests. 0 flattens the swells into level ground, which still carries ripples unless `ripples` is 0 too. Short swells, at a high `scale`, stop growing taller once their steepest faces climb at about 72 degrees, so the ray can't skip over their crests.",
    sharpness:
      "The swells' shape, from 0 to 1. 0 gives round swells that ease over their crests, like silk or open water, with both faces alike. 1 gives sharp dune crests, with a long, gentle face and a short, steep one that looks downwind.",
    angle:
      "Which way the swells face, in compass degrees clockwise from the way the camera faces at rest, the convention `lightAngle` uses. The crests run square to it: at 0 they run straight across the canvas, and at 90 they run away from the camera toward the horizon. At full `sharpness`, each swell's steep face looks this way, as a dune's looks downwind. The camera always glides straight ahead, so at any angle but 0 and 180 it crosses the crests at a slant.",
    ripples:
      'How strong the fine ripples on the surface are, from 0 to 1, where 0 is a smooth surface and 1 is the deepest ripples. They show up close and fade out with distance.',
    stretch:
      'How far the surface pattern stretches along each crest. At 1 the pattern keeps its original length. At 2 it extends twice as far.',
    bend: 'How far each crest wanders from a straight line, from 0 (straight) to 1 (full bend).',
    gather:
      'How tightly nearby crests bunch together, from 0 (even spacing) to 1 (tight groups with wide gaps).',
    lightAngle:
      'Where the light sits around the scene, in compass degrees clockwise from the way the camera faces at rest: 0 straight ahead, so the camera looks into the light and sees mostly shaded faces; 90 to the right; 180 behind the camera, lighting the faces turned toward it; and 270 to the left. The light stays put while a `parallax` sway turns the camera.',
    lightHeight:
      'How high the light sits, in degrees above the horizon, from 0 on the horizon to 90 overhead. A low light rakes across the swells, so every crest splits into a lit face and a shaded one; a high light falls on both faces alike and flattens them.',
    color:
      "The surface's color where it faces the light: hex, `oklch()`, or `oklab()`. Faces turned from the light take `shadowColor`, and the slopes between blend the two.",
    shadowColor:
      "The surface's color on faces turned from the light: hex, `oklch()`, or `oklab()`.",
    sheen:
      'How strong the soft highlight is where the surface mirrors the light toward the camera, from 0 to 1. 0 gives a matte surface, like dry sand; higher values add a satin glow in `sheenColor` that slides over the swells as the camera or the light moves.',
    sheenFocus:
      'How quickly the reflection fades away from its brightest point. Higher values narrow the highlight. The minimum is 1.',
    sheenStretch:
      'How far the highlight stretches across the wind. At 1 it spreads equally in all directions. Above 1 it stretches parallel to the unbent crests. The stretch tilts with the surface but stays perpendicular to the wind even where the crests curve.',
    sheenColor:
      "The highlight's color: hex, `oklch()`, or `oklab()`. At full `sheen`, the brightest point of the highlight is exactly this color.",
    haze: "How thick the haze is, per terrain unit. With distance, the surface first turns to `hazeColor`, then fades out into whatever is beneath Swells, so the far field glows in the haze's color. 0 is clear air, with the surface in its own colors until it fades out at the edge of the camera's view. At `1 / haze` terrain units, about a third of the surface's own color shows, and the near ground stays clear.",
    hazeColor:
      "The haze's color, which the far surface turns to before it fades out: hex, `oklch()`, or `oklab()`.",
    colorSpace:
      'The color space the slopes between `shadowColor` and `color`, the sheen over them, and the haze blend in.',
    hueInterpolation: HUE_INTERPOLATION,
    glideSpeed:
      'How fast the camera glides forward over the surface, in terrain units per second. A swell is about 3.3 units long at the default `scale`. Negative glides backward, and 0 holds the camera still. A change of speed changes the pace without the surface jumping, and the glide slows under reduced motion.',
    swellSpeed:
      'How fast the swells travel downwind, the way `angle` faces, in terrain units per second, the unit `glideSpeed` uses. The tall and short patches travel the same way at half that speed, so each crest grows as it enters a tall patch and settles as it leaves, as swells do in sets on open water. 0 stops downwind travel. The surface can still billow. The motion slows under reduced motion.',
    billow:
      'How much the surface lifts and sways in place, from 0 (off) to 1 (full motion). Set `swellSpeed` and `glideSpeed` to 0 to see the lift alone.',
    billowSpeed:
      'How often a gust passes, in cycles per second. At 0 the surface holds its current lift. This has no effect when `billow` is 0.',
    parallax:
      "How far the camera sways sideways toward `parallaxCenter`, in terrain units, at the most. It keeps its height and turns a little to keep facing the ground ahead, so near swells slide one way and far ones the other, and the sway reads as depth. A center at the canvas's left or right edge moves the camera the full amount, and one halfway to the edge half as far. 0 keeps the camera fixed. The sway holds at 0 under reduced motion, so a moving pointer never moves the view for a visitor who asked for less motion.",
    parallaxCenter:
      'The point the camera sways toward, 0..1 across the canvas with `[0, 0]` at the top-left corner. Only its x moves the camera: the canvas\'s middle means no sway, and a point right of it moves the camera right. Pass `"cursor"` to follow the pointer, or a signal to drive the sway from scroll or a timeline.',
    intro:
      "Whether the surface builds itself in when the scene first draws: it rises from flat ground in a sweep from the horizon toward the camera while the haze clears, over about 3 seconds. It plays once per mount, from the scene's first frame, or from the mount when Swells joins a scene already drawing, and a prop change doesn't replay it. Under reduced motion, and for posters, it skips to the finished surface. `false` starts on the finished surface.",
    shadows:
      "How dark the shadows are that crests cast across the surface behind them, from 0 to 1. 0 casts none, so only a face's own tilt shades it; at 1 a shadowed point gets no direct light. A low `lightHeight` casts long shadows. Shadows cost GPU time on every lit pixel, and 0 costs none.",
    skylight:
      "How much light the sky adds to faces the light doesn't reach, from 0 to 1. At 0 those faces take `shadowColor` alone and read flat; higher values lift them toward `color`, most where they face the light's side of the sky, so the swells keep their shape in the shade.",
    rimGlow:
      'How strongly surfaces seen edge-on glow in `sheenColor`, from 0 to 1: the rims of crests and the far ground, which mirror the sky the way water does at a low angle. 0 gives none.',
    glints:
      'How bright the grains of sand flash where they mirror the light at the camera, from 0 to 1. The glints show in direct light, near the camera, and twinkle as the camera glides. 0 gives none.',
    glintSize:
      "How big the glints are: the width of one grain's cell, in terrain units, from 0.002 to 0.2. Higher draws bigger glints, further apart, that show from further away.",
  },
  vignette: {
    intensity: 'Overlay strength toward the edges. 0 = no vignette, 1 = full `color` at the edge.',
    feather:
      'How gradually the vignette ramps in, as a fraction of `radius`. 0 = a hard ring at `radius`; 1 = feathers all the way from the center.',
    center:
      'Vignette center, 0..1 across the canvas; `[0.5, 0.5]` is centered and `[0, 0]` is the top-left corner. Pass `"cursor"` to follow the pointer.',
    radius:
      'Normalized distance from `center` at which the vignette reaches full strength. Smaller values close the vignette in sooner.',
    color: 'Color blended in toward the edges (hex, `oklch()`, or `oklab()`).',
    colorSpace: 'Color space the overlay blend is computed in.',
    hueInterpolation: HUE_INTERPOLATION,
  },
  voronoi: {
    stops:
      'Palette cells draw from. Each cell picks its color by a stable per-cell random value mapped along this ramp. Accepts hex, `oklch()`, or `oklab()`; positions auto-space when omitted.',
    steps:
      'Posterize the palette. 0 (the default) is continuous — every cell a unique shade; 1 snaps every cell to exactly the stop colors; higher values add that many minus one evenly spaced blends between each neighboring pair of stops.',
    shading:
      "Depth inside each cell, following its shape: slides colors along the ramp around the cell's own color, toward the ramp's start at the borders and its end in the interior. 0 is flat; 1 sweeps half the ramp each way.",
    scale:
      'Cell density — roughly how many cells span the canvas height. Higher values give a finer mosaic.',
    seed: 'Static offset of the cell layout. Change it for a different arrangement of the same character.',
    speed: 'How fast cells drift over time. 0 freezes the pattern.',
    irregularity:
      'How far seeds scatter off a perfect grid. 0 arranges cells in an exact square grid; 1 is fully organic. Sets the arrangement, not the motion — `drift` and `speed` govern movement.',
    drift:
      'How far cells wobble around their home positions while animating. 0 pins them in place even at high speed; 1 lets each seed roam all the room its cell offers, so walls slide and cells reshape.',
    borderColor: 'Color of the border lines between cells.',
    borderWidth:
      'Width of the border between cells. 0 removes borders entirely (cells touch seamlessly); 1 is chunky mortar.',
    borderSoftness:
      'How soft the border edge is. 0 is a crisp anti-aliased line; 1 fades the border into the cells as a wide mist.',
    glow: "Light each cell casts inward from its borders, in the cell's own color — an additive halo hugging the cell shape, like backlit glass. 0 disables it.",
    colorSpace: 'Color space the ramp and border mix interpolate in.',
    hueInterpolation: HUE_INTERPOLATION,
  },
  'wave-lines': {
    lines:
      'The wave lines to draw. Bodies are surfaces — the first line is frontmost and covers those behind it per its opacity — while halos add as light. The first line breathes deepest; later lines calm toward the back.',
    amplitude:
      'Wave height of the bundle, as a fraction of half the canvas height. 0 = flat lines.',
    frequency: 'Wave count across the canvas width, shared by every line.',
    speed: 'Drift rate of the wave motion, shared by every line. 0 freezes the lines.',
    softness:
      "Edge softness and halo reach, 0..1. 0 = a crisp ribbon with a tight edge; 1 = a long soft haze. Shape only — brightness controls the halo's light.",
    brightness:
      'Halo luminosity. 0 = no halo — a bare hard-edged ribbon; 1 = the neutral look; higher values drive the halo hot. The body stays pinned at its color.',
    opacity:
      'Body opacity, 0..1. 0 = no body — lines render as pure light; 1 = solid ribbons that cover the lines behind them. Halos are unaffected.',
    thickness: 'Master line width. Larger values give broader lines.',
    baseline:
      'Vertical shift applied to all lines, as a fraction of half the canvas height. Positive lifts, negative drops.',
    braiding:
      'How restlessly lines weave apart and re-converge. 0 = a frozen braid that scrolls as one. 1 gives a lively weave.',
    breathing:
      'Depth of the slow height pulse. 0 = steady heights, 1 = full swell (lines double at the peak and flatten at the trough).',
    flare:
      'How strongly lines fray wide at the ends. 0 = uniform width everywhere. At 1.5 lines are 2.5× wider at full flare.',
    flareRadius:
      'Distance from the focal point at which the fray reaches full width, 0..1 canvas half-widths.',
    colorDrift: 'Rate the gradient slides along each line. 0 pins it to the canvas.',
    colorSpace: 'Interpolation space for gradient lines.',
  },
} satisfies Record<ComponentSlug, Record<string, string>>;
