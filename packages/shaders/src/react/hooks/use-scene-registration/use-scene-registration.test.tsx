import type { ReactNode } from 'react';

import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { ShaderContext, type ShaderContextValue, type Slot } from '../../context/shader-context.js';
import { useSceneRegistration } from './use-scene-registration.js';

const events: string[] = [];

afterEach(() => {
  cleanup();
  events.length = 0;
});

const context = {
  scheduler: {
    requestRender: () => {
      events.push('request');

      return true;
    },
  },
} as ShaderContextValue;

function Wrapper({ children }: { children: ReactNode }) {
  return <ShaderContext.Provider value={context}>{children}</ShaderContext.Provider>;
}

function makeProbe() {
  const slots: Slot[] = [];

  function Probe({ mode = 'a' }: { mode?: 'a' | 'b' }) {
    useSceneRegistration(
      (_shaderContext, slot) => {
        slots.push(slot);
        events.push('register');

        return () => {
          events.push('unregister');
        };
      },
      [mode],
    );

    return null;
  }

  return { Probe, slots };
}

describe('useSceneRegistration', () => {
  it('asks for a frame after registering', () => {
    const { Probe } = makeProbe();

    render(<Probe />, { wrapper: Wrapper });

    expect(events).toEqual(['register', 'request']);
  });

  it('asks for a frame after unregistering', () => {
    const { Probe } = makeProbe();
    const { unmount } = render(<Probe />, { wrapper: Wrapper });

    events.length = 0;
    unmount();

    expect(events).toEqual(['unregister', 'request']);
  });

  it('asks for a frame after each half of a swap when deps change', () => {
    const { Probe } = makeProbe();
    const { rerender } = render(<Probe mode="a" />, { wrapper: Wrapper });

    events.length = 0;
    rerender(<Probe mode="b" />);

    expect(events).toEqual(['unregister', 'request', 'register', 'request']);
  });

  it('registers again under the same slot when a value in deps changes', () => {
    const { Probe, slots } = makeProbe();
    const { rerender } = render(<Probe mode="a" />, { wrapper: Wrapper });

    rerender(<Probe mode="b" />);

    expect(slots).toHaveLength(2);
    expect(slots[0]).toBeDefined();
    expect(slots[1]).toBe(slots[0]);
  });

  it('gives each mounted Effect its own slot', () => {
    const { Probe, slots } = makeProbe();

    render(
      <>
        <Probe />
        <Probe />
      </>,
      { wrapper: Wrapper },
    );

    expect(slots).toHaveLength(2);
    expect(slots[1]).not.toBe(slots[0]);
  });
});
