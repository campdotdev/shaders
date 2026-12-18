'use client';

import { useRef } from 'react';

import { NumberField } from '@base-ui/react/number-field';

import { CaretRightIcon } from '@/components/icons/caret-right';

import styles from './controls.module.css';

interface NumberReadoutProps {
  ariaLabel: string;
  value: number;
  onCommit: (next: number) => void;
  min: number;
  max: number;
  step: number;
  largeStep?: number;
  decimals: number;
  unit?: string;
}

const PIXELS_PER_STEP = 2;

export function NumberReadout({
  ariaLabel,
  value,
  onCommit,
  min,
  max,
  step,
  largeStep,
  decimals,
  unit,
}: NumberReadoutProps) {
  const format: Intl.NumberFormatOptions = { maximumFractionDigits: decimals };
  const boxClassName =
    unit === undefined ? styles.numberBox : `${styles.numberBox} ${styles.numberBoxWithUnit}`;

  const pressRef = useRef<{ x: number; y: number } | null>(null);

  return (
    <NumberField.Root
      format={format}
      largeStep={largeStep}
      max={max}
      min={min}
      onValueChange={(next) => {
        if (next !== null) onCommit(next);
      }}
      step={step}
      value={value}
    >
      <NumberField.ScrubArea
        className={boxClassName}
        direction="horizontal"
        pixelSensitivity={PIXELS_PER_STEP}
      >
        <NumberField.Input
          aria-label={ariaLabel}
          className={styles.numberInput}
          onClick={(event) => {
            const press = pressRef.current;
            const travelled =
              press !== null &&
              (Math.abs(event.clientX - press.x) > 2 || Math.abs(event.clientY - press.y) > 2);

            if (!travelled) event.currentTarget.select();
          }}
          onPointerDown={(event) => {
            const input = event.currentTarget;

            pressRef.current = { x: event.clientX, y: event.clientY };
            input.setSelectionRange(input.value.length, input.value.length);
          }}
        />
        {unit !== undefined && (
          <span aria-hidden="true" className={styles.numberUnit}>
            {unit}
          </span>
        )}
        <NumberField.ScrubAreaCursor className={styles.scrubCursor}>
          <CaretRightIcon className={styles.scrubCursorLeft} height="12" width="12" />
          <CaretRightIcon height="12" width="12" />
        </NumberField.ScrubAreaCursor>
      </NumberField.ScrubArea>
    </NumberField.Root>
  );
}
