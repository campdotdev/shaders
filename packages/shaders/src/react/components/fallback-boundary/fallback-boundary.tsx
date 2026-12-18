'use client';

import { type ReactNode, useEffect, useState } from 'react';

export interface FallbackBoundaryProps {
  fallback?: ReactNode;
  children: ReactNode;
}

export function FallbackBoundary({ fallback, children }: FallbackBoundaryProps) {
  const [mounted, setMounted] = useState(false);

  // react-doctor-disable-next-line react-doctor/rendering-hydration-no-flicker
  useEffect(() => {
    // react-doctor-disable-next-line react-doctor/no-initialize-state
    setMounted(true);
  }, []);

  return <>{mounted ? children : (fallback ?? null)}</>;
}
