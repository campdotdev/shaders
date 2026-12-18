import {
  FloatType,
  HalfFloatType,
  LinearFilter,
  type NearestFilter,
  type UnsignedByteType,
  type WebGPURenderer,
} from 'three/webgpu';

export type TargetType = typeof UnsignedByteType | typeof HalfFloatType | typeof FloatType;

export type TargetFilter = typeof NearestFilter | typeof LinearFilter;

function hasWebGLExtension(backend: object, name: string): boolean {
  if (!('extensions' in backend)) return false;
  const extensions: unknown = backend.extensions;

  if (typeof extensions !== 'object' || extensions === null || !('has' in extensions)) return false;
  const has: unknown = extensions.has;

  return typeof has === 'function' && has.call(extensions, name) === true;
}

export function canRenderTo(
  renderer: WebGPURenderer,
  type: TargetType,
  filter: TargetFilter,
): boolean {
  const isFloat = type === FloatType;

  if (!isFloat && type !== HalfFloatType) return true;
  const backend: unknown = renderer.backend;

  if (typeof backend !== 'object' || backend === null) return false;
  if (!('isWebGLBackend' in backend) || backend.isWebGLBackend !== true) {
    if (!isFloat) return true;
    const filterable: unknown = renderer.hasFeature('float32-filterable');

    return filterable === true;
  }
  if (!hasWebGLExtension(backend, 'EXT_color_buffer_float')) return false;

  return (
    !isFloat || filter !== LinearFilter || hasWebGLExtension(backend, 'OES_texture_float_linear')
  );
}

const GUARANTEED_TEXTURE_SIDE = 2048;

export function readField(value: unknown, key: string): unknown {
  if (typeof value !== 'object' || value === null || !(key in value)) return undefined;
  const field: unknown = Reflect.get(value, key);

  return field;
}

export function maxTextureSide(renderer: WebGPURenderer): number {
  const backend: unknown = renderer.backend;
  let side: unknown;

  if (readField(backend, 'isWebGLBackend') === true) {
    const gl = readField(backend, 'gl');
    const getParameter = readField(gl, 'getParameter');

    side =
      typeof getParameter === 'function'
        ? getParameter.call(gl, readField(gl, 'MAX_TEXTURE_SIZE'))
        : undefined;
  } else {
    side = readField(readField(readField(backend, 'device'), 'limits'), 'maxTextureDimension2D');
  }

  return typeof side === 'number' && side > 0 ? side : GUARANTEED_TEXTURE_SIDE;
}

export function isDeviceLost(renderer: WebGPURenderer): boolean {
  return readField(renderer, '_isDeviceLost') === true;
}
