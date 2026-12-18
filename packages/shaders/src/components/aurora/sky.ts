export const STEP_COUNT = 60;

export const RAY_Y_AT_BOTTOM = -0.03;
export const RAY_Y_AT_TOP = 1;

export const FOCAL_LENGTH = 1.064;

export const RAY_ORIGIN = 5.5;

export const FIRST_SLICE = 0.8;

export const SLICE_SPREAD = 0.002;
export const SLICE_CURVE = 1.4;

export const HORIZON_BEND = 2;
export const BEND_OFFSET = 0.4;

export interface SkyPatch {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

function samplePoint(u: number, v: number, aspect: number, stepIndex: number) {
  const rayX = (u - 0.5) * 2 * aspect;
  const rayY = v * (RAY_Y_AT_TOP - RAY_Y_AT_BOTTOM) + RAY_Y_AT_BOTTOM;
  const length = Math.hypot(rayX, rayY, FOCAL_LENGTH);
  const distance =
    (SLICE_SPREAD * stepIndex ** SLICE_CURVE + FIRST_SLICE) /
    (HORIZON_BEND * (rayY / length) + BEND_OFFSET);

  return [
    RAY_ORIGIN + (rayX / length) * distance,
    RAY_ORIGIN + (FOCAL_LENGTH / length) * distance,
  ] as const;
}

const PIXELS_PER_EDGE = 129;

const PATCH_MARGIN = 0.002;

export function skyPatch(aspect: number): SkyPatch {
  const patch: SkyPatch = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };

  for (let pixel = 0; pixel < PIXELS_PER_EDGE; pixel += 1) {
    const u = pixel / (PIXELS_PER_EDGE - 1);

    for (const v of [0, 1]) {
      for (const stepIndex of [0, STEP_COUNT - 1]) {
        const [x, z] = samplePoint(u, v, aspect, stepIndex);

        patch.minX = Math.min(patch.minX, x);
        patch.maxX = Math.max(patch.maxX, x);
        patch.minZ = Math.min(patch.minZ, z);
        patch.maxZ = Math.max(patch.maxZ, z);
      }
    }
  }

  const marginX = (patch.maxX - patch.minX) * PATCH_MARGIN;
  const marginZ = (patch.maxZ - patch.minZ) * PATCH_MARGIN;

  return {
    minX: patch.minX - marginX,
    maxX: patch.maxX + marginX,
    minZ: patch.minZ - marginZ,
    maxZ: patch.maxZ + marginZ,
  };
}

const MAX_FIELD_SIDE = 4096;

export function fieldTextureSize(
  { minX, maxX, minZ, maxZ }: SkyPatch,
  pixelWidth: number,
  pixelHeight: number,
  density: number,
): { width: number; height: number } {
  const spanX = maxX - minX;
  const spanZ = maxZ - minZ;
  const texelCount = pixelWidth * pixelHeight * density ** 2;
  const texelSide = Math.sqrt((spanX * spanZ) / texelCount);
  const texelsAcross = (span: number) =>
    Math.min(Math.max(Math.round(span / texelSide), 1), MAX_FIELD_SIDE);

  return { width: texelsAcross(spanX), height: texelsAcross(spanZ) };
}
