'use client';

import type { CSSProperties } from 'react';

import { domMin, type Easing, LazyMotion, m, type Variants } from 'motion/react';

import { EASE_OUT } from '@/lib/easing';

import styles from './extensible-illustration.module.css';
import { useStory } from './story';

const MAGENTA = '#cf4ef7';
const VIOLET = '#5e00c7';
const PINK = '#fd73d5';
const GRAY = 'var(--white-a30)';

interface Bar {
  width: number;
  color: string;
}

interface CodeLine {
  align: 'start' | 'end';
  bars: readonly Bar[];
}

const CODE: readonly CodeLine[] = [
  {
    align: 'end',
    bars: [
      { width: 111, color: MAGENTA },
      { width: 41, color: VIOLET },
    ],
  },
  {
    align: 'start',
    bars: [
      { width: 49, color: PINK },
      { width: 120, color: GRAY },
    ],
  },
  { align: 'end', bars: [{ width: 139, color: MAGENTA }] },
  {
    align: 'start',
    bars: [
      { width: 21, color: VIOLET },
      { width: 102, color: GRAY },
    ],
  },
  {
    align: 'end',
    bars: [
      { width: 124, color: MAGENTA },
      { width: 39, color: VIOLET },
    ],
  },
  {
    align: 'start',
    bars: [
      { width: 32, color: VIOLET },
      { width: 88, color: GRAY },
      { width: 42, color: PINK },
    ],
  },
  {
    align: 'end',
    bars: [
      { width: 47, color: VIOLET },
      { width: 58, color: GRAY },
    ],
  },
];

const WRITTEN_LINES = 9;

const LINES = [...CODE, ...CODE, ...CODE.slice(0, WRITTEN_LINES - CODE.length)];

const STORY_LINES = LINES.slice(WRITTEN_LINES);

type BarStyle = CSSProperties & { '--bar-width': number; '--bar-color': string };

function barStyle({ width, color }: Bar): BarStyle {
  return { '--bar-width': width, '--bar-color': color };
}

const STEP_SECONDS = 0.15;

const LINE_SECONDS = 0.28;

const GROW_SECONDS = 0.12;

const BAR_STAGGER_SECONDS = 0.04;

function growDelay(storyLine: number, bar: number): number {
  return storyLine * LINE_SECONDS + STEP_SECONDS + bar * BAR_STAGGER_SECONDS;
}

const STORY_SECONDS = Math.max(
  ...STORY_LINES.map(
    (line, storyLine) => growDelay(storyLine, line.bars.length - 1) + GROW_SECONDS,
  ),
);

const LINE_PERCENT = 100 / LINES.length;

function scrollAnimation() {
  const keyframes = STORY_LINES.flatMap((_, storyLine) => [
    { line: storyLine, seconds: storyLine * LINE_SECONDS },
    { line: storyLine + 1, seconds: storyLine * LINE_SECONDS + STEP_SECONDS },
  ]);

  keyframes.push({ line: STORY_LINES.length, seconds: STORY_SECONDS });

  const ease: Easing[] = keyframes
    .slice(1)
    .map(({ line }, index) => (line === keyframes[index]?.line ? 'linear' : EASE_OUT));

  return {
    y: keyframes.map(({ line }) => `${-line * LINE_PERCENT}%`),
    transition: {
      duration: STORY_SECONDS,
      times: keyframes.map(({ seconds }) => seconds / STORY_SECONDS),
      ease,
    },
  };
}

const COLUMN_VARIANTS: Variants = {
  still: { y: '0%' },
  story: scrollAnimation(),
};

const BAR_VARIANTS: Variants = {
  still: { scaleY: 0 },
  story: (delay: number) => ({
    scaleY: 1,
    transition: { delay, duration: GROW_SECONDS, ease: EASE_OUT },
  }),
};

export function ExtensibleIllustration() {
  const { playing, plays, onStoryEnd } = useStory();

  return (
    <div aria-hidden className={styles.illustration}>
      <div className={styles.codeWindow}>
        <div className={styles.code}>
          <p className={styles.header}>{'<shaders>'}</p>
          <div className={styles.viewport}>
            <LazyMotion features={domMin} strict>
              <m.div
                animate={playing ? 'story' : 'still'}
                className={styles.column}
                data-lines
                initial="still"
                key={playing ? plays : 'still'}
                onAnimationComplete={(definition) => {
                  if (definition === 'story') onStoryEnd();
                }}
                variants={COLUMN_VARIANTS}
              >
                {LINES.map((line, lineIndex) => (
                  <div className={styles.line} data-align={line.align} key={lineIndex}>
                    {line.bars.map((bar, barIndex) =>
                      lineIndex < WRITTEN_LINES ? (
                        <span className={styles.bar} key={barIndex} style={barStyle(bar)} />
                      ) : (
                        <m.span
                          className={styles.bar}
                          custom={growDelay(lineIndex - WRITTEN_LINES, barIndex)}
                          key={barIndex}
                          style={barStyle(bar)}
                          variants={BAR_VARIANTS}
                        />
                      ),
                    )}
                  </div>
                ))}
              </m.div>
            </LazyMotion>
          </div>
        </div>
      </div>
    </div>
  );
}
