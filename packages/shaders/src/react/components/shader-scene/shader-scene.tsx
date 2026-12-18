'use client';

import {
  type CSSProperties,
  type ReactNode,
  type RefObject,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { OrthographicCamera, Scene } from 'three';

import {
  createOutputStage,
  createPauseWatcher,
  createRenderer,
  CursorInput,
  FrameScheduler,
  type GpuRenderer,
  holdRendererClock,
  type OutputStage,
  resetRendererClock,
  type SchedulerTick,
  type StrokePoint,
  type Vector2,
} from '../../../engine.js';
import { createCanvasSize, type ResizeSignal } from '../../../inputs/canvas-size/canvas-size.js';
import { type PressController, PressInput } from '../../../inputs/press-input/press-input.js';
import { ShaderContext, type ShaderContextValue } from '../../context/shader-context.js';
import { ShadersError } from '../../errors/shaders-error.js';
import type { AnimatableSignal } from '../../hooks/animatable-signal/animatable-signal.js';
import {
  type GamutPreference,
  useDisplayGamut,
} from '../../hooks/use-display-gamut/use-display-gamut.js';
import { PressContext } from '../../hooks/use-press/use-press.js';
import { onBoxResize } from '../../hooks/use-resize/use-resize.js';
import { PosterContext } from '../shader-poster/poster-context.js';

const qualityCaps = { high: 2, balanced: 1.5, eco: 1 };

export interface ShaderSceneProps {
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  quality?: 'high' | 'balanced' | 'eco';
  maxDPR?: number;
  maxFPS?: number;
  gamut?: GamutPreference;
  onFirstPaint?: () => void;
  onError?: (error: ShadersError) => void;
  paused?: boolean;
  scrollPush?: boolean;
  strokeAt?: AnimatableSignal<Vector2> | null;
  presses?: PressController | null;
  pointerPresses?: boolean;
}

const defaultStyle: CSSProperties = {
  position: 'absolute',
  inset: 0,
  display: 'block',
  width: '100%',
  height: '100%',
};

export function ShaderScene({
  children,
  className,
  style,
  quality = 'high',
  maxDPR = qualityCaps[quality],
  maxFPS,
  gamut = 'auto',
  onFirstPaint,
  onError,
  paused = false,
  scrollPush = false,
  strokeAt = null,
  presses = null,
  pointerPresses = true,
}: ShaderSceneProps) {
  const resolvedGamut = useDisplayGamut(gamut);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [shaderContext, setShaderContext] = useState<
    (ShaderContextValue & { pressInput: PressInput }) | null
  >(null);
  const onFirstPaintRef = useRef(onFirstPaint);
  const onErrorRef = useRef(onError);
  const errorFiredRef = useRef(false);
  const pausedProp = useLiveProp(paused, applyPaused);
  const maxDPRProp = useLiveProp(maxDPR, applyMaxDPR);
  const maxFPSProp = useLiveProp(maxFPS, applyMaxFPS);
  const scrollPushProp = useLiveProp(scrollPush, applyScrollPush);
  const pointerPressesProp = useLiveProp(pointerPresses, applyPointerPresses);
  const pressesProp = useLiveProp(presses, applyPresses);
  const strokeAtProp = useLiveProp(strokeAt, applyStrokeAt);
  const posterControls = useContext(PosterContext);

  useEffect(() => {
    onFirstPaintRef.current = onFirstPaint;
  }, [onFirstPaint]);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  useEffect(() => {
    const canvas = canvasRef.current;

    if (!canvas) return;

    let cancelled = false;
    let cleanup: (() => void) | null = null;
    let firstPaintRaf: number | null = null;

    const signalFirstPaint = () => {
      firstPaintRaf = requestAnimationFrame(() => {
        firstPaintRaf = null;
        if (!cancelled) {
          posterControls?.setShaderPainted(true);
          onFirstPaintRef.current?.();
        }
      });
    };

    const setup = async () => {
      try {
        const renderer = await createRenderer(canvas, {
          gamut: resolvedGamut,
          get maxDPR() {
            return maxDPRProp.get();
          },
        });

        if (cancelled) {
          renderer.dispose();

          return;
        }
        const { scene, camera } = createFullScreenView();
        const outputStage = createOutputStage(renderer.three, scene, camera);
        const scheduler = new FrameScheduler();
        const detachMaxFPSProp = maxFPSProp.attach(scheduler);

        const frameRenderer = createFrameRenderer(
          renderer,
          scene,
          outputStage,
          scheduler,
          signalFirstPaint,
        );

        scheduler.add(frameRenderer.render);
        scheduler.start();

        const pressInput = new PressInput(
          () => scheduler.requestRender(),
          (record, gesture) => {
            const cursor: CursorInput = cursorInput.get();

            return cursor.listenForPresses(record, gesture);
          },
        );
        const stopPressPause = scheduler.onPauseChange(pressInput.setPaused);
        const detachPresses = pressesProp.attach(pressInput);
        const pausedClock = holdClockWhilePaused(renderer, scheduler);
        const canvasWatch = watchCanvas(
          canvas,
          renderer,
          scheduler,
          createRedrawer(frameRenderer, pausedClock, outputStage),
        );

        const detachPausedProp = pausedProp.attach(canvasWatch);
        const detachMaxDPRProp = maxDPRProp.attach(canvasWatch);
        const cursorInput = createLazyCursorInput(canvas, scheduler, canvasWatch.canvasSize);
        const detachPointerPresses = pointerPressesProp.attach(pressInput);
        const detachScrollPushProp = scrollPushProp.attach(cursorInput);
        const detachStrokeAtProp = strokeAtProp.attach(cursorInput);

        cleanup = () => {
          detachMaxFPSProp();
          detachPausedProp();
          detachMaxDPRProp();
          detachScrollPushProp();
          detachStrokeAtProp();
          detachPresses();
          detachPointerPresses();
          stopPressPause();
          pressInput.setPaused(true);
          pausedClock.stop();
          canvasWatch.stop();
          cursorInput.dispose();
          scheduler.dispose();
          outputStage.dispose();
          renderer.dispose();
        };

        setShaderContext({
          renderer,
          scene,
          camera,
          scheduler,
          registerOverlay: outputStage.registerOverlay,
          registerResample: outputStage.registerResample,
          registerPrePass: outputStage.registerPrePass,
          getCursorInput: cursorInput.get,
          pressInput,
          canvasSize: canvasWatch.canvasSize,
          timeGpu: outputStage.timeGpu,
        });
      } catch (caughtError) {
        if (cancelled) return;
        reportInitFailure(caughtError, errorFiredRef, onErrorRef);
      }
    };

    void setup();

    return () => {
      cancelled = true;
      if (firstPaintRaf !== null) {
        cancelAnimationFrame(firstPaintRaf);
        firstPaintRaf = null;
      }
      cleanup?.();
      cleanup = null;
      setShaderContext(null);
      posterControls?.setShaderPainted(false);
    };
  }, [
    maxDPRProp,
    resolvedGamut,
    posterControls,
    pausedProp,
    maxFPSProp,
    scrollPushProp,
    strokeAtProp,
    pressesProp,
    pointerPressesProp,
  ]);

  const content: ReactNode = shaderContext ? (
    <ShaderContext.Provider value={shaderContext}>
      <PressContext.Provider value={shaderContext.pressInput}>{children}</PressContext.Provider>
    </ShaderContext.Provider>
  ) : null;

  return (
    <div className={className} style={{ ...defaultStyle, ...style }}>
      <canvas ref={canvasRef} style={{ width: '100%', height: '100%', display: 'block' }} />
      {content}
    </div>
  );
}

interface LiveProp<Target, Value> {
  get: () => Value;
  attach: (target: Target) => () => void;
}

function useLiveProp<Target, Value>(
  value: Value,
  apply: (target: Target, value: Value) => void,
): LiveProp<Target, Value> {
  const valueRef = useRef(value);
  const targetRef = useRef<Target | null>(null);

  useEffect(() => {
    valueRef.current = value;
    if (targetRef.current !== null) apply(targetRef.current, value);
  }, [value, apply]);

  return useMemo(
    () => ({
      get: () => valueRef.current,
      attach(target) {
        apply(target, valueRef.current);
        targetRef.current = target;

        return () => {
          targetRef.current = null;
        };
      },
    }),
    [apply],
  );
}

const applyPaused = (canvasWatch: CanvasWatch, paused: boolean) => canvasWatch.setPaused(paused);

const applyMaxDPR = (canvasWatch: CanvasWatch) => canvasWatch.refreshPixelRatio();

const applyMaxFPS = (scheduler: FrameScheduler, maxFPS: number | undefined) =>
  scheduler.setMaxFPS(maxFPS);

const applyScrollPush = (cursorInput: LazyCursorInput, scrollPush: boolean) =>
  cursorInput.setScrollPush(scrollPush);

const applyPointerPresses = (input: PressInput, enabled: boolean) =>
  input.setPointerPresses(enabled);

const applyPresses = (input: PressInput, controller: PressController | null) =>
  input.setController(controller);

const applyStrokeAt = (cursorInput: LazyCursorInput, strokeAt: StrokePoint | null) =>
  cursorInput.setStrokePoint(strokeAt);

function createFullScreenView(): { scene: Scene; camera: OrthographicCamera } {
  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 10);

  camera.position.z = 1;

  return { scene, camera };
}

interface FrameRenderer {
  render: () => void;
  hasRenderedContent: () => boolean;
}

function createFrameRenderer(
  renderer: GpuRenderer,
  scene: Scene,
  outputStage: OutputStage,
  scheduler: FrameScheduler,
  onFirstContentFrame: () => void,
): FrameRenderer {
  let firstPaintSignaled = false;

  const render = () => {
    const hasContent = scene.children.length > 0 || outputStage.hasOverlays();

    if (!firstPaintSignaled && hasContent) {
      resetRendererClock(renderer.three);
      scheduler.resetPhases();
    }
    outputStage.render();

    if (!firstPaintSignaled && hasContent) {
      firstPaintSignaled = true;
      onFirstContentFrame();
    }
  };

  return { render, hasRenderedContent: () => firstPaintSignaled };
}

function holdClockWhilePaused(
  renderer: GpuRenderer,
  scheduler: FrameScheduler,
): { restore: () => void; stop: () => void } {
  let restoreHeldClock: (() => void) | null = null;

  const stop = scheduler.onPauseChange((nowPaused) => {
    if (nowPaused) {
      restoreHeldClock = holdRendererClock(renderer.three);

      return;
    }
    restoreHeldClock?.();
    restoreHeldClock = null;
  });

  return { restore: () => restoreHeldClock?.(), stop };
}

function createRedrawer(
  frameRenderer: FrameRenderer,
  pausedClock: { restore: () => void },
  outputStage: OutputStage,
): () => void {
  return () => {
    if (!frameRenderer.hasRenderedContent()) return;
    pausedClock.restore();
    outputStage.render();
  };
}

interface CanvasWatch {
  canvasSize: ResizeSignal;
  setPaused: (paused: boolean) => void;
  refreshPixelRatio: () => void;
  stop: () => void;
}

function watchCanvas(
  canvas: HTMLCanvasElement,
  renderer: GpuRenderer,
  scheduler: FrameScheduler,
  redraw: () => void,
): CanvasWatch {
  const canvasSize = createCanvasSize(canvas, () => onCanvasChange());
  let loopPaused = false;
  const stopWatchingLoop = scheduler.onPauseChange((nowPaused) => {
    loopPaused = nowPaused;
  });
  const pauseWatcher = createPauseWatcher(canvas, scheduler);
  let pausedByProp = false;

  const onCanvasChange = (capChanged = false) => {
    const previousRatio = renderer.three.getPixelRatio();

    renderer.resize();
    const ratioChanged = previousRatio !== renderer.three.getPixelRatio();

    if (capChanged && !ratioChanged) return;
    canvasSize.update(ratioChanged);
    if (loopPaused && !pausedByProp) {
      scheduler.requestRender();

      return;
    }
    redraw();
  };
  const resizeObserver = new ResizeObserver(() => onCanvasChange());

  resizeObserver.observe(canvas);

  return {
    canvasSize: canvasSize.signal,
    refreshPixelRatio: () => onCanvasChange(true),
    setPaused(paused) {
      pausedByProp = paused;
      pauseWatcher.setPaused(paused);
    },
    stop() {
      pauseWatcher.dispose();
      stopWatchingLoop();
      resizeObserver.disconnect();
      canvasSize.dispose();
    },
  };
}

interface LazyCursorInput {
  get: () => CursorInput;
  setScrollPush: (enabled: boolean) => void;
  setStrokePoint: (point: StrokePoint | null) => void;
  dispose: () => void;
}

function createLazyCursorInput(
  canvas: HTMLCanvasElement,
  scheduler: FrameScheduler,
  canvasSize: ResizeSignal,
): LazyCursorInput {
  let cursorInput: CursorInput | null = null;
  let scrollPush = false;
  let strokePoint: StrokePoint | null = null;
  let stopWatchingPoint: (() => void) | null = null;

  const tick = ({ delta }: SchedulerTick) => {
    if ((!scrollPush && !strokePoint) || !cursorInput) return;
    cursorInput.tick(delta);
    if (cursorInput.isPushing() || (strokePoint && delta === 0)) scheduler.requestRender();
  };

  const restartScriptedStroke = () => {
    if (strokePoint) cursorInput?.setStrokePoint(strokePoint);
  };

  const stopWatchingPause = scheduler.onPauseChange((paused) => {
    if (paused || !cursorInput) return;
    if (scrollPush) {
      cursorInput.setScrollPush(false);
      cursorInput.setScrollPush(true);
    }
    restartScriptedStroke();
  });

  const stopWatchingSize = onBoxResize(canvasSize, restartScriptedStroke);

  return {
    get: () => {
      if (cursorInput) return cursorInput;
      cursorInput = new CursorInput({ element: canvas });
      cursorInput.setScrollPush(scrollPush);
      cursorInput.setStrokePoint(strokePoint);
      cursorInput.onPushStart(() => scheduler.requestRender());
      scheduler.add(tick);

      return cursorInput;
    },
    setScrollPush: (enabled) => {
      scrollPush = enabled;
      cursorInput?.setScrollPush(enabled);
    },
    setStrokePoint: (point) => {
      stopWatchingPoint?.();
      strokePoint = point;
      stopWatchingPoint = point?.on('change', () => scheduler.requestRender()) ?? null;
      cursorInput?.setStrokePoint(point);
    },
    dispose: () => {
      stopWatchingPoint?.();
      stopWatchingPause();
      stopWatchingSize();
      scheduler.remove(tick);
      cursorInput?.dispose();
    },
  };
}

function reportInitFailure(
  caughtError: unknown,
  errorFiredRef: RefObject<boolean>,
  onErrorRef: RefObject<((error: ShadersError) => void) | undefined>,
): void {
  const message = caughtError instanceof Error ? caughtError.message : String(caughtError);
  const matterError = new ShadersError('renderer-init', message, { cause: caughtError });

  if (process.env.NODE_ENV !== 'production') {
    console.error('[ShaderScene] renderer init failed:', matterError);
  }
  if (errorFiredRef.current) return;
  errorFiredRef.current = true;
  try {
    onErrorRef.current?.(matterError);
  } catch (handlerError) {
    if (process.env.NODE_ENV !== 'production') {
      console.error('[ShaderScene] onError handler threw:', handlerError);
    }
  }
}
