import type { PushStroke, Vector2 } from '../../engine.js';

export const MAX_POINTS = 96;
const MIN_SPACING = 0.004;
const RESUME_SECONDS = 0.05;
const WIDTH_TAPER = 0.5;
const CURVE_STEPS = 4;

type Position = Vector2 | readonly [number, number];

interface Point {
  x: number;
  y: number;
}

interface Piece {
  points: Point[];
  heldAt: number;
  length: number;
  reach: number;
}

export interface PathStep {
  delta: number;
  stroke: PushStroke | null;
  rest: Vector2 | null;
  radius: number;
  decay: number;
  smoothing: number;
  aspect: number;
  disabled: boolean;
}

export interface TrailPath {
  step: (step: PathStep) => void;
  pack: (out: Float32Array) => number;
}

type Measure = (a: Point, b: Point) => number;

const between = (from: Point, to: Point, share: number): Point => ({
  x: from.x + (to.x - from.x) * share,
  y: from.y + (to.y - from.y) * share,
});

function lineLength(line: Point[], measure: Measure) {
  return line.reduce((sum, here, at) => {
    const before = line[at - 1];

    return before ? sum + measure(before, here) : sum;
  }, 0);
}

function bend(start: Point, corner: Point, end: Point): Point[] {
  return Array.from({ length: CURVE_STEPS }, (_, step) => {
    const share = step / CURVE_STEPS;

    return between(between(start, corner, share), between(corner, end, share), share);
  });
}

function round(points: Point[]): Point[] {
  const tail = points[0];
  const head = points.at(-1);

  if (!tail || !head || points.length < 3) return points;
  const middles = points.slice(1).map((after, at) => between(points[at] ?? after, after, 0.5));
  const bends = points
    .slice(1, -1)
    .flatMap((corner, at) => bend(middles[at] ?? corner, corner, middles[at + 1] ?? corner));

  return [tail, ...bends, middles.at(-1) ?? head, head];
}

function layOut(line: Point[], spacing: number, room: number, measure: Measure) {
  const length = lineLength(line, measure);
  const step = Math.max(spacing, length / Math.max(1, room - 2));
  const head = line.at(-1);
  const points = head ? [head] : [];
  const along = [0];
  let walked = 0;
  let next = step;

  for (let at = line.length - 1; at > 0; at -= 1) {
    const newer = line[at];
    const older = line[at - 1];

    if (!newer || !older) continue;
    const span = measure(newer, older);

    while (walked + span >= next && next < length - step * 0.5) {
      points.push(between(newer, older, (next - walked) / span));
      along.push(next);
      next += step;
    }
    walked += span;
  }
  const tail = line[0];

  if (tail && line.length > 1) {
    points.push(tail);
    along.push(length);
  }

  return { points, along, length };
}

function smooth(points: Point[], along: number[], length: number, smoothing: number): Point[] {
  return points.map((here, at) => {
    const from = along[at] ?? 0;
    const reach = Math.min(smoothing, from, length - from);

    if (reach <= 0) return here;
    let x = 0;
    let y = 0;
    let total = 0;

    points.forEach((neighbor, other) => {
      const weight = 1 - Math.abs((along[other] ?? 0) - from) / reach;

      if (weight <= 0) return;
      x += neighbor.x * weight;
      y += neighbor.y * weight;
      total += weight;
    });

    return { x: x / total, y: y / total };
  });
}

export function createTrailPath(): TrailPath {
  let pieces: Piece[] = [];
  let now = 0;
  let aspect = 1;
  let decay = 0;
  let radius = 0;
  let smoothing = 0;

  const distance: Measure = (a, b) => Math.hypot((a.x - b.x) * aspect, a.y - b.y);
  const point = ([x, y]: Position): Point => ({ x, y });
  const newPiece = (points: Point[], length: number): Piece => ({
    points,
    heldAt: now,
    length,
    reach: 0,
  });

  const extend = (piece: Piece, next: Point) => {
    const { points } = piece;
    const before = points.at(-2);
    const head = points.at(-1) ?? next;

    if (before && distance(before, next) < MIN_SPACING) {
      points[points.length - 1] = next;

      return distance(before, next) - distance(before, head);
    }
    points.push(next);

    return distance(head, next);
  };

  const continues = (piece: Piece | undefined, from: Position, delta: number): piece is Piece => {
    const head = piece?.points.at(-1);

    return (
      piece !== undefined &&
      head !== undefined &&
      now - delta - piece.heldAt <= RESUME_SECONDS &&
      distance(head, point(from)) < MIN_SPACING
    );
  };

  const record = (live: Piece | undefined, stroke: PushStroke, elapsed: number): Piece => {
    const to = point(stroke.to);

    if (continues(live, stroke.from, elapsed)) {
      live.length = Math.max(0, live.length + extend(live, to));

      return live;
    }
    const from = point(stroke.from);
    const piece = newPiece([from, to], distance(from, to));

    pieces.push(piece);

    return piece;
  };

  const fade = (piece: Piece) => {
    if (piece.heldAt >= now) return 1;

    return decay > 0 ? Math.max(0, 1 - (now - piece.heldAt) / decay) : 0;
  };

  const trim = ({ points, length }: Piece) => {
    let reached = 0;

    for (let at = points.length - 2; at >= 0; at -= 1) {
      const older = points[at];
      const newer = points[at + 1];

      if (!older || !newer) return;
      const span = distance(older, newer);

      if (reached + span >= length) {
        const share = span > 0 ? (length - reached) / span : 0;

        points.splice(0, at + 1, between(newer, older, share));

        return;
      }
      reached += span;
    }
  };

  const drawIn = (target: Piece, moved: boolean, elapsed: number) => {
    if (decay <= 0) {
      target.length = 0;
    } else {
      if (moved) target.reach = target.length;
      target.length = Math.max(0, target.length - (target.reach / decay) * elapsed);
    }
    trim(target);
  };

  const stretch = (nextAspect: number) => {
    const before = pieces.map(({ points }) => lineLength(points, distance));

    aspect = nextAspect;
    pieces.forEach((piece, at) => {
      const length = before[at] ?? 0;
      const share = length > 0 ? lineLength(piece.points, distance) / length : 1;

      piece.length *= share;
      piece.reach *= share;
    });
  };

  return {
    step({
      delta,
      stroke,
      rest,
      radius: nextRadius,
      decay: nextDecay,
      smoothing: nextSmoothing,
      aspect: nextAspect,
      disabled,
    }) {
      const elapsed = Math.max(0, delta);

      now += elapsed;
      if (nextAspect !== aspect) stretch(nextAspect);
      decay = Math.max(0, nextDecay);
      radius = Math.max(0, nextRadius);
      smoothing = Math.max(0, nextSmoothing);
      if (disabled) {
        pieces = rest ? [newPiece([point(rest)], 0)] : [];

        return;
      }
      const live = pieces.at(-1);
      let moved: Piece | null = null;

      if (stroke && stroke.presence > 0) {
        moved = record(live, stroke, elapsed);
        moved.heldAt = now;
      } else if (rest) {
        if (continues(live, rest, elapsed)) live.heldAt = now;
        else pieces.push(newPiece([point(rest)], 0));
      }
      for (const each of pieces) drawIn(each, each === moved, elapsed);
      pieces = pieces.filter((each) => fade(each) > 0);
    },

    pack(out) {
      const capacity = Math.min(MAX_POINTS, Math.floor(out.length / 4));
      let count = 0;
      const write = (at: Point, width: number, heat: number) => {
        out.set([at.x, 1 - at.y, width, heat], count * 4);
        count += 1;
      };
      const lines = pieces
        .slice(-Math.floor(capacity / 4))
        .map((piece) => ({ piece, line: round(piece.points) }))
        .reverse();
      const total = lines.reduce((sum, { line }) => sum + lineLength(line, distance), 0);
      const spacing = Math.max(MIN_SPACING, total / Math.max(1, capacity - 3 * lines.length));

      for (const { piece, line } of lines) {
        const room = capacity - count - 2;

        if (room < 2) break;
        const { points, along, length } = layOut(line, spacing, room, distance);
        const smoothed = smooth(points, along, length, smoothing);
        const strength = fade(piece);
        const shape = (at: number) => {
          const ahead = length > 0 ? 1 - (along[at] ?? 0) / length : 1;
          const source = smoothed[at];

          if (source) write(source, radius * ahead ** WIDTH_TAPER * strength, ahead * strength);
        };
        const head = smoothed[0];

        if (!head) continue;
        write(head, 0, 0);
        shape(0);
        if (length > 0) for (let at = 0; at < smoothed.length; at += 1) shape(at);
        else write(head, 0, 0);
      }

      return count;
    },
  };
}
