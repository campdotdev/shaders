import { cos, sin } from 'three/tsl';

import type {
  PatternValue,
  Position,
} from '../../../../../../packages/shaders/src/primitives/pattern/pattern';

export function foldFlow(u: Position, v: Position, bias: PatternValue, t: Position) {
  const along = u.add(v.mul(bias));
  const across = v.sub(u.mul(bias));
  const pull = cos(across.mul(4.7).sub(u.mul(1.6)).add(t.mul(0.71)));

  return { along, across, pull };
}

export function foldAt(
  u: Position,
  v: Position,
  t: Position,
  bias: PatternValue,
  density: PatternValue,
  fullness: PatternValue,
) {
  const { along, across, pull } = foldFlow(u, v, bias, t);
  const sweep = sin(along.mul(2.6).add(t).add(v.mul(1.5)));
  const drape = across
    .add(sweep.mul(0.18).add(pull.mul(0.123)).mul(fullness))
    .add(u.mul(v).mul(0.29));
  const phase = drape
    .mul(density)
    .mul(Math.PI * 2)
    .add(sin(drape.mul(8).sub(along).sub(t)).mul(0.85));
  const twist = cos(along.mul(3.7).add(v.mul(2.1)).sub(t));
  const crest = sin(phase.add(twist.mul(cos(phase)).mul(0.57))).mul(0.22);
  const pleat = sin(phase.mul(2.1).add(along.mul(2.4)).add(t)).mul(0.046);
  const depth = crest.add(pleat).add(pull.mul(0.105)).add(0.5).toVar();

  return { depth, across, along, drape, pleat, crest };
}
