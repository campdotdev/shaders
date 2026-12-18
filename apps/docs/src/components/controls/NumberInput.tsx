'use client';

import visuallyHiddenStyles from '@/components/visually-hidden/visually-hidden.module.css';

import { useListRowTrail } from './context';
import styles from './controls.module.css';
import { decimalsForStep } from './decimals';
import { NumberReadout } from './NumberReadout';
import type { PathInput } from './store';
import { usePropValue, useSetProp } from './useControl';

interface NumberInputProps {
  path: PathInput;
  label: string;
  min: number;
  max: number;
  step: number;
  largeStep?: number;
  decimals?: number;
  unit?: string;
  scale?: number;
}

export function NumberInput({
  path,
  label,
  min,
  max,
  step,
  largeStep,
  decimals,
  unit,
  scale = 1,
}: NumberInputProps) {
  const value = usePropValue<number>(path);
  const setProp = useSetProp();
  const trail = useListRowTrail();
  const inRow = trail.length > 0;

  const name = inRow ? `${label} for ${trail.join(' > ')}` : `${label} value`;
  const displayStep = step * scale;

  const commit = (next: number) => {
    setProp(path, Math.min(max, Math.max(min, next / scale)));
  };

  return (
    <div className={styles.field}>
      <span className={inRow ? visuallyHiddenStyles.srOnly : styles.fieldLabel}>{label}</span>
      <NumberReadout
        ariaLabel={name}
        decimals={decimals ?? decimalsForStep(displayStep)}
        largeStep={(largeStep ?? step * 10) * scale}
        max={max * scale}
        min={min * scale}
        onCommit={commit}
        step={displayStep}
        unit={unit}
        value={value * scale}
      />
    </div>
  );
}
