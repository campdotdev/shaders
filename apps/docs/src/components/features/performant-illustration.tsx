'use client';

import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from 'react';

import {
  cancelFrame,
  cubicBezier,
  domMin,
  frame,
  LazyMotion,
  m,
  type MotionStyle,
  type MotionValue,
  motionValue,
  useMotionValue,
  useTransform,
} from 'motion/react';

import { EASE_OUT } from '@/lib/easing';

import styles from './performant-illustration.module.css';
import { type HeldStage, useHeldStory } from './story';

function Pins({ edge }: { edge: 'top' | 'bottom' }) {
  return (
    <div className={styles.pins} data-edge={edge}>
      <span className={styles.pin} />
      <span className={styles.pin} />
      <span className={styles.pin} />
      <span className={styles.pin} />
    </div>
  );
}

type HaloStyle = MotionStyle & { '--halo': MotionValue<number> };

function Chip({ halo }: { halo: MotionValue<number> }) {
  const style: HaloStyle = { '--halo': halo };

  return (
    <m.div className={styles.chip} style={style}>
      <span className={styles.halo} data-halo />
      <span className={styles.fill} />
      <Pins edge="top" />
      <div className={styles.body}>
        <div className={styles.ring}>
          <div className={styles.core}>
            <span className={styles.name}>GPU</span>
          </div>
        </div>
      </div>
      <Pins edge="bottom" />
    </m.div>
  );
}

interface Particle {
  id: number;
  left: number;
  size: 'large' | 'small';
  opacity: number;
  direction: 'up' | 'down';
  speed: number;
  delay: number;
}

const PARTICLE_COUNT = 30;

const FILL_SECONDS = 0.8;

const RISING_SHARE = 0.6;

const LARGE_SHARE = 0.4;

const OPACITIES = [1, 0.6, 0.35] as const;

const SLOWEST_SPEED = 0.9;
const FASTEST_SPEED = 1.8;

const LANE_PERCENT = (78 / 84) * 100;

function seededRandom(seed: number): () => number {
  let state = seed;

  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);

    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;

    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

function scatterParticles(seed: number): readonly Particle[] {
  const random = seededRandom(seed);

  return Array.from({ length: PARTICLE_COUNT }, (_, id) => ({
    id,
    left: random() * LANE_PERCENT,
    size: random() < LARGE_SHARE ? 'large' : 'small',
    opacity: OPACITIES[Math.floor(random() * OPACITIES.length)] ?? 1,
    direction: random() < RISING_SHARE ? 'up' : 'down',
    speed: SLOWEST_SPEED + random() * (FASTEST_SPEED - SLOWEST_SPEED),
    delay: (FILL_SECONDS * (id + random())) / PARTICLE_COUNT,
  }));
}

const PARTICLES = scatterParticles(215);

function bandPosition(direction: Particle['direction'], trips: number): number {
  const progress = trips - Math.floor(trips);

  return direction === 'up' ? 1 - progress : progress;
}

function WorkParticle({ particle, trips }: { particle: Particle; trips: MotionValue<number> }) {
  const y = useTransform(trips, (run) => `${bandPosition(particle.direction, run) * 100}%`);
  const opacity = useTransform(trips, (run) => (run > 0 && run % 1 !== 0 ? particle.opacity : 0));
  const laneStyle: CSSProperties = { left: `${particle.left}%` };

  return (
    <m.span className={styles.lane} style={{ ...laneStyle, y, opacity }}>
      <span className={styles.particle} data-size={particle.size} />
    </m.span>
  );
}

const STILL_FRAME_HALO = 0.4;

const SHORTEST_SETTLE_SECONDS = 0.4;

const easeOut = cubicBezier(...EASE_OUT);

interface BandParticle {
  particle: Particle;
  trips: MotionValue<number>;
}

function useBandFlow(
  band: readonly BandParticle[],
  halo: MotionValue<number>,
  stage: HeldStage,
  plays: number,
  onStoryEnd: () => void,
) {
  const stageRef = useRef(stage);

  useLayoutEffect(() => {
    stageRef.current = stage;
  });

  const playing = stage !== 'still';

  useEffect(() => {
    if (!playing) return undefined;

    let seconds = 0;
    let ending:
      | { stops: number[]; startSeconds: number; fromHalo: number; settleSeconds: number }
      | undefined;
    const advance = ({ delta }: { delta: number }) => {
      seconds += delta / 1000;

      const runs = band.map(({ particle }) =>
        Math.max(0, particle.speed * (seconds - particle.delay)),
      );

      if (stageRef.current === 'ending' && !ending) {
        const stops = band.map(({ trips }) => {
          const shown = trips.get();

          return shown > 0 ? Math.floor(shown) + 1 : 0;
        });
        const drainSeconds = Math.max(
          0,
          ...band.map(
            ({ particle }, index) => ((stops[index] ?? 0) - (runs[index] ?? 0)) / particle.speed,
          ),
        );

        ending = {
          stops,
          startSeconds: seconds,
          fromHalo: halo.get(),
          settleSeconds: Math.max(drainSeconds, SHORTEST_SETTLE_SECONDS),
        };
      }

      let moving = false;

      for (const [index, { trips }] of band.entries()) {
        const run = runs[index] ?? 0;
        const stop = ending?.stops[index] ?? Infinity;

        trips.set(Math.min(run, stop));
        if (run < stop) moving = true;
      }

      if (!ending) {
        halo.set(
          STILL_FRAME_HALO + (1 - STILL_FRAME_HALO) * easeOut(Math.min(1, seconds / FILL_SECONDS)),
        );

        return;
      }

      const settled = Math.min(1, (seconds - ending.startSeconds) / ending.settleSeconds);

      halo.set(ending.fromHalo + (STILL_FRAME_HALO - ending.fromHalo) * easeOut(settled));

      if (!moving && settled === 1) {
        cancelFrame(advance);
        onStoryEnd();
      }
    };

    frame.update(advance, true);

    return () => {
      cancelFrame(advance);
      band.forEach(({ trips }) => trips.set(0));
      halo.set(STILL_FRAME_HALO);
    };
  }, [playing, plays, band, halo, onStoryEnd]);
}

export function PerformantIllustration() {
  const { stage, plays, onStoryEnd } = useHeldStory();
  const [band] = useState<readonly BandParticle[]>(() =>
    PARTICLES.map((particle) => ({ particle, trips: motionValue(0) })),
  );
  const halo = useMotionValue(STILL_FRAME_HALO);

  useBandFlow(band, halo, stage, plays, onStoryEnd);

  return (
    <div aria-hidden className={styles.illustration}>
      <LazyMotion features={domMin} strict>
        <div className={styles.band} data-band>
          {band.map(({ particle, trips }) => (
            <WorkParticle key={particle.id} particle={particle} trips={trips} />
          ))}
        </div>
        <Chip halo={halo} />
      </LazyMotion>
    </div>
  );
}
