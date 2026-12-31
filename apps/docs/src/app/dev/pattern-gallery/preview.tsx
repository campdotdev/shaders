'use client';

import { useState } from 'react';

import { Bloom, ShaderScene } from '@camp-dev/shaders';

import { CustomizePanel } from '@/app/gallery/[slug]/customize-panel';
import { ControlsProvider, DemoLayout, useSnapshot } from '@/components/controls';
import { PREVIEW_FPS } from '@/lib/preview-fps';
import { VisualTestPause } from '@/lib/visualTestHooks';

import { ProbeHeader } from '../aurora-probe';
import { CopySource } from '../copy-source';
import { Lines } from '../lines/gallery/candidate';
import { DotField, Fill } from '../pattern-sources';
import { createEditor, documents, type GallerySettings, patternStack } from './editor';
import styles from './preview.module.css';
import { printStack } from './print';

const views = documents.map(({ slug, title }) => [slug, title] as const);

function LiveScene({ paused }: { paused: boolean }) {
  const settings = useSnapshot<GallerySettings>();

  return (
    <ShaderScene maxFPS={PREVIEW_FPS}>
      {patternStack(settings, paused).map(({ component, props }) => {
        switch (component) {
          case 'Fill':
            return <Fill key={component} {...props} />;
          case 'DotField':
            return <DotField key={component} {...props} />;
          case 'Lines':
            return <Lines key={component} {...props} />;
          case 'Bloom':
            return <Bloom key={component} {...props} />;
        }
      })}
      <VisualTestPause key={JSON.stringify(settings)} />
    </ShaderScene>
  );
}

function LiveSource({ title }: { title: string }) {
  const settings = useSnapshot<GallerySettings>();

  return <CopySource source={printStack(title, patternStack(settings))} />;
}

function Editor({ scene, paused }: { scene: (typeof documents)[number]; paused: boolean }) {
  const [store] = useState(() => createEditor(scene));

  return (
    <ControlsProvider store={store}>
      <DemoLayout controls={<CustomizePanel composition={scene} store={store} />}>
        <div className={styles.canvas} data-shader-demo>
          <LiveScene paused={paused} />
        </div>
      </DemoLayout>
      <div className={styles.chrome}>
        <LiveSource title={scene.title} />
      </div>
    </ControlsProvider>
  );
}

export default function GalleryPreview() {
  const [slug, setSlug] = useState(() =>
    new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search).get('scene'),
  );
  const [paused, setPaused] = useState(false);
  const scene = documents.find((item) => item.slug === slug) ?? documents[0];

  if (!scene) return null;

  return (
    <div className={styles.gallery}>
      <div className={styles.chrome}>
        <ProbeHeader
          onTogglePlayback={() => setPaused(!paused)}
          onView={setSlug}
          paused={paused}
          title="Pattern Gallery"
          view={scene.slug}
          views={views}
        />
      </div>
      <Editor key={scene.slug} paused={paused} scene={scene} />
    </div>
  );
}
