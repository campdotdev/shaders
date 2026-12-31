'use client';

import dynamic from 'next/dynamic';

const TidePreview = dynamic(() => import('./preview'), { ssr: false });

export default function TidePage() {
  return <TidePreview />;
}
