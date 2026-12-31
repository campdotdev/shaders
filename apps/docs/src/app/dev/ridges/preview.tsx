'use client';

import { FieldPreview } from '../field-preview';
import { ridgeDefaults, ridgeScene } from './scene';

const controls = [
  { key: 'scale', label: 'Scale', min: 0.25, max: 3, step: 0.05 },
  { key: 'waviness', label: 'Waviness', min: 0, max: 1, step: 0.05 },
  { key: 'valley', label: 'Valley size (px)', min: 0, max: 10, step: 0.5, dotsOnly: true },
  { key: 'peak', label: 'Peak size (px)', min: 0, max: 10, step: 0.5, dotsOnly: true },
] as const;

export default function RidgePreview() {
  return (
    <FieldPreview controls={controls} create={ridgeScene} initial={ridgeDefaults} title="Ridges" />
  );
}
