'use client';

import dynamic from 'next/dynamic';

const GalleryPreview = dynamic(() => import('./gallery-preview'), { ssr: false });

export default function GalleryPage() {
  return <GalleryPreview />;
}
