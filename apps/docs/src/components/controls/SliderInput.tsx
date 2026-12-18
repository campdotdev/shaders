'use client';

import { Slider } from '@base-ui/react/slider';

import visuallyHiddenStyles from '@/components/visually-hidden/visually-hidden.module.css';

import { useListRowTrail } from './context';
import styles from './controls.module.css';
import { decimalsForStep } from './decimals';
import { NumberReadout } from './NumberReadout';
import type { PathInput } from './store';
import { usePropValue, useSetProp } from './useControl';

interface SliderInputProps {
  path: PathInput;
  label: string;
  min: number;
  max: number;
  step: number;
  largeStep?: number;
  decimals?: number;
}

export function SliderInput({
  path,
  label,
  min,
  max,
  step,
  largeStep,
  decimals,
}: SliderInputProps) {
  const value = usePropValue<number>(path);
  const setProp = useSetProp();
  const trail = useListRowTrail();
  const inRow = trail.length > 0;

  const name = inRow ? `${label} for ${trail.join(' > ')}` : label;
  const fractionDigits = decimals ?? decimalsForStep(step);
  const format: Intl.NumberFormatOptions = { maximumFractionDigits: fractionDigits };

  const commit = (next: number) => {
    setProp(path, Math.min(max, Math.max(min, next)));
  };

  return (
    <div className={styles.field}>
      <Slider.Root
        className={styles.sliderRoot}
        format={format}
        largeStep={largeStep ?? step * 10}
        max={max}
        min={min}
        onValueChange={commit}
        step={step}
        thumbAlignment="edge"
        value={value}
      >
        <Slider.Label className={inRow ? visuallyHiddenStyles.srOnly : styles.fieldLabel}>
          {name}
        </Slider.Label>
        <Slider.Control className={styles.sliderControl}>
          <Slider.Track className={styles.sliderTrack}>
            <Slider.Indicator className={styles.sliderIndicator} />
            <Slider.Thumb className={styles.sliderThumb} />
          </Slider.Track>
        </Slider.Control>
      </Slider.Root>
      <NumberReadout
        ariaLabel={`${name} value`}
        decimals={fractionDigits}
        largeStep={largeStep ?? step * 10}
        max={max}
        min={min}
        onCommit={commit}
        step={step}
        value={value}
      />
    </div>
  );
}
