import { expect, it } from 'vitest';

import { folds } from '../illuminated-fabric/patterns';
import { printStack } from '../pattern-gallery/print';

it('copies one unlit pattern driving dot size and ink after cloning', () => {
  const fabric = folds({ density: 3.6, bias: 0.48, billow: 1, speed: 2 });
  const props = structuredClone({
    color: fabric.palette(['#170dff', '#17edff']),
    spacing: 8,
    size: fabric.remap(7, 1),
  });
  const source = printStack('Halftone Fabric', [{ component: 'DotField', props }]);

  expect(source.match(/\bfolds\(/g)).toHaveLength(1);
  expect(source).toContain("fabric.palette(['#170dff', '#17edff'])");
  expect(source).toContain('fabric.remap(7, 1)');
  expect(source).toContain('<DotField color={ink} spacing={8} size={size} />');
  expect(source).not.toMatch(/depthGlow|illuminate|three\/tsl|Fill/);
});
