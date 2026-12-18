'use client';

import Image from 'next/image';
import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react';

import {
  ShaderMonitor,
  ShaderScene,
  useAnimatableSpeed,
  useAnimatableUniform,
  useShaderContext,
  useStaticSceneHint,
} from '@camp-dev/shaders';
import { positionLocal, vec3, vec4 } from 'three/tsl';
import { Mesh, MeshBasicNodeMaterial, PlaneGeometry } from 'three/webgpu';

import { swirl } from './flow';
import { buildMaterialColor, type OctavePlan } from './graph/evaluate';
import { parseTap, tapSlug } from './graph/tap';
import type { MaterialGraph } from './graph/types';

const MATERIAL_ROOT = '/blender-probe';
const SIZE = 1024;
const MAX_DPR = 2;

interface Motion {
  speed: number;
  swirl: number;
  eddies: number;
  pace: number;
}

const DEFAULT_MOTION: Motion = { speed: 0.015, swirl: 0.06, eddies: 1.2, pace: 6 };

const MIN_WAVELENGTH_PIXELS = 2;
const REALTIME_MAX_FREQUENCY = SIZE / 2 / MIN_WAVELENGTH_PIXELS;

interface MaterialMeshProps {
  graph: MaterialGraph;
  tap: string | null;
  motion: Motion;
  comparing: boolean;
  realtime: boolean;
  onOctaves: (octaves: OctavePlan[]) => void;
}

function MaterialMesh({ graph, tap, motion, comparing, realtime, onOctaves }: MaterialMeshProps) {
  const shaderContext = useShaderContext();
  const speed = comparing ? 0 : motion.speed;
  const depthUniform = useAnimatableSpeed(speed);
  const swirlUniform = useAnimatableUniform(comparing ? 0 : motion.swirl);
  const eddiesUniform = useAnimatableUniform(motion.eddies);
  const paceUniform = useAnimatableUniform(motion.pace);

  useStaticSceneHint(speed === 0);

  useEffect(() => {
    if (!comparing || !shaderContext) return;

    depthUniform.value = 0;
    shaderContext.scheduler.requestRender();
  }, [comparing, depthUniform, shaderContext]);

  useEffect(() => {
    if (!shaderContext) return;

    const material = new MeshBasicNodeMaterial();
    const swirled = swirl(positionLocal.xy, {
      amount: swirlUniform,
      eddiesPerUnit: eddiesUniform,
      time: depthUniform.mul(paceUniform),
    });
    const objectCoordinate = vec3(swirled, depthUniform);

    material.colorNode = vec4(
      buildMaterialColor(graph, {
        tap: tap === null ? null : parseTap(tap),
        objectCoordinate,
        maxFrequency: realtime ? REALTIME_MAX_FREQUENCY : Infinity,
        onOctaves,
      }),
      1,
    );

    const mesh = new Mesh(new PlaneGeometry(2, 2), material);

    shaderContext.scene.add(mesh);
    shaderContext.scheduler.requestRender();
    document.documentElement.dataset.probeBackend = shaderContext.renderer.backend;

    return () => {
      shaderContext.scene.remove(mesh);
      try {
        material.dispose();
        mesh.geometry.dispose();
      } catch {
        return;
      }
    };
  }, [
    shaderContext,
    graph,
    tap,
    realtime,
    onOctaves,
    depthUniform,
    swirlUniform,
    eddiesUniform,
    paceUniform,
  ]);

  return null;
}

type Load =
  | { status: 'loading' }
  | { status: 'failed'; message: string }
  | { status: 'missing'; name: string }
  | { status: 'ready'; name: string; graph: MaterialGraph; materials: string[] };

function isMaterialGraph(value: unknown): value is MaterialGraph {
  return (
    typeof value === 'object' &&
    value !== null &&
    'root' in value &&
    'groups' in value &&
    'tap' in value
  );
}

function useExport(requested: string | null): Load {
  const [load, setLoad] = useState<Load>({ status: 'loading' });

  // react-doctor-disable-next-line react-doctor/no-fetch-in-effect
  useEffect(() => {
    let cancelled = false;

    async function fetchExport(): Promise<Load> {
      const indexResponse = await fetch(`${MATERIAL_ROOT}/index.json`);
      const index: unknown = indexResponse.ok ? await indexResponse.json() : [];
      const materials = Array.isArray(index)
        ? index.filter((entry): entry is string => typeof entry === 'string')
        : [];
      const name = requested ?? materials[0] ?? '';
      const graphResponse = await fetch(`${MATERIAL_ROOT}/${name}.graph.json`);
      const graph: unknown = graphResponse.ok ? await graphResponse.json() : null;

      return isMaterialGraph(graph)
        ? { status: 'ready', name, graph, materials }
        : { status: 'missing', name };
    }

    fetchExport()
      .then((result) => {
        if (!cancelled) setLoad(result);
      })
      .catch((error: unknown) => {
        if (!cancelled) setLoad({ status: 'failed', message: String(error) });
      });

    return () => {
      cancelled = true;
    };
  }, [requested]);

  return load;
}

type View = 'tsl' | 'difference';

const pageStyle: CSSProperties = {
  minHeight: '100vh',
  padding: 24,
  background: '#111',
  color: '#ddd',
  font: '14px/1.5 system-ui, sans-serif',
};

function MaterialScene({
  monitor,
  onFirstPaint,
  ...meshProps
}: MaterialMeshProps & { monitor: boolean; onFirstPaint: () => void }) {
  return (
    <ShaderScene gamut="srgb" maxDPR={MAX_DPR} onFirstPaint={onFirstPaint}>
      <MaterialMesh {...meshProps} />
      {monitor && <ShaderMonitor />}
    </ShaderScene>
  );
}

function RealtimeControls({
  realtime,
  octaves,
  onRealtimeChange,
}: {
  realtime: boolean;
  octaves: OctavePlan[];
  onRealtimeChange: (realtime: boolean) => void;
}) {
  return (
    <div style={{ marginTop: 8 }}>
      <label>
        <input
          checked={realtime}
          onChange={(event) => onRealtimeChange(event.target.checked)}
          type="checkbox"
        />{' '}
        Realtime (drop octaves finer than {MIN_WAVELENGTH_PIXELS} pixels)
      </label>
      {realtime && octaves.length > 0 && (
        <ul style={{ margin: '4px 0 0', paddingLeft: 20, color: '#999' }}>
          {octaves.map(({ node, kept, total }) => (
            <li key={node}>
              {node}: {kept} of {total} octaves
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const SLIDERS: Array<{
  key: keyof Motion;
  label: string;
  min: number;
  max: number;
  step: number;
  unit: string;
}> = [
  { key: 'speed', label: 'Speed', min: 0.005, max: 0.3, step: 0.005, unit: 'units/s' },
  { key: 'swirl', label: 'Swirl', min: 0, max: 1, step: 0.01, unit: 'units' },
  { key: 'eddies', label: 'Eddies', min: 0.25, max: 4, step: 0.05, unit: 'per unit' },
  { key: 'pace', label: 'Flow pace', min: 0, max: 20, step: 0.5, unit: 'x drift' },
];

function MotionControls({
  animate,
  motion,
  onAnimateChange,
  onMotionChange,
}: {
  animate: boolean;
  motion: Motion;
  onAnimateChange: (animate: boolean) => void;
  onMotionChange: (motion: Motion) => void;
}) {
  return (
    <div style={{ display: 'grid', gap: 6, marginTop: 8 }}>
      <label>
        <input
          checked={animate}
          onChange={(event) => onAnimateChange(event.target.checked)}
          type="checkbox"
        />{' '}
        Animate
      </label>
      {SLIDERS.map(({ key, label, min, max, step, unit }) => (
        <label key={key} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <span style={{ width: 72 }}>{label}</span>
          <input
            max={max}
            min={min}
            onChange={(event) => onMotionChange({ ...motion, [key]: Number(event.target.value) })}
            step={step}
            type="range"
            value={motion[key]}
          />
          {motion[key]} {unit}
        </label>
      ))}
    </div>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <figure style={{ margin: 0 }}>
      <figcaption style={{ marginBottom: 8, color: '#999' }}>{title}</figcaption>
      {children}
    </figure>
  );
}

function TslPanel({
  canvas,
  reference,
  size,
  ready,
  view,
  onViewChange,
  children,
}: {
  canvas: ReactNode;
  reference: string;
  size: number;
  ready: boolean;
  view: View;
  onViewChange: (view: View) => void;
  children: ReactNode;
}) {
  const [gain, setGain] = useState(8);

  return (
    <Panel title={view === 'tsl' ? 'TSL (live)' : `Difference x${gain} (black is a match)`}>
      <div
        data-probe-ready={ready || undefined}
        style={{
          position: 'relative',
          width: size,
          height: size,
          isolation: 'isolate',
          filter: view === 'difference' ? `brightness(${gain})` : undefined,
        }}
      >
        {canvas}
        {view === 'difference' && (
          <Image
            alt=""
            height={size}
            src={reference}
            style={{ position: 'absolute', inset: 0, mixBlendMode: 'difference' }}
            width={size}
          />
        )}
      </div>
      <div style={{ display: 'flex', gap: 12, marginTop: 8 }}>
        <label>
          <input
            checked={view === 'tsl'}
            name="probe-view"
            onChange={() => onViewChange('tsl')}
            type="radio"
          />{' '}
          TSL
        </label>
        <label>
          <input
            checked={view === 'difference'}
            name="probe-view"
            onChange={() => onViewChange('difference')}
            type="radio"
          />{' '}
          Difference
        </label>
        <label>
          Gain{' '}
          <select onChange={(event) => setGain(Number(event.target.value))} value={gain}>
            {[1, 8, 32, 128].map((option) => (
              <option key={option} value={option}>
                x{option}
              </option>
            ))}
          </select>
        </label>
      </div>
      {children}
    </Panel>
  );
}

const subscribeNever = () => () => undefined;

function LoadedProbe({
  load,
  params,
  size,
}: {
  load: Extract<Load, { status: 'ready' }>;
  params: URLSearchParams;
  size: number;
}) {
  const [ready, setReady] = useState(false);
  const [view, setView] = useState<View>('tsl');
  const [animate, setAnimate] = useState(false);
  const [motion, setMotion] = useState(DEFAULT_MOTION);
  const [realtime, setRealtime] = useState(true);
  const [octaves, setOctaves] = useState<OctavePlan[]>([]);
  const { name, graph, materials } = load;
  const tap = params.get('tap');
  const stem = tap === null ? name : `${name}@${tapSlug(tap)}`;
  const reference = `${MATERIAL_ROOT}/${stem}.reference.png`;
  const captureView = params.get('view') === 'tsl';
  const comparing = captureView || view === 'difference';
  const canvas = (
    <MaterialScene
      comparing={comparing}
      graph={graph}
      monitor={!captureView}
      motion={animate ? motion : { ...motion, speed: 0 }}
      onFirstPaint={() => setReady(true)}
      onOctaves={setOctaves}
      realtime={realtime && !comparing}
      tap={tap}
    />
  );

  if (captureView) {
    return (
      <div
        data-probe-canvas
        data-probe-ready={ready || undefined}
        style={{ position: 'relative', width: size, height: size }}
      >
        {canvas}
      </div>
    );
  }

  return (
    <main style={pageStyle}>
      <h1 style={{ margin: '0 0 4px', fontSize: 20 }}>{graph.material}</h1>
      <p style={{ margin: '0 0 16px', color: '#999' }}>
        Exported from Blender {graph.blender}. Both sides show the color the graph feeds the
        Principled BSDF&apos;s Base Color, on a plane through the object&apos;s origin, with no
        lighting.{tap !== null && ` Tapped at ${tap}.`}{' '}
        {materials.map((other) => (
          <a href={`?material=${other}`} key={other} style={{ color: '#9cf', marginRight: 8 }}>
            {other}
          </a>
        ))}
      </p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 24 }}>
        <Panel title="Blender (Cycles, emission, Standard view)">
          <Image
            alt={`Blender's render of ${graph.material}`}
            height={size}
            src={reference}
            style={{ display: 'block' }}
            width={size}
          />
        </Panel>
        <TslPanel
          canvas={canvas}
          onViewChange={setView}
          ready={ready}
          reference={reference}
          size={size}
          view={view}
        >
          <MotionControls
            animate={animate}
            motion={motion}
            onAnimateChange={setAnimate}
            onMotionChange={setMotion}
          />
          <RealtimeControls octaves={octaves} onRealtimeChange={setRealtime} realtime={realtime} />
        </TslPanel>
        <Panel title="Lit in Blender, for context (not ported)">
          <Image
            alt={`${graph.material} lit in Blender`}
            height={size / 2}
            src={`${MATERIAL_ROOT}/${name}.lit.jpg`}
            style={{ display: 'block' }}
            width={size / 2}
          />
        </Panel>
      </div>
    </main>
  );
}

export default function ProbeScene() {
  const search = useSyncExternalStore(
    subscribeNever,
    () => window.location.search,
    () => '',
  );
  const pixelRatio = useSyncExternalStore(
    subscribeNever,
    () => window.devicePixelRatio,
    () => 1,
  );
  const params = useMemo(() => new URLSearchParams(search), [search]);
  const load = useExport(params.get('material'));

  if (load.status === 'loading') return <main style={pageStyle}>Loading the export...</main>;
  if (load.status === 'failed') {
    return <main style={pageStyle}>Loading the export failed: {load.message}</main>;
  }
  if (load.status === 'missing') {
    return (
      <main style={pageStyle}>
        No export named {`"${load.name}"`} in public{MATERIAL_ROOT}. Run blender/export_material.py,
        as this route&apos;s README describes.
      </main>
    );
  }

  return <LoadedProbe load={load} params={params} size={SIZE / Math.min(pixelRatio, MAX_DPR)} />;
}
