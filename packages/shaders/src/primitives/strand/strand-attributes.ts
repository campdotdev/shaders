import { attribute, type ShaderNodeObject } from 'three/tsl';
import type { Node } from 'three/webgpu';

import { STRAND_ACROSS, STRAND_ALONG, STRAND_SEED, STRAND_SIDE } from './create-strand-geometry.js';

type TSLValue = ShaderNodeObject<Node>;

export interface StrandAttributes {
  across: TSLValue;
  seed: TSLValue;
  along: TSLValue;
  side: TSLValue;
}

export function strandAttributes(): StrandAttributes {
  return {
    across: attribute(STRAND_ACROSS, 'float'),
    seed: attribute(STRAND_SEED, 'float'),
    along: attribute(STRAND_ALONG, 'float'),
    side: attribute(STRAND_SIDE, 'float'),
  };
}
