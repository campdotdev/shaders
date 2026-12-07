// The framework-free half of @camp-dev/shaders: TSL primitives, the renderer,
// the scheduler, and CPU color math. src/react and src/components import this
// barrel rather than the root index, which keeps the dependency direction one
// way (root -> react -> engine, root -> components -> react -> engine) and
// leaves this half extractable into its own package if a second framework
// binding ever becomes real.

export { createRenderer } from './runtime/create-renderer/create-renderer.js';
export type {
  GpuRenderer,
  GpuBackend,
  CreateRendererOptions,
} from './runtime/create-renderer/create-renderer.js';

export { CursorInput } from './inputs/cursor-input/cursor-input.js';
export type {
  CursorInputOptions,
  StrokePoint,
  Vector2,
} from './inputs/cursor-input/cursor-input.js';
export type { PushStroke } from './inputs/scroll-push/scroll-push.js';

export { colorRamp } from './primitives/color-ramp/color-ramp.js';
export type { ColorRampStop, TSLNode } from './primitives/color-ramp/color-ramp.js';

export { mixColor } from './primitives/color-space/index.js';
export type { ColorSpace, HueInterpolation } from './primitives/color-space/index.js';

// Re-exported from the ./color subpath, which is where these actually live.
// Keeping them here means no existing import breaks; new call sites in the docs
// site are pushed to the subpath by a lint rule in the root eslint config,
// because reaching color math through this barrel drags in three/webgpu.
export {
  linearChannelToSrgb,
  linearSrgbToLinearDisplayP3,
  linearSrgbToOklch,
  oklabToLinearSrgb,
  oklchInGamut,
  oklchToGamut,
  oklchToLinearSrgb,
  parseColorString,
  parseOklchString,
  srgbChannelToLinear,
} from './color.js';
export type { OutputGamut } from './color.js';

export { simplexNoise } from './primitives/noise/noise.js';

export { fractalNoise } from './primitives/fbm/fbm.js';
export type { FractalFold, FractalNoiseOptions } from './primitives/fbm/fbm.js';

export { voronoi } from './primitives/voronoi/voronoi.js';

export { voronoiCells } from './primitives/voronoi/voronoi-cells.js';
export type {
  VoronoiCellsOptions,
  VoronoiCellsResult,
} from './primitives/voronoi/voronoi-cells.js';

export { MAX_BLOBS, metaballs } from './primitives/metaballs/metaballs.js';
export type { MetaballsOptions, MetaballsResult } from './primitives/metaballs/metaballs.js';

export { quantize } from './primitives/quantize/quantize.js';

export { signedDistanceFieldCircle } from './primitives/sdf-circle/sdf-circle.js';
export { signedDistanceFieldCross } from './primitives/sdf-cross/sdf-cross.js';

export { displace } from './primitives/displace/displace.js';

export { fluteSurface } from './primitives/flute-surface/flute-surface.js';
export type {
  FluteSurfaceOptions,
  FluteSurfaceResult,
} from './primitives/flute-surface/flute-surface.js';

export { cameraRay } from './primitives/camera-ray/camera-ray.js';
export type { CameraRayOptions, CameraTurn, Ray } from './primitives/camera-ray/camera-ray.js';

export { marchHeightMap } from './primitives/march-height-map/march-height-map.js';
export type {
  HeightFunction,
  MarchHeightMapOptions,
  MarchHeightMapResult,
} from './primitives/march-height-map/march-height-map.js';

// The strand primitives. createStrandGeometry is the first primitive that is
// geometry, and extrudeStrand the first that runs in the vertex stage (ADR
// 0008).
export { createStrandGeometry } from './primitives/strand/create-strand-geometry.js';
export type { StrandGeometryOptions } from './primitives/strand/create-strand-geometry.js';
export { strandAttributes } from './primitives/strand/strand-attributes.js';
export type { StrandAttributes } from './primitives/strand/strand-attributes.js';
export { extrudeStrand } from './primitives/strand/extrude-strand.js';
export type {
  ExtrudeStrandOptions,
  ExtrudeStrandResult,
  StrandPath,
} from './primitives/strand/extrude-strand.js';
export { MIN_STRAND_HALF_WIDTH, strandProfile } from './primitives/strand/strand-profile.js';
export { ribbonPath } from './primitives/strand/ribbon-path.js';
export type { RibbonPathOptions, RibbonPathResult } from './primitives/strand/ribbon-path.js';

export { travelingPulse } from './primitives/traveling-pulse/traveling-pulse.js';
export type { TravelingPulseOptions } from './primitives/traveling-pulse/traveling-pulse.js';

export { cursorRipple } from './primitives/cursor-ripple/cursor-ripple.js';
export type { CursorRippleOptions } from './primitives/cursor-ripple/cursor-ripple.js';

export { elapsedTime } from './primitives/time/time.js';

export { holdRendererClock, resetRendererClock } from './runtime/clock/reset-clock.js';

export { grain } from './primitives/grain/grain.js';
export { stableHash, stableHashUint } from './primitives/stable-hash/stable-hash.js';

export { dither } from './primitives/dither/dither.js';
export { ditherThreshold } from './primitives/dither-pattern/dither-pattern.js';
export type { DitherPattern } from './primitives/dither-pattern/dither-pattern.js';

export {
  setReducedMotionPolicy,
  getReducedMotionPolicy,
  getReducedMotionTimeScale,
  createReducedMotionWatcher,
} from './runtime/reduced-motion/reduced-motion.js';
export type {
  ReducedMotionPolicy,
  ReducedMotionWatcher,
} from './runtime/reduced-motion/reduced-motion.js';

export { createVisibilityWatcher } from './runtime/visibility/visibility.js';
export type { VisibilityWatcher } from './runtime/visibility/visibility.js';

export { createIntersectionWatcher } from './runtime/intersection/intersection.js';
export type { IntersectionWatcher } from './runtime/intersection/intersection.js';

export { FrameScheduler } from './runtime/frame-scheduler/frame-scheduler.js';

export { createOutputStage } from './runtime/output-stage/output-stage.js';
export type { TimeGpu } from './runtime/gpu-timer/gpu-timer.js';
export type {
  OutputStage,
  PostProcessTransform,
  PrePass,
  Resample,
  Sampler,
  Slot,
  UvTransform,
} from './runtime/output-stage/output-stage.js';

export { createWaveField, dampingForLifetime } from './runtime/wave-field/wave-field.js';
export type {
  WaveField,
  WaveFieldStroke,
  WaveFieldTuning,
} from './runtime/wave-field/wave-field.js';

export { createTexturePass } from './runtime/texture-pass/texture-pass.js';
export type { TexturePass, TexturePassOptions } from './runtime/texture-pass/texture-pass.js';

export { createPauseWatcher } from './runtime/pause-watcher/pause-watcher.js';
export type { PauseWatcher } from './runtime/pause-watcher/pause-watcher.js';
export type {
  SchedulerTick,
  SchedulerClient,
  SchedulerStage,
} from './runtime/frame-scheduler/frame-scheduler.js';
