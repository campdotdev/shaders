// The light of one pulse at a point: a bright front that runs outward,
// with a tail that fades behind it, and the whole thing fades as the pulse
// ages. Plain TSL math with no state, so it runs in any shader stage. The
// caller says where the front is. The Ribbon Source uses it to send light
// along its strands.
import { clamp, exp, float, max, type ShaderNodeObject, step } from 'three/tsl';
import type { Node } from 'three/webgpu';

import type { TSLNode } from '../color-ramp/color-ramp.js';

export interface TravelingPulseOptions {
  /**
   * How long the tail is, in the units `behind` is in, above 0. The light
   * falls to about 37% this far behind the front, and to about 5% at three
   * times it.
   */
  tail: TSLNode | number;
  /** How long the pulse lasts, in the units `age` is in, above 0. */
  life: TSLNode | number;
}

/**
 * The light of a pulse at one point, as a float node from 0 to 1.
 *
 * `behind` is how far the point is behind the pulse's front. 0 is the front
 * itself, a positive number is a point the front has passed, and a negative
 * number is a point the front has not reached. `age` is how long ago the
 * pulse launched. The caller works out `behind`, which decides where the
 * pulse goes: `speed x age - distance from the launch point` runs it outward
 * both ways along a line. Every input and option is a float, as a number or
 * a node.
 *
 * The result is 1 at the front of a new pulse. It falls behind the front,
 * falls as the pulse ages, and is 0 ahead of the front and from `life` on.
 */
export function travelingPulse(
  behind: TSLNode | number,
  age: TSLNode | number,
  options: TravelingPulseOptions,
): ShaderNodeObject<Node> {
  const distance = float(behind);

  // The head: a hard edge at the front. step(0, x) is 0 while x is below 0
  // and 1 from 0 on, so a point the front has not reached gets no light.
  const head = step(0, distance);

  // The tail: exp(-x) is 1 at x = 0 and falls toward 0 as x grows, quickly
  // at first and then ever more slowly. With x as the distance in tails,
  // the light is 1 at the front and about 0.37 one tail behind it.
  //
  // max() holds the distance at 0 ahead of the front. Without it, a point
  // far ahead would ask for exp() of a large number, which overflows to
  // infinity, and infinity times the head's 0 is not a number at all.
  const trail = exp(max(distance, 0).div(options.tail).negate());

  // The fade: a straight line from 1 at launch to 0 at `life`. clamp()
  // holds it at 0 after that, so an old pulse stays dark.
  const fade = clamp(float(age).div(options.life).oneMinus(), 0, 1);

  return head.mul(trail).mul(fade);
}
