'use client';

import dynamic from 'next/dynamic';

const RidgePreview = dynamic(() => import('./preview'), { ssr: false });

export default function RidgePage() {
  return <RidgePreview />;
}
