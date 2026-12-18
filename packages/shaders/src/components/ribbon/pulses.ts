import {
  abs,
  clamp,
  div,
  dot,
  float,
  Fn,
  fract,
  If,
  int,
  length,
  Loop,
  max,
  min,
  mix,
  type ShaderNodeObject,
  smoothstep,
  step,
  uniform,
  uniformArray,
  vec2,
} from 'three/tsl';
import { type Node, Vector4 } from 'three/webgpu';

import { travelingPulse, type TSLNode } from '../../engine.js';

type TSLValue = ShaderNodeObject<Node>;
interface LoopVars {
  slot: TSLValue;
}

export const PULSE_SLOT_COUNT = 32;

export const HOVER_PULSE = 0;
export const PRESS_PULSE = 1;
type PulseKind = typeof PRESS_PULSE | typeof HOVER_PULSE;

const PRESS_SLOWEST = 0.68;
const PRESS_FASTEST = 1.62;
const PRESS_TAIL = 0.105;

const PULSE_SPEED = 0.5;

const PULSE_TAIL = 1.5;

export const PULSE_LIFE = 2.5;

const EXIT_SHARE = 0.8;
const EXIT_TRAVEL = PULSE_LIFE * EXIT_SHARE * (1 - EXIT_SHARE / 2);

export const PULSE_STAGGER = 0.15;

export const PULSE_REACH = 24;

const PULSE_SCATTER = 0.08;

const PULSE_UNEVENNESS = 0.7;

const NEVER = -10000;

const MIN_PATH_LENGTH_SQUARED = 1e-8;

const MIN_STRETCH = 1e-4;
const MIN_GAP_CHANGE = 1e-6;

const SLIDE_SCRAMBLE = 61.73;
const PICK_SCRAMBLE = 127.31;

const REACH_CORE = 0.5;

export interface PulseEnd {
  x: number;
  y: number;
  driftPhase: number;
  twistPhase: number;
}

export interface PulseLaunch extends PulseEnd {
  fromX: number;
  fromY: number;
  kind: PulseKind;
  strength?: number;
}

export interface PulseSlots {
  points: ReturnType<typeof uniformArray>;
  starts: ReturnType<typeof uniformArray>;
  phases: ReturnType<typeof uniformArray>;
  clock: ReturnType<typeof uniform<number>>;
  charge: ReturnType<typeof uniform<Vector4>>;
  launch: (pulse: PulseLaunch) => number;
  nextSlotAge: () => number;
  extend: (slot: number, end: PulseEnd) => void;
  pressEnabled: boolean;
  hasLivePress: () => boolean;
  hasLivePulse: () => boolean;
  clear: (kind?: PulseKind) => void;
}

export function createPulseSlots(): PulseSlots {
  const pointVectors = Array.from(
    { length: PULSE_SLOT_COUNT },
    () => new Vector4(0, 0, NEVER, HOVER_PULSE),
  );
  const startVectors = Array.from({ length: PULSE_SLOT_COUNT }, () => new Vector4(0, 0, NEVER, 0));
  const phaseVectors = Array.from({ length: PULSE_SLOT_COUNT }, () => new Vector4());

  const clock = uniform(0);
  const charge = uniform(new Vector4(0, 0, 0, 0));
  const order = pointVectors.map((_, slot) => slot);
  const endAt = (slot: number | undefined) => pointVectors[slot ?? 0]?.z ?? NEVER;
  const nextSlotAge = () => clock.value - endAt(order[0]);
  const isLive = (point: Vector4 | undefined) => {
    if (!point) return false;
    const lifetime = point.w === PRESS_PULSE ? PULSE_LIFE : PULSE_LIFE + PULSE_STAGGER;

    return clock.value - point.z < lifetime;
  };
  const slotForPress = () =>
    order.find((slot) => !isLive(pointVectors[slot])) ??
    order.find((slot) => pointVectors[slot]?.w === HOVER_PULSE) ??
    order[0] ??
    0;
  const markNewest = (slot: number) => {
    if (order.at(-1) === slot) return;
    const index = order.indexOf(slot);

    order.copyWithin(index, index + 1);
    order[order.length - 1] = slot;
  };

  return {
    points: uniformArray(pointVectors, 'vec4'),
    starts: uniformArray(startVectors, 'vec4'),
    phases: uniformArray(phaseVectors, 'vec4'),
    clock,
    charge,
    launch({ x, y, fromX, fromY, kind, strength = 0, driftPhase, twistPhase }) {
      const slot = kind === PRESS_PULSE ? slotForPress() : (order[0] ?? 0);

      pointVectors[slot]?.set(x, y, clock.value, kind);
      startVectors[slot]?.set(fromX, fromY, clock.value, strength);
      phaseVectors[slot]?.set(driftPhase, twistPhase, 0, 0);
      markNewest(slot);

      return slot;
    },
    nextSlotAge,
    pressEnabled: false,
    hasLivePress: () =>
      charge.value.w > 0 || pointVectors.some((point) => point.w === PRESS_PULSE && isLive(point)),
    hasLivePulse: () => pointVectors.some(isLive),
    clear(kind) {
      if (kind !== HOVER_PULSE) charge.value.set(0, 0, 0, 0);
      for (const [slot, point] of pointVectors.entries()) {
        if (kind !== undefined && point.w !== kind) continue;
        point.z = NEVER;
        const start = startVectors[slot];

        if (start) start.z = NEVER;
      }
      if (kind !== undefined) order.sort((a, b) => endAt(a) - endAt(b));
    },
    extend(slot, { x, y, driftPhase, twistPhase }) {
      const point = pointVectors[slot];
      const phase = phaseVectors[slot];

      if (!point || !phase) return;

      point.set(x, y, clock.value, point.w);
      phase.set(driftPhase, twistPhase, 0, 0);
      markNewest(slot);
    },
  };
}

export function toRibbonSpace(x: number, y: number, angleDegrees: number): [number, number] {
  const angle = (angleDegrees * Math.PI) / 180;
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);

  return [x * cosine + y * sine, y * cosine - x * sine];
}

const LAUNCH_SECONDS = 0.25;
const LAUNCH_NEAR = 0.065;
const LAUNCH_FAR = 0.19;

export function strandSlide(seed: TSLValue) {
  return fract(seed.mul(SLIDE_SCRAMBLE)).toVar();
}

export function pressMotion(
  elapsed: TSLValue,
  pick: TSLValue,
  start: TSLValue,
  exit: TSLNode,
  strength: TSLValue,
) {
  const age = clamp(elapsed, 0, PULSE_LIFE).toVar();
  const remaining = clamp(age.div(LAUNCH_SECONDS), 0, 1).oneMinus().toVar();
  const launch = remaining.mul(remaining).mul(remaining).oneMinus().toVar();

  const minimum = abs(start).add(exit).div(EXIT_TRAVEL).toVar();
  const speed = max(mix(PRESS_SLOWEST, PRESS_FASTEST, pick), minimum.mul(mix(1, 1.5, pick)));
  const run = age
    .mul(speed)
    .mul(age.div(2 * PULSE_LIFE).oneMinus())
    .add(launch.mul(strength).mul(mix(LAUNCH_NEAR, LAUNCH_FAR, pick)))
    .toVar();

  return { age, run, launch };
}

export interface PulseLightInputs {
  slots: PulseSlots;
  along: TSLValue;
  across: TSLValue;
  seed: TSLValue;
  ribbonLength: TSLNode;
  pressExit: TSLNode;
  canvasHeight: TSLNode;
  pathAt: (
    along: TSLValue,
    across: TSLValue,
    seed: TSLValue,
    driftPhase: TSLValue,
    twistPhase: TSLValue,
  ) => TSLValue;
}

export function pulseLight({
  slots,
  along,
  across,
  seed,
  ribbonLength,
  pressExit,
  canvasHeight,
  pathAt,
}: PulseLightInputs): TSLValue {
  return Fn(() => {
    const brightest = float(0).toVar();

    const slide = strandSlide(seed);
    const pick = fract(seed.mul(PICK_SCRAMBLE));

    const strandX = along.sub(0.5).mul(ribbonLength).toVar();
    const alongRibbon = strandX.add(slide.sub(0.5).mul(PULSE_SCATTER)).toVar();

    const strandShare = mix(1 - PULSE_UNEVENNESS, 1, pick).toVar();

    const longestLife = PULSE_LIFE + PULSE_STAGGER;

    const reach = float(PULSE_REACH).div(canvasHeight).toVar();

    Loop(
      { start: int(0), end: int(PULSE_SLOT_COUNT), name: 'slot', condition: '<' },
      ({ slot }: LoopVars) => {
        const point = slots.points.element(slot);
        const phase = slots.phases.element(slot);
        const origin = slots.starts.element(slot);
        const end = vec2(float(point.x), float(point.y));
        const start = vec2(float(origin.x), float(origin.y));

        const sinceEnd = slots.clock.sub(point.z);

        const kind = float(point.w);

        If(sinceEnd.lessThan(PULSE_LIFE).and(kind.equal(PRESS_PULSE)), () => {
          const { age, run, launch } = pressMotion(
            sinceEnd,
            slide,
            float(point.x),
            pressExit,
            float(origin.w),
          );
          const behind = run.sub(abs(strandX.sub(float(point.x)))).toVar();
          const arrived = smoothstep(-0.018, 0, behind);
          const tail = mix(PRESS_TAIL, PRESS_TAIL * 1.65, float(origin.w));
          const trail = travelingPulse(max(behind, 0), age, { tail, life: PULSE_LIFE });

          brightest.assign(max(brightest, trail.mul(arrived).mul(strandShare).mul(launch)));
        });

        If(sinceEnd.lessThan(longestLife).and(kind.equal(HOVER_PULSE)), () => {
          const strandAtStart = pathAt(
            div(start.x, ribbonLength).add(0.5),
            across,
            seed,
            float(phase.x),
            float(phase.y),
          );
          const strandAtEnd = pathAt(
            div(end.x, ribbonLength).add(0.5),
            across,
            seed,
            float(phase.x),
            float(phase.y),
          );
          const gapStart = start.y.sub(strandAtStart.y).toVar();
          const gapEnd = end.y.sub(strandAtEnd.y).toVar();

          const pathArrow = end.sub(start).toVar();
          const reachAcross = reach
            .mul(length(pathArrow).div(max(abs(pathArrow.x), MIN_STRETCH)))
            .toVar();

          const gapChange = gapEnd.sub(gapStart);
          const gapSign = step(0, gapChange).mul(2).sub(1);
          const safeGapChange = max(abs(gapChange), MIN_GAP_CHANGE).mul(gapSign).toVar();

          const sharesWithin = (limit: TSLValue): [TSLValue, TSLValue] => {
            const shareBelow = limit.negate().sub(gapStart).div(safeGapChange);
            const shareAbove = limit.sub(gapStart).div(safeGapChange);

            return [
              clamp(min(shareBelow, shareAbove), 0, 1).toVar(),
              clamp(max(shareBelow, shareAbove), 0, 1).toVar(),
            ];
          };

          const [firstShare, lastShare] = sharesWithin(reachAcross);
          const firstX = mix(start.x, end.x, firstShare).toVar();
          const lastX = mix(start.x, end.x, lastShare).toVar();
          const firstAt = mix(float(origin.z), float(point.z), firstShare);
          const lastAt = mix(float(origin.z), float(point.z), lastShare);

          const [coreFirstShare, coreLastShare] = sharesWithin(reachAcross.mul(REACH_CORE));
          const coreFirstX = mix(start.x, end.x, coreFirstShare);
          const coreLastX = mix(start.x, end.x, coreLastShare);

          const nearest = clamp(alongRibbon, min(firstX, lastX), max(firstX, lastX)).toVar();

          const hitX = clamp(
            nearest,
            min(coreFirstX, coreLastX),
            max(coreFirstX, coreLastX),
          ).toVar();

          const then = pathAt(
            div(hitX, ribbonLength).add(0.5),
            across,
            seed,
            float(phase.x),
            float(phase.y),
          );
          const strandThen = vec2(hitX, then.y);

          const fromStart = strandThen.sub(start).toVar();
          const share = clamp(
            dot(fromStart, pathArrow).div(max(dot(pathArrow, pathArrow), MIN_PATH_LENGTH_SQUARED)),
            0,
            1,
          ).toVar();
          const miss = length(fromStart.sub(pathArrow.mul(share)));

          const hit = smoothstep(reach.mul(REACH_CORE), reach, miss).oneMinus();

          const launchedAt = mix(float(origin.z), float(point.z), share);

          const wait = seed.mul(PULSE_STAGGER).toVar();
          const strandAge = max(slots.clock.sub(launchedAt).sub(wait), 0).toVar();

          const run = strandAge.mul(PULSE_SPEED);

          const toNearest = abs(alongRibbon.sub(nearest));
          const arrived = smoothstep(run, run.add(reach), toNearest).oneMinus();

          const pastFirst = max(slots.clock.sub(firstAt).sub(wait), 0)
            .mul(PULSE_SPEED)
            .sub(abs(alongRibbon.sub(firstX)));
          const pastLast = max(slots.clock.sub(lastAt).sub(wait), 0)
            .mul(PULSE_SPEED)
            .sub(abs(alongRibbon.sub(lastX)));
          const light = travelingPulse(max(min(pastFirst, pastLast), 0), strandAge, {
            tail: PULSE_TAIL,
            life: PULSE_LIFE,
          });

          brightest.assign(max(brightest, light.mul(arrived).mul(hit).mul(strandShare)));
        });
      },
    );

    return brightest;
  })();
}
