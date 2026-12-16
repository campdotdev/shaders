// The Ribbon's stripes: which color a strand takes from its place across the
// ribbon. A stripe is a run of neighboring strands in one color, and it
// runs the strand's whole length. Over time the stripes drift sideways,
// from strand to strand. The strand pre-pass in ./strands.ts calls this
// once per vertex and paints the strand with the answer.
import {
  abs,
  float,
  Fn,
  fract,
  max,
  min,
  type ShaderNodeObject,
  smoothstep,
  vec3,
} from 'three/tsl';
import type { Node } from 'three/webgpu';

import type { TSLNode } from '../../engine.js';
import { oklabToLinear } from '../../primitives/color-space/oklab.js';

type TSLValue = ShaderNodeObject<Node>;

/** What the stripes are made of: the palette and how it repeats. */
export interface StripeInputs {
  /**
   * The first color, as a vec3 uniform that holds OKLab (lightness,
   * green-red, blue-yellow), not rgb. OKLab is a color space built so that
   * equal steps in its numbers look like equal steps to the eye.
   */
  first: TSLNode;
  /** The second color, in OKLab the same way. */
  second: TSLNode;
  /** How many times the palette repeats across the ribbon, as a float. */
  stripeCount: TSLNode;
  /** How far the stripes have drifted across the strands, in repeats of the palette, as a float. */
  drift: TSLNode;
}

// Both of these were set by eye at the defaults gate (SHA-337).

// How light the deep shade is, as a share of the first color's OKLab
// lightness, from 0 to 1. The deep shade is the palette's third color. At 1
// it is the first color again, and lower darkens it toward black. Light
// falls with the cube of this, so 0.6 keeps about a fifth of the light.
const DEEP_SHADE = 0.6;

// How softly one stripe blends into the next, above 0 and up to 1. Near 0 every
// strand takes one of the three colors outright. At 1 the stripes melt into
// each other and most strands are a blend.
const STRIPE_SOFTNESS = 0.6;

/**
 * The color of the strand at `across`, as linear rgb. `across` runs from 0
 * on the ribbon's first strand to 1 on its last.
 */
export function stripeColor(
  across: TSLValue,
  { first, second, stripeCount, drift }: StripeInputs,
): TSLValue {
  // ---------------------------------------------
  // The palette
  // ---------------------------------------------
  // Three colors: the two the caller picked, and a deep shade made from the
  // first. vec3() wraps each uniform before any math touches it (the
  // vec-uniform gotcha in docs/agents/tsl.md).
  const firstLab = vec3(first);
  const secondLab = vec3(second);

  // Scaling all three OKLab numbers by the same share darkens a color and
  // keeps its hue and how colorful it looks for its lightness. In light it
  // is the same color with less of it: OKLab is a cube root of light, so a
  // share of 0.5 leaves 0.5 cubed, an eighth of the light. At 1 the deep
  // shade is the first color again, and at 0 it is black.
  const deepLab = firstLab.mul(DEEP_SHADE);

  // ---------------------------------------------
  // Where the strand sits in the palette
  // ---------------------------------------------
  // across x stripeCount counts repeats: with a count of 2 it runs through
  // 2 of them over the ribbon's width. Taking the drift off makes a strand
  // read the pattern from a spot that slides backward as the drift grows,
  // so the stripes themselves move forward, toward the last strand. A
  // negative drift moves them the other way.
  //
  // fract() keeps the part after the decimal point, so the value climbs
  // from 0 to 1 once per repeat and starts over, which is also what lets
  // the drift grow forever: a stripe that leaves one edge of the ribbon
  // comes back in at the other. Times 3 it is a place on a loop of three
  // stops: the first color at 0, the second at 1, the deep shade at 2, and
  // the first again at 3.
  //
  // The drift is counted in repeats, not multiplied by the count, so a
  // change of count squeezes the stripes without sliding them. `hold` is
  // the one exception. It is the count's size, capped at 1, and it scales
  // the drift down as the count falls below one repeat. At a count of 0 it
  // is 0, every strand sits at place 0, and the ribbon is the first color
  // however far the stripes have drifted.
  const hold = min(abs(stripeCount), 1);
  const place = fract(across.mul(stripeCount).sub(hold.mul(drift))).mul(3);

  // ---------------------------------------------
  // How much of each color
  // ---------------------------------------------
  // Each color gets a weight from 0 to 1: 1 on its own stop, falling in a
  // straight line to 0 one stop away. abs() is the distance to a stop, and
  // max(..., 0) keeps the weight from going negative past the next stop.
  // The first color sits at both ends of the loop, so its distance is the
  // smaller of the two. Between two stops the two weights add to 1, and the
  // third is 0.
  const firstCloseness = max(min(place, float(3).sub(place)).oneMinus(), 0);
  const secondCloseness = max(abs(place.sub(1)).oneMinus(), 0);
  const deepCloseness = max(abs(place.sub(2)).oneMinus(), 0);

  // Straight-line weights blend the colors evenly, so no strand is purely
  // one color except on a stop. smoothstep(low, high, x) is 0 below low, 1
  // above high, and an S-curve between, which steepens the handover around
  // a weight of 0.5, halfway between two stops. STRIPE_SOFTNESS is how wide that
  // handover is. At 1 the S-curve spans the whole weight and the stripes
  // melt into each other. Near 0 it is a step, and each strand takes
  // whichever color is nearest.
  const halfSpan = float(STRIPE_SOFTNESS).mul(0.5);
  const low = float(0.5).sub(halfSpan);
  const high = float(0.5).add(halfSpan);
  const firstWeight = smoothstep(low, high, firstCloseness);
  const secondWeight = smoothstep(low, high, secondCloseness);
  const deepWeight = smoothstep(low, high, deepCloseness);

  // The S-curve is symmetric around 0.5, so two weights that added to 1
  // still do. Dividing by the total guards the rounding at the ends. It is
  // never 0: of two weights that add to 1, one is at least 0.5, which the
  // curve leaves at 0.5 or more.
  const total = firstWeight.add(secondWeight).add(deepWeight);

  // ---------------------------------------------
  // Blend in OKLab, then turn it into light
  // ---------------------------------------------
  // A weighted average of the three colors' OKLab numbers. Averaging there,
  // and not in rgb, keeps the halfway color between two stripes from
  // turning gray or dark. oklabToLinear turns the result into linear rgb,
  // the amounts of red, green, and blue light.
  const blend = firstLab
    .mul(firstWeight)
    .add(secondLab.mul(secondWeight))
    .add(deepLab.mul(deepWeight))
    .div(total);

  // Start with a known vec3 and assign the blend to it. The conversion
  // reads each channel many times. With blend.toVar(), Three would walk
  // the whole blend for each type lookup as it compiles both materials.
  return Fn(() => {
    const lab = vec3(0).toVar();

    lab.assign(blend);

    return oklabToLinear(lab);
  })();
}
