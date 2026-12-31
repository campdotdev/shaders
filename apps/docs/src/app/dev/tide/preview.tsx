'use client';

import { FieldPreview } from '../field-preview';
import { initial, sharedTide } from './scene';

const controls = [
  { key: 'frequency', label: 'Frequency', min: 0.25, max: 5, step: 0.05 },
  { key: 'amplitude', label: 'Amplitude', min: 0, max: 0.9, step: 0.05 },
  { key: 'pixels', label: 'Band width (px)', min: 2, max: 320, step: 2, dotsOnly: true },
  { key: 'diameter', label: 'Peak size (px)', min: 1, max: 10, step: 0.5, dotsOnly: true },
] as const;

export default function TidePreview() {
  return (
    <FieldPreview controls={controls} create={sharedTide} initial={initial} title="Shared Tide" />
  );
}
