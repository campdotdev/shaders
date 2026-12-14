---
'@camp-dev/shaders': minor
---

Add `quality` to `<ShaderScene>`. Choose `"balanced"` to cap the pixel ratio at 1.5 or `"eco"` to cap it at 1. The default, `"high"`, keeps the previous cap of 2. An explicit `maxDPR` overrides `quality`.

You can change either prop without restarting the animation. A paused scene redraws the same frame at the new resolution. When the drawing resolution changes, `useResize()` now notifies listeners even if the canvas's CSS size and the display's pixel ratio stay the same.
