'use client';

import dynamic from 'next/dynamic';

const Preview = dynamic(() => import('./preview'), { ssr: false });

export function Client({ source }: { source: string }) {
  return <Preview source={source} />;
}
