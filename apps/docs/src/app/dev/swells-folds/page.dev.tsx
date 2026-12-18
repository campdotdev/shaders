'use client';

import dynamic from 'next/dynamic';

const FoldScene = dynamic(() => import('./fold-scene'), { ssr: false });

export default function SwellsFoldsPage() {
  return <FoldScene />;
}
