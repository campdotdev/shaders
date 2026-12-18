'use client';

import dynamic from 'next/dynamic';
import { useSyncExternalStore } from 'react';

import { DemoPoster } from '@/components/DemoPoster';

import { BANNER_HEIGHT, BANNER_WIDTH } from './banner-geometry';
import styles from './section-banner.module.css';

const BannerScene = dynamic(() => import('./banner-scene'), { ssr: false });

const POSTER_SIZE: readonly [number, number] = [BANNER_WIDTH, BANNER_HEIGHT];

const subscribeToNothing = () => () => undefined;
const readVisualTestFlag = () =>
  new URLSearchParams(window.location.search).get('visualTest') === '1';
const readServerFlag = () => false;

function useIsVisualTest(): boolean {
  return useSyncExternalStore(subscribeToNothing, readVisualTestFlag, readServerFlag);
}

export function BannerShader() {
  const isVisualTest = useIsVisualTest();

  if (isVisualTest) return null;

  return (
    <div
      aria-hidden
      className={styles.scene}
      style={{ width: BANNER_WIDTH, height: BANNER_HEIGHT }}
    >
      <DemoPoster alt="" pixelSize={POSTER_SIZE} src="/posters/banner.jpg">
        <BannerScene />
      </DemoPoster>
    </div>
  );
}
