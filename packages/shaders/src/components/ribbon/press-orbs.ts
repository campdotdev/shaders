// A handful of press trails have round heads. Each head gets a small
// square in the strand pass so its glow can reach beyond the strand.
// The square follows the same path, clock and color as its strand.
import {
  attribute,
  cameraProjectionMatrix,
  dot,
  exp,
  float,
  int,
  max,
  min,
  mix,
  modelViewMatrix,
  normalize,
  type ShaderNodeObject,
  smoothstep,
  step,
  varying,
  vec3,
  vec4,
} from 'three/tsl';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Mesh,
  type Node,
  NodeMaterial,
} from 'three/webgpu';

import type { TSLNode } from '../../engine.js';
import { STRAND_ACROSS, STRAND_SEED } from '../../primitives/strand/create-strand-geometry.js';
import {
  pressMotion,
  PULSE_LIFE,
  PULSE_SLOT_COUNT,
  type PulseSlots,
  strandSlide,
} from './pulses.js';

type TSLValue = ShaderNodeObject<Node>;

// More heads fill in the gaps between the trails. Keep the two sides on
// different strands so they travel at different speeds.
const HEADS_PER_SIDE = 4;

// Start dimming each orb 55% of the way from release to the canvas edge.
const ORB_FADE_START = 0.55;

// Largest halo radius in CSS pixels. Allow this much space past the
// edge so even the widest glow can travel completely out of view.
const BASE_RADIUS = 26;
const CHARGE_GROWTH = 1.25;

export const MAX_ORB_RADIUS = BASE_RADIUS * CHARGE_GROWTH;

// ---- One square per head

function orbGeometry(strands: BufferGeometry, strandCount: number, sampleCount: number) {
  const geometry = new BufferGeometry();
  const corners: number[] = [];
  const slots: number[] = [];
  const directions: number[] = [];
  const seeds: number[] = [];
  const places: number[] = [];
  const indices: number[] = [];
  const heads = Math.min(HEADS_PER_SIDE, strandCount);

  const addSquare = (slot: number, direction: number, seed: number, place: number) => {
    const base = slots.length;

    corners.push(-1, -1, 1, -1, 1, 1, -1, 1);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    for (let vertex = 0; vertex < 4; vertex += 1) {
      slots.push(slot);
      directions.push(direction);
      seeds.push(seed);
      places.push(place);
    }
  };

  for (let slot = 0; slot < PULSE_SLOT_COUNT; slot += 1) {
    for (const direction of [-1, 1]) {
      for (let head = 0; head < heads; head += 1) {
        // Sample opposite quarters of each band. Copy the strand's seed
        // and stripe position so even its small wobble lines up.
        const fraction = (head + 0.5 + direction * 0.25) / heads;
        const first = Math.floor(fraction * strandCount) * sampleCount * 2;

        addSquare(
          slot,
          direction,
          strands.getAttribute(STRAND_SEED).getX(first),
          strands.getAttribute(STRAND_ACROSS).getX(first),
        );
      }
    }
  }
  // Just one extra square follows the pointer. It takes the middle
  // stripe's color and stays independent of the traveling pulse slots.
  addSquare(PULSE_SLOT_COUNT, 1, 0.5, 0.5);

  geometry.setAttribute('orbCorner', new BufferAttribute(new Float32Array(corners), 2));
  geometry.setAttribute('orbSlot', new BufferAttribute(new Float32Array(slots), 1));
  geometry.setAttribute('orbDirection', new BufferAttribute(new Float32Array(directions), 1));
  geometry.setAttribute(STRAND_SEED, new BufferAttribute(new Float32Array(seeds), 1));
  geometry.setAttribute(STRAND_ACROSS, new BufferAttribute(new Float32Array(places), 1));
  geometry.setIndex(indices);

  return geometry;
}

interface OrbInputs {
  strands: BufferGeometry;
  strandCount: number;
  sampleCount: number;
  pulses: PulseSlots;
  ribbonLength: TSLNode;
  pressExit: TSLNode;
  canvasHeight: TSLNode;
  seed: TSLValue;
  color: TSLValue;
  positionAt: (along: TSLValue) => TSLValue;
  drawnAt: (distance: TSLValue) => TSLValue;
}

// The orthographic camera puts each canvas edge at -1 or 1. Measure
// the fraction of the trip toward each edge from the release point.
// A press right on an edge can leave zero distance on that side.
function edgeProgress(from: TSLValue, to: TSLValue) {
  const delta = to.sub(from);

  return max(delta.div(max(from.oneMinus(), 0.0001)), delta.negate().div(max(from.add(1), 0.0001)));
}

export function createPressOrbs({
  strands,
  strandCount,
  sampleCount,
  pulses,
  ribbonLength,
  pressExit,
  canvasHeight,
  seed,
  color,
  positionAt,
  drawnAt,
}: OrbInputs) {
  const geometry = orbGeometry(strands, strandCount, sampleCount);
  const material = new NodeMaterial();

  // ---- Follow the head of this strand's trail

  const corner = attribute('orbCorner', 'vec2');
  const direction = attribute('orbDirection', 'float');
  // The last square uses the charge uniform. Keep its unused array
  // index in bounds since mix evaluates both inputs.
  const row = attribute('orbSlot', 'float');
  const held = step(PULSE_SLOT_COUNT, row);
  const slot = int(min(row, PULSE_SLOT_COUNT - 1));
  const point = pulses.points.element(slot);
  const origin = pulses.starts.element(slot);
  const charge = pulses.charge;
  const progress = float(charge.z);
  const strength = float(origin.w);
  const travel = pressMotion(
    pulses.clock.sub(point.z),
    strandSlide(seed),
    float(point.x),
    pressExit,
    strength,
  );
  const distance = float(point.x).add(travel.run.mul(direction)).toVar();
  const along = distance.div(ribbonLength).add(0.5);
  const strand = positionAt(along);

  // Both axes of the press matter. At release all heads share the same
  // pointer position. As they move along x, ease their y onto their own
  // moving strands, even when the release was far above the ribbon.
  const y = mix(float(point.y), strand.y, travel.launch);
  const moving = vec3(distance, y, strand.z);
  const pointer = vec3(float(charge.x), float(charge.y), 0);
  const center = mix(moving, pointer, held);

  // Fade each head on its own final stretch, even on a tilted ribbon.
  // The first axis to reach an edge ends the trip.
  const project = cameraProjectionMatrix.mul(modelViewMatrix);
  const release = project.mul(vec4(float(point.x), float(point.y), 0, 1)).toVar();
  const head = project.mul(vec4(moving, 1)).toVar();
  const trip = max(edgeProgress(release.x, head.x), edgeProgress(release.y, head.y));
  const exitFade = smoothstep(ORB_FADE_START, 1, trip).oneMinus();

  // Collapse inactive squares so they cost no pixels. The single charge
  // grows from a pinprick to a broad glow, bounded in CSS pixels.
  const traveling = travel.age
    .div(PULSE_LIFE)
    .oneMinus()
    .mul(float(point.w))
    .mul(drawnAt(distance))
    .mul(exitFade);
  const fade = mix(traveling, float(charge.w), held);
  const size = mix(16, BASE_RADIUS, seed).mul(mix(1, CHARGE_GROWTH, strength));
  const radius = mix(size, mix(16, 58, progress), held)
    .div(canvasHeight)
    .mul(step(0.0001, fade));
  const position = center.add(vec3(corner.mul(radius), 0));

  material.name = 'RibbonPressOrbs';
  material.vertexNode = project.mul(vec4(position, 1));

  // ---- A tight core and a broad halo

  // The corners run from -1 to 1. Interpolating between them puts (0, 0)
  // at the center. The dot product gives squared distance from there.
  // Each exp falls from 1 at the center toward 0 in every direction.
  // A larger multiplier makes a smaller spot.
  const offset = varying(corner);
  const squared = dot(offset, offset);
  const core = exp(squared.mul(-64)).mul(6);
  // Fade the last of the halo to zero before the square ends.
  const edge = smoothstep(0.48, 1, squared).oneMinus();
  const halo = exp(squared.mul(-5)).mul(0.52).mul(edge);
  // Follow the bend back toward the launch point. A second sample on
  // the same strand gives a short arrow that normalize makes one unit
  // long. The dot product measures how far behind the head a pixel is.
  // Squared distance minus that length squared leaves the distance
  // across the trail squared, so the streak only extends backward.
  // During the split, point the tail back toward the press. Blend into
  // the strand tangent once the head is riding the ribbon.
  const previous = positionAt(along.sub(direction.mul(0.012).div(ribbonLength)));
  // Leave a small nonzero x at launch so normalize has a direction.
  const towardPress = vec3(
    direction.negate().mul(max(travel.run, 0.001)),
    float(point.y).sub(y),
    0,
  );
  const tangent = normalize(previous.xy.sub(strand.xy));
  const back = varying(normalize(mix(normalize(towardPress.xy), tangent, travel.launch)));
  const behind = max(dot(offset, back), 0);
  const across = max(squared.sub(behind.mul(behind)), 0);
  const wake = exp(across.mul(-108)).mul(behind.oneMinus()).mul(edge);
  const tail = wake.mul(varying(smoothstep(0, 0.05, travel.run).mul(held.oneMinus()))).mul(2.2);
  const gain = fade.mul(mix(1, 1.45, mix(strength, progress, held)));
  const energy = core.add(halo).add(tail).mul(varying(gain));
  const tint = varying(color);

  material.fragmentNode = vec4(tint.mul(energy), energy);
  material.blending = AdditiveBlending;
  material.premultipliedAlpha = true;
  material.transparent = true;
  material.depthTest = false;
  material.depthWrite = false;

  const mesh = new Mesh(geometry, material);

  // Only the shader knows where the squares will land.
  mesh.frustumCulled = false;

  return mesh;
}
