'use client';

import { useEffect, useState } from 'react';

import {
  getReducedMotionPolicy,
  type ReducedMotionPolicy,
  setReducedMotionPolicy,
} from '@camp-dev/shaders';

const POLICIES: Array<{ value: ReducedMotionPolicy; label: string }> = [
  { value: 'auto', label: 'Follow system' },
  { value: 'off', label: 'Full speed' },
  { value: 'slow', label: 'Slow' },
  { value: 'paused', label: 'Paused, clear effect' },
];

interface MotionPolicyPickerProps {
  restoreOnClose?: boolean;
}

export function MotionPolicyPicker({ restoreOnClose = true }: MotionPolicyPickerProps) {
  const [motion, setMotion] = useState<ReducedMotionPolicy>(getReducedMotionPolicy);

  useEffect(() => {
    if (!restoreOnClose) return;

    const previous = getReducedMotionPolicy();

    return () => setReducedMotionPolicy(previous);
  }, [restoreOnClose]);

  return (
    <label>
      Motion policy{' '}
      <select
        onChange={(event) => {
          const next = POLICIES.find(({ value }) => value === event.target.value);

          if (next) {
            setMotion(next.value);
            setReducedMotionPolicy(next.value);
          }
        }}
        value={motion}
      >
        {POLICIES.map(({ value, label }) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
}
