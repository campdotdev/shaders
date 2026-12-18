'use client';

import { useEffect, useRef } from 'react';

import {
  createRenderer,
  createStrandGeometry,
  extrudeStrand,
  type GpuRenderer,
  ribbonPath,
  strandAttributes,
  type StrandPath,
  strandProfile,
  useShaderMaterial,
} from '@camp-dev/shaders';
import { mix, type ShaderNodeObject, sin, uniform, varying, vec3 } from 'three/tsl';
import { Mesh, OrthographicCamera, PerspectiveCamera, Scene, SphereGeometry } from 'three/webgpu';
import type { Node } from 'three/webgpu';

type TSLValue = ShaderNodeObject<Node>;

const params = new URLSearchParams(window.location.search);
const numberParam = (name: string, fallback: number) => {
  const value = Number(params.get(name) ?? Number.NaN);

  return Number.isFinite(value) ? value : fallback;
};

const VISUAL_TEST = params.get('visualTest') === '1';
const PERSPECTIVE = params.get('camera') === 'perspective';
const RIBBON = params.get('path') === 'ribbon';
const SHOW_BALL = PERSPECTIVE && !RIBBON && params.get('mesh') !== '0';

const STRANDS = Math.max(1, Math.round(numberParam('strands', RIBBON ? 64 : 24)));
const SAMPLES = RIBBON ? 361 : 256;

const time = uniform(0);
const strandWidth = uniform(numberParam('strandWidth', RIBBON ? 2 : 3));

const spread = uniform(numberParam('spread', PERSPECTIVE ? 9 : 0.9));

const scatter = uniform(numberParam('scatter', PERSPECTIVE ? 0 : 1));

const STRAND_LIGHT = [0.12, 0.3, 0.75] as const;

const SLOW_WAVE = { frequency: 4, height: 0.14, speed: 0.5 };
const FAST_WAVE = { frequency: 11, height: 0.04, speed: -0.8 };

const LEAN = 5;

const FULL_TURN = Math.PI * 2;

const waveHeight = (x: TSLValue, across: TSLValue, seed: TSLValue) => {
  const lean = across.mul(LEAN).mul(scatter);
  const slow = sin(x.mul(SLOW_WAVE.frequency).add(lean).add(time.mul(SLOW_WAVE.speed))).mul(
    SLOW_WAVE.height,
  );
  const fast = sin(
    x.mul(FAST_WAVE.frequency).add(seed.mul(FULL_TURN)).add(time.mul(FAST_WAVE.speed)),
  )
    .mul(FAST_WAVE.height)
    .mul(scatter);

  return slow.add(fast);
};

const flatPath: StrandPath = (along, across, seed) => {
  const x = mix(-1.1, 1.1, along);
  const lane = across.sub(0.5).mul(spread);

  return vec3(x, lane.add(waveHeight(x, across, seed)), 0);
};

const NEAR_Z = 1.5;

const FLOOR_Y = -0.5;

const HALF_LENGTH = 3;

const depthPath: StrandPath = (along, across, seed) => {
  const x = mix(-HALF_LENGTH, HALF_LENGTH, along);
  const z = across.mul(spread).negate().add(NEAR_Z);

  return vec3(x, waveHeight(x, across, seed).add(FLOOR_Y), z);
};

const RIBBON_SHAPE = {
  length: uniform(4),
  width: uniform(numberParam('width', 0.25)),
  swing: uniform(numberParam('swing', 0.15)),
  wavelength: uniform(numberParam('wavelength', 1.6)),
  twist: uniform(numberParam('twist', 0.8)),
  curl: uniform(numberParam('curl', 0.3)),
};

const RIBBON_SPEED = numberParam('speed', 0.15);
const RIBBON_TWIST_ROLL = numberParam('twistRoll', 0.05);

const RIBBON_ANGLE = numberParam('angle', 0);

const RIBBON_OVERHANG = 0.2;
const RIBBON_PERSPECTIVE_LENGTH = 5;

const ribbonAt = (along: TSLValue, across: TSLValue, seed: TSLValue) =>
  ribbonPath(along, across, seed, time.mul(RIBBON_SPEED), {
    ...RIBBON_SHAPE,
    twistPhase: time.mul(RIBBON_TWIST_ROLL),
  });

const ribbonStrandPath: StrandPath = (along, across, seed) =>
  ribbonAt(along, across, seed).position;

const FAR_LIGHT = [0.05, 0.12, 0.4] as const;
const NEAR_LIGHT = [0.5, 0.3, 0.12] as const;

const buildRibbon = () => {
  const strand = extrudeStrand(ribbonStrandPath, { strandWidth });
  const { across, seed, along } = strandAttributes();

  const nearSide = varying(ribbonAt(along, across, seed).nearSide);
  const light = mix(vec3(...FAR_LIGHT), vec3(...NEAR_LIGHT), nearSide.mul(0.5).add(0.5));

  return {
    color: light.mul(strandProfile(strand.distance, strandWidth)),
    vertex: strand.position,
  };
};

const buildStrands = () => {
  const strand = extrudeStrand(PERSPECTIVE ? depthPath : flatPath, { strandWidth });
  const { seed } = strandAttributes();

  const brightness = strandProfile(strand.distance, strandWidth).mul(mix(0.6, 1, seed));

  return { color: vec3(...STRAND_LIGHT).mul(brightness), vertex: strand.position };
};

const buildBall = () => vec3(0.2, 0.03, 0.03);

const BALL_CENTER = [0, -0.1, -3] as const;
const BALL_RADIUS = 0.8;

export default function ProbeScene() {
  const containerRef = useRef<HTMLDivElement>(null);
  const material = useShaderMaterial(RIBBON ? buildRibbon : buildStrands, {
    blending: 'additive',
  });
  const ballMaterial = useShaderMaterial(buildBall);

  useEffect(() => {
    const container = containerRef.current;

    if (!container) return;

    const canvas = document.createElement('canvas');

    canvas.style.cssText = 'display:block;width:100%;height:100%';
    container.append(canvas);

    const geometry = createStrandGeometry({ strands: STRANDS, samples: SAMPLES });
    const scene = new Scene();

    const strands = new Mesh(geometry, material);

    if (RIBBON) strands.rotation.z = (RIBBON_ANGLE * Math.PI) / 180;
    scene.add(strands);

    const ballGeometry = SHOW_BALL ? new SphereGeometry(BALL_RADIUS, 48, 24) : null;

    if (ballGeometry) {
      const ball = new Mesh(ballGeometry, ballMaterial);

      ball.position.set(...BALL_CENTER);
      scene.add(ball);
    }

    const camera = PERSPECTIVE
      ? new PerspectiveCamera(50, 1, 0.1, 100)
      : new OrthographicCamera(-1, 1, 1, -1, 0, 10);

    if (PERSPECTIVE && RIBBON) {
      camera.position.set(-1.6, 0.7, 1.3);
      camera.lookAt(0.2, 0, 0);
    } else if (PERSPECTIVE) {
      camera.position.set(0, 1.2, 4);
      camera.lookAt(0, -0.2, -3);
    } else {
      camera.position.z = 5;
    }

    let renderer: GpuRenderer | null = null;
    let disposed = false;
    let frameRequest = 0;
    let frames = 0;
    const startedAt = performance.now();

    const fitCamera = () => {
      const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);

      if (camera instanceof PerspectiveCamera) {
        camera.aspect = aspect;
        RIBBON_SHAPE.length.value = RIBBON_PERSPECTIVE_LENGTH;
      } else if (RIBBON) {
        camera.left = -aspect / 2;
        camera.right = aspect / 2;
        camera.top = 0.5;
        camera.bottom = -0.5;
        RIBBON_SHAPE.length.value = Math.hypot(aspect, 1) + RIBBON_OVERHANG * 2;
      } else {
        camera.top = 1 / aspect;
        camera.bottom = -1 / aspect;
      }
      camera.updateProjectionMatrix();
    };

    const draw = () => {
      if (!renderer) return;

      time.value = VISUAL_TEST ? 0 : (performance.now() - startedAt) / 1000;
      void renderer.three.render(scene, camera);
      frames += 1;

      if (VISUAL_TEST && frames >= 2) {
        window.__shadersBackend = renderer.backend;
        window.__shadersTestReady = true;

        return;
      }
      frameRequest = requestAnimationFrame(draw);
    };

    const observer = new ResizeObserver(() => {
      renderer?.resize();
      fitCamera();
      if (VISUAL_TEST && frames >= 2) void renderer?.three.render(scene, camera);
    });

    void createRenderer(canvas, { clearColor: 0x000000, clearAlpha: 1, depth: true }).then(
      (created) => {
        if (disposed) {
          created.dispose();

          return;
        }
        renderer = created;
        fitCamera();
        observer.observe(canvas);
        frameRequest = requestAnimationFrame(draw);
      },
    );

    return () => {
      disposed = true;
      cancelAnimationFrame(frameRequest);
      observer.disconnect();
      geometry.dispose();
      ballGeometry?.dispose();
      renderer?.dispose();
      canvas.remove();
    };
  }, [material, ballMaterial]);

  return <div ref={containerRef} style={{ position: 'fixed', inset: 0, zIndex: 10 }} />;
}
