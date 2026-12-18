import { easeOut, PANEL_FADE, PANEL_WIDTH } from '@/components/home-hero/geometry';
import { edgeRevealMask } from '@/lib/edge-reveal';

const ITEM_SPAN = 0.5;

const LATEST_START = 0.5;

const FADE_SHARE = PANEL_FADE / PANEL_WIDTH;

export function revealStartAt(entry: number) {
  return Math.min(entry, LATEST_START);
}

export function revealAt(at: number, start: number | null) {
  if (start === null) return at >= 1 ? 1 : 0;

  return Math.min(1, Math.max(0, (at - start) / (1 - start)));
}

export function itemRevealAt(progress: number, index: number, count: number) {
  const stagger = count > 1 ? (1 - ITEM_SPAN) / (count - 1) : 0;

  return easeOut((progress - index * stagger) / ITEM_SPAN);
}

export function cardRevealAt(reveal: number, height: number) {
  const y = (1 - reveal) * height;

  return {
    y,
    mask: edgeRevealMask({
      direction: 'to bottom',
      edge: height - y,
      size: height,
      fade: height * FADE_SHARE,
      remaining: y,
    }),
  };
}
