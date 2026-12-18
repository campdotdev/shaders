'use client';

import { type CSSProperties, type ReactNode, useMemo, useState } from 'react';

import { PosterContext, type PosterContextValue } from './poster-context.js';

export interface ShaderPosterProps {
  poster: ReactNode;
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
}

export function ShaderPoster({ poster, children, className, style }: ShaderPosterProps) {
  const [shaderPainted, setShaderPainted] = useState(false);
  const posterControls = useMemo<PosterContextValue>(() => ({ setShaderPainted }), []);

  return (
    <div
      className={className}
      style={{ position: 'relative', width: '100%', height: '100%', ...style }}
    >
      <PosterContext.Provider value={posterControls}>{children}</PosterContext.Provider>
      {!shaderPainted && <div style={{ position: 'absolute', inset: 0 }}>{poster}</div>}
    </div>
  );
}
