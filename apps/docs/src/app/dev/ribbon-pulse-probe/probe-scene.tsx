'use client';

// Compare hover pulses with press pulses. With ?press=1, start with
// presses alone. Add &hover=1 to start with both. The Ribbon holds
// still, so the only thing that changes the image is a pulse. Its `speed`,
// `twistRoll`, and `stripeDrift` are all 0, and it lies level, so a sweep
// along the middle of the canvas runs along the ribbon. The paired spec is
// visual/ribbon-pulse.spec.ts.
//
// The intro starts off, so a pulse check never catches the ribbon partly
// drawn. ?intro=1 turns it on (SHA-357), and ?reducedMotion=paused, or any
// other policy's name, loads the probe under that policy, where the picker
// could only switch to it after the first frame. The intro's spec is
// visual/ribbon-intro.spec.ts.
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

/** Whether a flag is on in the page's query string, as `?name=1`. */
function queryFlag(name: string): boolean {
  return new URLSearchParams(window.location.search).get(name) === '1';
}

/** The policy `?reducedMotion=` names, or undefined when it names none. */
function queryPolicy(): ReducedMotionPolicy | undefined {
  const raw = new URLSearchParams(window.location.search).get('reducedMotion');

  return POLICIES.find((policy) => policy === raw);
}

/**
 * Sets the query string's motion policy, then mounts the probe. The Ribbon
 * decides whether its intro plays as it mounts, so the policy has to be in
 * place first. Restores the policy from before the override when the probe
 * closes, so the override never leaks into the rest of the app.
 */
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
  // Read once: the page loads this scene only in the browser.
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
