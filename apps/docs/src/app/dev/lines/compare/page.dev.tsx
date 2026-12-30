'use client';

import dynamic from 'next/dynamic';

const Comparison = dynamic(() => import('../comparison'), { ssr: false });

export default function ComparePage() {
  return <Comparison />;
}
