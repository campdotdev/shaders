'use client';

import dynamic from 'next/dynamic';

const CopyPreview = dynamic(() => import('./copy-preview'), { ssr: false });

export default function TidalStoneCopyPage() {
  return <CopyPreview />;
}
