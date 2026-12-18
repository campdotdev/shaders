export type SvgMarkup = string;

export const MARK_TILE_SIZE = 128;

export const MARK_TILE_PADDING = 16;

export const MARK_TILE_MAX_MIP_LEVEL = Math.log2(MARK_TILE_PADDING * 2);

export interface MarkBox {
  width: number;
  height: number;
}

export interface AtlasRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface MarkTile {
  markup: SvgMarkup;
  box: MarkBox;
  column: number;
  row: number;
  frame: AtlasRect;
  rect: AtlasRect;
}

export type MarkRejectionReason = 'no-svg-element' | 'no-box';

export interface MarkRejection {
  markup: SvgMarkup;
  reason: MarkRejectionReason;
}

export interface MarkTilePlan {
  width: number;
  height: number;
  tiles: readonly MarkTile[];
  entries: ReadonlyArray<MarkTile | MarkRejection>;
  rejections: readonly MarkRejection[];
}

export function planMarkTiles(markups: readonly SvgMarkup[]): MarkTilePlan {
  const boxes: Array<{ markup: SvgMarkup; box: MarkBox }> = [];
  const rejections: MarkRejection[] = [];
  const placement = new Map<SvgMarkup, number | MarkRejection>();

  for (const markup of markups) {
    if (placement.has(markup)) continue;

    const read = readMarkBox(markup);

    if ('reason' in read) {
      const rejection = { markup, reason: read.reason };

      placement.set(markup, rejection);
      rejections.push(rejection);
      continue;
    }

    placement.set(markup, boxes.length);
    boxes.push({ markup, box: read.box });
  }

  const columns = Math.ceil(Math.sqrt(boxes.length));
  const rows = columns === 0 ? 0 : Math.ceil(boxes.length / columns);

  const tiles = boxes.map(({ markup, box }, index): MarkTile => {
    const column = index % columns;
    const row = Math.floor(index / columns);
    const frame = tileFrame(column, row);

    return { markup, box, column, row, frame, rect: fitBox(box, frame) };
  });

  return {
    width: columns * MARK_TILE_SIZE,
    height: rows * MARK_TILE_SIZE,
    tiles,
    entries: markups.map((markup): MarkTile | MarkRejection => {
      const placed = placement.get(markup);
      const entry = typeof placed === 'number' ? tiles[placed] : placed;

      if (entry === undefined) throw new Error('every markup was placed in the first pass');

      return entry;
    }),
    rejections,
  };
}

const SVG_OPEN_TAG = /<svg\b(?:[^>"']|"[^"]*"|'[^']*')*>/i;

const HAS_VIEW_BOX = /(?<![\w-])viewBox\s*=/;

const VIEW_BOX_ATTRIBUTE =
  /(?<![\w-])viewBox\s*=\s*(["'])\s*[-+\d.eE]+[\s,]+[-+\d.eE]+[\s,]+([-+\d.eE]+)[\s,]+([-+\d.eE]+)\s*\1/;

const WIDTH_ATTRIBUTE = /(?<![\w-])width\s*=\s*(["'])\s*([-+\d.eE]+)(?:px)?\s*\1/;
const HEIGHT_ATTRIBUTE = /(?<![\w-])height\s*=\s*(["'])\s*([-+\d.eE]+)(?:px)?\s*\1/;

function readMarkBox(markup: SvgMarkup): { box: MarkBox } | { reason: MarkRejectionReason } {
  const openTag = SVG_OPEN_TAG.exec(markup)?.[0];

  if (openTag === undefined) return { reason: 'no-svg-element' };

  const viewBox = VIEW_BOX_ATTRIBUTE.exec(openTag);
  const box = HAS_VIEW_BOX.test(openTag)
    ? toBox(viewBox?.[2], viewBox?.[3])
    : toBox(WIDTH_ATTRIBUTE.exec(openTag)?.[2], HEIGHT_ATTRIBUTE.exec(openTag)?.[2]);

  return box === null ? { reason: 'no-box' } : { box };
}

function toBox(width: string | undefined, height: string | undefined): MarkBox | null {
  const parsedWidth = Number(width);
  const parsedHeight = Number(height);

  if (!(parsedWidth > 0) || !(parsedHeight > 0)) return null;

  return { width: parsedWidth, height: parsedHeight };
}

function tileFrame(column: number, row: number): AtlasRect {
  const inner = MARK_TILE_SIZE - MARK_TILE_PADDING * 2;

  return {
    x: column * MARK_TILE_SIZE + MARK_TILE_PADDING,
    y: row * MARK_TILE_SIZE + MARK_TILE_PADDING,
    width: inner,
    height: inner,
  };
}

function fitBox(box: MarkBox, frame: AtlasRect): AtlasRect {
  const scale = frame.width / Math.max(box.width, box.height);
  const width = box.width * scale;
  const height = box.height * scale;

  return {
    x: frame.x + (frame.width - width) / 2,
    y: frame.y + (frame.height - height) / 2,
    width,
    height,
  };
}
