'use client';

import { useLayoutEffect, useState } from 'react';

import {
  getReducedMotionPolicy,
  type ReducedMotionPolicy,
  Ribbon,
  setReducedMotionPolicy,
  ShaderMonitor,
  ShaderScene,
  usePressController,
} from '@camp-dev/shaders';

import { MotionPolicyPicker } from '../motion-policy-picker';

const POLICIES: ReducedMotionPolicy[] = ['auto', 'off', 'slow', 'paused'];

function queryFlag(name: string): boolean {
  return new URLSearchParams(window.location.search).get(name) === '1';
}

function queryPolicy(): ReducedMotionPolicy | undefined {
  const raw = new URLSearchParams(window.location.search).get('reducedMotion');

  return POLICIES.find((policy) => policy === raw);
}

export default function ProbeScene() {
  const [ready, setReady] = useState(false);

  useLayoutEffect(() => {
    const previous = getReducedMotionPolicy();
    const policy = queryPolicy();

    if (policy !== undefined) setReducedMotionPolicy(policy);
    setReady(true);

    return () => setReducedMotionPolicy(previous);
  }, []);

  return ready ? <Probe /> : null;
}

function Probe() {
  const controller = usePressController();
  const [pressPreview] = useState(() => queryFlag('press'));
  const [hoverPulse, setHoverPulse] = useState(() => !pressPreview || queryFlag('hover'));
  const [intro] = useState(() => queryFlag('intro'));

  return (
    <div style={{ padding: 24, minHeight: '100vh', background: '#09090b', color: '#fafafa' }}>
      <h1>Ribbon pulse probe</h1>
      {pressPreview ? (
        <p>
          Hold anywhere to charge a point of light. Drag to move it, then release to send the orbs
          along the ribbon. Try starting in the empty space above the strands.
        </p>
      ) : (
        <p>
          Sweep the pointer across the ribbon. Light starts on the strands under the path the
          pointer took and runs both ways along them, then fades. A longer sweep lights a longer
          run. With Hover pulse off, or under the paused motion policy, the ribbon never changes.
        </p>
      )}
      <div
        style={{
          display: 'flex',
          gap: 24,
          alignItems: 'center',
          flexWrap: 'wrap',
          marginBlock: 16,
        }}
      >
        {pressPreview && (
          <button
            onClick={() => controller.press()}
            style={{
              background: '#fafafa',
              border: 0,
              borderRadius: 8,
              color: '#09090b',
              cursor: 'pointer',
              font: 'inherit',
              padding: '6px 14px',
            }}
            type="button"
          >
            Press the center
          </button>
        )}
        <label>
          <input
            checked={hoverPulse}
            onChange={(event) => setHoverPulse(event.target.checked)}
            type="checkbox"
          />{' '}
          Hover pulse
        </label>
        <MotionPolicyPicker restoreOnClose={false} />
      </div>
      <div
        data-pulse-probe
        style={{ position: 'relative', width: '100%', maxWidth: 1100, aspectRatio: '1636 / 696' }}
      >
        <ShaderScene maxDPR={2} presses={pressPreview ? controller : null}>
          <Ribbon
            angle={0}
            hoverPulse={hoverPulse}
            intro={intro}
            pressPulse={pressPreview}
            speed={0}
            stripeDrift={0}
            twistRoll={0}
          />
          <ShaderMonitor anchor="top-left" />
        </ShaderScene>
      </div>
    </div>
  );
}
