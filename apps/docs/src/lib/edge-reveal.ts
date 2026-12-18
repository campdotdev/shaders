interface EdgeReveal {
  direction: 'to right' | 'to bottom';
  edge: number;
  size: number;
  fade: number;
  remaining: number;
}

function round(value: number) {
  return Math.round(value * 100) / 100;
}

export function edgeRevealMask({ direction, edge, size, fade, remaining }: EdgeReveal) {
  const strength = Math.min(1, remaining / fade);

  if (strength <= 0 || edge - fade >= size) return 'none';

  return `linear-gradient(${direction}, #000 ${round(edge - fade)}px, rgb(0 0 0 / ${round(
    1 - 0.8 * strength,
  )}) ${round(edge - 0.39 * fade)}px, rgb(0 0 0 / ${round(1 - strength)}) ${round(edge)}px)`;
}
