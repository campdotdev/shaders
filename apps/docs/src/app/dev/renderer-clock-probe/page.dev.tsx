'use client';

// Playwright loads this route only in builds with INCLUDE_DEV_ROUTES.
// Keep three in the browser because it reads self when the module loads.
import dynamic from 'next/dynamic';

const ProbeScene = dynamic(() => import('./probe-scene'), { ssr: false });

export default function RendererClockProbePage() {
  return <ProbeScene />;
}
