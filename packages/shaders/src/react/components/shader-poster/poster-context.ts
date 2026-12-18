import { type Context, createContext } from 'react';

export interface PosterContextValue {
  setShaderPainted: (painted: boolean) => void;
}

const POSTER_CONTEXT_KEY = Symbol.for('@camp-dev/shaders:poster-context');

const globalRegistry = globalThis as Record<symbol, unknown>;

function isPosterContext(value: unknown): value is Context<PosterContextValue | null> {
  return typeof value === 'object' && value !== null && 'Provider' in value;
}

const registeredContext = globalRegistry[POSTER_CONTEXT_KEY];

export const PosterContext: Context<PosterContextValue | null> = isPosterContext(registeredContext)
  ? registeredContext
  : createContext<PosterContextValue | null>(null);

globalRegistry[POSTER_CONTEXT_KEY] = PosterContext;
