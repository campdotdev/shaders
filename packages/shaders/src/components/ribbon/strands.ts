import {
  clamp,
  max,
  mix,
  type ShaderNodeObject,
  smoothstep,
  step,
  uniform,
  varying,
  vec4,
} from 'three/tsl';
import {
  AdditiveBlending,
  HalfFloatType,
  Mesh,
  type Node,
  NodeMaterial,
  OrthographicCamera,
  type Texture,
} from 'three/webgpu';

import {
  createStrandGeometry,
  extrudeStrand,
  getReducedMotionTimeScale,
  ribbonPath,
  strandAttributes,
  strandProfile,
  type TSLNode,
} from '../../engine.js';
import type { ShaderContextValue } from '../../react/context/shader-context.js';
import { FULL_MOTION } from '../../react/hooks/use-intro-clock/use-intro-clock.js';
import type { ResizeSignal, ResizeValue } from '../../react/hooks/use-resize/use-resize.js';
import { createMeshPass } from '../../runtime/mesh-pass/mesh-pass.js';
import { INTRO_SECONDS, INTRO_STAGGER, onCanvasHalfStretch } from './intro.js';
import { createPressOrbs, MAX_ORB_RADIUS } from './press-orbs.js';
import { pulseLight, type PulseSlots } from './pulses.js';
import { stripeColor, type StripeInputs } from './stripes.js';

type TSLValue = ShaderNodeObject<Node>;

const FAR_THIN = 0.5;

const NEAR_WIDEN = 0.6;
const NEAR_BRIGHTEN = 0.6;

const BRIGHTNESS_SPREAD = 0.4;

const STRAND_ENERGY = 0.3;

const PULSE_GAIN = 4;

const INTRO_SOFTNESS = 0.4;

const INTRO_HEAD_GAIN = 4;

const INTRO_HEAD_LENGTH = 0.15;

const OVERHANG = 0.2;

const INTRO_REACH_SPARE = 0.05;

const CAMERA_DISTANCE = 500;
const CAMERA_REACH = 1000;

type LiveUniform = TSLNode & { value: number };

export interface RibbonShape {
  strandWidth: TSLNode;
  width: LiveUniform;
  swing: LiveUniform;
  wavelength: TSLNode;
  angle: { value: number };
  twist: TSLNode;
  curl: TSLNode;
  depthContrast: TSLNode;
}

export interface StrandPassInputs {
  shaderContext: ShaderContextValue;
  resize: ResizeSignal;
  strandCount: number;
  sampleCount: number;
  shape: RibbonShape;
  stripes: StripeInputs;
  driftPhase: TSLNode;
  twistPhase: TSLNode;
  pulses: PulseSlots;
  introProgress: TSLNode;
}

export interface StrandPass {
  texture: Texture;
  dispose: () => void;
}

export function createStrandPass({
  shaderContext,
  resize,
  strandCount,
  sampleCount,
  shape,
  stripes,
  driftPhase,
  twistPhase,
  pulses,
  introProgress,
}: StrandPassInputs): StrandPass | null {
  const renderer = shaderContext.renderer.three;

  const geometry = createStrandGeometry({ strands: strandCount, samples: sampleCount });

  const ribbonLength = uniform(1);

  const canvasHeight = uniform(1);

  const onCanvasStretch = uniform(1);
  const pressExit = uniform(1);

  const ribbonAt = (
    along: TSLValue,
    across: TSLValue,
    seed: TSLValue,
    drift: TSLNode = driftPhase,
    twistRolled: TSLNode = twistPhase,
  ) =>
    ribbonPath(along, across, seed, drift, {
      length: ribbonLength,
      width: shape.width,
      swing: shape.swing,
      wavelength: shape.wavelength,
      twist: shape.twist,
      twistPhase: twistRolled,
      curl: shape.curl,
    });

  const { across, seed, along } = strandAttributes();
  const { nearSide } = ribbonAt(along, across, seed);
  const near = max(nearSide, 0);
  const far = max(nearSide.negate(), 0);

  const widthScale = near.mul(NEAR_WIDEN).sub(far.mul(FAR_THIN)).mul(shape.depthContrast).add(1);
  const widthHere = widthScale.mul(shape.strandWidth);

  const depthCue = near
    .mul(NEAR_BRIGHTEN)
    .mul(shape.depthContrast)
    .add(1)
    .mul(far.mul(shape.depthContrast).oneMinus());

  const ownBrightness = depthCue.mul(mix(1 - BRIGHTNESS_SPREAD, 1, seed));

  const pulse = pulseLight({
    slots: pulses,
    along,
    across,
    seed,
    ribbonLength,
    pressExit,
    canvasHeight,
    pathAt: (pathAlong, pathAcross, pathSeed, drift, twistRolled) =>
      ribbonAt(pathAlong, pathAcross, pathSeed, drift, twistRolled).position,
  });

  const pulseLift = mix(1, PULSE_GAIN, pulse);

  const fullMotion = step(FULL_MOTION, getReducedMotionTimeScale());
  const progress = max(introProgress, fullMotion.oneMinus());

  const elapsed = progress.mul(INTRO_SECONDS + INTRO_STAGGER);
  const strandProgress = clamp(elapsed.sub(seed.mul(INTRO_STAGGER)).div(INTRO_SECONDS), 0, 1);

  const distance = along.sub(0.5).mul(ribbonLength);

  const front = mix(
    onCanvasStretch.negate(),
    onCanvasStretch.add(INTRO_SOFTNESS + INTRO_HEAD_LENGTH),
    strandProgress,
  );

  const tip = front.sub(INTRO_SOFTNESS);

  const drawnAt = (at: TSLValue) => max(smoothstep(tip, front, at).oneMinus(), step(1, progress));
  const drawn = drawnAt(distance);

  const finished = max(step(1, strandProgress), step(1, progress));
  const head = smoothstep(tip.sub(INTRO_HEAD_LENGTH), tip, distance).mul(finished.oneMinus());

  const headLift = mix(1, INTRO_HEAD_GAIN, head);

  const brightness = ownBrightness.mul(max(pulseLift, headLift)).mul(drawn);

  const color = max(stripeColor(across, stripes), 0);

  const strand = extrudeStrand(
    (pathAlong: TSLValue, pathAcross: TSLValue, pathSeed: TSLValue) =>
      ribbonAt(pathAlong, pathAcross, pathSeed).position,
    { strandWidth: widthHere },
  );

  const energy = strandProfile(strand.distance, varying(widthHere))
    .mul(varying(brightness))
    .mul(STRAND_ENERGY);

  const material = new NodeMaterial();

  material.name = 'RibbonStrands';
  material.vertexNode = strand.position;
  material.fragmentNode = vec4(varying(color).mul(energy), energy);
  material.blending = AdditiveBlending;
  material.premultipliedAlpha = true;
  material.transparent = true;
  material.depthTest = false;
  material.depthWrite = false;

  const mesh = new Mesh(geometry, material);

  let canvasAspect = 1;

  let orbs: ReturnType<typeof createPressOrbs> | undefined;
  const updateOrbs = () => {
    if (!pulses.pressEnabled || (orbs && !pulses.hasLivePress())) {
      if (orbs) orbs.visible = false;

      return;
    }

    const angle = mesh.rotation.z;
    const corner = (canvasAspect * Math.abs(Math.cos(angle)) + Math.abs(Math.sin(angle))) / 2;

    pressExit.value = corner + MAX_ORB_RADIUS / canvasHeight.value;

    if (!orbs) {
      orbs = createPressOrbs({
        strands: geometry,
        strandCount,
        sampleCount,
        pulses,
        ribbonLength,
        pressExit,
        canvasHeight,
        seed,
        color,
        positionAt: (at) => ribbonAt(at, across, seed).position,
        drawnAt,
      });
      mesh.add(orbs);
    }
    orbs.visible = true;
  };

  const turnMesh = () => {
    mesh.rotation.z = (shape.angle.value * Math.PI) / 180;
  };

  const measureStretch = () => {
    onCanvasStretch.value = Math.min(
      onCanvasHalfStretch({
        aspect: canvasAspect,
        angle: shape.angle.value,
        reach: shape.swing.value + shape.width.value / 2 + INTRO_REACH_SPARE,
      }),
      ribbonLength.value / 2,
    );
  };

  const camera = new OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0, CAMERA_REACH);

  camera.position.z = CAMERA_DISTANCE;

  const pass = createMeshPass(renderer, { mesh, camera, type: HalfFloatType });
  const strandTexture = pass.texture;

  const release = () => {
    pass.dispose();
    geometry.dispose();
    orbs?.geometry.dispose();
    try {
      orbs?.material.dispose();
      material.dispose();
    } catch {}
  };

  if (strandTexture === null) {
    release();

    return null;
  }

  const fit = ([width, height]: ResizeValue) => {
    if (width <= 0 || height <= 0) return;
    const aspect = width / height;
    const pixelRatio = renderer.getPixelRatio();

    canvasAspect = aspect;
    camera.left = -aspect / 2;
    camera.right = aspect / 2;
    camera.updateProjectionMatrix();
    ribbonLength.value = Math.hypot(aspect, 1) + OVERHANG * 2;
    canvasHeight.value = height;
    pass.resize(Math.round(width * pixelRatio), Math.round(height * pixelRatio));
    shaderContext.scheduler.requestRender();
  };

  fit(resize.get());
  const stopFitting = resize.on('change', fit);

  const removePrePass = shaderContext.registerPrePass(() => {
    turnMesh();
    measureStretch();
    updateOrbs();
    pass.render();
  });

  return {
    texture: strandTexture,
    dispose() {
      removePrePass();
      stopFitting();
      release();
    },
  };
}
