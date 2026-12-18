'use client';

import dynamic from 'next/dynamic';

const RoughScene = dynamic(() => import('./rough-scene'), { ssr: false });

export default function Composition2RoughPage() {
  return <RoughScene />;
}
