'use client';

import { createContext, useContext, useEffect, useState } from 'react';

import {
  createPressController,
  type PressController,
  type PressInput,
  type PressSignal,
} from '../../../inputs/press-input/press-input.js';

export const PressContext = createContext<PressInput | null>(null);

export function usePressController(): PressController {
  const [controller] = useState(createPressController);

  return controller;
}

const empty: PressSignal = { get: () => [], on: () => () => undefined };

export function usePress(): PressSignal {
  return usePressInput(true) ?? empty;
}

export function usePressInput(enabled: boolean): PressInput | null {
  const input: PressInput | null = useContext(PressContext);

  useEffect(() => (enabled ? input?.retain() : undefined), [enabled, input]);

  return enabled ? input : null;
}
