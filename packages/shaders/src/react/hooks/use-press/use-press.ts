'use client';

// The controller lives above ShaderScene, where a form or button can reach
// it. Readers below the scene share one history and one set of listeners.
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
  const input: PressInput | null = useContext(PressContext);

  useEffect(() => input?.retain(), [input]);

  return input ?? empty;
}
