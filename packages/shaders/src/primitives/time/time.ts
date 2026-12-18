import { time as _builtinTime } from 'three/tsl';
import type { ShaderNodeObject } from 'three/tsl';
import type { Node } from 'three/webgpu';

import { getReducedMotionTimeScale } from '../../runtime/reduced-motion/reduced-motion.js';

export const elapsedTime: ShaderNodeObject<Node> = _builtinTime.mul(getReducedMotionTimeScale());
