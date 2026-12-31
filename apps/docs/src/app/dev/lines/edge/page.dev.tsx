'use client';

import dynamic from 'next/dynamic';

const EdgePreview = dynamic(() => import('./preview'), { ssr: false });

export default function EdgePage() {
  return <EdgePreview />;
}
