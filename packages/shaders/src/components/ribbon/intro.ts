// The CPU half of the Ribbon's intro: how much of the ribbon is on the
// canvas. During the intro each strand draws in along its length, and the
// front, the point a strand has drawn up to, travels over only that
// stretch. ./strands.ts writes the answer to a uniform before each draw,
// and the strands' vertex stage builds the front from it. No React and no
// TSL here.

// How long one strand takes to draw in, in seconds, from where the ribbon
// comes onto the canvas to where it leaves. Higher is slower and calmer.
// Both of these were set by eye at the defaults gate (SHA-337).
export const INTRO_SECONDS = 1.5;

// How long after the first strand the last one starts to draw in, in
// seconds. Each strand's seed picks its wait, from none to all of this, so
// the strands' tips form a ragged edge. 0 starts every strand together, as
// one flat front. The whole intro takes INTRO_SECONDS plus this.
export const INTRO_STAGGER = 0.3;

export interface OnCanvasInputs {
  /** The canvas's width over its height. The canvas is `aspect` units wide and 1 unit tall. */
  aspect: number;
  /** How far the ribbon is turned on the canvas, in degrees. */
  angle: number;
  /**
   * How far to either side of the ribbon's straight center line a strand
   * can draw, in units: the swing, half the width, and a little spare.
   */
  reach: number;
}

/**
 * How far from the ribbon's middle a strand can still be on the canvas, in
 * units along the ribbon. The ribbon is centered on the canvas, so the
 * stretch that is on the canvas runs this far to each side of the middle.
 *
 * The ribbon is longer than the canvas, so it passes both edges at any
 * angle, and the part past an edge never shows. A front that ran the whole
 * ribbon would spend the first and last part of the intro off screen.
 *
 * Picture the ribbon's straight center line leaving the canvas. It leaves
 * through a side edge or through the top or bottom, whichever it meets
 * first. A strand `side` units to one side of that line meets each edge a
 * little later or a little sooner, because the line crosses the edge at a
 * slant. So for one value of `side` the strand leaves the canvas at
 *
 *   min((aspect / 2 + side x sin) / cos, (0.5 - side x cos) / sin)
 *
 * with the angle folded into the first quarter turn, which is all the
 * canvas's symmetry leaves to tell apart. The first term is the side edge
 * and the second is the top. The first grows with `side` and the second
 * shrinks, so the latest any strand leaves is where the two meet, which is
 * the canvas's corner, unless the corner is further to the side than the
 * ribbon reaches. Then it is the strand at the end of the reach on that
 * side, and that strand leaves through the edge on its side of the corner.
 */
export function onCanvasHalfStretch({ aspect, angle, reach }: OnCanvasInputs): number {
  const radians = (angle * Math.PI) / 180;
  const cos = Math.abs(Math.cos(radians));
  const sin = Math.abs(Math.sin(radians));

  // How far to the side of the center line the canvas's corner sits.
  const cornerSide = 0.5 * cos - (aspect / 2) * sin;

  // The corner is past the reach on the side-edge side, so the last strand
  // out leaves through the side edge. cornerSide is above 0 here, which
  // takes a cos above 0, so the division is safe.
  if (cornerSide > reach) return (aspect / 2 + reach * sin) / cos;

  // The corner is past the reach on the other side, so the last strand out
  // leaves through the top. cornerSide is below 0 here, which takes a sin
  // above 0.
  if (cornerSide < -reach) return (0.5 + reach * cos) / sin;

  // A strand passes through the corner itself. How far along the ribbon
  // the corner is needs no division: each term above would work it out as
  // a quotient that nears 0 / 0 as the ribbon turns level or upright.
  return (aspect / 2) * cos + 0.5 * sin;
}
