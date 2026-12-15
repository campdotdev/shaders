'use client';

// The press playground loads Three in the browser. The dev extension
// keeps the route out of the published site and search index.
import dynamic from 'next/dynamic';

const PressProbe = dynamic(() => import('./press-probe'), { ssr: false });

export default function PressPage() {
  return <PressProbe />;
}
