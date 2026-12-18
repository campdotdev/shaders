'use client';

import dynamic from 'next/dynamic';

const ProbeScene = dynamic(() => import('./probe-scene'), { ssr: false });

export default function CursorSmudgeProbePage() {
  return <ProbeScene />;
}
