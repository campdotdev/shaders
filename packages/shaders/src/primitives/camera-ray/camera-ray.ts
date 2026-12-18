import { cos, float, normalize, type ShaderNodeObject, sin, tan, vec2, vec3 } from 'three/tsl';
import type { Node } from 'three/webgpu';

import type { TSLNode } from '../color-ramp/color-ramp.js';

type TSLValue = ShaderNodeObject<Node>;

export interface Ray {
  origin: TSLValue;
  direction: TSLValue;
}

export interface CameraTurn {
  right?: TSLNode | number;
  up?: TSLNode | number;
}

export interface CameraRayOptions {
  aspect?: TSLNode | number;
  altitude?: TSLNode | number;
  tilt?: TSLNode | number;
  fieldOfView?: TSLNode | number;
  turn?: CameraTurn;
}

const DEGREES_TO_RADIANS = Math.PI / 180;

export function cameraRay(position: TSLNode, options: CameraRayOptions = {}): Ray {
  const point = vec2(position);
  const aspect = float(options.aspect ?? 1);
  const altitude = float(options.altitude ?? 1);
  const fieldOfView = float(options.fieldOfView ?? 60);

  const yaw = float(options.turn?.right ?? 0).mul(DEGREES_TO_RADIANS);
  const pitch = float(options.tilt ?? 0)
    .sub(float(options.turn?.up ?? 0))
    .mul(DEGREES_TO_RADIANS);
  const cosYaw = cos(yaw);
  const sinYaw = sin(yaw);
  const cosPitch = cos(pitch);
  const sinPitch = sin(pitch);

  const forward = vec3(sinYaw.mul(cosPitch), sinPitch.negate(), cosYaw.mul(cosPitch));
  const right = vec3(cosYaw, 0, sinYaw.negate());
  const up = vec3(sinYaw.mul(sinPitch), cosPitch, cosYaw.mul(sinPitch));

  const halfHeight = tan(fieldOfView.mul(DEGREES_TO_RADIANS * 0.5));
  const screenX = point.x.mul(2).sub(1).mul(aspect).mul(halfHeight);
  const screenY = point.y.mul(2).sub(1).mul(halfHeight);
  const direction = normalize(forward.add(right.mul(screenX)).add(up.mul(screenY)));

  return { origin: vec3(0, altitude, 0), direction };
}
