import { edgeRevealMask } from '@/lib/edge-reveal';

export const SCRUB_DISTANCE_VH = 50;

const HERO_RATIO = 1636 / 696;
const DEMO_RATIO = 3 / 2;

export const FRAME_INSET = 14;
export const FRAME_RADIUS_START = 24;
const FRAME_RADIUS_END = 12;
const SCENE_MAX_WIDTH = 896;

export const PANEL_WIDTH = 288;
const COLUMN_GAP = 16;

export const PANEL_FADE = 160;

export const FLOW_MEDIA = '(width < 55rem), (prefers-reduced-motion: reduce)';

export interface Measure {
  width: number;
  canPin: boolean;
}

export interface Layout {
  pinned: boolean;
  width: number;
  heroSceneHeight: number;
  frameEnd: { x: number; width: number; sceneHeight: number };
  panel: { x: number; width: number };
}

export function computeLayout({ width, canPin }: Measure): Layout {
  const columnWidth = Math.min(SCENE_MAX_WIDTH, width - COLUMN_GAP - PANEL_WIDTH);
  const sceneHeight = columnWidth / DEMO_RATIO;
  const x = (width - (columnWidth + COLUMN_GAP + PANEL_WIDTH)) / 2;

  return {
    pinned: canPin,
    width,
    heroSceneHeight: (width - 2 * FRAME_INSET) / HERO_RATIO,
    frameEnd: { x, width: columnWidth, sceneHeight },
    panel: { x: x + columnWidth + COLUMN_GAP, width: PANEL_WIDTH },
  };
}

interface Frame {
  x: number;
  width: number;
  sceneHeight: number;
  inset: number;
  radius: number;
  panelX: number;
  panelHeight: number;
  panelMask: string;
}

function lerp(from: number, to: number, t: number) {
  return from + (to - from) * t;
}

export function easeOut(t: number) {
  const clamped = Math.min(1, Math.max(0, t));

  return 1 - (1 - clamped) ** 2;
}

export function scrubAt(layout: Layout, progress: number): Frame {
  const morph = easeOut(progress);
  const { frameEnd, panel } = layout;
  const x = lerp(0, frameEnd.x, morph);
  const width = lerp(layout.width, frameEnd.width, morph);
  const panelX = x + width + COLUMN_GAP;
  const sceneHeight = lerp(layout.heroSceneHeight, frameEnd.sceneHeight, morph);
  const inset = lerp(FRAME_INSET, 0, morph);
  const panelHeight = sceneHeight + 2 * inset;

  return {
    x,
    width,
    sceneHeight,
    inset,
    radius: lerp(FRAME_RADIUS_START, FRAME_RADIUS_END, morph),
    panelX,
    panelHeight,
    panelMask: edgeRevealMask({
      direction: 'to right',
      edge: layout.width - panelX,
      size: panel.width,
      fade: PANEL_FADE,
      remaining: panelX - panel.x,
    }),
  };
}
