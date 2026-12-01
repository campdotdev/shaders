---
'@camp-dev/shaders': patch
---

The renderer now takes up a new display pixel ratio, capped at `maxDPR`, when the page zooms or the window moves to a display with another scale. Before, it kept the ratio it was created with, so a canvas moved from a 1x to a 2x display drew at 1x and looked soft. `<ShaderScene>` resizes the renderer and redraws on a density change even when the canvas's CSS size stays the same.
