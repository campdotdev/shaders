import { type ReactNode, StrictMode, useLayoutEffect } from 'react';

import { act, render } from '@testing-library/react';
import {
  HalfFloatType,
  type Mesh,
  type RenderTarget,
  Scene,
  type WebGPURenderer,
} from 'three/webgpu';
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest';

import {
  type ColorSpace,
  CursorInput,
  type HueInterpolation,
  type PrePass,
  type SchedulerTick,
  setReducedMotionPolicy,
} from '../../engine.js';
import { Swells, type SwellsProps } from '../../index.js';
import { ShaderContext, type ShaderContextValue } from '../../react/context/shader-context.js';
import type {
  AnimatableProp,
  PositionProp,
} from '../../react/hooks/animatable-signal/animatable-signal.js';
import { createSignal } from '../../react/internal/create-signal.js';

// What Swells asks of the scene, never what the surface looks like. The look is
// the demo page and apps/docs-tests/visual/swells.spec.ts. A fake context
// counts the meshes Swells adds, how it votes, and the pre-passes it
// registers, and the material on the mesh stands in for the compiled shader:
// a new material is a rebuild.
beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal('cancelAnimationFrame', () => {});
});
afterEach(() => {
  setReducedMotionPolicy('auto');
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

interface SceneOptions {
  /**
   * WebGL2: whether EXT_color_buffer_float lets the renderer draw into the
   * field pass's half-float target. Off by default, so Swells works its
   * fields out inline and registers no pre-pass.
   */
  halfFloatTargets?: boolean;
}

/**
 * A WebGL2 renderer stub, the way the Aurora tests build one: the field pass
 * only binds its target and draws a quad into it, and reads the backend to
 * learn whether it can draw into a half-float target.
 */
function makeRenderer(canvas: HTMLCanvasElement, halfFloatTargets: boolean) {
  let boundTarget: RenderTarget | null = null;

  return {
    domElement: canvas,
    getPixelRatio: () => 2,
    render: vi.fn(),
    setRenderTarget: vi.fn((target: RenderTarget | null) => {
      boundTarget = target;
    }),
    getRenderTarget: vi.fn(() => boundTarget),
    backend: {
      isWebGLBackend: true,
      extensions: {
        has: (name: string) => halfFloatTargets && name === 'EXT_color_buffer_float',
      },
      gl: { MAX_TEXTURE_SIZE: 0x0d33, getParameter: () => 4096 },
    },
  } as unknown as WebGPURenderer;
}

function makeScene({ halfFloatTargets = false }: SceneOptions = {}) {
  const scene = new Scene();
  const canvas = document.createElement('canvas');
  const renderer = makeRenderer(canvas, halfFloatTargets);
  const prePasses: PrePass[] = [];
  const removedPrePasses: PrePass[] = [];
  const scheduler = {
    idle: true,
    add: vi.fn(),
    remove: vi.fn(),
    requestRender: vi.fn(() => true),
    setIdle: vi.fn<(isStatic: boolean) => () => void>(() => () => undefined),
    onPhaseReset: vi.fn<(listener: (originSeconds: number) => void) => () => void>(
      () => () => undefined,
    ),
  };
  // The scene's one shared pointer, which a "cursor" parallax center reads.
  let sharedInput: CursorInput | null = null;
  const shaderContext = {
    renderer: { three: renderer },
    scene,
    camera: {},
    scheduler,
    registerOverlay: () => () => undefined,
    registerResample: () => () => undefined,
    registerPrePass: (prePass: PrePass) => {
      prePasses.push(prePass);

      return () => {
        removedPrePasses.push(prePass);
      };
    },
    canvasSize: {
      get: () => [800, 400, 2],
      on: () => () => undefined,
    },
    timeGpu: () => () => undefined,
    getCursorInput: vi.fn(() => {
      sharedInput ??= new CursorInput({ element: canvas });

      return sharedInput;
    }),
  } as unknown as ShaderContextValue;

  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <StrictMode>
        <ShaderContext.Provider value={shaderContext}>{children}</ShaderContext.Provider>
      </StrictMode>
    );
  }

  /** The one mesh Swells should have in the scene, and its material. */
  const onlyMesh = () => {
    expect(scene.children).toHaveLength(1);
    const mesh = scene.children[0] as Mesh;

    return { mesh, material: mesh.material };
  };

  /** The pre-passes still registered: added and not yet removed. */
  const livePrePasses = () => prePasses.filter((prePass) => !removedPrePasses.includes(prePass));

  /** Run a pre-pass and return the render target it drew into. */
  const drawPrePass = (prePass: PrePass) => {
    vi.mocked(renderer.setRenderTarget).mockClear();
    prePass();
    const [target] = vi.mocked(renderer.setRenderTarget).mock.calls[0] ?? [];

    if (!target) throw new Error('expected the pre-pass to bind a render target');

    return target;
  };

  return {
    Wrapper,
    scene,
    scheduler,
    onlyMesh,
    livePrePasses,
    drawPrePass,
    getCursorInput: shaderContext.getCursorInput,
  };
}

/** A hand-driven animation signal, the shape a MotionValue has. */
function makeSignal(initial: number) {
  let value = initial;
  const channel = createSignal<number>(() => value);

  return {
    signal: channel.signal,
    set(next: number) {
      value = next;
      for (const listener of channel.listeners) listener(next);
    },
  };
}

describe('Swells', () => {
  // The public shape: the camera, shape, light, air, and motion dials, each
  // a number or an animation signal, the colors and the space they blend
  // in, the point the camera sways toward, and the intro switch. pnpm
  // typecheck runs this file too, so a missing export or a narrowed prop
  // fails there as well.
  it('takes animatable camera, shape, light, air, and motion dials from the package root', () => {
    expectTypeOf<SwellsProps>().toEqualTypeOf<{
      altitude?: AnimatableProp<number>;
      tilt?: AnimatableProp<number>;
      fieldOfView?: AnimatableProp<number>;
      scale?: AnimatableProp<number>;
      relief?: AnimatableProp<number>;
      sharpness?: AnimatableProp<number>;
      angle?: AnimatableProp<number>;
      ripples?: AnimatableProp<number>;
      stretch?: AnimatableProp<number>;
      bend?: AnimatableProp<number>;
      gather?: AnimatableProp<number>;
      lightAngle?: AnimatableProp<number>;
      lightHeight?: AnimatableProp<number>;
      color?: string;
      shadowColor?: string;
      sheen?: AnimatableProp<number>;
      sheenFocus?: AnimatableProp<number>;
      sheenStretch?: AnimatableProp<number>;
      sheenColor?: string;
      haze?: AnimatableProp<number>;
      hazeColor?: string;
      colorSpace?: ColorSpace;
      hueInterpolation?: HueInterpolation;
      glideSpeed?: AnimatableProp<number>;
      swellSpeed?: AnimatableProp<number>;
      billow?: AnimatableProp<number>;
      billowSpeed?: AnimatableProp<number>;
      parallax?: AnimatableProp<number>;
      parallaxCenter?: PositionProp;
      intro?: boolean;
      shadows?: AnimatableProp<number>;
      skylight?: AnimatableProp<number>;
      rimGlow?: AnimatableProp<number>;
      glints?: AnimatableProp<number>;
      glintSize?: AnimatableProp<number>;
    }>();
  });

  // Strict Mode mounts, unmounts, and mounts again, so a mesh left behind
  // by the first mount would draw the terrain twice.
  it('adds one mesh under Strict Mode and removes it on unmount', () => {
    const scene = makeScene();
    const { unmount } = render(<Swells />, { wrapper: scene.Wrapper });

    scene.onlyMesh();

    unmount();
    expect(scene.scene.children).toHaveLength(0);
  });

  // Another still Source can keep the scene parked after Swells leaves, and a
  // parked scene would keep showing the last frame, surface and all.
  it('asks for a frame when it leaves the scene', () => {
    const scene = makeScene();
    const { unmount } = render(<Swells />, { wrapper: scene.Wrapper });

    scene.scheduler.requestRender.mockClear();
    unmount();

    expect(scene.scheduler.requestRender).toHaveBeenCalled();
  });

  // Every dial rides a stable uniform, so a new value is a uniform write and
  // a repaint, never a new material.
  it('changes its camera dials without rebuilding the material', () => {
    const scene = makeScene();
    const { rerender } = render(<Swells altitude={1} fieldOfView={50} tilt={10} />, {
      wrapper: scene.Wrapper,
    });
    const { material } = scene.onlyMesh();

    scene.scheduler.requestRender.mockClear();
    rerender(<Swells altitude={2} fieldOfView={70} tilt={20} />);

    expect(scene.onlyMesh().material).toBe(material);
    expect(scene.scheduler.requestRender).toHaveBeenCalled();
  });

  it('retunes folds on a still surface without replacing the material or field pass', () => {
    const scene = makeScene({ halfFloatTargets: true });
    const still = { glideSpeed: 0, intro: false, swellSpeed: 0 };
    const { rerender } = render(<Swells {...still} />, {
      wrapper: scene.Wrapper,
    });
    const { material } = scene.onlyMesh();
    const [pass] = scene.livePrePasses();

    scene.scheduler.requestRender.mockClear();
    rerender(<Swells {...still} bend={0.6} gather={0.7} stretch={3} />);

    expect(scene.scheduler.requestRender).toHaveBeenCalled();
    expect(scene.onlyMesh().material).toBe(material);
    expect(scene.livePrePasses()).toEqual([pass]);
  });

  it('retunes the directional sheen on paused folds without rebuilding the material', () => {
    const scene = makeScene({ halfFloatTargets: true });
    const folds = { stretch: 2.4, bend: 0.7, gather: 0.65 };
    const still = { glideSpeed: 0, intro: false, swellSpeed: 0 };
    const { rerender } = render(<Swells {...still} {...folds} />, { wrapper: scene.Wrapper });
    const { material } = scene.onlyMesh();
    const [pass] = scene.livePrePasses();

    for (const settings of [
      { sheenFocus: 48, sheenStretch: 1 },
      { sheenFocus: 48, sheenStretch: 3 },
    ]) {
      scene.scheduler.requestRender.mockClear();
      rerender(<Swells {...still} {...folds} {...settings} />);

      expect(scene.scheduler.requestRender).toHaveBeenCalled();
      expect(scene.onlyMesh().material).toBe(material);
      expect(scene.livePrePasses()).toEqual([pass]);
    }
  });

  it('changes its shape and light dials without rebuilding the material', () => {
    const scene = makeScene();
    const { rerender } = render(
      <Swells
        angle={30}
        lightAngle={300}
        lightHeight={15}
        relief={0.8}
        ripples={0.6}
        scale={4}
        sharpness={1}
      />,
      { wrapper: scene.Wrapper },
    );
    const { material } = scene.onlyMesh();

    scene.scheduler.requestRender.mockClear();
    rerender(
      <Swells
        angle={90}
        lightAngle={90}
        lightHeight={60}
        relief={0}
        ripples={0}
        scale={8}
        sharpness={0}
      />,
    );

    expect(scene.onlyMesh().material).toBe(material);
    expect(scene.scheduler.requestRender).toHaveBeenCalled();
  });

  // The colors decode into uniforms on the CPU, so a new color is a uniform
  // write and a repaint too.
  it('changes its colors without rebuilding the material', () => {
    const scene = makeScene();
    const { rerender } = render(
      <Swells color="oklch(0.82 0.08 75)" shadowColor="oklch(0.45 0.06 15)" />,
      { wrapper: scene.Wrapper },
    );
    const { material } = scene.onlyMesh();

    scene.scheduler.requestRender.mockClear();
    rerender(<Swells color="#ffffff" shadowColor="oklch(0.45 0.06 15)" />);
    expect(scene.scheduler.requestRender).toHaveBeenCalledTimes(1);
    rerender(<Swells color="#ffffff" shadowColor="#000000" />);
    expect(scene.scheduler.requestRender).toHaveBeenCalledTimes(2);

    expect(scene.onlyMesh().material).toBe(material);
  });

  // The sheen and the haze ride uniforms too, so they glide on a slider or
  // a signal with no rebuild.
  it('changes its sheen and haze without rebuilding the material', () => {
    const scene = makeScene();
    const haze = makeSignal(0.04);
    const { rerender } = render(<Swells haze={haze.signal} sheen={0.3} />, {
      wrapper: scene.Wrapper,
    });
    const { material } = scene.onlyMesh();

    scene.scheduler.requestRender.mockClear();
    haze.set(0);
    expect(scene.scheduler.requestRender).toHaveBeenCalledTimes(1);
    rerender(<Swells haze={haze.signal} hazeColor="#ffffff" sheen={1} sheenColor="#ffffff" />);
    expect(scene.scheduler.requestRender).toHaveBeenCalled();

    expect(scene.onlyMesh().material).toBe(material);
  });

  it('changes its shadows, skylight, rim glow, and glints without rebuilding the material', () => {
    const scene = makeScene();
    const shadows = makeSignal(1);
    const { rerender } = render(<Swells glints={0.8} shadows={shadows.signal} />, {
      wrapper: scene.Wrapper,
    });
    const { material } = scene.onlyMesh();

    scene.scheduler.requestRender.mockClear();
    shadows.set(0);
    expect(scene.scheduler.requestRender).toHaveBeenCalledTimes(1);
    rerender(
      <Swells glintSize={0.1} glints={0} rimGlow={1} shadows={shadows.signal} skylight={0} />,
    );
    expect(scene.scheduler.requestRender).toHaveBeenCalled();

    expect(scene.onlyMesh().material).toBe(material);
  });

  // Each color space's blend is different shader code, so a new space is a
  // new material, and still only one mesh.
  it('rebuilds the material for a new color space', () => {
    const scene = makeScene();
    const { rerender } = render(<Swells colorSpace="oklab" />, { wrapper: scene.Wrapper });
    const { material } = scene.onlyMesh();

    rerender(<Swells colorSpace="linear" />);

    expect(scene.onlyMesh().material).not.toBe(material);
  });

  // So is each hue arc's.
  it('rebuilds the material for a new hue arc', () => {
    const scene = makeScene();
    const { rerender } = render(<Swells colorSpace="oklch" hueInterpolation="shorter" />, {
      wrapper: scene.Wrapper,
    });
    const { material } = scene.onlyMesh();

    rerender(<Swells colorSpace="oklch" hueInterpolation="longer" />);

    expect(scene.onlyMesh().material).not.toBe(material);
  });

  // three draws transparent meshes in the order they were created when
  // nothing else separates them, and Swells is transparent where the sky
  // shows through. A rebuild that made a new mesh would move Swells in front
  // of a later Source, such as DotField, that the JSX order put on top.
  it('keeps the same mesh when the material rebuilds', () => {
    const scene = makeScene();
    const { rerender } = render(<Swells colorSpace="oklab" />, { wrapper: scene.Wrapper });
    const { mesh } = scene.onlyMesh();

    rerender(<Swells colorSpace="linear" />);

    expect(scene.onlyMesh().mesh).toBe(mesh);
  });

  it('follows its camera signals without rebuilding the material', () => {
    const scene = makeScene();
    const altitude = makeSignal(1);
    const tilt = makeSignal(10);
    const fieldOfView = makeSignal(50);

    render(
      <Swells altitude={altitude.signal} fieldOfView={fieldOfView.signal} tilt={tilt.signal} />,
      {
        wrapper: scene.Wrapper,
      },
    );
    const { material } = scene.onlyMesh();

    scene.scheduler.requestRender.mockClear();

    altitude.set(2);
    expect(scene.scheduler.requestRender).toHaveBeenCalledTimes(1);
    tilt.set(25);
    expect(scene.scheduler.requestRender).toHaveBeenCalledTimes(2);
    fieldOfView.set(80);
    expect(scene.scheduler.requestRender).toHaveBeenCalledTimes(3);

    expect(scene.onlyMesh().material).toBe(material);
  });

  it('follows its shape and light signals without rebuilding the material', () => {
    const scene = makeScene();
    const signals = {
      scale: makeSignal(4),
      relief: makeSignal(0.8),
      sharpness: makeSignal(0.5),
      angle: makeSignal(30),
      ripples: makeSignal(0.6),
      lightAngle: makeSignal(300),
      lightHeight: makeSignal(15),
    };

    render(
      <Swells
        angle={signals.angle.signal}
        lightAngle={signals.lightAngle.signal}
        lightHeight={signals.lightHeight.signal}
        relief={signals.relief.signal}
        ripples={signals.ripples.signal}
        scale={signals.scale.signal}
        sharpness={signals.sharpness.signal}
      />,
      { wrapper: scene.Wrapper },
    );
    const { material } = scene.onlyMesh();

    scene.scheduler.requestRender.mockClear();

    Object.values(signals).forEach((channel, index) => {
      channel.set(1);
      expect(scene.scheduler.requestRender).toHaveBeenCalledTimes(index + 1);
    });

    expect(scene.onlyMesh().material).toBe(material);
  });

  // The glide, the swells' travel, and the parallax sway ride uniforms too.
  it('changes its motion dials without rebuilding the material', () => {
    const scene = makeScene();
    const parallax = makeSignal(0);
    const { rerender } = render(
      <Swells glideSpeed={0.3} parallax={parallax.signal} swellSpeed={0} />,
      {
        wrapper: scene.Wrapper,
      },
    );
    const { material } = scene.onlyMesh();

    scene.scheduler.requestRender.mockClear();
    parallax.set(1);
    expect(scene.scheduler.requestRender).toHaveBeenCalledTimes(1);
    rerender(
      <Swells
        glideSpeed={-1}
        parallax={parallax.signal}
        parallaxCenter={[0.2, 0.8]}
        swellSpeed={0.5}
      />,
    );
    expect(scene.scheduler.requestRender).toHaveBeenCalled();

    expect(scene.onlyMesh().material).toBe(material);
  });

  // The render-on-demand vote. Two dials move the picture on their own:
  // the glide and the swells' travel, and so does the intro while
  // it plays. With both at 0 and the intro off,
  // nothing changes between frames, so a scene of still Sources can park.
  const still = { glideSpeed: 0, swellSpeed: 0, intro: false } as const;

  /** The last vote Swells cast: true for static, false for animated. */
  const lastVote = (scene: ReturnType<typeof makeScene>) =>
    scene.scheduler.setIdle.mock.lastCall?.[0];

  it('billows without travelling and parks when the wind drops or pauses', () => {
    const scene = makeScene({ halfFloatTargets: true });
    const folds = { stretch: 2.4, bend: 0.7, gather: 0.65 };
    const sheet = (billow: number, billowSpeed: number) => (
      <Swells {...still} {...folds} billow={billow} billowSpeed={billowSpeed} />
    );
    const { rerender } = render(sheet(0, 0.12), { wrapper: scene.Wrapper });
    const { material } = scene.onlyMesh();
    const [pass] = scene.livePrePasses();

    expect(lastVote(scene)).toBe(true);
    rerender(sheet(0.8, 0.12));
    expect(lastVote(scene)).toBe(false);
    rerender(sheet(0.8, 0));
    expect(lastVote(scene)).toBe(true);
    scene.scheduler.requestRender.mockClear();
    rerender(sheet(0.4, 0));
    expect(scene.scheduler.requestRender).toHaveBeenCalled();
    rerender(sheet(0.4, 0.08));
    expect(lastVote(scene)).toBe(false);
    rerender(sheet(0, 0.08));
    expect(lastVote(scene)).toBe(true);
    expect(scene.onlyMesh().material).toBe(material);
    expect(scene.livePrePasses()).toEqual([pass]);
  });

  it('billows at the default rate when only the lift is set', () => {
    const scene = makeScene();

    render(<Swells {...still} billow={0.8} />, { wrapper: scene.Wrapper });

    expect(lastVote(scene)).toBe(false);
  });

  it('keeps a live billow signal moving and parks with no lift or no speed', () => {
    const scene = makeScene();
    const amount = makeSignal(0);
    const rate = makeSignal(0);
    const { rerender } = render(<Swells {...still} billow={amount.signal} />, {
      wrapper: scene.Wrapper,
    });

    expect(lastVote(scene)).toBe(false);
    rerender(<Swells {...still} billow={amount.signal} billowSpeed={0} />);
    expect(lastVote(scene)).toBe(true);
    scene.scheduler.requestRender.mockClear();
    amount.set(1);
    expect(scene.scheduler.requestRender).toHaveBeenCalled();
    rerender(<Swells {...still} billow={1} billowSpeed={rate.signal} />);
    expect(lastVote(scene)).toBe(false);
    rerender(<Swells {...still} billow={0} billowSpeed={rate.signal} />);
    expect(lastVote(scene)).toBe(true);
  });

  it('votes static when the glide and the swells are both still', () => {
    const scene = makeScene();

    render(<Swells {...still} />, { wrapper: scene.Wrapper });

    expect(scene.scheduler.setIdle).toHaveBeenCalledWith(true);
    expect(scene.scheduler.setIdle).not.toHaveBeenCalledWith(false);
  });

  it.each([
    ['gliding forward', { glideSpeed: 0.3 }],
    ['gliding backward', { glideSpeed: -0.3 }],
    ['travelling', { swellSpeed: 0.3 }],
  ])('votes animated while %s', (_name, moving) => {
    const scene = makeScene();

    render(<Swells {...still} {...moving} />, { wrapper: scene.Wrapper });

    expect(scene.scheduler.setIdle).toHaveBeenCalledWith(false);
    expect(scene.scheduler.setIdle).not.toHaveBeenCalledWith(true);
  });

  // A signal can leave 0 between renders, so it counts as moving whatever
  // it reads now.
  it.each(['glideSpeed', 'swellSpeed'] as const)(
    'votes animated for a %s signal that reads 0',
    (dial) => {
      const scene = makeScene();

      render(<Swells {...still} {...{ [dial]: makeSignal(0).signal }} />, {
        wrapper: scene.Wrapper,
      });

      expect(scene.scheduler.setIdle).toHaveBeenCalledWith(false);
      expect(scene.scheduler.setIdle).not.toHaveBeenCalledWith(true);
    },
  );

  // A cursor only moves when the pointer does, and useCursor wakes the
  // scene on every move and keeps it drawing until its smoothing settles,
  // so a still pointer may let the scene park, as LedWall's swell center
  // does (SHA-139). The sway itself changes nothing over time.
  it('votes static with a cursor sway while everything else is still', () => {
    const scene = makeScene();

    render(<Swells {...still} parallax={1} parallaxCenter="cursor" />, {
      wrapper: scene.Wrapper,
    });

    expect(lastVote(scene)).toBe(true);
    expect(scene.scheduler.setIdle).not.toHaveBeenCalledWith(false);
  });

  // A fixed parallax of 0 holds the camera still wherever the center is, so a
  // cursor center has nothing to move and Swells never reads the pointer.
  // A pointer it did read would wake the march on every move for the same
  // picture. Any other parallax follows it.
  it('reads the cursor only while the parallax can sway the camera', () => {
    const level = makeScene();

    render(<Swells parallax={0} parallaxCenter="cursor" />, { wrapper: level.Wrapper });
    expect(level.getCursorInput).not.toHaveBeenCalled();

    const swaying = makeScene();

    render(<Swells parallax={1} parallaxCenter="cursor" />, { wrapper: swaying.Wrapper });
    expect(swaying.getCursorInput).toHaveBeenCalled();
  });

  it('reads the cursor only while reduced motion lets the sway move', () => {
    setReducedMotionPolicy('slow');
    const held = makeScene();

    render(<Swells parallax={1} parallaxCenter="cursor" />, { wrapper: held.Wrapper });
    expect(held.getCursorInput).not.toHaveBeenCalled();

    setReducedMotionPolicy('off');
    const swaying = makeScene();

    render(<Swells parallax={1} parallaxCenter="cursor" />, { wrapper: swaying.Wrapper });
    expect(swaying.getCursorInput).toHaveBeenCalled();
  });

  // A layout effect runs after Swells renders and before it subscribes, so
  // this change lands in the gap between the two.
  it('catches a policy change between its render and its subscription', () => {
    function TurnMotionOn() {
      useLayoutEffect(() => setReducedMotionPolicy('off'), []);

      return null;
    }

    setReducedMotionPolicy('slow');
    const scene = makeScene();

    render(
      <>
        <Swells parallax={1} parallaxCenter="cursor" />
        <TurnMotionOn />
      </>,
      { wrapper: scene.Wrapper },
    );
    expect(scene.getCursorInput).toHaveBeenCalled();
  });

  // The vote follows the dials as they change.
  it('changes its vote when the glide starts and stops', () => {
    const scene = makeScene();
    const { rerender } = render(<Swells {...still} />, { wrapper: scene.Wrapper });

    expect(lastVote(scene)).toBe(true);
    rerender(<Swells {...still} glideSpeed={0.3} />);
    expect(lastVote(scene)).toBe(false);
    rerender(<Swells {...still} />);
    expect(lastVote(scene)).toBe(true);
  });

  // ---------------------------------------------
  // The intro
  // ---------------------------------------------
  // The intro runs on a clock of its own, a scheduler client that sums each
  // tick's seconds. These drive every client Swells registered by hand, the
  // way the scene's frame loop would, and read what Swells asks of the
  // scene in reply.

  /** Runs one scheduler tick of `delta` seconds through every client Swells added. */
  const tick = (scene: ReturnType<typeof makeScene>, delta: number) => {
    act(() => {
      for (const [client] of scene.scheduler.add.mock.calls) {
        (client as (tick: SchedulerTick) => void)({ delta, elapsed: 0, now: 0 });
      }
    });
  };

  /** Runs `seconds` of ticks, 0.05 seconds apiece. */
  const run = (scene: ReturnType<typeof makeScene>, seconds: number) => {
    for (let elapsed = 0; elapsed < seconds; elapsed += 0.05) tick(scene, 0.05);
  };

  /** Rewinds every phase clock Swells registered, as the scene does at its first frame with content. */
  const resetPhases = (scene: ReturnType<typeof makeScene>, origin = 0) => {
    act(() => {
      for (const [listener] of scene.scheduler.onPhaseReset.mock.calls) listener(origin);
    });
  };

  // Everything but the intro holds still here, so the intro alone decides
  // the vote and the frame requests.
  const stillButIntro = { ...still, intro: true } as const;

  it('requests a frame on every tick while the intro plays, then votes static once it lands', () => {
    setReducedMotionPolicy('off');
    const scene = makeScene();

    render(<Swells {...stillButIntro} />, { wrapper: scene.Wrapper });
    expect(lastVote(scene), 'vote while the intro plays').toBe(false);

    for (let step = 0; step < 20; step += 1) {
      scene.scheduler.requestRender.mockClear();
      tick(scene, 0.05);
      expect(scene.scheduler.requestRender, `a frame after tick ${step}`).toHaveBeenCalled();
    }

    run(scene, 10);
    expect(lastVote(scene), 'vote once the intro lands').toBe(true);

    scene.scheduler.requestRender.mockClear();
    tick(scene, 0.05);
    expect(scene.scheduler.requestRender, 'frames after the intro lands').not.toHaveBeenCalled();
  });

  // The intro plays once per mount. A prop change, the intro switched off
  // and on again included, leaves a landed intro landed.
  it('does not replay the intro on a prop change', () => {
    setReducedMotionPolicy('off');
    const scene = makeScene();
    const { rerender } = render(<Swells {...stillButIntro} />, { wrapper: scene.Wrapper });

    run(scene, 10);
    rerender(<Swells {...stillButIntro} relief={0.4} />);
    rerender(<Swells {...stillButIntro} intro={false} relief={0.4} />);
    rerender(<Swells {...stillButIntro} relief={0.4} />);

    scene.scheduler.requestRender.mockClear();
    tick(scene, 0.05);
    expect(lastVote(scene)).toBe(true);
    expect(scene.scheduler.requestRender).not.toHaveBeenCalled();
  });

  // The scene rewinds its clocks at its first frame with content, so the
  // intro starts there rather than at mount, and the renderer's start-up
  // time doesn't eat into it.
  it("starts the intro over at the scene's phase reset", () => {
    setReducedMotionPolicy('off');
    const scene = makeScene();

    render(<Swells {...stillButIntro} />, { wrapper: scene.Wrapper });
    run(scene, 2);
    resetPhases(scene);
    run(scene, 2);

    expect(lastVote(scene), 'two seconds after the reset').toBe(false);
  });

  // A composition page under the visual-test harness resets the phases on
  // every preset it loads, long after the intro has landed.
  it('does not replay a landed intro at a later phase reset', () => {
    setReducedMotionPolicy('off');
    const scene = makeScene();

    render(<Swells {...stillButIntro} />, { wrapper: scene.Wrapper });
    run(scene, 10);
    resetPhases(scene);

    scene.scheduler.requestRender.mockClear();
    tick(scene, 0.05);
    expect(lastVote(scene)).toBe(true);
    expect(scene.scheduler.requestRender).not.toHaveBeenCalled();
  });

  // Turned off, or under reduced motion, the intro skips to the finished
  // surface: posters and visual tests load under the paused policy, and at
  // the slow policy's 0.3x it would crawl.
  it.each([
    ['intro={false}', 'off', false],
    ['the slow policy', 'slow', true],
    ['the paused policy', 'paused', true],
  ] as const)('skips the intro under %s', (_name, policy, intro) => {
    setReducedMotionPolicy(policy);
    const scene = makeScene();

    render(<Swells {...still} intro={intro} />, { wrapper: scene.Wrapper });
    resetPhases(scene);
    scene.scheduler.requestRender.mockClear();
    tick(scene, 0.05);

    expect(scene.scheduler.setIdle).not.toHaveBeenCalledWith(false);
    expect(lastVote(scene)).toBe(true);
    expect(scene.scheduler.requestRender).not.toHaveBeenCalled();
  });

  // A switch to reduced motion partway through lands the intro at once.
  it('lands the intro when reduced motion turns on partway through', () => {
    setReducedMotionPolicy('off');
    const scene = makeScene();

    render(<Swells {...stillButIntro} />, { wrapper: scene.Wrapper });
    run(scene, 1);
    act(() => setReducedMotionPolicy('slow'));
    tick(scene, 0.05);
    act(() => setReducedMotionPolicy('off'));
    tick(scene, 0.05);

    expect(lastVote(scene)).toBe(true);
  });

  // Mode 1 only: outside a scene there is nowhere to draw, so Swells follows
  // its signals without a scheduler to wake and listens to nothing on the
  // page, not even with a sway that follows the pointer.
  it('does nothing outside a ShaderScene', () => {
    const addListener = vi.spyOn(window, 'addEventListener');
    const requestFrame = vi.fn(() => 0);
    const altitude = makeSignal(1);

    vi.stubGlobal('requestAnimationFrame', requestFrame);
    render(<Swells altitude={altitude.signal} parallax={1} parallaxCenter="cursor" />);

    expect(() => altitude.set(2)).not.toThrow();
    expect(addListener).not.toHaveBeenCalled();
    expect(requestFrame).not.toHaveBeenCalled();
  });
});

describe('Swells with a field pass', () => {
  // Strict Mode mounts, unmounts, and mounts again, so a registration left
  // behind by the first mount would draw the fields twice a frame. The
  // texture is 2048 texels wide, the longest side every WebGL2 device
  // allows, so the pass never clamps it.
  it('draws its fields in one pre-pass into a half-float texture, and removes it on unmount', () => {
    const scene = makeScene({ halfFloatTargets: true });
    const { unmount } = render(<Swells />, { wrapper: scene.Wrapper });
    const live = scene.livePrePasses();

    expect(live).toHaveLength(1);
    const target = scene.drawPrePass(live[0]!);
    const disposed = vi.fn();

    target.addEventListener('dispose', disposed);
    expect(target.texture.type).toBe(HalfFloatType);
    expect([target.width, target.height]).toEqual([2048, 1125]);

    unmount();
    expect(scene.livePrePasses()).toHaveLength(0);
    expect(disposed).toHaveBeenCalled();
  });

  // A new color space rebuilds the material, and the field pass with it. The
  // old pass must leave with the old material, or each rebuild would add
  // another draw of the fields to every frame.
  it('replaces its pre-pass when the material rebuilds', () => {
    const scene = makeScene({ halfFloatTargets: true });
    const { rerender } = render(<Swells colorSpace="oklab" />, { wrapper: scene.Wrapper });
    const [before] = scene.livePrePasses();
    const oldTarget = scene.drawPrePass(before!);
    const disposed = vi.fn();

    oldTarget.addEventListener('dispose', disposed);
    rerender(<Swells colorSpace="linear" />);
    const live = scene.livePrePasses();

    expect(live).toHaveLength(1);
    expect(live[0]).not.toBe(before);
    expect(disposed).toHaveBeenCalled();
  });

  // Without a half-float target the march works the fields out inline, so
  // Swells still draws its surface.
  it('registers no pre-pass without half-float targets and still draws its mesh', () => {
    const scene = makeScene({ halfFloatTargets: false });

    render(<Swells />, { wrapper: scene.Wrapper });

    expect(scene.livePrePasses()).toHaveLength(0);
    scene.onlyMesh();
  });
});
