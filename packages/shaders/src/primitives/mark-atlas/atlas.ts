import { CanvasTexture, DataTexture, type Texture } from 'three';

import type { MarkBox, MarkTilePlan, SvgMarkup } from './plan.js';

let placeholder: Texture | null = null;

export function getMarkAtlasPlaceholder(): Texture {
  if (placeholder === null) {
    placeholder = new DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
    placeholder.needsUpdate = true;
  }

  return placeholder;
}

export interface MarkAtlasDecode {
  atlas: CanvasTexture;
  failed: readonly SvgMarkup[];
}

export async function decodeMarkAtlas(plan: MarkTilePlan): Promise<MarkAtlasDecode> {
  const canvas = document.createElement('canvas');

  canvas.width = plan.width;
  canvas.height = plan.height;

  const context = canvas.getContext('2d');

  if (context === null) throw new Error('DotField: could not get a 2d canvas context');

  const outcomes = await Promise.all(
    plan.tiles.map(async ({ markup, box, rect }): Promise<SvgMarkup | null> => {
      try {
        const image = await loadSvgImage(markup, box, rect.width, rect.height);

        context.drawImage(image, rect.x, rect.y, rect.width, rect.height);

        return null;
      } catch {
        return markup;
      }
    }),
  );
  const failed = outcomes.filter((markup): markup is SvgMarkup => markup !== null);

  const atlas = new CanvasTexture(canvas);

  atlas.flipY = false;

  return { atlas, failed };
}

async function loadSvgImage(
  markup: string,
  box: MarkBox,
  width: number,
  height: number,
): Promise<HTMLImageElement> {
  const svgDocument = new DOMParser().parseFromString(markup, 'image/svg+xml');
  const root = svgDocument.documentElement;

  if (!root.hasAttribute('viewBox')) {
    root.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
  }
  root.setAttribute('width', String(width));
  root.setAttribute('height', String(height));

  const sized = new XMLSerializer().serializeToString(root);
  const url = URL.createObjectURL(new Blob([sized], { type: 'image/svg+xml' }));
  const image = new Image();

  try {
    image.src = url;
    await image.decode();
  } finally {
    URL.revokeObjectURL(url);
  }

  return image;
}

const warned = new Set<string>();

export function warnMarkOnce(key: string, message: string): void {
  if (warned.has(key)) return;

  warned.add(key);
  console.warn(message);
}

export function describeMarkup(markup: SvgMarkup): string {
  const flat = markup.replace(/\s+/g, ' ').trim();

  return flat.length > 80 ? `${flat.slice(0, 77)}...` : flat;
}
