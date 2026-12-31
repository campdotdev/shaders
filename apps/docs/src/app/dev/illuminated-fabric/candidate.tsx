import { useMemo } from 'react';

import { useAnimatableUniform, useStaticSceneHint } from '@camp-dev/shaders';
import { cos, float, fwidth, screenSize, sin, smoothstep, vec2 } from 'three/tsl';

import type {
  Position,
  Sampler,
} from '../../../../../../packages/shaders/src/primitives/pattern/pattern';
import {
  fieldPoint,
  ridgeMask,
} from '../../../../../../packages/shaders/src/primitives/pattern/sample';
import { ridges } from '../../../../../../packages/shaders/src/primitives/ridges/ridges';
import { Fill } from '../pattern-fill';
import { usePatternTime } from '../use-pattern-time';
import { illuminate } from './illuminate';
import { foldDefaults, glowDefaults, type Illuminated } from './patterns';

function thread(phase: Position) {
  return sin(phase).mul(smoothstep(1.4, 3.1, fwidth(phase)).oneMinus());
}

function surfaceOptions(pattern: Illuminated['pattern'], paused: boolean) {
  const defaultSpeed = pattern.kind === 'folds' ? 2 : 0;
  const speed = paused ? 0 : (pattern.options.speed ?? defaultSpeed);

  if (pattern.kind === 'folds') {
    return {
      folds: pattern.options,
      field: { scale: 1, waviness: 0 },
      speed,
    };
  }

  return { folds: foldDefaults, field: pattern.options, speed };
}

export function LightingFill({
  color,
  depthOnly = false,
  paused = false,
}: {
  color: Illuminated;
  depthOnly?: boolean;
  paused?: boolean;
}) {
  const { pattern, light } = color;
  const fabric = pattern.kind === 'folds';
  const { folds, field, speed } = surfaceOptions(pattern, paused);
  const time = usePatternTime(pattern.options, speed);
  const span = useAnimatableUniform(field.scale);
  const waviness = useAnimatableUniform(field.waviness);
  const {
    colors = glowDefaults.colors,
    intensity = glowDefaults.intensity,
    sheen: strength = glowDefaults.sheen,
  } = light.options;
  const [highlight, midtone, shadow = glowDefaults.colors[2]] = colors;
  const backlight = useAnimatableUniform(intensity);
  const fullness = useAnimatableUniform(folds.billow ?? foldDefaults.billow);
  const density = useAnimatableUniform(folds.density ?? foldDefaults.density);
  const bias = useAnimatableUniform(folds.bias ?? foldDefaults.bias);
  const weave = useAnimatableUniform(folds.weave ?? foldDefaults.weave);
  const sheen = useAnimatableUniform(strength);

  useStaticSceneHint(speed === 0);

  const sample = useMemo<Sampler>(
    () => (point) => {
      const x = point.x.sub(0.5).mul(screenSize.x.div(screenSize.y));
      const y = point.y.sub(0.5);
      const t = time.mul(0.165);
      const flow = (u: Position, v: Position) => {
        const along = u.add(v.mul(bias));
        const across = v.sub(u.mul(bias));
        const pull = cos(across.mul(4.7).sub(u.mul(1.6)).add(t.mul(0.71)));

        return { along, across, pull };
      };
      const foldsAt = (dx: number, dy: number) => {
        const u = x.add(dx);
        const v = y.add(dy);
        const { along, across, pull } = flow(u, v);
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

        const warp = thread(across.add(drape).mul(455).add(pleat.mul(19)));
        const weft = thread(along.mul(695).add(crest.mul(28)));
        const threads = warp.add(weft.mul(0.85)).add(warp.mul(weft).mul(0.54)).mul(weave).add(1);

        return { depth, texture: threads };
      };

      const ridgeSurface = () => {
        const { sample: depthAt } = ridgeMask(ridges(time, waviness));
        const center = fieldPoint(point, span);

        return (dx: number, dy: number) => ({
          depth: float(depthAt(center.add(vec2(dx, dy).mul(span)))).toVar(),
          texture: 1,
        });
      };
      const sampleAt = fabric ? foldsAt : ridgeSurface();
      const { along, pull } = flow(x, y);
      const pool = sin(along.mul(3.4).add(pull).sub(t.mul(1.8)))
        .mul(0.31)
        .add(0.69);

      return illuminate(sampleAt, {
        depthOnly,
        sheen,
        backlight,
        pool,
        colors: [highlight, midtone, shadow],
      });
    },
    [
      backlight,
      bias,
      density,
      fabric,
      fullness,
      highlight,
      midtone,
      shadow,
      sheen,
      span,
      time,
      depthOnly,
      waviness,
      weave,
    ],
  );

  return <Fill color={sample} />;
}
