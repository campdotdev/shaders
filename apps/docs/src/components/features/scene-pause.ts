import type { AnimationPlaybackControlsWithThen } from 'motion/react';

export interface ScenePause {
  setPaused: (paused: boolean) => void;
  hold: (controls: AnimationPlaybackControlsWithThen) => () => void;
}

export function createScenePause(): ScenePause {
  let paused = false;
  const held = new Set<AnimationPlaybackControlsWithThen>();

  return {
    setPaused(nowPaused) {
      paused = nowPaused;
      for (const controls of held) {
        if (nowPaused) controls.pause();
        else if (controls.state === 'paused') controls.play();
      }
    },
    hold(controls) {
      held.add(controls);
      if (paused) controls.pause();
      void controls.then(() => held.delete(controls));

      return () => {
        held.delete(controls);
        controls.stop();
      };
    },
  };
}
