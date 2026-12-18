'use client';

import Image from 'next/image';
import {
  type CSSProperties,
  type FocusEvent,
  type ReactNode,
  type RefObject,
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { ShaderPoster } from '@camp-dev/shaders/poster';
import {
  domMin,
  LazyMotion,
  m,
  type MotionValue,
  useMotionValue,
  useMotionValueEvent,
  useScroll,
} from 'motion/react';

import {
  AuroraControls,
  AuroraControlsProvider,
  LiveAuroraScene,
} from '@/app/components/aurora/demo';
import auroraStyles from '@/app/components/aurora/demo.module.css';
import { HERO_POSTER_SRC, POSTER_SRC } from '@/app/components/aurora/params';
import { ControlsScroller } from '@/components/controls';

import {
  computeLayout,
  FLOW_MEDIA,
  FRAME_INSET,
  FRAME_RADIUS_START,
  type Layout,
  type Measure,
  SCRUB_DISTANCE_VH,
  scrubAt,
} from './geometry';
import { createHeroPause, type HeroPause, HeroPauseContext, useIsHeroPaused } from './hero-pause';
import { HeroProgressContext } from './hero-progress';
import styles from './home-hero.module.css';

type SpacerStyle = CSSProperties & { '--scrub-distance': string };

const SPACER_STYLE: SpacerStyle = { '--scrub-distance': `${SCRUB_DISTANCE_VH}vh` };

export function HomeHero({ children }: { children?: ReactNode }) {
  return (
    <AuroraControlsProvider>
      <LazyMotion features={domMin} strict>
        <PinnedHero>{children}</PinnedHero>
      </LazyMotion>
    </AuroraControlsProvider>
  );
}

function PinnedHero({ children }: { children?: ReactNode }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const spacerRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const measure = useMeasure(containerRef, trackRef, spacerRef);
  const layout = useMemo(() => (measure ? computeLayout(measure) : null), [measure]);
  const range = measure ? measure.trackTop + measure.scrubDistance : 0;
  const { scrollY } = useScroll();
  const { progress, ...frame } = useScrub(layout, scrollY, range);
  const [heroPause] = useState(createHeroPause);

  const revealPanel = (event: FocusEvent<HTMLElement>) => {
    if (layout?.pinned !== true || !event.target.matches(':focus-visible')) return;
    if (scrollY.get() < range) window.scrollTo({ top: range });
  };

  return (
    <div className={styles.track} data-pinned={layout ? layout.pinned : undefined} ref={trackRef}>
      <div className={styles.pin}>
        <section className={`site-gutter ${styles.hero}`}>
          <div className={`site-container ${styles.container}`} ref={containerRef}>
            <m.div
              className={styles.frame}
              style={{ x: frame.x, width: frame.width, padding: frame.inset }}
            >
              <m.div className={styles.chromeFill} style={{ borderRadius: frame.radius }} />
              <m.div className={styles.chromeRing} style={{ borderRadius: frame.radius }} />
              <HeroScene heroPause={heroPause} sceneHeight={frame.sceneHeight} />
            </m.div>
            <m.div
              className={styles.panel}
              onFocus={revealPanel}
              style={{
                width: layout?.panel.width,
                height: frame.panelHeight,
                maxHeight: frame.panelHeight,
                x: frame.panelX,
                maskImage: frame.panelMask,
              }}
            >
              <ControlsScroller className={styles.panelScroller}>
                <AuroraControls />
              </ControlsScroller>
            </m.div>
          </div>
        </section>
        <HeroPauseContext value={heroPause}>
          <HeroProgressContext value={layout?.pinned === true ? progress : null}>
            {children}
          </HeroProgressContext>
        </HeroPauseContext>
      </div>
      <div className={styles.spacer} ref={spacerRef} style={SPACER_STYLE} />
    </div>
  );
}

function HeroScene({
  heroPause,
  sceneHeight,
}: {
  heroPause: HeroPause;
  sceneHeight: MotionValue<number | string>;
}) {
  const paused = useIsHeroPaused(heroPause);

  return (
    <m.div
      className={`${styles.scene} ${auroraStyles.demoBackdrop}`}
      data-home-hero
      data-paused={paused || undefined}
      style={{ height: sceneHeight }}
    >
      <HeroPoster>
        <LiveAuroraScene paused={paused} />
      </HeroPoster>
    </m.div>
  );
}

function HeroPoster({ children }: { children: ReactNode }) {
  return (
    <ShaderPoster
      poster={
        <picture className={styles.poster}>
          <source media={FLOW_MEDIA} srcSet={POSTER_SRC} />
          <Image
            alt=""
            fill
            priority
            sizes="100vw"
            src={HERO_POSTER_SRC}
            style={{ objectFit: 'cover' }}
          />
        </picture>
      }
    >
      {children}
    </ShaderPoster>
  );
}

function useScrub(layout: Layout | null, scrollY: MotionValue<number>, range: number) {
  const x = useMotionValue(0);
  const width = useMotionValue<number | string>('100%');
  const sceneHeight = useMotionValue<number | string>('auto');
  const inset = useMotionValue(FRAME_INSET);
  const radius = useMotionValue(FRAME_RADIUS_START);
  const panelX = useMotionValue(0);
  const panelHeight = useMotionValue(0);
  const panelMask = useMotionValue('none');
  const progress = useMotionValue(0);

  const scrubTo = useCallback(
    (y: number) => {
      if (!layout || range <= 0) return;

      if (!layout.pinned) {
        x.set(0);
        width.set('100%');
        sceneHeight.set('auto');
        inset.set(FRAME_INSET);
        radius.set(FRAME_RADIUS_START);

        return;
      }
      const at = Math.min(1, Math.max(0, y / range));
      const frame = scrubAt(layout, at);

      progress.set(at);
      x.set(frame.x);
      width.set(frame.width);
      sceneHeight.set(frame.sceneHeight);
      inset.set(frame.inset);
      radius.set(frame.radius);
      panelX.set(frame.panelX);
      panelHeight.set(frame.panelHeight);
      panelMask.set(frame.panelMask);
    },
    [layout, range, x, width, sceneHeight, inset, radius, panelX, panelHeight, panelMask, progress],
  );

  useMotionValueEvent(scrollY, 'change', scrubTo);
  useLayoutEffect(() => scrubTo(scrollY.get()), [scrubTo, scrollY]);

  return { x, width, sceneHeight, inset, radius, panelX, panelHeight, panelMask, progress };
}

interface PageMeasure extends Measure {
  trackTop: number;
  scrubDistance: number;
}

function useMeasure(
  containerRef: RefObject<HTMLDivElement | null>,
  trackRef: RefObject<HTMLDivElement | null>,
  spacerRef: RefObject<HTMLDivElement | null>,
) {
  const [measure, setMeasure] = useState<PageMeasure | null>(null);

  useLayoutEffect(() => {
    const container = containerRef.current;
    const track = trackRef.current;
    const spacer = spacerRef.current;

    if (!container || !track || !spacer) return undefined;
    const root = document.documentElement;
    const flow = window.matchMedia(FLOW_MEDIA);
    const read = () => {
      const next = {
        width: container.clientWidth,
        canPin: !flow.matches,
        trackTop: track.getBoundingClientRect().top + window.scrollY,
        scrubDistance: spacer.offsetHeight,
      };

      setMeasure((current) =>
        current?.width === next.width &&
        current.canPin === next.canPin &&
        current.trackTop === next.trackTop &&
        current.scrubDistance === next.scrubDistance
          ? current
          : next,
      );
    };
    const observer = new ResizeObserver(read);

    observer.observe(container);
    observer.observe(root);
    observer.observe(spacer);
    flow.addEventListener('change', read);
    read();

    return () => {
      observer.disconnect();
      flow.removeEventListener('change', read);
    };
  }, [containerRef, trackRef, spacerRef]);

  return measure;
}
