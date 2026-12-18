'use client';

import dynamic from 'next/dynamic';

const PressProbe = dynamic(() => import('./press-probe'), { ssr: false });

export default function PressPage() {
  return <PressProbe />;
}
