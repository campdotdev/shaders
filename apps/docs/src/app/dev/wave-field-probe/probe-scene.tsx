'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';

import {
  createWaveField,
  CursorRippleShader,
  ShaderScene,
  useShaderContext,
  type WaveField,
} from '@camp-dev/shaders';
import { texture, uv, vec3 } from 'three/tsl';
import { Vector2 } from 'three/webgpu';

import { addPlaneMesh } from '@/lib/meshUtils';
import { VisualTestPause } from '@/lib/visualTestHooks';

const STROKE = { from: [0.35, 0.5], to: [0.65, 0.5], presence: 1 } as const;

const FRAME_SECONDS = 1 / 60;
const FRAMES = 30;

const FLAT_COLOR = [0.08, 0.12, 0.22] as const;

const HEIGHT_GAIN = 5;

function WaveFieldProbe() {
  const shaderContext = useShaderContext();

  useEffect(() => {
    if (!shaderContext) return;

    const renderer = shaderContext.renderer.three;
    const size = renderer.getSize(new Vector2());
    const field = createWaveField(renderer, size.width, size.height);

    field.step(FRAME_SECONDS, STROKE);
    for (let frame = 1; frame < FRAMES; frame += 1) field.step(FRAME_SECONDS);

    const height = field.texture ? texture(field.texture).uv(uv()).r : null;
    const color =
      height === null ? vec3(...FLAT_COLOR) : vec3(...FLAT_COLOR).add(height.mul(HEIGHT_GAIN));
    const removeMesh = addPlaneMesh(shaderContext, color);

    return () => {
      removeMesh();
      field.dispose();
    };
  }, [shaderContext]);

  return null;
}

const RIPPLE_REFRACTION = 0.1;
const RIPPLE_SHINE = 0.4;

const subscribeToEffect = () => () => undefined;
const getEffect = () => new URLSearchParams(window.location.search).get('effect');
const getServerEffect = () => null;

function FlatSource() {
  const shaderContext = useShaderContext();

  useEffect(() => {
    if (!shaderContext) return;

    return addPlaneMesh(shaderContext, vec3(...FLAT_COLOR));
  }, [shaderContext]);

  return null;
}

function CursorRippleProbe() {
  const shaderContext = useShaderContext();
  const [field, setField] = useState<WaveField | null>(null);

  useEffect(() => {
    if (!shaderContext) return;

    const renderer = shaderContext.renderer.three;
    const size = renderer.getSize(new Vector2());
    const seeded = createWaveField(renderer, size.width, size.height);

    seeded.step(FRAME_SECONDS, STROKE);
    for (let frame = 1; frame < FRAMES; frame += 1) seeded.step(FRAME_SECONDS);
    setField(seeded);

    return () => {
      seeded.dispose();
      setField(null);
    };
  }, [shaderContext]);

  if (!field?.texture) return null;

  return (
    <>
      <CursorRippleShader field={field} refraction={RIPPLE_REFRACTION} shine={RIPPLE_SHINE} />
      <VisualTestPause />
    </>
  );
}

export default function ProbeScene() {
  const effect = useSyncExternalStore(subscribeToEffect, getEffect, getServerEffect);

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 10 }}>
      <ShaderScene>
        {effect === 'cursor-ripple' ? (
          <>
            <FlatSource />
            <CursorRippleProbe />
          </>
        ) : (
          <>
            <WaveFieldProbe />
            <VisualTestPause />
          </>
        )}
      </ShaderScene>
    </div>
  );
}
