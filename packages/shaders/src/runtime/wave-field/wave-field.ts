import {
  clamp,
  dot,
  float,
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
import {
  ClampToEdgeWrapping,
  HalfFloatType,
  LinearFilter,
  NodeMaterial,
  QuadMesh,
  RenderTarget,
  RGBAFormat,
  type Texture,
  Vector2,
  type WebGPURenderer,
} from 'three/webgpu';

import { getReducedMotionTimeScale } from '../reduced-motion/reduced-motion.js';
import { canRenderTo, isDeviceLost } from '../renderer-capabilities/renderer-capabilities.js';

export interface WaveFieldStroke {
  from: readonly [number, number];
  to: readonly [number, number];
  presence: number;
}

export interface WaveFieldTuning {
  strokeRadius: number;
  heightDamping: number;
  velocityDamping: number;
}

export interface WaveField {
  step: (delta: number, stroke?: WaveFieldStroke) => void;
  tune: (next: Partial<WaveFieldTuning>) => void;
  readonly texture: Texture | null;
  readonly atRest: boolean;
  resize: (width: number, height: number) => void;
  onResize: (listener: () => void) => () => void;
  onInert: (listener: () => void) => () => void;
  dispose: () => void;
}

const FIELD_SCALE = 0.25;

const MAX_FIELD_EDGE = 512;

function fieldSize(width: number, height: number): { width: number; height: number } {
  const longEdge = Math.max(width, height);
  const scale = Math.min(FIELD_SCALE, MAX_FIELD_EDGE / longEdge);

  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

const SUBSTEP_SECONDS = 1 / 120;

const MAX_SUBSTEPS_PER_FRAME = 4;

const VELOCITY_DAMPING = 0.999;

const HEIGHT_DAMPING = 0.985;

export function dampingForLifetime(seconds: number): number {
  return Math.exp(-SUBSTEP_SECONDS / Math.max(seconds, SUBSTEP_SECONDS));
}

const SETTLE_AMPLITUDE = 1 / 256;

export function slowestModeDamping(
  longEdge: number,
  heightDamping = HEIGHT_DAMPING,
  velocityDamping = VELOCITY_DAMPING,
): number {
  if (longEdge <= 1) return heightDamping;

  const laplacian = -4 * Math.sin(Math.PI / (2 * longEdge)) ** 2;
  const velocityFromHeight = velocityDamping * WAVE_STIFFNESS * laplacian;
  const heightFromHeight = heightDamping * (1 + velocityFromHeight);
  const trace = heightFromHeight + velocityDamping;
  const determinant = heightDamping * velocityDamping;
  const discriminant = trace ** 2 - 4 * determinant;

  if (discriminant <= 0) return Math.sqrt(determinant);

  const root = Math.sqrt(discriminant);
  const first = (trace + root) / 2;
  const second = (trace - root) / 2;

  return Math.max(heightDamping, Math.abs(first), Math.abs(second));
}

export function strokeStrength(
  from: readonly [number, number],
  to: readonly [number, number],
  delta: number,
  presence: number,
  aspect: number,
): number {
  if (delta <= 0 || presence <= 0) return 0;
  const horizontal = (to[0] - from[0]) * aspect;
  const vertical = to[1] - from[1];
  const speed = Math.hypot(horizontal, vertical) / delta;

  return speed * presence;
}

const INJECTION_PER_CANVAS_HEIGHT = 1.2;

const STROKE_RADIUS = 0.03;

export function strokePushForFrame(
  strength: number,
  delta: number,
  presence = 1,
  strokeRadius = STROKE_RADIUS,
): number {
  if (strength <= 0 || delta <= 0 || presence <= 0) return 0;

  const effectiveTravel = Math.min(strength * delta, strokeRadius * presence);

  return effectiveTravel * INJECTION_PER_CANVAS_HEIGHT;
}

const WAVE_STIFFNESS = 0.4;

function createTarget(width: number, height: number): RenderTarget {
  return new RenderTarget(width, height, {
    type: HalfFloatType,
    format: RGBAFormat,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    wrapS: ClampToEdgeWrapping,
    wrapT: ClampToEdgeWrapping,
    depthBuffer: false,
    stencilBuffer: false,
    generateMipmaps: false,
  });
}

interface FieldUniforms {
  previous: ReturnType<typeof texture>;
  texelWidth: ReturnType<typeof uniform<number>>;
  texelHeight: ReturnType<typeof uniform<number>>;
  aspect: ReturnType<typeof uniform<number>>;
  strokeFrom: ReturnType<typeof uniform<Vector2>>;
  strokeTo: ReturnType<typeof uniform<Vector2>>;
  strokePush: ReturnType<typeof uniform<number>>;
  heightDamping: ReturnType<typeof uniform<number>>;
  velocityDamping: ReturnType<typeof uniform<number>>;
  strokeRadius: ReturnType<typeof uniform<number>>;
}

function buildStepNode({
  previous,
  texelWidth,
  texelHeight,
  heightDamping,
  velocityDamping,
}: FieldUniforms) {
  const here = uv();

  const state = previous.uv(here);
  const height = state.r;
  const velocity = state.g;

  const left = previous.uv(here.sub(vec2(texelWidth, 0))).r;
  const right = previous.uv(here.add(vec2(texelWidth, 0))).r;
  const below = previous.uv(here.sub(vec2(0, texelHeight))).r;
  const above = previous.uv(here.add(vec2(0, texelHeight))).r;
  const laplacian = left.add(right).add(below).add(above).sub(height.mul(4));

  const nextVelocity = velocity.add(laplacian.mul(WAVE_STIFFNESS)).mul(velocityDamping);
  const nextHeight = height.add(nextVelocity).mul(heightDamping);

  return vec4(nextHeight, nextVelocity, float(0), float(1));
}

function buildStampNode({
  previous,
  aspect,
  strokeFrom,
  strokeTo,
  strokePush,
  strokeRadius,
}: FieldUniforms) {
  const here = uv();
  const state = previous.uv(here);

  const stretch = vec2(aspect, 1);
  const point = stretch.mul(here);
  const start = stretch.mul(strokeFrom);
  const end = stretch.mul(strokeTo);

  const segment = end.sub(start);
  const toPoint = point.sub(start);
  const along = clamp(dot(toPoint, segment).div(max(dot(segment, segment), 1e-6)), 0, 1);
  const closest = start.add(segment.mul(along));
  const distance = length(point.sub(closest));

  const brush = oneMinus(smoothstep(0, strokeRadius, distance));

  return vec4(state.r.sub(brush.mul(strokePush)), state.g, float(0), float(1));
}

const inertField: WaveField = {
  step: () => undefined,
  texture: null,
  atRest: true,
  tune: () => undefined,
  resize: () => undefined,
  onResize: () => () => undefined,
  onInert: () => () => undefined,
  dispose: () => undefined,
};

export function createWaveField(
  renderer: WebGPURenderer,
  width: number,
  height: number,
): WaveField {
  if (!canRenderTo(renderer, HalfFloatType, LinearFilter) || isDeviceLost(renderer)) {
    return inertField;
  }

  const size = fieldSize(width, height);
  let fieldLongEdge = Math.max(size.width, size.height);
  let settleDamping = slowestModeDamping(fieldLongEdge);
  let read: RenderTarget | null = createTarget(size.width, size.height);
  let write: RenderTarget | null = createTarget(size.width, size.height);

  const uniforms: FieldUniforms = {
    previous: texture(read.texture),
    texelWidth: uniform(1 / size.width),
    texelHeight: uniform(1 / size.height),
    aspect: uniform(size.width / size.height),
    strokeFrom: uniform(new Vector2()),
    strokeTo: uniform(new Vector2()),
    strokePush: uniform(0),
    heightDamping: uniform(HEIGHT_DAMPING),
    velocityDamping: uniform(VELOCITY_DAMPING),
    strokeRadius: uniform(STROKE_RADIUS),
  };

  const currentSettleDamping = () =>
    slowestModeDamping(fieldLongEdge, uniforms.heightDamping.value, uniforms.velocityDamping.value);

  const stepMaterial = new NodeMaterial();

  stepMaterial.name = 'WaveField step';
  stepMaterial.fragmentNode = buildStepNode(uniforms);

  const stampMaterial = new NodeMaterial();

  stampMaterial.name = 'WaveField stamp';
  stampMaterial.fragmentNode = buildStampNode(uniforms);

  const clearMaterial = new NodeMaterial();

  clearMaterial.name = 'WaveField clear';
  clearMaterial.fragmentNode = vec4(0);

  const quad = new QuadMesh(stepMaterial);

  let carry = 0;
  let settleActivity = 0;
  const resizeListeners = new Set<() => void>();
  const inertListeners = new Set<() => void>();

  const dropField = () => {
    read?.dispose();
    write?.dispose();
    read = null;
    write = null;
    settleActivity = 0;
    carry = 0;
  };

  const becomeInert = () => {
    if (read === null) return;
    dropField();
    for (const listener of inertListeners) listener();
  };

  const alive = () => {
    if (read !== null && isDeviceLost(renderer)) becomeInert();

    return read !== null && write !== null;
  };

  const drawPass = (material: NodeMaterial) => {
    if (!read || !write) return;
    uniforms.previous.value = read.texture;
    quad.material = material;
    renderer.setRenderTarget(write);
    quad.render(renderer);
    [read, write] = [write, read];
  };

  const runPasses = (stamp: boolean, substeps: number, flatten = false) => {
    const previousTarget = renderer.getRenderTarget();

    try {
      if (stamp) drawPass(stampMaterial);
      for (let index = 0; index < substeps; index += 1) {
        drawPass(stepMaterial);
        settleActivity *= settleDamping;
      }
      if (flatten || (!stamp && settleActivity <= SETTLE_AMPLITUDE)) {
        drawPass(clearMaterial);
        drawPass(clearMaterial);
        settleActivity = 0;
        carry = 0;
      }
    } catch {
      becomeInert();
    } finally {
      renderer.setRenderTarget(previousTarget);
    }
  };

  return {
    step(delta, stroke) {
      if (!alive()) return;
      const timeScale = getReducedMotionTimeScale().value;

      if (timeScale <= 0) {
        if (settleActivity > 0) runPasses(false, 0, true);

        return;
      }

      const scaledDelta = delta * timeScale;

      if (scaledDelta <= 0) return;

      const strength = stroke
        ? strokeStrength(stroke.from, stroke.to, delta, stroke.presence, uniforms.aspect.value)
        : 0;
      const stamp = strength > 0 && stroke !== undefined;

      if (stamp) {
        uniforms.strokeFrom.value.set(stroke.from[0], 1 - stroke.from[1]);
        uniforms.strokeTo.value.set(stroke.to[0], 1 - stroke.to[1]);
        const push = strokePushForFrame(
          strength,
          delta,
          stroke.presence,
          uniforms.strokeRadius.value,
        );

        uniforms.strokePush.value = push;
        settleActivity += push;
      }
      if (!stamp && settleActivity === 0) {
        carry = 0;

        return;
      }

      carry = Math.min(carry + scaledDelta, MAX_SUBSTEPS_PER_FRAME * SUBSTEP_SECONDS);
      const substeps = Math.floor(carry / SUBSTEP_SECONDS);

      carry -= substeps * SUBSTEP_SECONDS;

      if (stamp || substeps > 0 || settleActivity <= SETTLE_AMPLITUDE) {
        runPasses(stamp, substeps);
      }
    },

    tune({ strokeRadius, heightDamping, velocityDamping }) {
      if (strokeRadius !== undefined) uniforms.strokeRadius.value = strokeRadius;
      if (heightDamping !== undefined) uniforms.heightDamping.value = heightDamping;
      if (velocityDamping !== undefined) uniforms.velocityDamping.value = velocityDamping;
      settleDamping = currentSettleDamping();
    },

    get texture() {
      alive();

      return read?.texture ?? null;
    },

    get atRest() {
      return settleActivity === 0;
    },

    resize(nextWidth, nextHeight) {
      if (!alive()) return;
      const next = fieldSize(nextWidth, nextHeight);

      dropField();
      read = createTarget(next.width, next.height);
      write = createTarget(next.width, next.height);
      uniforms.texelWidth.value = 1 / next.width;
      uniforms.texelHeight.value = 1 / next.height;
      uniforms.aspect.value = next.width / next.height;
      fieldLongEdge = Math.max(next.width, next.height);
      settleDamping = currentSettleDamping();
      for (const listener of resizeListeners) listener();
    },

    onResize(listener) {
      resizeListeners.add(listener);

      return () => resizeListeners.delete(listener);
    },

    onInert(listener) {
      inertListeners.add(listener);

      return () => inertListeners.delete(listener);
    },

    dispose() {
      dropField();
      resizeListeners.clear();
      inertListeners.clear();
      stepMaterial.dispose();
      stampMaterial.dispose();
      clearMaterial.dispose();
    },
  };
}
