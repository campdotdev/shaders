'use client';

import dynamic from 'next/dynamic';

const QualityProbe = dynamic(() => import('./quality-probe'), { ssr: false });

export default function QualityPage() {
  return <QualityProbe />;
}
