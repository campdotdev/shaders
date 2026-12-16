/**
 * One line of description and one taxonomy category per Tier 1 component.
 * This is the docs' own record: the package ships no manifest, and the
 * sidebar, the components index, search, and page order all derive from
 * these two fields plus the slug. The slug doubles as the URL segment and as
 * the folder name under packages/shaders/src/components, which props.ts reads.
 */
import type { CategorySlug } from './taxonomy';

export interface ComponentMeta {
  description: string;
  category: CategorySlug;
  /**
   * Sidebar and page label, when the prettified slug gets an acronym wrong.
   * Absent for every component whose slug prettifies correctly.
   */
  label?: string;
}

export const COMPONENTS = {
  aurora: {
    description:
      'Four color-seeded noise curtains sharing one atmospheric noise field, layered over a dusk sky.',
    category: 'scenes',
  },
  blobs: {
    description:
      'Soft gooey blobs. Colored metaballs drifting around the center, merging and splitting over a transparent background.',
    category: 'scenes',
  },
  bloom: {
    description:
      'Light that spills from the bright parts of the scene. Whatever is brighter than a threshold glows, tight against the light and fading out wide. Stacks on top of any Source inside <ShaderScene>.',
    category: 'lens-film',
  },
  'conic-gradient': {
    description:
      'A color ramp sweeping clockwise around a center point, with pinwheel repeats and rotation. Completes the CSS gradient trio with LinearGradient and RadialGradient.',
    category: 'gradients',
  },
  'cursor-ripple': {
    description:
      'A water surface over the scene. Drag the pointer and it leaves a wake that spreads, catches light, and settles, bending the image beneath it. Stacks on top of any base component inside <ShaderScene>.',
    category: 'cursor',
  },
  'cursor-smudge': {
    description:
      'Pulls the image drawn by Sources along pointer movement, then eases it back without bouncing. Faster swipes pull harder, up to a cap.',
    category: 'cursor',
  },
  'cursor-spotlight': {
    description:
      'Brightens the scene around the pointer. Invisible until the first move, it fades out when the pointer leaves the canvas. Stacks on top of any base component inside <ShaderScene>.',
    category: 'cursor',
  },
  'cursor-trail': {
    description:
      'Lights a trail behind the pointer that tapers from its head and draws in along its path when the pointer stops. Stacks on top of any Source inside <ShaderScene>.',
    category: 'cursor',
  },
  dissolve: {
    description:
      'Turns the scene into grain, shown block by block as progress rises. Stacked after a feathered wipe, it grains the soft edge into a ragged one. Stacks on top of any base component inside <ShaderScene>.',
    category: 'transitions',
  },
  dither: {
    description:
      'Retro ordered dithering: pixelates the scene into chunky cells and posterizes its colors. Stacks on top of any base component inside <ShaderScene>.',
    category: 'retro-glitch',
  },
  'dot-field': {
    description:
      'Tiled dot field with center-anchored ripple displacement. The architecturally-validating Shaders component.',
    category: 'patterns',
  },
  'fluted-glass': {
    description:
      'A pane of fluted glass over the scene. Each flute bends the image beneath it into a squeezed copy and catches the light along one wall. Stacks on top of any Source inside <ShaderScene>.',
    category: 'warp',
  },
  'fractal-noise': {
    description:
      'Layered fractal noise. Multi-octave texture with a style dial from soft clouds to crisp vein networks.',
    category: 'noise',
  },
  'god-rays': {
    description:
      'Layered soft light rays radiating from a controllable origin: two flowing noise fields multiplied per color, with patchiness, diffusion, and an interactive source glow.',
    category: 'scenes',
  },
  grain: {
    description:
      'Additive or subtractive film grain overlay. Stacks on top of any base component inside <ShaderScene>.',
    category: 'lens-film',
  },
  'heat-shimmer': {
    description:
      'Hot air over the scene. The image beneath wavers as if seen through rising heat, across the whole canvas or in a soft horizontal band. Stacks on top of any Source inside <ShaderScene>.',
    category: 'warp',
  },
  'led-wall': {
    description:
      'Screens the scene into a wall of square LED dots, each lit with the color beneath it, with a per-dot flicker and a swell that follows the cursor. Stacks on top of any base component inside <ShaderScene>.',
    category: 'retro-glitch',
    label: 'LED Wall',
  },
  'linear-gradient': {
    description: 'Animated linear gradient. The simplest, foundational Shaders component.',
    category: 'gradients',
  },
  'liquid-gradient': {
    description:
      "Colors streaked along slow, curling currents, like dye in moving water. Takes LinearGradient's stops and angle.",
    category: 'gradients',
  },
  'mesh-gradient': {
    description:
      'Warped 4-color fluid gradient with time-cycling palette and film grain. Linear/Stripe marketing-page style.',
    category: 'gradients',
  },
  'palette-map': {
    description:
      'Repaints the scene in a few chosen colors, picked by lightness, and scatters single cells of each color where two meet. Stacks on top of any Source inside <ShaderScene>.',
    category: 'retro-glitch',
  },
  'radial-gradient': {
    description:
      'A color ramp radiating from a point, with an elliptical shape control and repeating concentric rings. The radial counterpart to LinearGradient.',
    category: 'gradients',
  },
  'radial-wipe': {
    description:
      'Reveals or hides the scene from a point with a feathered edge. Stack a Dissolve after it to grain that edge. Stacks on top of any base component inside <ShaderScene>.',
    category: 'transitions',
  },
  ribbon: {
    description:
      'A band of fine strands that waves along its length and turns over on itself. Where it turns edge-on, the strands crowd into a knot. Stripes of two colors and a deep shade of the first run down the strands and drift across them. Draw the strands as light over a dark Source or as ink over a light one. In the demo, hold anywhere on the canvas to charge an orb. Release to send a pulse in both directions.',
    category: 'scenes',
  },
  'simplex-noise': {
    description:
      'Evolving 3D simplex noise with color ramp, contour bands, and brightness/contrast histogram shaping.',
    category: 'noise',
  },
  swells: {
    description:
      'Rolling swells seen through a camera of its own, from round waves to sharp dunes, lit from low on one side and fading into a glowing haze. The sky stays transparent, so the page or a Source beneath shows through.',
    category: 'scenes',
  },
  vignette: {
    description:
      'Radial darkening at the canvas edges. Stacks on top of any base component inside <ShaderScene>.',
    category: 'lens-film',
  },
  voronoi: {
    description:
      'Cellular mosaic. Flat color patches around drifting seed points, with crisp constant-width borders.',
    category: 'noise',
  },
  'wave-lines': {
    description:
      'Coherent wave-line bundle: translucent ribbon bodies wrapped in additive halo light. Lines share one wave and braid, breathe, and fray wide toward the canvas edges, with per-line flat or gradient color.',
    category: 'scenes',
  },
} satisfies Record<string, ComponentMeta>;

/** A component's slug, typed from the keys of COMPONENTS so an unknown slug fails the type check. */
export type ComponentSlug = keyof typeof COMPONENTS;
