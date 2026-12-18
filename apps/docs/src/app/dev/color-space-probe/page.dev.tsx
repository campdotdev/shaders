'use client';

import dynamic from 'next/dynamic';

const ProbeGrid = dynamic(() => import('./ProbeGrid'), { ssr: false });

export default function ColorSpaceProbePage() {
  return <ProbeGrid />;
}
