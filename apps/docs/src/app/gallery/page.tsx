import type { Metadata } from 'next';

import visuallyHiddenStyles from '@/components/visually-hidden/visually-hidden.module.css';
import { COMPOSITIONS } from '@/compositions';

import { GalleryGrid } from './gallery-grid';

export const metadata: Metadata = {
  title: 'Gallery',
  description: 'Finished compositions of Shaders components, ready to tweak and copy.',
};

export default function GalleryPage() {
  return (
    <article>
      <h1 className={visuallyHiddenStyles.srOnly}>Gallery</h1>
      <GalleryGrid compositions={COMPOSITIONS} />
    </article>
  );
}
