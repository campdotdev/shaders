'use client';

import dynamic from 'next/dynamic';

const HalftonePreview = dynamic(() => import('./preview'), { ssr: false });

export default function HalftonePage() {
  return <HalftonePreview />;
}
