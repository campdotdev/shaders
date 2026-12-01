---
'@camp-dev/shaders': patch
---

A position prop set to `"cursor"` outside a `<ShaderScene>` now holds its start and listens to nothing. Before, `useAnimatablePoint` attached a window `pointermove` listener and ran a `requestAnimationFrame` loop there, though a component outside a scene has nowhere to draw.
