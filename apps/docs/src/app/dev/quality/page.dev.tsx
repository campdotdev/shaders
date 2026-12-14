'use client';

// Keep the quality experiment out of the static export. Load the scene in
// the browser because three/webgpu reads self at module initialization.
import dynamic from 'next/dynamic';

const QualityProbe = dynamic(() => import('./quality-probe'), { ssr: false });

export default function QualityPage() {
  return <QualityProbe />;
}
