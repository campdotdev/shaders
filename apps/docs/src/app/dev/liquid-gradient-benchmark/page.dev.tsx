'use client';

import dynamic from 'next/dynamic';

const BenchmarkScene = dynamic(() => import('./benchmark-scene'), { ssr: false });

export default function LiquidGradientBenchmarkPage() {
  return <BenchmarkScene />;
}
