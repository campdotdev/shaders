'use client';

// Inspect the scene's Press Input without a shader reaction. Number the
// points in arrival order so repeated presses at one point stay countable.
import { useEffect, useState } from 'react';

import {
  LinearGradient,
  type Press,
  ShaderScene,
  usePress,
  usePressController,
} from '@camp-dev/shaders';

import { PREVIEW_FPS } from '@/lib/preview-fps';

import styles from './press.module.css';

const lowerLeft = { x: 0.25, y: 0.75 };

// ---- Mark recent presses

// Read the history only while it has entries. The scene itself can park
// between presses, and the overlay never asks the GPU to draw another frame.
function Markers() {
  const input = usePress();
  const [recent, setRecent] = useState<readonly Press[]>([]);
  const [count, setCount] = useState(0);

  useEffect(() => {
    let timer: number | undefined;

    function refresh() {
      const history = input.get();

      setRecent(history);
      if (history.length) timer = window.setTimeout(refresh, 100);
    }

    const unsubscribe = input.on('press', () => {
      setCount((previous) => previous + 1);
      window.clearTimeout(timer);
      refresh();
    });

    return () => {
      unsubscribe();
      window.clearTimeout(timer);
    };
  }, [input]);

  const latest = recent.at(-1);

  return (
    <div className={styles.grid}>
      <span>0, 0</span>
      <span>1, 0</span>
      <span>0, 1</span>
      <span>1, 1</span>
      {recent.map(({ x, y }, index) => {
        const number = count - recent.length + index + 1;

        return (
          <i key={number} style={{ left: `${x * 100}%`, top: `${y * 100}%` }}>
            {number}
          </i>
        );
      })}
      <div className={styles.readout}>
        <output>
          {count} {count === 1 ? 'press' : 'presses'}
        </output>
        {latest && (
          <span>
            x {latest.x.toFixed(2)} · y {latest.y.toFixed(2)} · {latest.age.toFixed(1)}s
          </span>
        )}
      </div>
    </div>
  );
}

// ---- Send scripted presses and change scene props

export default function PressProbe() {
  const controller = usePressController();
  const [paused, setPaused] = useState(false);
  const [pointer, setPointer] = useState(true);

  return (
    <main className={styles.page}>
      <div className={styles.probe}>
        <h1>Press Input</h1>
        <p>
          Press anywhere on the grid. Each marker stays for three seconds. Try a drag or a scroll on
          a touch screen.
        </p>
        <div className={styles.scene}>
          <ShaderScene
            maxFPS={PREVIEW_FPS}
            paused={paused}
            pointerPresses={pointer}
            presses={controller}
          >
            <LinearGradient
              angle={135}
              stops={[{ color: 'oklch(0.26 0.08 262)' }, { color: 'oklch(0.44 0.13 293)' }]}
            />
            <Markers />
          </ShaderScene>
        </div>
        <div className={styles.controls}>
          <button onClick={() => controller.press()} type="button">
            Center
          </button>
          <button onClick={() => controller.press(lowerLeft)} type="button">
            Lower left
          </button>
          <button
            onClick={() => {
              controller.press();
              controller.press();
            }}
            type="button"
          >
            Center twice
          </button>
          <label>
            <input
              checked={pointer}
              onChange={(event) => setPointer(event.target.checked)}
              type="checkbox"
            />{' '}
            Pointer presses
          </label>
          <label>
            <input
              checked={paused}
              onChange={(event) => setPaused(event.target.checked)}
              type="checkbox"
            />{' '}
            Paused
          </label>
        </div>
      </div>
    </main>
  );
}
