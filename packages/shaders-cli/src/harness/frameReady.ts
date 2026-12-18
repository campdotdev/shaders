declare global {
  interface Window {
    __matterReady?: boolean;
  }
}

const STABLE_FRAMES = 3;

export function installFrameReadyWatcher(): void {
  let stableCount = 0;
  const tick = (): void => {
    if (window.__matterReady === true) return;
    const canvas = document.querySelector('canvas');

    if (canvas && canvas.width > 0 && canvas.height > 0) {
      stableCount += 1;
      if (stableCount >= STABLE_FRAMES) {
        window.__matterReady = true;

        return;
      }
    } else {
      stableCount = 0;
    }
    requestAnimationFrame(tick);
  };

  requestAnimationFrame(tick);
}
