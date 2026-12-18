import {
  clamp,
  dot,
  length,
  max,
  oneMinus,
  smoothstep,
  texture,
  uniform,
  uv,
  vec2,
  vec4,
} from 'three/tsl';
import { HalfFloatType, LinearFilter, Texture, Vector2, type WebGPURenderer } from 'three/webgpu';

import { createTexturePass, type PushStroke } from '../../engine.js';

export interface SmudgeStep {
  delta: number;
  inputDelta: number;
  stroke: PushStroke | null;
  radius: number;
  decay: number;
  disabled: boolean;
}

export interface SmudgeField {
  step: (step: SmudgeStep) => void;
  readonly texture: Texture | null;
  readonly atRest: boolean;
  resize: (width: number, height: number) => void;
  dispose: () => void;
}

const FIELD_SCALE = 0.25;
const MAX_FIELD_EDGE = 512;
const SWIPE_GAIN = 8;
const SPEED_CAP = 3;
const SLOW_RECOVERY_SECONDS = 4;
const FAST_RECOVERY_SECONDS = 0.2;
const SETTLE_THRESHOLD = 0.001;

function recoveryRetention(decay: number, delta: number): number {
  if (decay <= 0) return 1;
  const recoverySeconds =
    SLOW_RECOVERY_SECONDS *
    Math.pow(FAST_RECOVERY_SECONDS / SLOW_RECOVERY_SECONDS, Math.min(1, decay));

  return Math.pow(0.1, Math.max(0, delta) / recoverySeconds);
}

export function createSmudgeField(
  renderer: WebGPURenderer,
  width: number,
  height: number,
): SmudgeField {
  const placeholder = new Texture();
  const previous = texture(placeholder, uv());
  const retention = uniform(0);
  const aspect = uniform(width / height);
  const strokeFrom = uniform(new Vector2());
  const strokeTo = uniform(new Vector2());
  const impulse = uniform(new Vector2());
  const radius = uniform(0.18);

  const stretch = vec2(aspect, 1);
  const point = stretch.mul(uv());
  const start = stretch.mul(strokeFrom);
  const segment = stretch.mul(strokeTo).sub(start);
  const along = clamp(dot(point.sub(start), segment).div(max(dot(segment, segment), 1e-8)), 0, 1);
  const distance = length(point.sub(start.add(segment.mul(along))));
  const brush = oneMinus(smoothstep(0, max(radius, 1e-5), distance));

  const next = previous.rg.mul(retention).add(vec2(impulse).mul(brush));
  const capped = next.div(max(1, length(next)));
  const node = vec4(capped, 0, 1);
  const size = (nextWidth: number, nextHeight: number) => {
    const scale = Math.min(FIELD_SCALE, MAX_FIELD_EDGE / Math.max(nextWidth, nextHeight));

    return {
      width: Math.max(1, Math.round(nextWidth * scale)),
      height: Math.max(1, Math.round(nextHeight * scale)),
    };
  };
  const options = { ...size(width, height), type: HalfFloatType, filter: LinearFilter };
  let read = createTexturePass(renderer, node, options);
  let write = createTexturePass(renderer, node, options);
  let bound = 0;
  let needsClear = true;

  const hasTargets = () => read.texture !== null && write.texture !== null;

  const updateImpulse = ({ disabled, radius: brushRadius, stroke, inputDelta }: SmudgeStep) => {
    impulse.value.set(0, 0);
    if (disabled || brushRadius <= 0 || !stroke || inputDelta <= 0) return 0;
    const dx = (stroke.to[0] - stroke.from[0]) * aspect.value;
    const dy = stroke.from[1] - stroke.to[1];
    const travel = Math.hypot(dx, dy);

    if (travel === 0) return 0;
    const speed = Math.min(travel / inputDelta, SPEED_CAP);
    const push = speed * inputDelta * SWIPE_GAIN * Math.max(0, Math.min(1, stroke.presence));

    impulse.value.set((dx / travel) * push, (dy / travel) * push);
    strokeFrom.value.set(stroke.from[0], 1 - stroke.from[1]);
    strokeTo.value.set(stroke.to[0], 1 - stroke.to[1]);

    return push;
  };

  const canSkipDraw = (push: number, step: SmudgeStep) =>
    !needsClear && push === 0 && (bound === 0 || (!step.disabled && step.decay <= 0));

  const updateRecovery = (step: SmudgeStep, push: number) => {
    const keep = recoveryRetention(step.decay, step.delta);

    bound = Math.min(1, (needsClear ? 0 : bound * keep) + push);
    const clear = step.disabled || (step.decay > 0 && push === 0 && bound <= SETTLE_THRESHOLD);

    retention.value = needsClear || clear ? 0 : keep;
    if (clear) {
      impulse.value.set(0, 0);
      bound = 0;
    }
  };

  return {
    step(step) {
      if (!hasTargets()) return;
      const push = updateImpulse(step);

      if (canSkipDraw(push, step)) return;
      updateRecovery(step, push);
      const source = read.texture;

      if (!source) return;
      radius.value = step.radius;
      previous.value = source;
      write.render();
      [read, write] = [write, read];
      needsClear = false;
    },
    get texture() {
      return hasTargets() ? read.texture : null;
    },
    get atRest() {
      return !hasTargets() || bound === 0;
    },
    resize(nextWidth, nextHeight) {
      if (nextWidth <= 0 || nextHeight <= 0) return;
      const nextSize = size(nextWidth, nextHeight);

      read.resize(nextSize.width, nextSize.height);
      write.resize(nextSize.width, nextSize.height);
      aspect.value = nextWidth / nextHeight;
      bound = 0;
      needsClear = true;
    },
    dispose() {
      read.dispose();
      write.dispose();
      placeholder.dispose();
    },
  };
}
