---
'@camp-dev/shaders': minor
---

Add `usePress()` to read mouse and pen presses, finger taps, and scripted presses in a `ShaderScene`. Subscribe with `on('press', listener)` or call `get()` for recent positions and ages.

Pass a controller from `usePressController()` to the scene's `presses` prop. Call `controller.press()` for the center or `controller.press({ x: 0.25, y: 0.75 })` for a point a quarter of the way across and three quarters down. Set `pointerPresses={false}` to accept only scripted presses.
