'use client';

// The Ribbon's lifecycle and its one quad. The strands are a mesh, drawn in
// a pre-pass into a texture of their own (./strands.ts). This file mounts
// that pass and the full-canvas quad that reads the texture into the scene,
// so the scene pass still holds one quad per Source (ADR 0008).
import { useEffect } from 'react';

import { texture, uv, vec3, vec4 } from 'three/tsl';
import { Mesh, MeshBasicNodeMaterial, PlaneGeometry } from 'three/webgpu';

import type { AnimatableProp } from '../../react/hooks/animatable-signal/animatable-signal.js';
import { useAnimatableSpeed } from '../../react/hooks/use-animatable-speed/use-animatable-speed.js';
import { useAnimatableUniform } from '../../react/hooks/use-animatable-uniform/use-animatable-uniform.js';
import { useResize } from '../../react/hooks/use-resize/use-resize.js';
import { useShaderContext } from '../../react/hooks/use-shader-context/use-shader-context.js';
import { createStrandPass } from './strands.js';

// How fast the ribbon's waves drift, as a multiple of clock time, and how
// fast its twist rolls along it, in turn-overs per second. These become
// props at a later gate of SHA-333.
const SPEED = 0.15;
const TWIST_ROLL = 0.05;

export interface RibbonShaderProps {
  /** How many strands the ribbon has, a whole number above 0. */
  strandCount: number;
  /**
   * How thick one strand is, in CSS pixels, from edge to edge. Its bright
   * core is about 40% of that. Accepts a static value or an animation
   * signal.
   */
  strandWidth: AnimatableProp<number>;
}

export function RibbonShader({ strandCount, strandWidth }: RibbonShaderProps) {
  const shaderContext = useShaderContext();

  const strandWidthUniform = useAnimatableUniform<number>(strandWidth);
  // Each rate is integrated on the CPU into a phase uniform (rate x delta
  // per frame), so a change of rate speeds the ribbon up from where it is
  // instead of jumping it. Both follow the engine's reduced-motion time
  // scale.
  const driftPhase = useAnimatableSpeed(SPEED);
  const twistPhase = useAnimatableSpeed(TWIST_ROLL);

  // The canvas size, which sizes the strands' texture and their camera.
  const resize = useResize();

  // ---------------------------------------------
  // Mount the pre-pass and the quad
  // ---------------------------------------------
  // Runs once per mount, and again only when the strand count changes,
  // because the count sets how many strips the mesh holds. Everything else
  // flows through uniforms. The pass and the quad are created and disposed
  // here together, so a Strict Mode remount builds fresh ones (the Strict
  // Mode gotcha in docs/agents/tsl.md).
  useEffect(() => {
    // Outside a ShaderScene there is no renderer to draw the strands with.
    if (!shaderContext) return;

    const strands = createStrandPass({
      shaderContext,
      resize,
      strandCount,
      strandWidth: strandWidthUniform,
      driftPhase,
      twistPhase,
    });

    if (strands === null) return;

    // One quad that covers the canvas. uv() is the pixel's 0..1 position on
    // it, and the strands' texture is the canvas's size, so each pixel reads
    // the texel the strands drew at that same spot.
    //
    // flipY() turns the coordinate upside down first. uv() counts y up from
    // the bottom of the quad, and three reads a texture that was drawn into
    // with y counted down from the top, on both backends. Without the flip
    // the ribbon draws mirrored top to bottom, and tilts the wrong way.
    //
    // The coordinate goes in when the node is built (the texture-matrix
    // gotcha in docs/agents/tsl.md). `.r` is the one channel the texture
    // holds: the summed energy.
    const energy = texture(strands.texture, uv().flipY()).r;

    const material = new MeshBasicNodeMaterial();

    // The raw sum as a gray, opaque. A pixel no strand reached is black, one
    // strand's center line is a dim gray, and a sum past 1 clips to white.
    material.colorNode = vec4(vec3(energy), 1);

    const mesh = new Mesh(new PlaneGeometry(2, 2), material);

    shaderContext.scene.add(mesh);

    return () => {
      shaderContext.scene.remove(mesh);
      mesh.geometry.dispose();
      try {
        material.dispose();
      } catch {
        // The renderer is already gone: ShaderScene disposes it before its
        // children's cleanups run, and a material it drew then throws here.
      }
      strands.dispose();
    };
  }, [shaderContext, resize, strandCount, strandWidthUniform, driftPhase, twistPhase]);

  return null;
}
