'use client';

import dynamic from 'next/dynamic';

const PatternGalleryPreview = dynamic(() => import('./preview'), { ssr: false });

export default function PatternGalleryPage() {
  return <PatternGalleryPreview />;
}
