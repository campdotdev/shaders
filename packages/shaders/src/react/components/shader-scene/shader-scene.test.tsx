import { useEffect } from 'react';

import { render, renderHook, waitFor } from '@testing-library/react';
import { Object3D } from 'three';
import type { QuadMesh } from 'three/webgpu';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as ShadersModule from '../../../engine.js';
import {
  createRenderer,
  type CursorInput,
  getReducedMotionTimeScale,
  type GpuRenderer,
  type Vector2,
} from '../../../engine.js';
import type { PressSignal } from '../../../inputs/press-input/press-input.js';
import { ShadersError } from '../../errors/shaders-error.js';
import { useAnimatableSpeed } from '../../hooks/use-animatable-speed/use-animatable-speed.js';
import { usePostProcessPass } from '../../hooks/use-overlay-pass/use-overlay-pass.js';
import { usePress, usePressController } from '../../hooks/use-press/use-press.js';
import { useResize } from '../../hooks/use-resize/use-resize.js';
import { useShaderContext } from '../../hooks/use-shader-context/use-shader-context.js';
import { useStaticSceneHint } from '../../hooks/use-static-hint/use-static-hint.js';
import { PosterContext } from '../shader-poster/poster-context.js';
import { ShaderScene, type ShaderSceneProps } from './shader-scene.js';

vi.mock('../../../engine.js', async (importOriginal) => {
  const actual = await importOriginal<typeof ShadersModule>();

  return {
    ...actual,
    createRenderer: vi.fn(async () => ({
      three: {
        render: vi.fn(),
        dispose: vi.fn(),
        domElement: document.createElement('canvas'),
        getPixelRatio: () => 1,
        setSize: vi.fn(),
      },
      backend: 'webgl2' as const,
      dispose: vi.fn(),
      resize: vi.fn(),
    })),
  };
});

describe('ShaderScene', () => {
  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', () => 0);
    vi.stubGlobal('cancelAnimationFrame', () => {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('mounts a canvas element', () => {
    const { container } = render(<ShaderScene />);

    expect(container.querySelector('canvas')).toBeInTheDocument();
  });

  // three 0.170's PostProcessing shares one quad and one material across
  // every instance, so two scenes on a page drew whichever output was set
  // last. Each scene must draw its own quad with its own material.
  it('gives every scene its own output quad and material', async () => {
    const frames: FrameRequestCallback[] = [];

    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      frames.push(callback);

      return frames.length;
    });
    vi.mocked(createRenderer).mockClear();

    render(
      <>
        <ShaderScene />
        <ShaderScene />
      </>,
    );

    await waitFor(() => expect(frames.length).toBeGreaterThanOrEqual(2));
    for (const frame of frames.splice(0)) frame(16);

    const renderers = await Promise.all(
      vi.mocked(createRenderer).mock.results.map((result) => result.value),
    );
    const quads = renderers.map(
      (gpuRenderer) => vi.mocked(gpuRenderer.three.render).mock.calls.at(-1)?.[0] as QuadMesh,
    );

    const [first, second] = quads;

    expect(quads).toHaveLength(2);
    expect(first).toBeDefined();
    expect(second).toBeDefined();
    expect(first).not.toBe(second);
    expect(first?.material).not.toBe(second?.material);
  });

  it('signals painted=false to an enclosing poster boundary on teardown', async () => {
    const setShaderPainted = vi.fn();
    const { unmount } = render(
      <PosterContext.Provider value={{ setShaderPainted }}>
        <ShaderScene />
      </PosterContext.Provider>,
    );

    // Allow a tick for the async setup to run.
    await waitFor(() => {});
    unmount();

    // requestAnimationFrame is stubbed inert in this suite, so the paint
    // signal never fires; teardown must still re-arm the poster.
    expect(setShaderPainted).toHaveBeenCalledWith(false);
  });

  it('does not throw on unmount', async () => {
    const { unmount } = render(<ShaderScene />);

    // Allow a tick for the async setup to run (or be cancelled).
    await waitFor(() => {});
    expect(() => unmount()).not.toThrow();
  });

  // An Effect's cleanup asks for a frame, and on a parked scene that request
  // would queue one. Once the scene has disposed its scheduler, it must not.
  // The Effect votes last, so its vote still holds when that cleanup runs.
  it('queues no frame when a parked scene unmounts with an Effect mounted', async () => {
    const frames: FrameRequestCallback[] = [];

    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      frames.push(callback);

      return frames.length;
    });

    function Effect() {
      usePostProcessPass((color) => color, []);
      useStaticSceneHint(true);

      return null;
    }

    const { unmount } = render(
      <ShaderScene>
        <Effect />
      </ShaderScene>,
    );

    await waitFor(() => expect(frames.length).toBeGreaterThan(0));
    for (let now = 16; frames.length > 0; now += 16) {
      for (const frame of frames.splice(0)) frame(now);
    }

    expect(() => unmount()).not.toThrow();
    expect(frames).toEqual([]);
  });

  it('fires onError with a renderer-init ShadersError when init fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const cause = new Error('no gpu backend');

    vi.mocked(createRenderer).mockRejectedValueOnce(cause);
    const onError = vi.fn();

    render(<ShaderScene onError={onError} />);

    await waitFor(() => expect(onError).toHaveBeenCalledTimes(1));
    const error = onError.mock.calls[0]?.[0] as ShadersError;

    expect(error).toBeInstanceOf(ShadersError);
    expect(error.code).toBe('renderer-init');
    expect(error.cause).toBe(cause);
  });

  it('mounts no children after init failure', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    vi.mocked(createRenderer).mockRejectedValueOnce(new Error('no gpu backend'));

    const { queryByTestId } = render(
      <ShaderScene>
        <div data-testid="child" />
      </ShaderScene>,
    );

    await waitFor(() => expect(console.error).toHaveBeenCalled());
    expect(queryByTestId('child')).not.toBeInTheDocument();
  });

  it('fires onError once even when a failing setup re-runs', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    const cause = new Error('no gpu backend');

    vi.mocked(createRenderer).mockRejectedValueOnce(cause).mockRejectedValueOnce(cause);
    const onError = vi.fn();

    const { rerender } = render(<ShaderScene gamut="srgb" onError={onError} />);

    await waitFor(() => expect(onError).toHaveBeenCalledTimes(1));

    // A gamut change re-runs the setup effect; init fails again.
    rerender(<ShaderScene gamut="p3" onError={onError} />);

    // The dev log fires per attempt, so it marks the second failure settling.
    await waitFor(() => expect(console.error).toHaveBeenCalledTimes(2));
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('swallows a throwing onError handler', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    vi.mocked(createRenderer).mockRejectedValueOnce(new Error('no gpu backend'));
    const onError = vi.fn(() => {
      throw new Error('handler boom');
    });

    let queryByTestId!: ReturnType<typeof render>['queryByTestId'];

    expect(() => {
      ({ queryByTestId } = render(
        <ShaderScene onError={onError}>
          <div data-testid="child" />
        </ShaderScene>,
      ));
    }).not.toThrow();
    await waitFor(() => expect(onError).toHaveBeenCalled());
    expect(queryByTestId('child')).not.toBeInTheDocument();
  });

  it('hands every child the same cursor input, and detaches it with the scene', async () => {
    vi.spyOn(window, 'addEventListener');
    vi.spyOn(window, 'removeEventListener');

    const countPointerListeners = (spy: typeof window.addEventListener) =>
      vi.mocked(spy).mock.calls.filter(([eventType]) => eventType === 'pointermove').length;
    const inputs: CursorInput[] = [];

    function Reader() {
      const shaderContext = useShaderContext();

      inputs.push(shaderContext!.getCursorInput(), shaderContext!.getCursorInput());

      return null;
    }

    const { unmount } = render(
      <ShaderScene>
        <Reader />
      </ShaderScene>,
    );

    await waitFor(() => expect(inputs.length).toBeGreaterThanOrEqual(2));

    expect(new Set(inputs).size).toBe(1);
    expect(countPointerListeners(window.addEventListener)).toBe(1);

    unmount();

    expect(countPointerListeners(window.removeEventListener)).toBe(1);
  });

  it('gives two scenes two cursor inputs, each normalized to its own canvas', async () => {
    const inputs: CursorInput[] = [];

    function Reader() {
      const shaderContext = useShaderContext();

      inputs.push(shaderContext!.getCursorInput());

      return null;
    }

    const { container } = render(
      <>
        <ShaderScene>
          <Reader />
        </ShaderScene>
        <ShaderScene>
          <Reader />
        </ShaderScene>
      </>,
    );

    await waitFor(() => expect(inputs.length).toBeGreaterThanOrEqual(2));

    const [first, second] = inputs;

    expect(first).toBeDefined();
    expect(first).not.toBe(second);

    // Two 1000 by 1000 canvases stacked: the first at the top of the page,
    // the second directly below. One pointer at (500, 1500) is below the
    // first canvas and at the center of the second.
    const canvases = container.querySelectorAll('canvas');

    expect(canvases).toHaveLength(2);
    canvases[0]!.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 1000, height: 1000 }) as DOMRect;
    canvases[1]!.getBoundingClientRect = () =>
      ({ left: 0, top: 1000, width: 1000, height: 1000 }) as DOMRect;
    window.dispatchEvent(new PointerEvent('pointermove', { clientX: 500, clientY: 1500 }));

    expect(first!.getTarget()).toEqual([0.5, 1.5]);
    expect(first!.isInside()).toBe(false);
    expect(second!.getTarget()).toEqual([0.5, 0.5]);
    expect(second!.isInside()).toBe(true);
  });

  it('does not fire onError on successful init', async () => {
    const onError = vi.fn();

    const { getByTestId } = render(
      <ShaderScene onError={onError}>
        <div data-testid="child" />
      </ShaderScene>,
    );

    // Children mount only once setup has committed the shader context, so
    // this waits for the success path to fully settle.
    await waitFor(() => expect(getByTestId('child')).toBeInTheDocument());
    expect(onError).not.toHaveBeenCalled();
  });

  // ---------------------------------------------
  // stubs the paused and resize tests share
  // ---------------------------------------------

  // A renderer whose three clock the test can read and move. three's own
  // animation loop advances nodeFrame.time on every animation frame,
  // rendering or not, so a test moves it by hand to stand for that loop
  // running while the scene is paused. The stub records the time each
  // frame renders at.
  function rendererWithClock() {
    const nodeFrame = { time: 5, deltaTime: 0 };
    const timeAtRender: number[] = [];
    const gpuRenderer = {
      three: {
        render: vi.fn(() => timeAtRender.push(nodeFrame.time)),
        dispose: vi.fn(),
        domElement: document.createElement('canvas'),
        getPixelRatio: () => 1,
        setSize: vi.fn(),
        _nodes: { nodeFrame },
      },
      backend: 'webgl2' as const,
      dispose: vi.fn(),
      resize: vi.fn(),
    } as unknown as GpuRenderer;

    vi.mocked(createRenderer).mockImplementationOnce(async (_canvas, options) => {
      let ratio = Math.min(window.devicePixelRatio, options?.maxDPR ?? 2);

      gpuRenderer.three.getPixelRatio = () => ratio;
      vi.mocked(gpuRenderer.resize).mockImplementation(() => {
        ratio = Math.min(window.devicePixelRatio, options?.maxDPR ?? 2);
      });

      return gpuRenderer;
    });

    return { gpuRenderer, nodeFrame, timeAtRender };
  }

  function captureFrames(): FrameRequestCallback[] {
    const frames: FrameRequestCallback[] = [];

    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      frames.push(callback);

      return frames.length;
    });

    return frames;
  }

  const runFrames = (frames: FrameRequestCallback[], now: number) => {
    for (const frame of frames.splice(0)) frame(now);
  };

  // A child that adds a mesh to the scene, as a shader component does, so
  // the frames after it mounts have content.
  function MeshChild() {
    const shaderContext = useShaderContext();

    useEffect(() => {
      if (!shaderContext) return undefined;
      const mesh = new Object3D();

      shaderContext.scene.add(mesh);

      return () => {
        shaderContext.scene.remove(mesh);
      };
    }, [shaderContext]);

    return <div data-testid="child" />;
  }

  function stubResizeObserver(): () => void {
    const resizeCallbacks: ResizeObserverCallback[] = [];

    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: ResizeObserverCallback) {
          resizeCallbacks.push(callback);
        }
        observe() {}
        disconnect() {}
      },
    );

    return () => {
      for (const callback of resizeCallbacks) callback([], {} as ResizeObserver);
    };
  }

  // Returns a function that fires the pixel-density media query the scene's
  // canvas size watches, as a zoom or a display move does. Other media
  // queries reach the real matchMedia.
  function stubDensityQuery(): () => void {
    const densityListeners: Array<() => void> = [];
    const realMatchMedia = window.matchMedia.bind(window);

    vi.stubGlobal('matchMedia', (query: string) => {
      if (!query.startsWith('(resolution:')) return realMatchMedia(query);

      return {
        matches: true,
        addEventListener: (_event: string, listener: () => void) => {
          densityListeners.push(listener);
        },
        removeEventListener: () => {},
      };
    });

    return () => densityListeners.at(-1)?.();
  }

  // Returns a function that tells the scene its canvas has scrolled in or
  // out of view.
  function stubIntersectionObserver(): (inView: boolean) => void {
    const intersectionCallbacks: IntersectionObserverCallback[] = [];

    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: IntersectionObserverCallback) {
          intersectionCallbacks.push(callback);
        }
        observe() {}
        disconnect() {}
      },
    );

    return (inView) => {
      for (const callback of intersectionCallbacks) {
        callback(
          [{ isIntersecting: inView } as IntersectionObserverEntry],
          {} as IntersectionObserver,
        );
      }
    };
  }

  describe('paused', () => {
    it('draws no frames while paused, and draws again once unpaused', async () => {
      const frames = captureFrames();
      const { gpuRenderer } = rendererWithClock();
      const { getByTestId, rerender } = render(
        <ShaderScene paused>
          <div data-testid="child" />
        </ShaderScene>,
      );

      await waitFor(() => expect(getByTestId('child')).toBeInTheDocument());
      runFrames(frames, 16);
      expect(gpuRenderer.three.render).not.toHaveBeenCalled();

      rerender(
        <ShaderScene paused={false}>
          <div data-testid="child" />
        </ShaderScene>,
      );
      await waitFor(() => expect(frames.length).toBeGreaterThan(0));
      runFrames(frames, 32);
      expect(gpuRenderer.three.render).toHaveBeenCalled();
    });

    // A frozen frame stays frozen: the first frame after a resume adds none
    // of the paused time to the renderer clock, so the animation carries on
    // from the frame it stopped on.
    it('leaves the paused time out of the renderer clock on resume', async () => {
      const frames = captureFrames();
      const { nodeFrame, timeAtRender } = rendererWithClock();
      const { getByTestId, rerender } = render(
        <ShaderScene>
          <div data-testid="child" />
        </ShaderScene>,
      );

      await waitFor(() => expect(getByTestId('child')).toBeInTheDocument());
      runFrames(frames, 16);
      expect(timeAtRender).toEqual([5]);

      rerender(
        <ShaderScene paused>
          <div data-testid="child" />
        </ShaderScene>,
      );
      nodeFrame.time = 50;
      rerender(
        <ShaderScene paused={false}>
          <div data-testid="child" />
        </ShaderScene>,
      );
      await waitFor(() => expect(frames.length).toBeGreaterThan(0));
      runFrames(frames, 5000);

      expect(timeAtRender).toEqual([5, 5]);
    });
  });

  // ---------------------------------------------
  // maxFPS
  // ---------------------------------------------

  describe('maxFPS', () => {
    // Animation frame timestamps of a 120 Hz display, in milliseconds.
    const at120Hz = (frameNumber: number) => 1000 + (frameNumber * 1000) / 120;

    function drawsAcross120HzFrames(
      frames: FrameRequestCallback[],
      gpuRenderer: GpuRenderer,
      frameNumbers: number[],
    ): boolean[] {
      return frameNumbers.map((frameNumber) => {
        vi.mocked(gpuRenderer.three.render).mockClear();
        runFrames(frames, at120Hz(frameNumber));

        return vi.mocked(gpuRenderer.three.render).mock.calls.length > 0;
      });
    }

    it('draws on every other animation frame at 120 Hz with maxFPS={60}', async () => {
      const frames = captureFrames();
      const { gpuRenderer } = rendererWithClock();
      const { getByTestId } = render(
        <ShaderScene maxFPS={60}>
          <MeshChild />
        </ShaderScene>,
      );

      await waitFor(() => expect(getByTestId('child')).toBeInTheDocument());

      expect(drawsAcross120HzFrames(frames, gpuRenderer, [0, 1, 2, 3, 4])).toEqual([
        true,
        false,
        true,
        false,
        true,
      ]);
    });

    it('applies a new maxFPS on the next frame, without rebuilding the renderer', async () => {
      const frames = captureFrames();
      const { gpuRenderer } = rendererWithClock();

      vi.mocked(createRenderer).mockClear();
      const { getByTestId, rerender } = render(
        <ShaderScene>
          <MeshChild />
        </ShaderScene>,
      );

      await waitFor(() => expect(getByTestId('child')).toBeInTheDocument());
      expect(drawsAcross120HzFrames(frames, gpuRenderer, [0, 1])).toEqual([true, true]);

      rerender(
        <ShaderScene maxFPS={60}>
          <MeshChild />
        </ShaderScene>,
      );

      expect(drawsAcross120HzFrames(frames, gpuRenderer, [2, 3, 4])).toEqual([false, true, false]);
      expect(createRenderer).toHaveBeenCalledTimes(1);
    });

    // A resize clears the canvas, and the redraw is what keeps the browser
    // from painting it cleared, so the frame cap never holds the redraw back.
    it('redraws straight after a resize, however soon after the last frame', async () => {
      const fireResize = stubResizeObserver();
      const frames = captureFrames();
      const { gpuRenderer } = rendererWithClock();
      const { getByTestId } = render(
        <ShaderScene maxFPS={30}>
          <MeshChild />
        </ShaderScene>,
      );

      await waitFor(() => expect(getByTestId('child')).toBeInTheDocument());
      runFrames(frames, at120Hz(0));
      vi.mocked(gpuRenderer.three.render).mockClear();
      fireResize();

      expect(gpuRenderer.three.render).toHaveBeenCalledTimes(1);
    });
  });

  // ---------------------------------------------
  // resize
  // ---------------------------------------------

  it('switches quality on the same renderer and defaults to high', async () => {
    vi.stubGlobal('devicePixelRatio', 3);
    vi.mocked(createRenderer).mockClear();
    const { gpuRenderer } = rendererWithClock();
    const scene = (quality?: ShaderSceneProps['quality']) => (
      <ShaderScene quality={quality}>
        <MeshChild />
      </ShaderScene>
    );
    const { getByTestId, rerender } = render(scene('balanced'));

    await waitFor(() => expect(getByTestId('child')).toBeInTheDocument());
    expect(gpuRenderer.three.getPixelRatio()).toBe(1.5);
    rerender(scene('high'));
    expect(gpuRenderer.three.getPixelRatio()).toBe(2);
    rerender(scene('eco'));
    expect(gpuRenderer.three.getPixelRatio()).toBe(1);
    rerender(scene());
    expect(gpuRenderer.three.getPixelRatio()).toBe(2);
    expect(createRenderer).toHaveBeenCalledTimes(1);
  });

  it('uses an explicit maxDPR until it is removed, then applies the latest quality', async () => {
    vi.stubGlobal('devicePixelRatio', 3);
    const frames = captureFrames();
    const { gpuRenderer } = rendererWithClock();
    const scene = (quality: ShaderSceneProps['quality'], maxDPR?: number) => (
      <ShaderScene maxDPR={maxDPR} quality={quality}>
        <MeshChild />
      </ShaderScene>
    );
    const { getByTestId, rerender } = render(scene('eco', 1.75));

    await waitFor(() => expect(getByTestId('child')).toBeInTheDocument());
    runFrames(frames, 16);
    vi.mocked(gpuRenderer.three.render).mockClear();
    expect(gpuRenderer.three.getPixelRatio()).toBe(1.75);
    rerender(scene('balanced', 1.75));
    expect(gpuRenderer.three.render).not.toHaveBeenCalled();
    rerender(scene('balanced'));
    expect(gpuRenderer.three.getPixelRatio()).toBe(1.5);
    expect(gpuRenderer.three.render).toHaveBeenCalledTimes(1);
  });

  describe('maxDPR', () => {
    it('updates pixel-dependent effects before redrawing the same paused frame', async () => {
      vi.stubGlobal('devicePixelRatio', 3);
      vi.mocked(createRenderer).mockClear();
      const frames = captureFrames();
      const { gpuRenderer, nodeFrame, timeAtRender } = rendererWithClock();
      const ratios: number[][] = [];

      function PixelChild() {
        const resize = useResize();

        useEffect(
          () =>
            resize.on('change', ([, , display]) => {
              ratios.push([display, gpuRenderer.three.getPixelRatio(), timeAtRender.length]);
            }),
          [resize],
        );

        return <MeshChild />;
      }

      const scene = (paused: boolean, maxDPR?: number) => (
        <ShaderScene maxDPR={maxDPR} paused={paused}>
          <PixelChild />
        </ShaderScene>
      );
      const { getByTestId, rerender } = render(scene(false, 1));

      await waitFor(() => expect(getByTestId('child')).toBeInTheDocument());
      expect(gpuRenderer.three.getPixelRatio()).toBe(1);
      runFrames(frames, 16);
      nodeFrame.time = 7;
      runFrames(frames, 32);
      rerender(scene(true, 1));
      timeAtRender.length = 0;
      nodeFrame.time = 50;
      rerender(scene(true, 1.5));
      rerender(scene(true));

      expect(createRenderer).toHaveBeenCalledTimes(1);
      expect(ratios).toEqual([
        [3, 1.5, 0],
        [3, 2, 1],
      ]);
      expect(timeAtRender).toEqual([7, 7]);
    });

    it('remembers a lower cap on a 1x display without redrawing until the density rises', async () => {
      vi.stubGlobal('devicePixelRatio', 1);
      vi.mocked(createRenderer).mockClear();
      const fireDensityChange = stubDensityQuery();
      const frames = captureFrames();
      const { gpuRenderer } = rendererWithClock();
      const scene = (maxDPR: number) => (
        <ShaderScene maxDPR={maxDPR}>
          <MeshChild />
        </ShaderScene>
      );
      const { getByTestId, rerender } = render(scene(2));

      await waitFor(() => expect(getByTestId('child')).toBeInTheDocument());
      runFrames(frames, 16);
      vi.mocked(gpuRenderer.three.render).mockClear();
      rerender(scene(1.5));

      expect(createRenderer).toHaveBeenCalledTimes(1);
      expect(gpuRenderer.three.render).not.toHaveBeenCalled();
      vi.stubGlobal('devicePixelRatio', 2);
      fireDensityChange();
      expect(gpuRenderer.three.getPixelRatio()).toBe(1.5);
      expect(gpuRenderer.three.render).toHaveBeenCalledTimes(1);
    });
  });

  describe('resize', () => {
    // A resize clears the canvas, so a paused scene draws its frozen frame
    // again at the new size, without letting any time pass. A scene paused
    // from its mount has no frame to redraw, and ResizeObserver fires once as
    // it starts observing, so that first callback must draw nothing.
    it('redraws the frozen frame when the canvas resizes', async () => {
      const fireResize = stubResizeObserver();
      const frames = captureFrames();
      const { gpuRenderer, nodeFrame, timeAtRender } = rendererWithClock();
      const { getByTestId, rerender } = render(
        <ShaderScene paused>
          <MeshChild />
        </ShaderScene>,
      );

      await waitFor(() => expect(getByTestId('child')).toBeInTheDocument());
      fireResize();
      expect(gpuRenderer.resize).toHaveBeenCalled();
      expect(gpuRenderer.three.render).not.toHaveBeenCalled();

      rerender(
        <ShaderScene paused={false}>
          <MeshChild />
        </ShaderScene>,
      );
      await waitFor(() => expect(frames.length).toBeGreaterThan(0));
      runFrames(frames, 16);
      rerender(
        <ShaderScene paused>
          <MeshChild />
        </ShaderScene>,
      );
      timeAtRender.length = 0;
      nodeFrame.time = 50;
      fireResize();

      expect(timeAtRender).toEqual([0]);
    });

    // A speed-driven phase advances in the scheduler's prepare stage, ahead
    // of the draw, so the last frame before a pause shows the phase the
    // scene then holds. A phase that advanced after the draw would sit one
    // tick ahead of the screen, and the redraw would move the frozen frame.
    it('redraws a paused scene at the phase its last frame drew', async () => {
      const fireResize = stubResizeObserver();
      const frames = captureFrames();
      const { gpuRenderer } = rendererWithClock();
      const phaseAtRender: number[] = [];
      let phase: ReturnType<typeof useAnimatableSpeed> | undefined;

      getReducedMotionTimeScale().value = 1;
      vi.mocked(gpuRenderer.three.render).mockImplementation(() => {
        phaseAtRender.push(Number(phase?.value));

        return undefined;
      });

      function SpeedChild() {
        phase = useAnimatableSpeed(1);

        return <MeshChild />;
      }

      const { getByTestId, rerender } = render(
        <ShaderScene>
          <SpeedChild />
        </ShaderScene>,
      );

      await waitFor(() => expect(getByTestId('child')).toBeInTheDocument());
      runFrames(frames, 16);
      runFrames(frames, 32);
      runFrames(frames, 48);
      rerender(
        <ShaderScene paused>
          <SpeedChild />
        </ShaderScene>,
      );

      const lastDrawnPhase = phaseAtRender.at(-1);

      expect(lastDrawnPhase).toBeGreaterThan(0);
      phaseAtRender.length = 0;
      fireResize();

      expect(phaseAtRender).toEqual([lastDrawnPhase]);
    });

    // A running scene's loop drew this frame before layout resized the
    // canvas, and the browser paints before the loop runs again. Without a
    // redraw in the resize callback, every frame of a continuous resize
    // paints a cleared canvas. The redraw is a draw only: it ticks no
    // scheduler client, so no phase advances twice in one frame.
    it('redraws a running scene straight after a resize, without a tick', async () => {
      const fireResize = stubResizeObserver();
      const frames = captureFrames();
      const { gpuRenderer } = rendererWithClock();
      const tick = vi.fn();

      function TickingChild() {
        const shaderContext = useShaderContext();

        useEffect(() => {
          if (!shaderContext) return undefined;
          shaderContext.scheduler.add(tick);

          return () => shaderContext.scheduler.remove(tick);
        }, [shaderContext]);

        return <MeshChild />;
      }

      const { getByTestId } = render(
        <ShaderScene>
          <TickingChild />
        </ShaderScene>,
      );

      await waitFor(() => expect(getByTestId('child')).toBeInTheDocument());
      runFrames(frames, 16);
      vi.mocked(gpuRenderer.three.render).mockClear();
      tick.mockClear();
      fireResize();

      expect(gpuRenderer.resize).toHaveBeenCalled();
      expect(gpuRenderer.three.render).toHaveBeenCalledTimes(1);
      expect(tick).not.toHaveBeenCalled();
    });

    // The scene's resize observer runs before anything a child set up, so
    // the size reaches the children's uniforms through the scene, before
    // it draws. Otherwise each frame of a resize would draw at the previous
    // frame's aspect.
    it('publishes the new size to the children before it redraws', async () => {
      const fireResize = stubResizeObserver();
      const frames = captureFrames();
      const { gpuRenderer } = rendererWithClock();
      let childWidth = 0;
      const widthAtRender: number[] = [];

      function SizedChild() {
        const resize = useResize();

        useEffect(
          () =>
            resize.on('change', ([width]) => {
              childWidth = width;
            }),
          [resize],
        );

        return <MeshChild />;
      }

      const { container, getByTestId } = render(
        <ShaderScene>
          <SizedChild />
        </ShaderScene>,
      );

      await waitFor(() => expect(getByTestId('child')).toBeInTheDocument());
      runFrames(frames, 16);
      vi.mocked(gpuRenderer.three.render).mockImplementation(async () => {
        widthAtRender.push(childWidth);
      });

      const canvas = container.querySelector('canvas');

      if (!canvas) throw new Error('ShaderScene rendered no canvas');
      Object.defineProperty(canvas, 'clientWidth', { configurable: true, value: 800 });
      Object.defineProperty(canvas, 'clientHeight', { configurable: true, value: 400 });
      fireResize();

      expect(widthAtRender).toEqual([800]);
    });

    // A pixel-density change, from a page zoom or a move to a display with
    // another scale, can leave the canvas's CSS size alone, so the resize
    // observer never fires. The renderer must still take up the new ratio
    // before the children read it into their uniforms, and the scene must
    // redraw at it.
    it('resizes the renderer before the children hear of a pixel-density change', async () => {
      stubResizeObserver();
      const frames = captureFrames();
      const fireDensityChange = stubDensityQuery();
      const { gpuRenderer } = rendererWithClock();
      const rendererResizedFirst: boolean[] = [];

      function DensityChild() {
        const resize = useResize();

        useEffect(
          () =>
            resize.on('change', () => {
              rendererResizedFirst.push(vi.mocked(gpuRenderer.resize).mock.calls.length > 0);
            }),
          [resize],
        );

        return <MeshChild />;
      }

      vi.stubGlobal('devicePixelRatio', 1);
      const { getByTestId } = render(
        <ShaderScene>
          <DensityChild />
        </ShaderScene>,
      );

      await waitFor(() => expect(getByTestId('child')).toBeInTheDocument());
      runFrames(frames, 16);
      vi.mocked(gpuRenderer.resize).mockClear();
      vi.mocked(gpuRenderer.three.render).mockClear();
      vi.stubGlobal('devicePixelRatio', 2);
      fireDensityChange();

      expect(rendererResizedFirst).toEqual([true]);
      expect(gpuRenderer.three.render).toHaveBeenCalledTimes(1);
    });

    // The loop is paused while the canvas is out of view, and a redraw no
    // one can see is wasted GPU work. The loop draws at the new size once
    // the canvas scrolls back into view.
    it('sizes the renderer but draws nothing while the canvas is out of view', async () => {
      const fireResize = stubResizeObserver();
      const frames = captureFrames();
      const { gpuRenderer } = rendererWithClock();
      const setInView = stubIntersectionObserver();
      const { getByTestId } = render(
        <ShaderScene>
          <MeshChild />
        </ShaderScene>,
      );

      await waitFor(() => expect(getByTestId('child')).toBeInTheDocument());
      runFrames(frames, 16);
      setInView(false);
      vi.mocked(gpuRenderer.three.render).mockClear();
      vi.mocked(gpuRenderer.resize).mockClear();
      fireResize();

      expect(gpuRenderer.resize).toHaveBeenCalled();
      expect(gpuRenderer.three.render).not.toHaveBeenCalled();
    });

    // A static scene has parked its loop, so on its own it would never draw
    // again after an out-of-view resize cleared its canvas. The skipped
    // redraw asks for a frame, which the loop draws once it resumes.
    it('draws a static scene resized out of view once it is back in view', async () => {
      const fireResize = stubResizeObserver();
      const frames = captureFrames();
      const { gpuRenderer } = rendererWithClock();
      const setInView = stubIntersectionObserver();

      function StaticChild() {
        const shaderContext = useShaderContext();

        useEffect(() => shaderContext?.scheduler.setIdle(true), [shaderContext]);

        return <MeshChild />;
      }

      const { getByTestId } = render(
        <ShaderScene>
          <StaticChild />
        </ShaderScene>,
      );

      await waitFor(() => expect(getByTestId('child')).toBeInTheDocument());
      runFrames(frames, 16);
      runFrames(frames, 32);
      expect(frames).toHaveLength(0);

      setInView(false);
      fireResize();
      vi.mocked(gpuRenderer.three.render).mockClear();
      setInView(true);
      runFrames(frames, 48);

      expect(gpuRenderer.three.render).toHaveBeenCalled();
    });

    // The loop renders empty frames until a child mounts its mesh. A scene
    // paused after only those has no content frame to freeze, so a resize
    // draws nothing, even once the child's mesh is in the scene.
    it('draws nothing on a resize when the loop has drawn only empty frames', async () => {
      const fireResize = stubResizeObserver();
      const frames = captureFrames();
      const { gpuRenderer } = rendererWithClock();
      const { getByTestId, rerender } = render(
        <ShaderScene>
          <div data-testid="child" />
        </ShaderScene>,
      );

      await waitFor(() => expect(getByTestId('child')).toBeInTheDocument());
      runFrames(frames, 16);
      expect(gpuRenderer.three.render).toHaveBeenCalled();

      rerender(
        <ShaderScene paused>
          <MeshChild />
        </ShaderScene>,
      );
      vi.mocked(gpuRenderer.three.render).mockClear();
      fireResize();
      runFrames(frames, 32);

      expect(gpuRenderer.three.render).not.toHaveBeenCalled();
    });
  });

  describe('scrollPush', () => {
    // Fires a one-finger touch event at the canvas center.
    const fireTouch = (canvas: HTMLCanvasElement, type: 'touchstart' | 'touchend') => {
      const touch = new Touch({ identifier: 1, target: canvas, clientX: 500, clientY: 500 });
      const down = type === 'touchstart' ? [touch] : [];

      canvas.dispatchEvent(
        new TouchEvent(type, { touches: down, changedTouches: [touch], bubbles: true }),
      );
    };

    // A child that reads the shared cursor input into `inputs`. With
    // `votesIdle`, it also votes the scene static, so the loop can park.
    function makeReader(inputs: CursorInput[], votesIdle = false) {
      return function Reader() {
        const shaderContext = useShaderContext();

        useStaticSceneHint(votesIdle);
        if (shaderContext) inputs.push(shaderContext.getCursorInput());

        return null;
      };
    }

    // Makes a canvas report a rect the test can scroll, starting at `top`.
    function scrollable(canvas: HTMLCanvasElement, top = 0) {
      let offset = 0;

      canvas.getBoundingClientRect = () =>
        ({ left: 0, top: top + offset, width: 1000, height: 1000 }) as DOMRect;

      return (next: number) => {
        offset = next;
      };
    }

    // Renders one scene with a reader, and hands back its canvas, a way to
    // scroll it, and a frame runner on the captured animation frames.
    async function renderScene({ scrollPush, votesIdle = false }: SceneOptions = {}) {
      const frames = captureFrames();
      const inputs: CursorInput[] = [];
      const Reader = makeReader(inputs, votesIdle);
      const view = render(
        <ShaderScene scrollPush={scrollPush}>
          <Reader />
        </ShaderScene>,
      );

      await waitFor(() => expect(inputs.length).toBeGreaterThan(0));
      const canvas = view.container.querySelector('canvas')!;
      const scrollTo = scrollable(canvas);
      let now = 0;
      const runFrame = () => {
        now += 16;
        runFrames(frames, now);
      };
      const runUntilParked = () => {
        for (let frame = 0; frame < 50 && frames.length > 0; frame += 1) runFrame();
      };

      // A touch, a still frame, then a 30 pixel scroll and another frame.
      const touchAndScroll = () => {
        fireTouch(canvas, 'touchstart');
        runFrame();
        scrollTo(-30);
        runFrame();
      };

      return {
        ...view,
        Reader,
        canvas,
        frames,
        input: () => inputs.at(-1)!,
        runFrame,
        runUntilParked,
        scrollTo,
        touchAndScroll,
      };
    }

    interface SceneOptions {
      scrollPush?: boolean;
      votesIdle?: boolean;
    }

    it('pushes when a touch scrolls the page over the scene', async () => {
      const scene = await renderScene({ scrollPush: true });

      scene.touchAndScroll();

      expect(scene.input().getPush()).not.toBeNull();
    });

    it('stays off by default, and turns on without rebuilding the renderer', async () => {
      vi.mocked(createRenderer).mockClear();
      const scene = await renderScene();

      scene.touchAndScroll();
      expect(scene.input().getPush()).toBeNull();

      scene.rerender(
        <ShaderScene scrollPush>
          <scene.Reader />
        </ShaderScene>,
      );
      scene.scrollTo(0);
      scene.touchAndScroll();

      expect(scene.input().getPush()).not.toBeNull();
      expect(createRenderer).toHaveBeenCalledTimes(1);
    });

    it('wakes a parked scene when a finger lands, and parks once the fling settles', async () => {
      const scene = await renderScene({ scrollPush: true, votesIdle: true });

      scene.runUntilParked();
      expect(scene.frames).toHaveLength(0);

      fireTouch(scene.canvas, 'touchstart');
      expect(scene.frames.length).toBeGreaterThan(0);

      // The finger lifts mid-scroll, and the fling carries the canvas on
      // for a few frames, then stops.
      fireTouch(scene.canvas, 'touchend');
      for (const top of [-20, -35, -45]) {
        scene.scrollTo(top);
        scene.runFrame();
        expect(scene.frames.length).toBeGreaterThan(0);
      }
      scene.runUntilParked();

      expect(scene.input().isPushing()).toBe(false);
      expect(scene.frames).toHaveLength(0);
    });

    it('never pushes one scene from a touch on another', async () => {
      const frames = captureFrames();
      const firstInputs: CursorInput[] = [];
      const secondInputs: CursorInput[] = [];
      const FirstReader = makeReader(firstInputs);
      const SecondReader = makeReader(secondInputs);
      const { container } = render(
        <>
          <ShaderScene scrollPush>
            <FirstReader />
          </ShaderScene>
          <ShaderScene scrollPush>
            <SecondReader />
          </ShaderScene>
        </>,
      );

      await waitFor(() => expect(secondInputs.length).toBeGreaterThan(0));
      const [firstCanvas, secondCanvas] = [...container.querySelectorAll('canvas')];
      const scrollFirst = scrollable(firstCanvas!, 0);
      const scrollSecond = scrollable(secondCanvas!, 1000);

      fireTouch(firstCanvas!, 'touchstart');
      runFrames(frames, 16);
      scrollFirst(-30);
      scrollSecond(-30);
      runFrames(frames, 32);

      expect(firstInputs.at(-1)!.getPush()).not.toBeNull();
      expect(secondInputs.at(-1)!.getPush()).toBeNull();
    });

    it('ends the push when the scene pauses, so the frame after the pause pushes nothing', async () => {
      const scene = await renderScene({ scrollPush: true });

      fireTouch(scene.canvas, 'touchstart');
      scene.runFrame();
      scene.rerender(
        <ShaderScene paused scrollPush>
          <scene.Reader />
        </ShaderScene>,
      );
      // The page scrolls a long way while the loop is paused.
      scene.scrollTo(-400);
      scene.rerender(
        <ShaderScene scrollPush>
          <scene.Reader />
        </ShaderScene>,
      );
      scene.runFrame();

      expect(scene.input().getPush()).toBeNull();
    });

    it('tells a push-end subscriber when a resume ends the push', async () => {
      const scene = await renderScene({ scrollPush: true });
      const onPushEnd = vi.fn();

      scene.input().onPushEnd(onPushEnd);
      fireTouch(scene.canvas, 'touchstart');
      scene.rerender(
        <ShaderScene paused scrollPush>
          <scene.Reader />
        </ShaderScene>,
      );
      expect(onPushEnd).not.toHaveBeenCalled();
      scene.rerender(
        <ShaderScene scrollPush>
          <scene.Reader />
        </ShaderScene>,
      );

      expect(onPushEnd).toHaveBeenCalledTimes(1);
    });

    it('pushes nothing on resume from a touch that landed while the scene was paused', async () => {
      const scene = await renderScene({ scrollPush: true });

      scene.rerender(
        <ShaderScene paused scrollPush>
          <scene.Reader />
        </ShaderScene>,
      );
      fireTouch(scene.canvas, 'touchstart');
      // The page scrolls a long way under the finger while the loop is paused.
      scene.scrollTo(-400);
      scene.rerender(
        <ShaderScene scrollPush>
          <scene.Reader />
        </ShaderScene>,
      );
      scene.runFrame();

      expect(scene.input().getPush()).toBeNull();
    });
  });

  describe('strokeAt', () => {
    // A point code moves, shaped like an animation signal such as Motion's
    // MotionValue.
    const createPoint = (initial: Vector2) => {
      let value = initial;
      const listeners = new Set<(next: Vector2) => void>();

      return {
        get: () => value,
        on: (_event: 'change', listener: (next: Vector2) => void) => {
          listeners.add(listener);

          return () => listeners.delete(listener);
        },
        set: (next: Vector2) => {
          value = next;
          for (const listener of listeners) listener(next);
        },
        listenerCount: () => listeners.size,
      };
    };

    type Point = ReturnType<typeof createPoint>;

    // Renders one scene that strokes along `point`, with a child that reads
    // the shared cursor input. With `votesIdle`, the child also votes the
    // scene static, so the loop can park.
    async function renderScene(point: Point | null, { votesIdle = false } = {}) {
      const frames = captureFrames();
      const inputs: CursorInput[] = [];

      function Reader() {
        const shaderContext = useShaderContext();

        useStaticSceneHint(votesIdle);
        if (shaderContext) inputs.push(shaderContext.getCursorInput());

        return null;
      }

      const view = render(
        <ShaderScene strokeAt={point}>
          <Reader />
        </ShaderScene>,
      );

      await waitFor(() => expect(inputs.length).toBeGreaterThan(0));
      let now = 0;
      const runFrame = () => {
        now += 16;
        runFrames(frames, now);
      };
      const runUntilParked = () => {
        for (let frame = 0; frame < 50 && frames.length > 0; frame += 1) runFrame();
      };

      return { ...view, Reader, frames, input: () => inputs.at(-1)!, runFrame, runUntilParked };
    }

    it('strokes the cursor input along the point, without scrollPush', async () => {
      const point = createPoint([0.2, 0.8]);
      const scene = await renderScene(point);

      scene.runFrame();
      point.set([0.3, 0.7]);
      scene.runFrame();

      expect(scene.input().getScriptedStroke()).toEqual({
        from: [0.2, 0.8],
        to: [0.3, 0.7],
        presence: 1,
      });
    });

    it('wakes a parked scene when the point moves, and parks once it rests', async () => {
      const point = createPoint([0.2, 0.8]);
      const scene = await renderScene(point, { votesIdle: true });

      scene.runUntilParked();
      expect(scene.frames).toHaveLength(0);

      point.set([0.3, 0.7]);
      expect(scene.frames.length).toBeGreaterThan(0);
      scene.runFrame();
      expect(scene.input().getScriptedStroke()).not.toBeNull();

      scene.runUntilParked();
      expect(scene.frames).toHaveLength(0);
    });

    it('starts a fresh stroke on resume, so no segment spans the pause', async () => {
      const point = createPoint([0.2, 0.8]);
      const scene = await renderScene(point);

      scene.runFrame();
      scene.rerender(
        <ShaderScene paused strokeAt={point}>
          <scene.Reader />
        </ShaderScene>,
      );
      // The point travels a long way while the loop is paused.
      point.set([0.9, 0.1]);
      scene.rerender(
        <ShaderScene strokeAt={point}>
          <scene.Reader />
        </ShaderScene>,
      );
      scene.runFrame();
      expect(scene.input().getScriptedStroke()).toBeNull();

      point.set([0.8, 0.2]);
      scene.runFrame();
      expect(scene.input().getScriptedStroke()).toEqual({
        from: [0.9, 0.1],
        to: [0.8, 0.2],
        presence: 1,
      });
    });

    // The first tick has a delta of 0, and a reader drops a segment with no
    // time in it.
    it('strokes a move made before the first tick on the tick after', async () => {
      const point = createPoint([0.2, 0.8]);
      const scene = await renderScene(point, { votesIdle: true });

      point.set([0.3, 0.7]);
      scene.runFrame();
      expect(scene.input().getScriptedStroke()).toBeNull();

      scene.runFrame();
      expect(scene.input().getScriptedStroke()).toEqual({
        from: [0.2, 0.8],
        to: [0.3, 0.7],
        presence: 1,
      });
    });

    // The first tick after a resume has a delta of 0 too. A parked scene
    // draws no frame after it unless the scene asks for one.
    it('wakes a parked scene to stroke a move made before the first tick after a resume', async () => {
      const point = createPoint([0.2, 0.8]);
      const scene = await renderScene(point, { votesIdle: true });

      scene.runUntilParked();
      scene.rerender(
        <ShaderScene paused strokeAt={point}>
          <scene.Reader />
        </ShaderScene>,
      );
      scene.rerender(
        <ShaderScene strokeAt={point}>
          <scene.Reader />
        </ShaderScene>,
      );
      point.set([0.3, 0.7]);
      scene.runFrame();
      expect(scene.input().getScriptedStroke()).toBeNull();
      expect(scene.frames.length).toBeGreaterThan(0);

      scene.runFrame();
      expect(scene.input().getScriptedStroke()).toEqual({
        from: [0.2, 0.8],
        to: [0.3, 0.7],
        presence: 1,
      });
    });

    it('keeps the scripted stroke when only the drawing ratio changes', async () => {
      vi.stubGlobal('devicePixelRatio', 2);
      rendererWithClock();
      const point = createPoint([0.2, 0.8]);
      const scene = await renderScene(point);

      scene.runFrame();
      point.set([0.3, 0.7]);
      scene.rerender(
        <ShaderScene maxDPR={1} strokeAt={point}>
          <scene.Reader />
        </ShaderScene>,
      );
      scene.runFrame();

      expect(scene.input().getScriptedStroke()).toEqual({
        from: [0.2, 0.8],
        to: [0.3, 0.7],
        presence: 1,
      });
    });

    // A resize clears what the stroke drew, such as CursorSmudge's field,
    // so a segment that started before it would land in a fresh field.
    it('starts a fresh stroke after the canvas resizes', async () => {
      const fireResize = stubResizeObserver();
      const point = createPoint([0.2, 0.8]);
      const scene = await renderScene(point);
      const canvas = scene.container.querySelector('canvas')!;

      scene.runFrame();
      point.set([0.3, 0.7]);
      Object.defineProperty(canvas, 'clientWidth', { value: 640, configurable: true });
      fireResize();
      scene.runFrame();

      expect(scene.input().getScriptedStroke()).toBeNull();
    });

    it('lifts the stroke when the point goes, without rebuilding the renderer', async () => {
      vi.mocked(createRenderer).mockClear();
      const point = createPoint([0.2, 0.8]);
      const scene = await renderScene(point, { votesIdle: true });

      scene.runUntilParked();
      scene.rerender(
        <ShaderScene strokeAt={null}>
          <scene.Reader />
        </ShaderScene>,
      );
      point.set([0.3, 0.7]);

      expect(scene.input().isScripting()).toBe(false);
      expect(scene.frames).toHaveLength(0);
      expect(createRenderer).toHaveBeenCalledTimes(1);
    });

    it('follows a new point from where it is, and stops listening to the old one', async () => {
      const first = createPoint([0.2, 0.8]);
      const second = createPoint([0.6, 0.4]);
      const scene = await renderScene(first);

      scene.runFrame();
      scene.rerender(
        <ShaderScene strokeAt={second}>
          <scene.Reader />
        </ShaderScene>,
      );
      second.set([0.7, 0.3]);
      scene.runFrame();

      expect(scene.input().getScriptedStroke()).toEqual({
        from: [0.6, 0.4],
        to: [0.7, 0.3],
        presence: 1,
      });
      expect(first.listenerCount()).toBe(0);
      expect(second.listenerCount()).toBe(1);
    });

    it('stops listening to the point when the scene unmounts', async () => {
      const point = createPoint([0.2, 0.8]);
      const scene = await renderScene(point);

      expect(point.listenerCount()).toBe(1);
      scene.unmount();

      expect(point.listenerCount()).toBe(0);
    });
  });

  describe('presses', () => {
    function makeReader() {
      const onPress = vi.fn();
      const ready = vi.fn<(input: PressSignal) => void>();

      function Reader() {
        const input = usePress();

        useStaticSceneHint(true);
        useEffect(() => {
          ready(input);

          return input.on('press', onPress);
        }, [input]);

        return null;
      }

      const current = () => ready.mock.calls.at(-1)![0];

      return { Reader, onPress, ready, current };
    }

    it('delivers every scripted press to both readers, even at the same point in one frame', async () => {
      const controller = renderHook(usePressController).result.current;
      const first = makeReader();
      const second = makeReader();

      render(
        <ShaderScene presses={controller}>
          <first.Reader />
          <second.Reader />
        </ShaderScene>,
      );
      await waitFor(() => expect(second.ready).toHaveBeenCalled());
      controller.press();
      controller.press();
      controller.press({ x: 0.25, y: 0.75 });

      for (const reader of [first, second]) {
        expect(reader.onPress.mock.calls.flat()).toEqual([
          { x: 0.5, y: 0.5, age: 0 },
          { x: 0.5, y: 0.5, age: 0 },
          { x: 0.25, y: 0.75, age: 0 },
        ]);
        expect(reader.current().get()).toHaveLength(3);
      }
    });

    it('keeps subscriptions independent when readers share one callback', async () => {
      const controller = renderHook(usePressController).result.current;
      const { Reader, ready, current } = makeReader();
      const shared = vi.fn();

      render(
        <ShaderScene presses={controller}>
          <Reader />
        </ShaderScene>,
      );
      await waitFor(() => expect(ready).toHaveBeenCalled());
      const stopFirst = current().on('press', shared);
      const stopSecond = current().on('press', shared);

      controller.press();
      expect(shared).toHaveBeenCalledTimes(2);
      stopFirst();
      controller.press();
      expect(shared).toHaveBeenCalledTimes(3);
      stopSecond();
      controller.press();
      expect(shared).toHaveBeenCalledTimes(3);
    });

    it('keeps the newest 32 presses for three seconds and reports age in seconds', async () => {
      const controller = renderHook(usePressController).result.current;
      const { Reader, ready, current } = makeReader();

      render(
        <ShaderScene presses={controller}>
          <Reader />
        </ShaderScene>,
      );
      await waitFor(() => expect(ready).toHaveBeenCalled());
      const input = current();
      const clock = vi.spyOn(performance, 'now').mockReturnValue(100);

      controller.press({ x: 0, y: 0 });
      for (let index = 0; index < 32; index++) controller.press();
      clock.mockReturnValue(350);
      const snapshot = input.get();

      expect(snapshot).toHaveLength(32);
      expect(snapshot[0]).toEqual({ x: 0.5, y: 0.5, age: 0.25 });
      clock.mockReturnValue(3100);
      expect(input.get()).toEqual([]);
    });

    it('wakes a parked scene only for a live reader and drops presses across pauses', async () => {
      const frames = captureFrames();
      const controller = renderHook(usePressController).result.current;
      const { Reader, ready, onPress, current } = makeReader();
      const scene = (paused: boolean, reading = true) => (
        <ShaderScene paused={paused} presses={controller}>
          {reading && <Reader />}
        </ShaderScene>
      );
      const view = render(scene(true));

      await waitFor(() => expect(ready).toHaveBeenCalled());
      controller.press();
      view.rerender(scene(false));
      for (let i = 0; i < 10; i++) runFrames(frames, i * 16);
      expect(frames).toHaveLength(0);
      expect(onPress).not.toHaveBeenCalled();
      controller.press();
      expect(frames).toHaveLength(1);
      expect(onPress).toHaveBeenCalledTimes(1);
      view.rerender(scene(true));
      controller.press();
      view.rerender(scene(false, false));
      controller.press();
      view.rerender(scene(false));
      expect(current().get()).toEqual([]);
      expect(onPress).toHaveBeenCalledTimes(1);
    });

    function pointer(
      type: string,
      pointerType: string,
      clientX = 200,
      pointerId = 1,
      timeStamp = 0,
    ) {
      const event = new PointerEvent(type, {
        bubbles: true,
        pointerType,
        pointerId,
        clientX,
        clientY: 350,
        isPrimary: pointerId === 1,
      });

      Object.defineProperty(event, 'timeStamp', { value: timeStamp });
      document.body.dispatchEvent(event);
    }

    function placeCanvas(container: HTMLElement) {
      const canvas = container.querySelector('canvas')!;

      canvas.getBoundingClientRect = () => new DOMRect(100, 200, 400, 200);
    }

    it('counts mouse and pen downs through overlays, and can turn off only physical presses', async () => {
      const controller = renderHook(usePressController).result.current;
      const { Reader, ready, onPress } = makeReader();
      const view = render(
        <ShaderScene presses={controller}>
          <Reader />
        </ShaderScene>,
      );

      await waitFor(() => expect(ready).toHaveBeenCalled());
      placeCanvas(view.container);

      pointer('pointerdown', 'mouse', 99);
      pointer('pointerdown', 'mouse');
      pointer('pointerdown', 'pen', 300);
      view.rerender(
        <ShaderScene pointerPresses={false} presses={controller}>
          <Reader />
        </ShaderScene>,
      );
      pointer('pointerdown', 'mouse');
      controller.press();
      expect(onPress.mock.calls.flat()).toEqual([
        { x: 0.25, y: 0.75, age: 0 },
        { x: 0.5, y: 0.75, age: 0 },
        { x: 0.5, y: 0.5, age: 0 },
      ]);
    });

    it('accepts a quick tap only on lift, even with scroll push enabled', async () => {
      const { Reader, ready, onPress } = makeReader();
      const view = render(
        <ShaderScene scrollPush>
          <Reader />
        </ShaderScene>,
      );

      await waitFor(() => expect(ready).toHaveBeenCalled());
      placeCanvas(view.container);
      const down = () => pointer('pointerdown', 'touch');
      const up = () => pointer('pointerup', 'touch');

      down();
      // An overlaid control can consume a move before it bubbles to the window.
      document.body.addEventListener('pointermove', (event) => event.stopPropagation(), {
        once: true,
      });
      pointer('pointermove', 'touch', 240);
      up();
      down();
      document.body.dispatchEvent(new Event('scroll'));
      up();
      down();
      pointer('pointercancel', 'touch');
      up();
      down();
      pointer('pointerdown', 'touch', 220, 2);
      pointer('pointerup', 'touch', 220, 2);
      up();
      down();
      // A long hold can reach a busy main thread as two back-to-back events.
      pointer('pointerup', 'touch', 200, 1, 500);
      down();
      view.rerender(
        <ShaderScene paused scrollPush>
          <Reader />
        </ShaderScene>,
      );
      view.rerender(
        <ShaderScene scrollPush>
          <Reader />
        </ShaderScene>,
      );
      up();
      down();
      expect(onPress).not.toHaveBeenCalled();
      pointer('pointerup', 'touch', 202, 1, 100);
      expect(onPress).toHaveBeenCalledExactlyOnceWith({ x: 0.25, y: 0.75, age: 0 });
    });

    it('uses the current controller and ignores both sources while hidden or offscreen', async () => {
      const setInView = stubIntersectionObserver();
      const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
      const first = renderHook(usePressController).result.current;
      const next = renderHook(usePressController).result.current;
      const { Reader, ready, onPress } = makeReader();
      const view = render(
        <ShaderScene presses={first}>
          <Reader />
        </ShaderScene>,
      );

      await waitFor(() => expect(ready).toHaveBeenCalled());
      placeCanvas(view.container);
      setInView(false);
      first.press();
      pointer('pointerdown', 'mouse');
      visibility.mockReturnValue('hidden');
      document.dispatchEvent(new Event('visibilitychange'));
      setInView(true);
      view.rerender(
        <ShaderScene presses={next}>
          <Reader />
        </ShaderScene>,
      );
      next.press();
      pointer('pointerdown', 'mouse');
      visibility.mockReturnValue('visible');
      document.dispatchEvent(new Event('visibilitychange'));
      first.press();
      expect(onPress).not.toHaveBeenCalled();

      next.press();
      pointer('pointerdown', 'mouse');
      expect(onPress).toHaveBeenCalledTimes(2);
      expect(ready).toHaveBeenCalledTimes(1);
    });
  });
});
