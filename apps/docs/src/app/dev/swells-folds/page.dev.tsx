'use client';

// Load the fold demo in the browser. The WebGPU bundle reads self on import.
import dynamic from 'next/dynamic';

const FoldScene = dynamic(() => import('./fold-scene'), { ssr: false });

export default function SwellsFoldsPage() {
  return <FoldScene />;
}
